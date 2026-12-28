import Cocoa
import WebKit

extension Circuit {
    func regressions() async throws {
        let destination = app.bridge.chooseDestination
        defer { app.bridge.chooseDestination = destination }
        let file = out.appendingPathComponent("relecture.declic")
        app.bridge.chooseDestination = { _, _ in file }
        try await run(
            """
            await Studio.dispatch('saveAs')
            setMode('mask')
            addZone({x:.12,y:.13,w:.15,h:.09})
            """)
        let files = try app.bridge.files.add([file])
        let mask =
            try await js(
                """
                const opening=Studio.dispatch('files',files)
                await ExerciseTest.until(()=>$('#dialog.confirm')?.open)
                ExerciseTest.click('#dialog [data-choice=save]')
                await opening
                const disk=JSON.parse(await call('read',{id:files[0].id}))
                return !dirty && disk.steps[0].masks.length===1 && current().masks.length===1 &&
                  D.has(current().masks[0],.18,.18)
                """, ["files": files]) as? Bool
        let editing =
            try await js(
                """
                ExerciseTest.fill('#instruction','Version enregistrée')
                const writing=Studio.dispatch('save')
                ExerciseTest.fill('#instruction','Version plus récente')
                await writing
                const disk=JSON.parse(await call('read',{id:files[0].id}))
                return dirty && disk.steps[0].title==='Version enregistrée' && current().title==='Version plus récente'
                """, ["files": files]) as? Bool
        let undo =
            try await js(
                """
                await Studio.dispatch('undo')
                return !dirty && current().title==='Version enregistrée'
                """) as? Bool
        try await run(
            """
            await setDocument({...guide,steps:[{...current(),masks:[],
              target:{x:.10,y:.4,w:.10,h:.10},drop:{x:.50,y:.4,w:.20,h:.10},
              trap:{box:{x:.7002,y:.4,w:.05,h:.10},text:'Zone voisine.'}}]})
            await Studio.dispatch('play')
            """)
        try await paint()
        let taps =
            try await js(
                """
                ExerciseTest.tap(.15,.45)
                ExerciseTest.tap(.7015,.45)
                return !!$('.l-reply.bad')?.textContent.includes('Zone voisine.') && !$('.l-image.armed')
                """) as? Bool
        try await run("await Studio.dispatch('play');await Studio.dispatch('play')")
        try await paint()
        try await pointer(CGPoint(x: 0.15, y: 0.45), CGPoint(x: 0.7015, y: 0.45), surface: ".l-image")
        let drag = try await js("return !!$('.l-reply.bad')?.textContent.includes('Zone voisine.')") as? Bool
        try await run(
            """
            await Studio.dispatch('play')
            await setDocument({...guide,steps:[{...current(),trap:null,drop:{x:.2002,y:.4,w:.10,h:.10}}]})
            await Studio.dispatch('play')
            """)
        try await paint()
        let repeatedStart = try await js(
            """
            ExerciseTest.tap(.199,.45)
            ExerciseTest.tap(.199,.45)
            return !!$('.l-image.armed') && !$('.l-target.correct')
            """) as? Bool
        try await run("await Studio.dispatch('play');await Studio.dispatch('play')")
        try await paint()
        try await pointer(CGPoint(x: 0.15, y: 0.45), CGPoint(x: 0.199, y: 0.45), surface: ".l-image")
        let sameZone = try await js("return !!$('.l-reply.bad') && !$('.l-target.correct')") as? Bool
        try await run("ExerciseTest.click('[data-r=practice]')")
        try await paint()
        let hidden = try await js("return $('.l-image .l-target').tabIndex < 0 && !!$('[data-r=show]')") as? Bool
        try await run("ExerciseTest.click('[data-r=show]')")
        let visible = try await js("return $('.l-image .l-target.revealed')?.tabIndex === 0") as? Bool
        try await run("await Studio.dispatch('play');await loadExample()")
        let exactFrame = try await js(
            """
            const [file]=await call('exerciseMovie')
            const picking=chooseFrames(file,{duration:20,samples:80,frames:[
              {time:6.46,primary:false,thumb:guide.assets.start.data}
            ]})
            ExerciseTest.fill('#seek','6.50')
            await ExerciseTest.until(()=>!$('#keep').disabled)
            const stamp=$('#clock').textContent
            ExerciseTest.click('#keep')
            ExerciseTest.click('#use-selected')
            const frames=await picking
            return stamp==='00:06,50' && frames.length===1 && frames[0].time===6.5
            """) as? Bool
        let choice = try await js(
            """
            const edit=Studio.dispatch('script')
            ExerciseTest.fill('#lines','Photos\\nTester')
            await ExerciseTest.until(()=>!$('#apply-lines').disabled && $$('.matched').length===2)
            ExerciseTest.click('[data-row="1"]')
            ExerciseTest.click('#alt-next')
            const capture=()=>[$('#line-preview img').src,$('#line-preview b').style.cssText]
            const [image,box]=capture()
            ExerciseTest.fill('#lines','Caméra bloquée\\nTester')
            await ExerciseTest.until(()=>!$('#apply-lines').disabled)
            ExerciseTest.click('[data-row="1"]')
            const [after,rect]=capture()
            closeDialog()
            await edit
            return image===after && box===rect
            """) as? Bool
        let absent = out.appendingPathComponent(UUID().uuidString).appendingPathComponent("sortie.html")
        app.bridge.chooseDestination = { _, _ in absent }
        let failedWrite = try await js(
            """
            try { await ExerciseTest.exportAs('html'); return false }
            catch { return !!$('#toast.error:not([hidden])') }
            """) as? Bool
        let cases = [
            (mask, "Réouverture du même fichier après enregistrement du masque"),
            (editing, "Une saisie pendant l’écriture reste signalée comme non enregistrée"),
            (undo, "Annuler cette saisie retrouve la version sur le disque"),
            (taps, "Une fausse piste voisine de l’arrivée reste une erreur en deux clics"),
            (drag, "Une fausse piste voisine de l’arrivée reste une erreur en glissant"),
            (repeatedStart, "Deux clics au départ ne valident pas une arrivée voisine"),
            (sameZone, "Relâcher dans le départ ne valide pas une arrivée voisine"),
            (hidden, "La tabulation ne dévoile pas le repère sans indice"),
            (visible, "Une fois l’indice demandé, la cible redevient accessible au clavier"),
            (exactFrame, "La sélection manuelle garde l’instant affiché au changement d’écran"),
            (choice, "La correction d’une consigne préserve la cible choisie à la ligne suivante"),
            (failedWrite, "Le contrôle d’export refuse une écriture en échec"),
        ]
        for (ok, label) in cases {
            print((ok == true ? "OK · " : "ÉCHEC · ") + label)
        }
        guard cases.allSatisfy({ $0.0 == true }) else { throw Failure("Régression du montage ou du lecteur.") }
        checks += cases.count
    }

