import Cocoa
import WebKit

@MainActor
final class StudioView: WKWebView {
    var receiveURLs: (([URL]) -> Void)?
    var command: ((String) -> Void)?

    private func localFiles(_ sender: NSDraggingInfo) -> [URL] {
        let options: [NSPasteboard.ReadingOptionKey: Any] = [.urlReadingFileURLsOnly: true]
        return sender.draggingPasteboard.readObjects(forClasses: [NSURL.self], options: options) as? [URL] ?? []
    }

    override func draggingEntered(_ sender: NSDraggingInfo) -> NSDragOperation {
        if sender.draggingPasteboard.types?.contains(.fileURL) == true {
            command?("drag")
            return .copy
        }
        return super.draggingEntered(sender)
    }

    override func draggingUpdated(_ sender: NSDraggingInfo) -> NSDragOperation {
        if sender.draggingPasteboard.types?.contains(.fileURL) == true { return .copy }
        return super.draggingUpdated(sender)
    }

    override func draggingExited(_ sender: NSDraggingInfo?) {
        command?("leave")
        super.draggingExited(sender)
    }

    override func prepareForDragOperation(_ sender: NSDraggingInfo) -> Bool {
        if sender.draggingPasteboard.types?.contains(.fileURL) == true { return true }
        return super.prepareForDragOperation(sender)
    }

    override func performDragOperation(_ sender: NSDraggingInfo) -> Bool {
        command?("leave")
        let urls = localFiles(sender)
        if urls.isEmpty { return super.performDragOperation(sender) }
        receiveURLs?(urls)
        return true
    }

    override func willOpenMenu(_ menu: NSMenu, with event: NSEvent) {
        let nativeActions: Set<String> = [
            "cut:", "copy:", "paste:", "selectAll:", "delete:", "_lookUpInDictionaryFromMenu:",
        ]
        for item in menu.items where !nativeActions.contains(item.action.map(NSStringFromSelector) ?? "") {
            menu.removeItem(item)
        }
    }

    func send(_ action: String, data: Any = NSNull()) {
        callAsyncJavaScript(
            "return await window.Studio?.dispatch(action, value)",
            arguments: ["action": action, "value": data], in: nil, in: .page
        ) { _ in }
    }
}

@MainActor
final class FileTable {
    private var files = [String: URL]()

    func add(_ urls: [URL]) throws -> [[String: String]] {
        guard urls.count <= 80 else { throw Failure("Choisissez au plus 80 fichiers à la fois.") }
        guard
            urls.allSatisfy({ url in
                url.isFileURL && (Media.allowedExtensions + ["declic"]).contains(url.pathExtension.lowercased())
            })
        else { throw Failure("Formats acceptés : image, vidéo MP4, MOV ou M4V, et projet Déclic.") }
        return urls.map { url in
            let key = UUID().uuidString
            files[key] = url
            let ext = url.pathExtension.lowercased()
            let kind = ext == "declic" ? "project" : (Media.movieExtensions.contains(ext) ? "movie" : "photo")
            return ["id": key, "name": url.lastPathComponent, "kind": kind]
        }
    }

    func get(_ token: String?) throws -> URL {
        guard let token, let url = files[token] else { throw Failure("Ouvrez de nouveau le fichier depuis le Mac.") }
        return url
    }
}
