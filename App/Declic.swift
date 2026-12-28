import Cocoa
import WebKit

@MainActor
final class Application: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate {
    let bridge = Bridge()
    var window: NSWindow!
    var web: StudioView!
    var ready = false
    var pending: [URL] = []
    private var closing = false

    func applicationDidFinishLaunching(_ notification: Notification) {
        buildMenu()
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.preferences.javaScriptCanOpenWindowsAutomatically = false
        config.userContentController.addScriptMessageHandler(bridge, contentWorld: .page, name: "declic")
        var size = NSScreen.main?.visibleFrame.size ?? CGSize(width: 1440, height: 900)
        size.width = min(1490, max(960, size.width - 80))
        size.height = min(970, max(650, size.height - 70))
        #if CONTROLES
            typealias StudioWindow = TestWindow
            size = CGSize(width: 1440, height: 900)
        #else
            typealias StudioWindow = NSWindow
        #endif
        let configFrame = NSRect(origin: .zero, size: size)
        window = StudioWindow(
            contentRect: configFrame,
            styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
            backing: .buffered, defer: false)
        window.delegate = self
        window.titleVisibility = .hidden
        window.titlebarAppearsTransparent = true
        window.title = "Déclic"
        window.appearance = NSAppearance(named: .darkAqua)
        window.isReleasedWhenClosed = false
        window.minSize = NSSize(width: 930, height: 625)
        window.backgroundColor = NSColor(srgbRed: 0.087, green: 0.094, blue: 0.090, alpha: 1)
        window.center()
        web = StudioView(frame: configFrame, configuration: config)
        web.navigationDelegate = self
        web.underPageBackgroundColor = window.backgroundColor
        web.allowsBackForwardNavigationGestures = false
        web.allowsMagnification = false
        web.registerForDraggedTypes([.fileURL])
        bridge.window = window
        bridge.view = web
        web.command = { [weak self] value in self?.web.send(value) }
        web.receiveURLs = { [weak self] urls in self?.bridge.offer(urls) }
        window.contentView = web
        #if CONTROLES
            window.orderBack(nil)
        #else
            window.makeKeyAndOrderFront(nil)
            NSApp.activate()
        #endif
        do {
            guard let url = Bundle.main.url(forResource: "Atelier", withExtension: "html") else {
                throw Failure("Interface introuvable.")
            }
            web.loadHTMLString(try String(contentsOf: url, encoding: .utf8), baseURL: nil)
        } catch {
            #if CONTROLES
                print("Interface illisible")
                exit(1)
            #else
                NSAlert(error: error).runModal()
                NSApp.terminate(nil)
            #endif
        }
    }

    func webView(
        _ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        let local = navigationAction.request.url?.absoluteString == "about:blank"
        decisionHandler(local && !ready ? .allow : .cancel)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        guard !ready else { return }
        ready = true
        if !pending.isEmpty {
            let urls = pending
            pending = []
            bridge.offer(urls)
        }
        #if CONTROLES
            Task { await runControls(self) }
        #endif
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        #if CONTROLES
            print("Le processus d’affichage s’est arrêté.")
            exit(1)
        #else
            let alert = NSAlert()
            alert.messageText = "L’interface s’est arrêtée."
            alert.informativeText =
                "Relancez Déclic et ouvrez le dernier projet enregistré. Les changements non enregistrés ne sont plus disponibles."
            alert.runModal()
            window.isDocumentEdited = false
            window.close()
        #endif
    }

    func application(_ sender: NSApplication, openFiles filenames: [String]) {
        let urls = filenames.map { URL(fileURLWithPath: $0) }
        if ready { bridge.offer(urls) } else { pending.append(contentsOf: urls) }
        sender.reply(toOpenOrPrint: .success)
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        if window == nil || closing || !window.isDocumentEdited { return .terminateNow }
        return windowShouldClose(window) ? .terminateNow : .terminateCancel
    }

    func windowShouldClose(_ sender: NSWindow) -> Bool {
        guard sender.isDocumentEdited else { return true }
        let alert = NSAlert()
        if !bridge.hasSteps {
            alert.messageText = "Fermer le guide vide ?"
            alert.informativeText =
                "Le guide doit contenir au moins une étape pour être enregistré. Revenez au montage pour ajouter une image ou annuler une modification."
            alert.addButton(withTitle: "Revenir au montage").keyEquivalent = "\u{1b}"
            alert.addButton(withTitle: "Fermer sans enregistrer")
            closing = alert.runModal() == .alertSecondButtonReturn
            return closing
        }
        alert.messageText = "Enregistrer les modifications du guide ?"
        alert.informativeText = "Le projet modifiable conserve les images originales, y compris les zones masquées."
        alert.addButton(withTitle: "Enregistrer")
        alert.addButton(withTitle: "Annuler").keyEquivalent = "\u{1b}"
        alert.addButton(withTitle: "Fermer sans enregistrer")
        switch alert.runModal() {
        case .alertFirstButtonReturn: web.send("saveClose")
        case .alertThirdButtonReturn:
            closing = true
            return true
        default: break
        }
        return false
    }