    func volume() async throws {
        try await run(
            """
              const doc={...guide,assets:{start:guide.assets.start},steps:Array.from({length:80},(_,n)=>({...structuredClone(guide.steps[0]),id:'v'+n}))}
              const started=performance.now()
              await setDocument(doc)
              await ExerciseTest.until(()=>$$('#track .thumb img').length===80&&$$('#track .thumb img').every(i=>i.naturalWidth))
              window.renderMS=Math.round(performance.now()-started)
            """)
        let ms = try await js("return window.renderMS") as? Int ?? -1
        let bytes = try await js("return $$('#track .thumb img').reduce((n,i)=>n+i.src.length,0)") as? Int ?? -1
        print("80 vignettes · \(bytes) caractères d’images · \(ms) ms")
        try await check(
            "$$('#track .thumb img').every(i=>i.naturalWidth>80&&i.naturalWidth<=360)",
            "Les vignettes ne conservent pas les images en pleine définition")
        try await run("select(79);await Studio.dispatch('duplicate')")
        try await check(
            "index===79&&guide.steps.length===80&&$('#toast').textContent.includes('80')",
            "La limite de 80 étapes protège le montage sans le tronquer")
        try await run("await loadExample();await ExerciseTest.until(()=>$('#toast').hidden)")
    }

