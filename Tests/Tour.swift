import Cocoa
import PDFKit
import WebKit

extension Circuit {
    func scriptTools() async throws {
        try await run("window.editScript=Studio.dispatch('script')")
        try await paint()
        try await check(
            "$$('.matched').length===4 && !$('#apply-lines').disabled && !$('.missing')",
            "Quatre cibles du texte Luciole")
        try await snapshot("depuis-un-texte")
        try await resize(930, 625)
        try await check(
            "dialog.scrollHeight<=dialog.clientHeight+1 && $('#apply-lines').getBoundingClientRect().bottom<=innerHeight",
            "Génération depuis le texte à 930 × 625")
        try await snapshot("texte-compact")
        try await resize(1440, 900)
        try await run(
            """
            ExerciseTest.click('#alt-next')
            await ExerciseTest.until(()=>$('#pick-index').textContent.startsWith('2 /'))
            ExerciseTest.fill('#lines','Cliquez sur « Élément introuvable ».')
            await ExerciseTest.until(()=>$('.matched.missing'))
            """)
        try await check(
            "$('#apply-lines').disabled&&$('#line-preview').hidden",
            "Pas de cible inventée en cas d’absence du libellé")
        try await run(
            """
            ExerciseTest.fill('#lines','Choisissez « Refuser ».')
            await ExerciseTest.until(()=>!$('#apply-lines').disabled)
            ExerciseTest.click('#apply-lines');await window.editScript
            """)
        try await check(
            "guide.steps.length===6 && index===5 && current().asset==='ask' && D.hits(guide.steps[3].target,current().target)",
            "Ajout d’une consigne sans écraser un montage")
        try await run(
            "await Studio.dispatch('undo');select(1);setMode('mask');addZone({x:.72,y:.492,w:.035,h:.055});window.tryExport=Studio.dispatch('export')"
        )
        try await check("!!$('[data-choice=sync]')", "Un masque absent d’une copie est signalé")
        try await run("ExerciseTest.click('[data-choice=sync]');await window.tryExport")
        try await check(
            "guide.steps.filter(s=>s.masks.length).length===3 && D.sharedMasks(guide).size===0",
            "Même protection sur les trois copies uniquement")
        try await run("await Studio.dispatch('undo');await Studio.dispatch('undo')")
        try await check("!dirty&&!guide.steps.some(s=>s.masks.length)", "Retour au projet intact")
        try await run("await loadExample();await ExerciseTest.until(()=>$('#toast').hidden)")
    }

    /// Chaque image de l’exercice provient de la fenêtre en cours, les cibles de ses boutons visibles.
    private func captureStep(
        _ selector: String, _ title: String, _ note: String, other: String = "", correction: String = "",
        drop: String = ""
    ) async throws {
        try await paint()
        let config = WKSnapshotConfiguration()
        let scale = web.window?.backingScaleFactor ?? 1
        config.snapshotWidth = NSNumber(value: web.bounds.width / scale)
        let shot = try await web.takeSnapshot(configuration: config)
        guard let raw = shot.tiffRepresentation, let rep = NSBitmapImageRep(data: raw),
            let png = rep.representation(using: .png, properties: [:])
        else { throw Failure("Prise de vue impossible") }
        let picture = Picture(
            data: "data:image/png;base64," + png.base64EncodedString(), w: rep.pixelsWide, h: rep.pixelsHigh,
            words: [], ocr: false)
        let result = try await js(
            """
            function zone(selector){
              const el=document.querySelector(selector)
              if(!el||el.disabled)throw new Error('Élément manquant '+selector)
              const b=el.getBoundingClientRect(),at=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)
              if(!el.contains(at)||b.width<1||b.height<1)throw new Error('Élément inaccessible '+selector)
              return {x:b.x/innerWidth,y:b.y/innerHeight,w:b.width/innerWidth,h:b.height/innerHeight}
            }
            const src='scene-'+tour.steps.length
            tour.assets[src]=JSON.parse(picture)
            tour.steps.push({id:src,asset:src,title,note,target:zone(selector),...(drop?{drop:zone(drop)}:{}),trap:other?{box:zone(other),text:correction}:null,masks:[]})
            return tour.steps.length
            """,
            [
                "selector": selector, "title": title, "note": note, "other": other, "correction": correction,
                "drop": drop, "picture": try Bridge.json(picture),
            ])
        guard let n = result as? Int else { throw Failure("Prise de vue incomplète") }
        print("Atelier · \(n) · \(title)")
    }

