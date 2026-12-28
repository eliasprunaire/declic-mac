import Cocoa
import PDFKit
import WebKit

// Garder les dimensions du scénario même si l’écran de la machine est plus petit.
@MainActor
final class TestWindow: NSWindow {
    override func constrainFrameRect(_ frameRect: NSRect, to screen: NSScreen?) -> NSRect {
        frameRect
    }
}

@MainActor
final class Circuit {
    let app: Application
    let out = URL(fileURLWithPath: FileManager.default.currentDirectoryPath, isDirectory: true)
        .appendingPathComponent(".build/controls", isDirectory: true)
    var web: WKWebView
    var checks = 0

    init(_ app: Application) {
        self.app = app
        self.web = app.web
    }

    func js(_ body: String, _ arguments: [String: Any] = [:]) async throws -> Any? {
        do {
            return try await withCheckedThrowingContinuation { continuation in
                web.callAsyncJavaScript(body, arguments: arguments, in: nil, in: .page) { result in
                    continuation.resume(with: result)
                }
            }
        } catch {
            let cause =
                (error as NSError).userInfo["WKJavaScriptExceptionMessage"] as? String ?? error.localizedDescription
            throw Failure("Erreur WebKit · " + String(cause.prefix(300)))
        }
    }

    func check(_ expression: String, _ note: String) async throws {
        if try await js("return !!(" + expression + ")") as? Bool != true {
            throw Failure("Échec du contrôle · " + note)
        }
        checks += 1
        print("OK · " + note)
    }
    func run(_ body: String) async throws { _ = try await js(body) }

    func paint() async throws {
        try await run(
            """
            await new Promise(resolve=>setTimeout(resolve,70))
            await Promise.all([...document.images].filter(el=>el.src).map(el=>el.decode().catch(()=>{})))
            """)
    }

    func resize(_ width: Int, _ height: Int) async throws {
        app.window.setContentSize(NSSize(width: width, height: height))
        try await paint()
        try await check(
            "innerWidth===\(width) && innerHeight===\(height)",
            "Dimensions réelles dans WebKit · \(width) × \(height)")
    }

    func snapshot(_ name: String, scale: Double = 0.5) async throws {
        try await paint()
        let config = WKSnapshotConfiguration()
        config.snapshotWidth = NSNumber(value: web.bounds.width * scale)
        let image = try await web.takeSnapshot(configuration: config)
        guard let raw = image.tiffRepresentation, let rep = NSBitmapImageRep(data: raw),
            let png = rep.representation(using: .png, properties: [:])
        else { throw Failure("Capture vide") }
        try png.write(to: out.appendingPathComponent(name + ".png"), options: .atomic)
        print("Image · \(name) · \(rep.pixelsWide) × \(rep.pixelsHigh)")
    }

    func helper() async throws {
        try await run(String(contentsOfFile: "Tests/interactions.js", encoding: .utf8))
    }

    private func checkFirstDetail(_ label: String) async throws {
        try await check(
            """
            $('#detail img')?.naturalWidth===1920 && $('#detail img').src===$('#image').src &&
            $('#detail .crop-frame').clientWidth>55 &&
            Math.abs($('#detail .crop-frame').getBoundingClientRect().left+$('#detail .crop-frame').clientWidth/2-
              $('#detail').getBoundingClientRect().left-$('#detail').clientWidth/2)<2 &&
            Math.abs($('#detail .crop-frame').getBoundingClientRect().top+$('#detail .crop-frame').clientHeight/2-
              $('#detail').getBoundingClientRect().top-$('#detail').clientHeight/2)<2
            """, label)
    }

    private func checkDetailDuringResize() async throws {
        try await check(
            """
            (() => {
              const panel = $('#detail')
              const previous = panel.style.cssText
              try {
                // Mesurer avant que WebKit appelle ResizeObserver.
                panel.style.width = (panel.clientWidth - 5) + 'px'
                panel.style.height = (panel.clientHeight + 4) + 'px'
                const bounds = panel.getBoundingClientRect()
                const target = $('.crop-frame', panel).getBoundingClientRect()
                return Math.abs(target.left + target.width / 2 - bounds.left - bounds.width / 2) < 2 &&
                  Math.abs(target.top + target.height / 2 - bounds.top - bounds.height / 2) < 2
              } finally {
                panel.style.cssText = previous
              }
            })()
            """, "La cible reste centrée pendant le redimensionnement du panneau")
    }

