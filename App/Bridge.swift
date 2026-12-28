import Cocoa
import UniformTypeIdentifiers
import WebKit

@MainActor
final class Bridge: NSObject, WKScriptMessageHandlerWithReply {
    let files = FileTable()
    weak var view: StudioView?
    weak var window: NSWindow?
    private(set) var hasSteps = false
    private var active: Task<Any?, Error>?
    private var projectURL: URL?
    private var generation = 0
    var chooseDestination: (String, NSWindow) async -> URL? = { proposedName, window in
        let format = (proposedName as NSString).pathExtension
        let panel = NSSavePanel()
        panel.nameFieldStringValue = proposedName
        panel.allowedContentTypes = [UTType(filenameExtension: format) ?? .data]
        panel.canCreateDirectories = true
        panel.isExtensionHidden = false
        panel.prompt = format == "declic" ? "Enregistrer" : "Exporter"
        panel.title = format == "declic" ? "Projet modifiable" : "Guide à transmettre"
        guard await panel.beginSheetModal(for: window) == .OK else { return nil }
        return panel.url
    }

    func offer(_ urls: [URL]) {
        do { view?.send("files", data: try files.add(urls)) } catch {
            view?.send("error", data: error.localizedDescription)
        }
    }

    private func pick(_ project: Bool) async throws -> Any? {
        guard let window else { return nil }
        let picker = NSOpenPanel()
        picker.canChooseDirectories = false
        picker.allowsMultipleSelection = !project
        picker.prompt = project ? "Ouvrir" : "Importer"
        picker.title = project ? "Ouvrir un guide" : "Choisir des images ou des vidéos"
        let list = project ? ["declic"] : Media.allowedExtensions
        picker.allowedContentTypes = list.compactMap { UTType(filenameExtension: $0) }
        guard await picker.beginSheetModal(for: window) == .OK else { return nil }
        let urls = picker.urls.sorted {
            $0.lastPathComponent.localizedStandardCompare($1.lastPathComponent) == .orderedAscending
        }
        return try files.add(urls)
    }

    private static let maxProjectBytes = 120 * 1024 * 1024

    private func save(_ body: [String: Any]) async throws -> Any? {
        guard let window, let format = body["format"] as? String, ["html", "pdf", "declic"].contains(format),
            let payload = body["content"] as? String, let title = body["name"] as? String
        else { throw Failure("Format inconnu.") }
        guard payload.utf8.count <= Self.maxProjectBytes else {
            throw Failure("Le fichier dépasse 120 Mo. Répartissez les images dans plusieurs guides.")
        }
        let file: URL
        if format == "declic", body["as"] as? Bool != true, let projectURL {
            file = projectURL
        } else {
            let safe = title.components(separatedBy: CharacterSet(charactersIn: "/:\n\r\0")).joined(separator: " ")
                .trimmingCharacters(in: CharacterSet(charactersIn: " .\t"))
            let proposedName = (safe.isEmpty ? "Mon guide" : String(safe.prefix(90))) + "." + format
            guard let url = await chooseDestination(proposedName, window) else { return nil }
            file = url
        }
        let bytes = try await Task.detached(priority: .userInitiated) {
            let bytes = Data(payload.utf8)
            if format != "pdf" { return bytes }
            let model = try JSONDecoder().decode(PrintedGuide.self, from: bytes)
            return try Brochure.render(model)
        }.value
        try bytes.write(to: file, options: .atomic)
        if format == "declic" { projectURL = file }
        return ["name": file.lastPathComponent, "bytes": bytes.count]
    }

    private func clipboard() async throws -> Any? {
        let board = NSPasteboard.general
        if let urls = board.readObjects(forClasses: [NSURL.self], options: [.urlReadingFileURLsOnly: true]) as? [URL],
            !urls.isEmpty
        {
            return try files.add(urls)
        }
        guard let data = board.data(forType: .png) ?? board.data(forType: .tiff) else { return nil }
        let value = try await Task.detached(priority: .userInitiated) {
            guard let source = CGImageSourceCreateWithData(data as CFData, nil) else {
                throw Failure("Le presse-papiers ne contient pas d’image lisible.")
            }
            return try Self.json(Media.photo(source))
        }.value
        return ["clipboard": value]
    }