    func tutorial() async throws {
        try await run("window.tour=fresh('Créer votre premier guide','Prise en main de Déclic')")
        try await captureStep(
            "[data-do=new]", "Commencez un nouveau guide.",
            "Choisissez « Nouveau » en haut de la fenêtre. Vous pouvez vous exercer ici sans changer votre projet.",
            other: "#timeline [data-do=import]",
            correction: "« Importer » ajoute des images au guide ouvert. Pour partir de zéro, choisissez « Nouveau »."
        )
        try await run(
            """
            window.buildLesson=Studio.dispatch('new')
            await ExerciseTest.until(()=>$('#g-name'))
            ExerciseTest.fill('#g-name','Premiers gestes dans Luciole')
            $('#g-name').blur()
            """)
        try await captureStep(
            "[data-choice=demo]", "Choisissez la vidéo d’exercice.",
            "Le guide a déjà un nom. Lancez l’exemple Luciole pour essayer sans avoir à préparer de fichier.",
            other: "[data-choice=files]",
            correction: "Ce bouton ouvre vos propres fichiers. Le petit film fourni se trouve juste à droite.")
        try await run(
            """
            ExerciseTest.click('[data-choice=demo]')
            await ExerciseTest.until(()=>$('#moment')?.naturalWidth>=1000,12000)
            """)
        try await check("$('#moment').naturalWidth>=1000", "Aperçu net sur les pauses proposées")
        try await captureStep(
            "#use-selected", "Gardez les trois instants proposés.",
            "Déclic a repéré les pauses de la vidéo. Cliquez sur « Importer » en bas à droite pour lire le texte de ces images.",
            other: "#all",
            correction: "Vous pouvez ajouter des instants à la main. Ici, les trois cases cochées suffisent.")
        try await run(
            "ExerciseTest.click('#use-selected');await window.buildLesson;await ExerciseTest.until(()=>$('#toast').hidden)"
        )
        try await check(
            "guide.steps.length===3&&guide.steps.every(s=>!s.title&&!s.target)",
            "Le guide vierge contient les trois images choisies")
        try await captureStep(
            "#script", "Préparez vos gestes à partir d’un texte.",
            "Choisissez « Depuis un texte » au-dessus des vignettes. Vous pourrez aussi cliquer directement dans chaque image.",
            other: "#chain",
            correction: "« Enchaîner » accélère le placement à la main. Ici, les consignes sont déjà écrites.")
        try await run("window.autoText=Studio.dispatch('script')")
        try await captureStep(
            "#example-lines", "Insérez les quatre consignes.",
            "Utilisez « Exemple Luciole » sous la zone de texte. Avec vos images, collez une ligne par geste et mettez le libellé à viser entre guillemets."
        )
        try await run("ExerciseTest.click('#example-lines');$('#lines').blur()")
        try await check(
            "$$('.matched').length===4&&!$('#apply-lines').disabled&&!$('#retain-steps').checked",
            "Les quatre consignes correspondent aussi au film importé")
        try await captureStep(
            "#apply-lines", "Transformez trois images en quatre étapes.",
            "Déclic réutilise la même image pour deux gestes. Les flèches changent la cible proposée. Validez avec « Remplacer par 4 étapes ».",
            other: "#retain-steps",
            correction: "Cette option garderait aussi les étapes vides. Vous pouvez les remplacer ici.")
        try await run(
            "ExerciseTest.click('#apply-lines');await window.autoText;await ExerciseTest.until(()=>$('#toast').hidden)"
        )
        try await check(
            "guide.steps.length===4 && new Set(guide.steps.map(s=>s.asset)).size===3 && !D.problems(guide).length",
            "Un guide complet obtenu sans placer de zone à la main")
        try await snapshot("montage-texte")
        try await captureStep(
            "[data-index='1'] .thumb", "Déplacez la deuxième vignette sur la troisième.",
            "Gardez le bouton enfoncé, déplacez la vignette et relâchez. Vous pouvez aussi toucher les deux vignettes dans cet ordre.",
            drop: "[data-index='2'] .thumb")
        try await run(
            """
              const a=$('[data-index="1"]'),b=$('[data-index="2"]'),dataTransfer=new DataTransfer()
              for(const [el,type] of [[a,'dragstart'],[b,'dragover'],[b,'drop'],[a,'dragend']]){
                el.dispatchEvent(new DragEvent(type,{bubbles:true,cancelable:true,dataTransfer,clientX:480}))
              }
            """)
        try await check(
            "index===2&&guide.steps[1].title.includes('Refuser')&&guide.steps[2].title.includes('Mémoriser')",
            "Déplacement réel des vignettes via les événements de la liste")
        try await captureStep(
            "[data-do=undo]", "Rétablissez l’ordre de départ.",
            "Choisissez la flèche vers la gauche, au-dessus de l’image. Vous pouvez aussi utiliser le raccourci ⌘Z dans le montage."
        )
        try await run("ExerciseTest.click('[data-do=undo]')")
        try await check("index===0&&guide.steps[1].title.includes('Mémoriser')", "Ordre d’origine retrouvé")
        try await captureStep(
            "#play", "Vérifiez le résultat.",
            "Choisissez « Essayer ». Vous verrez exactement les images et les consignes que recevra la personne qui s’exerce.",
            other: "#export",
            correction: "Vous pourrez exporter après la vérification. « Essayer » se trouve juste à gauche.")
        try await run("await Studio.dispatch('play')")
        try await captureStep(
            ".l-image .l-target", "Faites le premier geste.",
            "Dans cet aperçu, lancez le test de la caméra. Cliquez sur « Tester » à la ligne 02, comme le ferait votre proche.",
            other: "[data-r=show]",
            correction: "« Montrez-moi » affiche le geste en grand. Ici, essayez de cliquer dans le cadre vert.")
        try await run("await ExerciseTest.hit()")
        try await captureStep(
            "[data-r=exit]", "Revenez au montage.",
            "Le bon clic a fait avancer l’exercice. Fermez son aperçu en haut à droite. Votre montage reste intact.")
        try await run("ExerciseTest.click('[data-r=exit]')")
        try await captureStep(
            "#export", "Préparez le fichier à transmettre.",
            "Après avoir masqué les informations privées et relu vos consignes, choisissez « Exporter ».",
            other: "[data-do=save]",
            correction:
                "La disquette enregistre une copie modifiable avec les images originales. Gardez cette copie pour vous."
        )
        try await run("window.share=Studio.dispatch('export')")
        try await captureStep(
            "#make-html", "Choisissez l’exercice interactif.",
            "Le fichier HTML fonctionne seul et hors ligne. Votre proche l’ouvre dans son navigateur. Cette simulation s’arrête avant l’enregistrement.",
            other: "#make-pdf",
            correction: "Le PDF sert à imprimer le guide. Pour s’exercer à l’écran, choisissez le fichier HTML.")
        try await run("closeDialog();await window.share")
        guard
            let json = try await js(
                """
                window.course=await D.publish(D.validate(tour),flatten)
                return JSON.stringify(course)
                """) as? String, let html = try await js("return readerHTML(course)") as? String,
            let resources = Bundle.main.resourceURL
        else {
            throw Failure("Exercice de prise en main incomplet")
        }
        try Data(json.utf8).write(to: out.appendingPathComponent("PremierGuide.json"), options: .atomic)
        try Data(json.utf8).write(to: resources.appendingPathComponent("PremierGuide.json"), options: .atomic)
        try Data(html.utf8).write(to: out.appendingPathComponent("Prise en main.html"), options: .atomic)
        let all = try JSONDecoder().decode(PrintedGuide.self, from: Data(json.utf8))
        let printed = try Brochure.render(
            PrintedGuide(title: all.title, author: all.author, images: all.images, steps: [all.steps[6]]))
        guard let proof = PDFDocument(data: printed), proof.pageCount == 1, let words = proof.string,
            words.contains("DÉPART"), words.contains("ARRIVÉE")
        else {
            throw Failure("Le guide imprimé doit décrire les deux extrémités du geste.")
        }
        try printed.write(to: out.appendingPathComponent("glissement.pdf"), options: .atomic)
        try await check(
            "JSON.parse(await call('tour')).steps.length===13",
            "Treize étapes relues depuis les ressources de l’application")
        try await run(
            """
            const helpPanel=Studio.dispatch('help')
            ExerciseTest.click('[data-choice=tour]')
            await helpPanel
            """)
        try await paint()
        try await check(
            "!!player && $$('.l-progress i').length===13", "L’exercice de prise en main s’ouvre depuis l’aide")
        try await snapshot("aide")
        try await run("for(let i=0;i<6;i++)await ExerciseTest.hit()")
        try await snapshot("geste-guide")
        try await run("for(let i=6;i<13;i++)await ExerciseTest.hit()")
        try await check(
            "$('.l-conclusion h1').textContent==='Guide terminé'",
            "Les treize gestes du tutoriel fonctionnent dans leur ordre réel")
        try await run("ExerciseTest.click('[data-r=exit]');await Studio.dispatch('undo')")
        try await check(
            "guide.steps.length===3&&guide.steps.every(s=>!s.title&&!s.target)",
            "Annulation du montage en une opération après le tutoriel")
        try await run("await loadExample()")
    }
}