    func editor() async throws {
        try await paint()
        try await check("document.body.dataset.ready==='true'", "Démarrage complet")
        try await check("guide.steps.length===5&&$('#image').naturalWidth===1920", "Ouverture du studio photo fictif")
        try await check(
            "Object.values(guide.assets).every(asset=>!asset.words.some(w=>w.flag==='Adresse IP'))",
            "Aucune adresse IP détectée dans le décor fictif")
        try await check(
            "getComputedStyle($('.modes [aria-pressed=true]')).backgroundColor!=='rgba(0, 0, 0, 0)'",
            "Outil actif identifiable")
        for (w, h) in [(980, 650), (930, 625), (1152, 768), (1280, 800), (1440, 768), (1550, 700), (1440, 900)] {
            try await resize(w, h)
            try await checkFirstDetail("Détail décodé et centré à \(w) × \(h)")
            try await check(
                "$('.caption').getBoundingClientRect().bottom<=$('#track').getBoundingClientRect().top+$('#track').clientHeight+1",
                "Légendes entières à \(w) × \(h)")
            try await check(
                "$('#work').scrollWidth<=innerWidth && $('.toolbar').scrollWidth<=$('.toolbar').clientWidth",
                "Barre d’outils à \(w) × \(h)")
            if w == 980 { try await snapshot("compact") }
        }
        try await snapshot("studio")
        try await run("await Studio.dispatch('play')")
        try await snapshot("exercice")
        try await check("document.querySelector('.l-target')?.classList.contains('revealed')", "Repère guidé")
        try await run("ExerciseTest.tap(.896,.778)")
        try await check(
            "$('.l-reply').textContent.includes('microphone')&&player.stepNumber()===1", "Explication de la fausse piste")
        try await snapshot("explication")
        try await check("!!$('[data-r=recall]')", "La consigne peut être relue après une erreur")
        try await run("ExerciseTest.click('[data-r=recall]')")
        try await check(
            "$('.l-reply').hidden&&!$('.l-note').hidden && $('.l-note').textContent.includes('Tester')",
            "Retour à la consigne d’origine")
        try await run("await ExerciseTest.hit()")
        try await check("player.stepNumber()===2", "Le bon geste change d’étape")
        try await run("ExerciseTest.click('[data-r=zoom]')")
        try await snapshot("agrandi")
        try await run("await ExerciseTest.hit()")
        try await check("player.stepNumber()===3", "Clic dans le détail agrandi")
        try await run("ExerciseTest.click('[data-r=exit]')")
        try await check(
            "!player && !$('#atelier').inert && index===0", "Retour au montage sans mouvement de la sélection")
        try await run("Studio.dispatch('export')")
        try await snapshot("exporter")
        try await run("closeDialog();Studio.dispatch('new')")
        try await snapshot("nouveau")
        try await run("closeDialog()")
        try await check(
            "await ExerciseTest.maskProof()",
            "Pixels opaques aux bords inclus, aucun texte reconnu ou original dans le lecteur")
    }