    nonisolated static func json<T: Encodable>(_ value: T) throws -> String {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.withoutEscapingSlashes]
        return String(decoding: try encoder.encode(value), as: UTF8.self)
    }

    private func process(_ body: [String: Any], op: String) async throws -> Any? {
        let id = body["id"] as? String
        switch op {
        case "tour":
            guard let file = Bundle.main.resourceURL?.appendingPathComponent("PremierGuide.json"),
                FileManager.default.fileExists(atPath: file.path)
            else {
                throw Failure("L’exercice de prise en main est introuvable.")
            }
            return try String(contentsOf: file, encoding: .utf8)
        case "example":
            guard let file = Bundle.main.url(forResource: "Luciole", withExtension: "declic") else {
                throw Failure("L’exercice intégré est introuvable.")
            }
            return try String(contentsOf: file, encoding: .utf8)
        case "exerciseMovie":
            guard let url = Bundle.main.url(forResource: "Luciole", withExtension: "mp4") else {
                throw Failure("Vidéo introuvable.")
            }
            return try files.add([url])
        case "pick": return try await pick(body["project"] as? Bool == true)
        case "paste": return try await clipboard()
        case "read":
            let url = try files.get(id)
            guard url.pathExtension.lowercased() == "declic",
                let count = try url.resourceValues(forKeys: [.fileSizeKey]).fileSize,
                count <= Self.maxProjectBytes
            else { throw Failure("Le projet doit être un fichier Déclic de 120 Mo au maximum.") }
            return try String(contentsOf: url, encoding: .utf8)
        case "document":
            if let id {
                let url = try files.get(id)
                guard url.pathExtension.lowercased() == "declic" else { throw Failure("Projet non reconnu.") }
                projectURL = url
            } else {
                projectURL = nil
            }
            return nil
        case "state":
            hasSteps = body["hasSteps"] as? Bool == true
            window?.isDocumentEdited = (body["dirty"] as? Bool) == true
            window?.title = (body["title"] as? String).map { $0.isEmpty ? "Déclic" : $0 + " · Déclic" } ?? "Déclic"
            return nil
        case "savedClose":
            if window?.isDocumentEdited == false { window?.performClose(nil) }
            return nil
        case "save": return try await save(body)
        case "cancel":
            active?.cancel()
            return nil
        case "scan", "frame", "preview":
            let source = try files.get(id)
            let stamp = body["time"] as? Double ?? 0
            let full = op == "frame"
            generation += 1
            let nonce = generation
            let task = Task.detached(priority: .userInitiated) { [weak self] () throws -> Any? in
                if op == "scan" {
                    let result = try await Media.scan(source) { [weak self] value in
                        Task { @MainActor in
                            if self?.generation == nonce { self?.view?.send("progress", data: value) }
                        }
                    }
                    return try Self.json(result)
                }
                let result: Picture
                if Media.movieExtensions.contains(source.pathExtension.lowercased()) {
                    result = try await Media.video(source, at: stamp, full: full)
                } else {
                    result = try Media.photo(source, full: full)
                }
                try Task.checkCancellation()
                return try Self.json(result)
            }
            if op == "preview" { active?.cancel() }
            active = task
            defer { if generation == nonce { active = nil } }
            return try await withTaskCancellationHandler(
                operation: { try await task.value }, onCancel: { task.cancel() })
        default: throw Failure("Commande indisponible.")
        }
    }

    func userContentController(
        _ userContentController: WKUserContentController,
        didReceive message: WKScriptMessage, replyHandler: @escaping (Any?, String?) -> Void
    ) {
        guard message.frameInfo.isMainFrame,
            let body = message.body as? [String: Any], let op = body["op"] as? String
        else {
            replyHandler(nil, "Requête non valide.")
            return
        }
        Task { @MainActor in
            do { replyHandler(try await process(body, op: op) ?? NSNull(), nil) } catch is CancellationError {
                replyHandler(nil, "Annulé")
            } catch let failure as Failure { replyHandler(nil, failure.message) } catch {
                replyHandler(nil, "L’opération a échoué. Vérifiez le format du fichier et son emplacement.")
            }
        }
    }
}