    /// Les événements restent dans la fenêtre de test. Aucune entrée globale sur la machine.
    private func pointer(_ from: CGPoint, _ to: CGPoint? = nil, surface: String = "#drawing") async throws {
        guard let window = web.window else { throw Failure("La fenêtre de recette manque.") }
        let pid = window.windowNumber
        let actual = try await js(
            """
            const r=document.querySelector(surface).getBoundingClientRect()
            return [r.left,r.top,r.width,r.height]
            """, ["surface": surface])
        guard let rect = actual as? [Double], rect.count == 4 else { throw Failure("Écran de montage introuvable.") }
        func send(_ event: NSEvent.EventType, _ p: CGPoint) throws {
            let at = NSPoint(x: rect[0] + rect[2] * p.x, y: web.bounds.height - rect[1] - rect[3] * p.y)
            guard
                let mouse = NSEvent.mouseEvent(
                    with: event, location: at, modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime,
                    windowNumber: pid, context: nil, eventNumber: 1, clickCount: 1, pressure: 1)
            else { throw Failure("Événement souris introuvable.") }
            // NSWindow consomme le premier clic d’une fenêtre inactive. L'envoyer à la vue sous le pointeur
            // permet de garder la recette en arrière-plan, sans activer l'application de test.
            guard let parent = web.superview, let hit = web.hitTest(parent.convert(at, from: nil)) else {
                throw Failure("Aucune vue sous la souris.")
            }
            switch event {
            case .leftMouseDown: hit.mouseDown(with: mouse)
            case .leftMouseDragged: hit.mouseDragged(with: mouse)
            case .leftMouseUp: hit.mouseUp(with: mouse)
            default: throw Failure("Geste inconnu.")
            }
        }
        try send(.leftMouseDown, from)
        if let to { try send(.leftMouseDragged, to) }
        try send(.leftMouseUp, to ?? from)
        try await paint()
    }

