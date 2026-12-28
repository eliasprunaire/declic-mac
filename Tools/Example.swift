import Foundation

@main
struct Example {
    static func main() async throws {
        let source = URL(fileURLWithPath: ".build/Luciole.mp4")
        let folder = URL(fileURLWithPath: ".build", isDirectory: true)
        let shots = [("start", 3.47), ("ask", 9.0), ("end", 16.8)]
        var images = [String: Picture]()
        for (id, seconds) in shots {
            let frame = try await Media.video(source, at: seconds, full: true)
            guard frame.ocr, frame.w == 1920, frame.h == 1080 else {
                throw Failure("La capture de démonstration n’a pas été reconnue.")
            }
            images[id] = frame
        }
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.sortedKeys, .withoutEscapingSlashes]
        try encoder.encode(images).write(to: folder.appendingPathComponent("photos.json"), options: .atomic)
    }
}