    func documents() async throws -> URL {
        // Un fichier d’une exécution antérieure ne doit jamais pouvoir valider cet export.
        let folder = out.appendingPathComponent(UUID().uuidString, isDirectory: true)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: false)
        let destination = app.bridge.chooseDestination
        defer { app.bridge.chooseDestination = destination }
        var proposedNames = [String]()
        app.bridge.chooseDestination = { name, _ in
            proposedNames.append(name)
            let ext = (name as NSString).pathExtension
            guard ["pdf", "declic", "html"].contains(ext) else { return nil }
            return folder.appendingPathComponent("Luciole." + ext)
        }
        try await run(
            "await Studio.dispatch('saveAs');await ExerciseTest.exportAs('html');await ExerciseTest.exportAs('pdf')")
        let expected = ["declic", "html", "pdf"].map { "Refuser l’accès à la caméra." + $0 }
        guard proposedNames == expected else { throw Failure("Noms proposés pour les trois enregistrements incorrects.") }
        checks += 1
        print("OK · Les trois noms proposés conservent le titre et la bonne extension")
        try await check(
            "!isExample&&!dirty&&$('#example-tag').hidden", "Une copie enregistrée devient un projet personnel")
        let html = folder.appendingPathComponent("Luciole.html")
        let pdf = folder.appendingPathComponent("Luciole.pdf")
        let project = folder.appendingPathComponent("Luciole.declic")
        guard let printFile = PDFDocument(url: pdf), printFile.pageCount == 5,
            printFile.string?.contains("Luciole") == true,
            (try Data(contentsOf: html)).count > 100000, (try Data(contentsOf: project)).count > 100000
        else {
            throw Failure("Exports incomplets")
        }
        for file in [html, pdf, project] {
            try Data(contentsOf: file).write(to: out.appendingPathComponent(file.lastPathComponent), options: .atomic)
        }
        checks += 3
        print("OK · trois vrais fichiers après sélection simulée de la destination")
        try await run(
            "ExerciseTest.fill('#instruction','Correction');await Studio.dispatch('duplicate');await Studio.dispatch('after')"
        )
        try await check(
            "guide.steps.length===6 && index===2 && current().title==='Correction' && dirty",
            "Saisie, copie et réorganisation")
        try await run("await Studio.dispatch('undo');await Studio.dispatch('undo');await Studio.dispatch('undo')")
        try await check(
            "!dirty && guide.steps.length===5 && current().title.startsWith('Lancez')",
            "Annulation jusqu’au dernier enregistrement")
        try await run("await Studio.dispatch('redo');await Studio.dispatch('undo')")
        try await check("!dirty&&historyStack.canRedo", "Rétablissement disponible")
        try await run("Studio.dispatch('search');ExerciseTest.fill('#query','caméra')")
        try await check("$$('#results button').length>=3", "Recherche du texte sur plusieurs images")
        try await snapshot("recherche")
        try await run("ExerciseTest.click('#mask-results button')")
        try await check(
            "D.search(guide,'caméra').length===0 && mode==='mask' && guide.steps.every(s=>s.masks.length)",
            "Masquage groupé sans texte consultable")
        try await snapshot("masques")
        try await run("await Studio.dispatch('undo');await Studio.dispatch('before');await Studio.dispatch('remove')")
        try await check("guide.steps.length===4 && dirty", "Retrait réversible d’une étape")
        try await run("await Studio.dispatch('undo');await setDocument(fresh())")
        let ref = try app.bridge.files.add([project])
        _ = try await js("await Studio.dispatch('files', files)", ["files": ref])
        try await check(
            "guide.steps.length===5 && !dirty && !isExample && imageOf().words.length>10",
            "Réouverture du projet autonome")
        return html
    }

    func timeline() async throws {
        try await run("await ExerciseTest.autoImport()")
        try await check(
            "document.querySelectorAll('.cut-item input:checked').length===3 && document.querySelectorAll('.cut-item').length>3",
            "Import vidéo et sélection automatique")
        try await snapshot("video")
        try await run(
            """
            ExerciseTest.fill('#seek','4.1')
            await ExerciseTest.until(()=>!$('#keep').disabled)
            ExerciseTest.click('#keep')
            """)
        try await check("$$('.cut-item input:checked').length===4", "Ajout d’un instant manuel")
        try await run("ExerciseTest.click('#use-selected'); await window.importCheck")
        try await check(
            "guide.steps.length===4 && guide.steps.every(s=>imageOf(s).ocr) && dirty && !isExample",
            "Extraction et reconnaissance dans le projet réel")
        try await check("D.search(guide,'Tester').length>=4", "Les libellés de la vidéo sont repérables")
        try await snapshot("nouvel-import")
        try await run(
            "Studio.dispatch('search');ExerciseTest.fill('#query','Caméra');ExerciseTest.click('#results button')")
        try await check(
            "current().target && current().title.toLowerCase().includes('caméra')",
            "Création d’une cible depuis le texte reconnu")
        try await run(
            "await Studio.dispatch('undo');await Studio.dispatch('chain');addZone({x:.18,y:.24,w:.18,h:.15})")
        try await check("index===1 && guide.steps[0].target && !guide.steps[1].target", "Édition en série")
        try await run("setMode('mask');addZone({x:.24,y:.11,w:.18,h:.08});await Studio.dispatch('everywhere')")
        try await check("guide.steps.every(s=>s.masks.length>=1)", "Propagation du même emplacement")
        try await run("await Studio.dispatch('undo'); await Studio.dispatch('undo');await Studio.dispatch('chain')")
        try await check("!guide.steps.some(s=>s.masks.length)", "Annulation en deux temps sans modifier les images")
        try await run("await loadExample()")
    }

    func standalone(_ html: URL) async throws {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        app.window.minSize = NSSize(width: 200, height: 200)
        let standalone = WKWebView(frame: app.web.frame, configuration: config)
        app.window.contentView = standalone
        web = standalone
        web.loadFileURL(html, allowingReadAccessTo: html)
        for _ in 0..<70 {
            if !web.isLoading, (try? await js("return !!document.querySelector('.l-image img')") as? Bool) == true {
                break
            }
            try await Task.sleep(nanoseconds: 50_000_000)
        }
        try await helper()
        try await paint()
        try await check(
            "!window.webkit?.messageHandlers?.declic && !!document.querySelector('.l-image img').naturalWidth",
            "Lecteur autonome sans pont natif")
        try await check(
            "performance.getEntriesByType('resource').every(e=>e.name.startsWith('data:'))",
            "Aucune ressource externe")
        for (w, h) in [(390, 844), (844, 390), (320, 620), (1280, 800)] {
            try await resize(w, h)
            try await check(
                "document.querySelector('.l-head').scrollWidth<=innerWidth+1&&document.querySelector('.l-card').scrollWidth<=document.querySelector('.l-card').clientWidth+1",
                "Largeur du lecteur \(w) × \(h)")
            try await check(
                "document.querySelector('.l-image').clientWidth>190 && document.querySelector('.l-image').clientHeight>100",
                "Image visible à \(w) × \(h)")
            if w == 390 {
                try await check(
                    "document.querySelector('.l-mobile-focus')?.clientHeight>=110", "Détail agrandi sur petit écran")
                try await snapshot("mobile", scale: 1)
                try await run(
                    """
                    const spot=document.querySelector('.l-mobile-image .l-target').getBoundingClientRect()
                    const x=spot.x+spot.width/2,y=spot.y+spot.height/2
                    const pressed=document.elementFromPoint(x,y)
                    if(!pressed.closest('.l-mobile-image'))throw new Error('Détail mobile inaccessible')
                    pressed.dispatchEvent(new MouseEvent('click',{bubbles:true,detail:1,clientX:x,clientY:y}))
                    await ExerciseTest.until(()=>document.querySelector('.l-count strong').textContent==='02')
                    """)
                try await check(
                    "document.querySelector('.l-text h1').textContent.includes('demande')",
                    "Un clic dans le détail mobile valide le geste")
                try await run("ExerciseTest.click('[data-r=prev]')")
                try await run("ExerciseTest.click('[data-r=show]')")
                try await check(
                    "document.querySelector('[data-r=assisted]')?.textContent.includes('compris')",
                    "Démonstration distincte du zoom manuel")
                try await run(
                    "await ExerciseTest.readerReady();ExerciseTest.click('[data-r=assisted]');await ExerciseTest.until(()=>document.querySelector('.l-count strong').textContent==='02')"
                )
                try await run("ExerciseTest.click('[data-r=plan]');ExerciseTest.click('[data-r=restart]')")
            }
            if w == 844 { try await snapshot("paysage", scale: 1) }
            if w == 1280 { try await snapshot("autonome") }
        }
        try await run("ExerciseTest.click('[data-r=practice]')")
        try await check("!document.querySelector('.l-target').classList.contains('revealed')", "Exercice sans indice")
        try await check(
            "document.querySelector('.l-mobile-focus')?.hidden!==false", "Aucun détail ne révèle la cible sans indice"
        )
        try await run("await ExerciseTest.readerReady();ExerciseTest.tap(.08,.51);ExerciseTest.click('[data-r=show]')")
        try await check("document.querySelector('.l-target').classList.contains('revealed')", "Indice à la demande")
        try await run("for(let i=0;i<5;i++)await ExerciseTest.hit()")
        try await check(
            "!!document.querySelector('.l-conclusion [data-r=retry]')", "Parcours intégral avec reprise ciblée")
        try await snapshot("reprise")
        try await run("ExerciseTest.click('[data-r=retry]')")
        try await check("document.querySelectorAll('.l-progress i').length===1", "Reprise du seul geste hésitant")
        try await run(
            "await ExerciseTest.hit();ExerciseTest.click('[data-r=restart]');ExerciseTest.click('[data-r=plan]');ExerciseTest.click('[data-step=\"3\"]')"
        )
        try await check("document.querySelector('.l-count strong').textContent==='04'", "Sommaire accessible")
        try await run("await ExerciseTest.readerReady();ExerciseTest.tap(.614,.696)")
        try await check(
            "document.querySelector('.l-reply').textContent.includes('Autoriser')",
            "Explication propre au choix confondu")
    }

    func runAll() async throws {
        try FileManager.default.createDirectory(at: out, withIntermediateDirectories: true)
        try await helper()
        try await run("await initialized")
        try await paint()
        try await checkFirstDetail("Le premier détail est décodé et centré avant tout changement d’étape")
        try await checkDetailDuringResize()
        try await snapshot("ouverture")
        try await regressions()
        try await volume()
        try await editor()
        try await robust()
        let html = try await documents()
        try await timeline()
        try await scriptTools()
        try await tutorial()
        try await standalone(html)
        print("VÉRIFIÉ · \(checks) contrôles en fenêtre")
    }
}

@MainActor
func runControls(_ app: Application) async {
    do {
        let suite = Circuit(app)
        try await suite.runAll()
        exit(0)
    } catch {
        print("ÉCHEC · \(error.localizedDescription)")
        exit(1)
    }
}