    @objc private func performCommand(_ sender: NSMenuItem) {
        guard let command = sender.representedObject as? String else { return }
        web?.send(command)
    }

    @objc private func pasteFromMenu(_ sender: NSMenuItem) {
        web.callAsyncJavaScript(
            "return !!document.activeElement?.matches('input,textarea,[contenteditable=true]')",
            arguments: [:], in: nil, in: .page
        ) { [weak self] result in
            if (try? result.get()) as? Bool == true {
                NSApp.sendAction(NSSelectorFromString("paste:"), to: nil, from: sender)
            } else {
                self?.web.send("paste")
            }
        }
    }

    private func buildMenu() {
        let main = NSMenu()
        NSApp.mainMenu = main
        func menu(_ title: String) -> NSMenu {
            let sub = NSMenu(title: title)
            main.addItem(withTitle: title, action: nil, keyEquivalent: "").submenu = sub
            return sub
        }
        func item(
            _ sub: NSMenu, _ text: String, _ key: String, _ command: String,
            _ modifiers: NSEvent.ModifierFlags = .command
        ) {
            let entry = sub.addItem(withTitle: text, action: #selector(performCommand(_:)), keyEquivalent: key)
            entry.target = self
            entry.keyEquivalentModifierMask = modifiers
            entry.representedObject = command
        }
        let app = menu("Déclic")
        item(app, "À propos de Déclic", "", "about")
        app.addItem(.separator())
        app.addItem(withTitle: "Masquer Déclic", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        app.addItem(
            withTitle: "Masquer les autres", action: #selector(NSApplication.hideOtherApplications(_:)),
            keyEquivalent: "h"
        ).keyEquivalentModifierMask = [.option, .command]
        app.addItem(
            withTitle: "Tout afficher", action: #selector(NSApplication.unhideAllApplications(_:)), keyEquivalent: "")
        app.addItem(.separator())
        app.addItem(withTitle: "Quitter Déclic", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let file = menu("Fichier")
        item(file, "Nouveau guide…", "n", "new")
        item(file, "Ouvrir un projet…", "o", "open")
        item(file, "Importer des images ou des vidéos…", "i", "import")
        file.addItem(.separator())
        item(file, "Enregistrer le projet", "s", "save")
        item(file, "Enregistrer le projet sous…", "s", "saveAs", [.command, .shift])
        item(file, "Exporter le guide…", "e", "export")
        file.addItem(.separator())
        file.addItem(withTitle: "Fermer", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        let edit = menu("Édition")
        item(edit, "Annuler", "z", "undo")
        item(edit, "Rétablir", "z", "redo", [.command, .shift])
        edit.addItem(.separator())
        edit.addItem(withTitle: "Couper", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        edit.addItem(withTitle: "Copier", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        edit.addItem(withTitle: "Coller", action: #selector(pasteFromMenu(_:)), keyEquivalent: "v").target = self
        edit.addItem(withTitle: "Tout sélectionner", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        edit.addItem(.separator())
        item(edit, "Rechercher dans les images…", "f", "search")
        item(edit, "Créer à partir d’un texte…", "t", "script", [.command, .shift])
        item(edit, "Dupliquer l’étape", "d", "duplicate")
        let view = menu("Présentation")
        item(view, "Essayer le guide", "\r", "play")
        item(view, "Rapprocher", "+", "zoomIn")
        item(view, "Éloigner", "-", "zoomOut")
        item(view, "Ajuster à la fenêtre", "0", "fit")
        let win = menu("Fenêtre")
        win.addItem(withTitle: "Réduire", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        win.addItem(withTitle: "Agrandir", action: #selector(NSWindow.performZoom(_:)), keyEquivalent: "")
        NSApp.windowsMenu = win
        let help = menu("Aide")
        item(help, "Créer mon premier guide", "", "tour")
        item(help, "Prise en main et raccourcis", "?", "help")
        item(help, "Reprendre l’exercice Luciole", "", "example")
        NSApp.helpMenu = help
    }
}

@main
struct DeclicMac {
    @MainActor static func main() {
        let app = NSApplication.shared
        #if CONTROLES
            app.setActivationPolicy(.accessory)
        #else
            app.setActivationPolicy(.regular)
        #endif
        let delegate = Application()
        app.delegate = delegate
        withExtendedLifetime(delegate) { app.run() }
    }
}