    func robust() async throws {
        let broken = out.appendingPathComponent("projet-invalide.declic")
        try Data("{\"version\":1}".utf8).write(to: broken, options: .atomic)
        let bad = try app.bridge.files.add([broken])
        _ = try await js("await Studio.dispatch('files',files)", ["files": bad])
        try await check(
            "isExample && guide.steps.length===5 && $('#toast').textContent.includes('intact')",
            "Un fichier illisible laisse le guide courant intact")
        let path = out.appendingPathComponent("studio.png")
        let files = try app.bridge.files.add([path])
        try await run("await setDocument(fresh('Mon atelier'))")
        _ = try await js("await Studio.dispatch('files',files)", ["files": files])
        try await check(
            "dirty && guide.steps.length===1 && imageOf().ocr && imageOf().words.length>12 && !imageOf().time",
            "Import d’une vraie capture PNG avec lecture du texte")
        try await paint()
        try await run("document.addEventListener('pointerdown',e=>{window.mouseVerified=e.isTrusted},{once:true})")
        try await pointer(CGPoint(x: 0.87, y: 0.041))
        try await check("window.mouseVerified===true", "WebKit reçoit le geste depuis la vue AppKit")
        try await snapshot("clic-appkit")
        try await check(
            "current().target && D.has(current().target,.87,.041)", "Clic AppKit sur la surface de montage")
        try await run("setMode('mask')")
        try await pointer(CGPoint(x: 0.39, y: 0.31), CGPoint(x: 0.16, y: 0.15))
        try await check(
            "current().masks.some(m=>D.has(m,.22,.21)&&m.w>.2&&m.h>.14)",
            "Masque tracé de droite à gauche avec la souris")
        try await run("await Studio.dispatch('undo');await Studio.dispatch('undo');setMode('target')")
        try await check("!current().target&&!current().masks.length", "Les gestes à la souris sont réversibles")
        try await run("ExerciseTest.fill('#instruction','Regardez cette fenêtre.'); await Studio.dispatch('play')")
        try await check(
            "!$('.l-target')&&$('[data-r=advance]').textContent==='Terminer'",
            "Une étape de lecture sans cible reste possible")
        try await check(
            "$('.l-image img').naturalWidth>0 || $('[data-r=advance]').disabled",
            "Terminer reste inactif tant que l’image est absente")
        try await run(
            """
            await ExerciseTest.readerReady()
            ExerciseTest.click('[data-r=advance]')
            await ExerciseTest.until(()=>$('.l-conclusion'))
            ExerciseTest.click('[data-r=exit]')
            """)
        let destination = app.bridge.chooseDestination
        app.bridge.chooseDestination = { _, _ in nil }
        try await run("await Studio.dispatch('saveAs')")
        app.bridge.chooseDestination = destination
        try await check(
            "dirty && current().title.includes('Regardez')",
            "Annuler la destination ne marque pas le projet comme enregistré")
        try await run(
            """
            const switching=Studio.dispatch('new')
            await ExerciseTest.until(()=>$('#dialog.confirm')?.open)
            ExerciseTest.click('#dialog footer button')
            await switching
            """)
        try await check(
            "dirty && current().title.includes('Regardez')&&!dialog.open",
            "Annuler le nouveau guide préserve les changements")
        try await run(
            """
              function action(v){
                const node=$('#behavior')
                node.value=v;node.dispatchEvent(new Event('change',{bubbles:true}))
              }
              action('drag')
              ExerciseTest.fill('#instruction','Placez la deuxième vignette sur la troisième.')
              ExerciseTest.fill('#note','Maintenez le bouton enfoncé ou cliquez sur les deux vignettes dans cet ordre.')
            """)
        try await check(
            "mode==='target'&&!!current().drop&&!!$('.points')", "Le montage distingue le départ et l’arrivée")
        try await pointer(CGPoint(x: 0.14, y: 0.84), CGPoint(x: 0.243, y: 0.94))
        try await check(
            "mode==='drop' && current().target.x<.15", "Le tracé du départ active le placement de l’arrivée")
        try await pointer(CGPoint(x: 0.26, y: 0.84), CGPoint(x: 0.36, y: 0.94))
        try await check(
            "D.has(current().drop,.30,.90)&&!D.problems(guide).length",
            "Deux zones de glissement tracées avec la souris")
        try await snapshot("glissement")
        try await run("await Studio.dispatch('play')")
        try await paint()
        let source = CGPoint(x: 0.195, y: 0.89)
        let end = CGPoint(x: 0.308, y: 0.89)
        try await pointer(source, CGPoint(x: 0.45, y: 0.62), surface: ".l-image")
        try await check(
            "$('.l-reply').classList.contains('bad')&&!$('.l-ghost')", "Un dépôt au mauvais endroit conserve l’étape")
        try await pointer(source, end, surface: ".l-image")
        try await run("await ExerciseTest.until(()=>$('.l-conclusion'))")
        try await check(
            "!!$('[data-r=retry]')", "Un vrai glissement valide le geste et la révision garde la difficulté")
        try await run(
            """
              ExerciseTest.click('[data-r=retry]');await $('.l-image img').decode()
              ExerciseTest.tap(.196,.89)
            """)
        try await check(
            "$('.l-image').classList.contains('armed')&&!$('.l-conclusion')",
            "Le premier toucher prépare le geste sans le valider")
        try await run(
            "ExerciseTest.tap(.31,.9);await ExerciseTest.until(()=>$('.l-conclusion'));ExerciseTest.click('[data-r=exit]')"
        )
        try await check("!player && current().drop && dirty", "Le mode en deux temps revient au montage")
        try await run("await Studio.dispatch('undo'); await Studio.dispatch('redo')")
        try await check("D.has(current().drop,.30,.90)", "L’historique conserve les deux positions")
        try await run("await loadExample();await ExerciseTest.until(()=>$('#toast').hidden)")
    }
}
