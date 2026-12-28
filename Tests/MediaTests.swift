import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

@main
struct MediaTests {
    static func main() async throws {
        let src = URL(fileURLWithPath: ".build/Luciole.mp4")
        let scan = try await Media.scan(src)
        let times = scan.frames.map(\.time)
        print("Découpage Luciole ·", times.map { String(format: "%.2f", $0) }.joined(separator: " / "))
        guard (19...20).contains(scan.duration), times.contains(where: { $0 < 6.9 }),
            times.contains(where: { (7.5..<12.5).contains($0) }),
            times.contains(where: { (13.5..<18.5).contains($0) }),
            (3...6).contains(times.count),
            scan.frames.allSatisfy({ $0.thumb.hasPrefix("data:image/jpeg;base64,") })
        else {
            throw Failure("La séquence réelle doit conserver les trois états lisibles")
        }
        let chosen = scan.frames.filter(\.primary).map(\.time)
        print("Sélection ·", chosen.map { String(format: "%.2f", $0) }.joined(separator: " / "))
        guard chosen.count == 3, chosen[0] < 6.9, (7.5..<12.5).contains(chosen[1]), chosen[2] >= 13 else {
            throw Failure("Luciole doit proposer les trois états durables et laisser les autres instants accessibles")
        }
        let picture = try await Media.video(src, at: 9, full: true)
        let labels = picture.words.map { $0.text.lowercased() }
        guard picture.w == 1920, picture.h == 1080, labels.contains(where: { $0.contains("caméra") }),
            let allow = picture.words.first(where: { $0.text.lowercased() == "autoriser" }),
            (0.55...0.61).contains(allow.box.x), (0.64...0.74).contains(allow.box.y),
            picture.data.hasPrefix("data:image/"), picture.ocr
        else {
            throw Failure("Le bouton de la capture doit être localisé sans inversion de l’axe vertical")
        }
        guard try Media.decode(picture.data).width == 1920 else { throw Failure("Décodage de l’image") }
        try formats(try Media.decode(picture.data))
        guard Media.sensitive("bonjour@example.org") != nil, Media.sensitive("06 99 00 01 02") != nil,
            Media.sensitive("192.0.2.1") != nil,
            Media.sensitive("127.0.0.1:8080") == nil, Media.sensitive("127.0.0.10") != nil,
            Media.sensitive("Café du 17 juillet") == nil
        else {
            throw Failure("Détection prudente des mentions privées")
        }
        do {
            _ = try Media.decode("data:image/png;base64,AAAA")
            throw Failure("Un faux fichier ne doit pas être accepté")
        } catch let error as Failure where error.message.contains("image") {}
        print(
            "OK · film fictif, \(labels.count) zones de texte, dimensions, axe vertical, données privées et fichier illisible"
        )
    }

    static func formats(_ original: CGImage) throws {
        let label = "MARQUEUR_LOCAL_HORS_IMAGE"
        for type in [UTType.png, UTType.jpeg, UTType.tiff, UTType.heic, UTType.bmp] {
            let data = NSMutableData()
            guard let dest = CGImageDestinationCreateWithData(data, type.identifier as CFString, 1, nil) else {
                throw Failure("Format non pris en charge par le banc de test.")
            }
            let properties: [CFString: Any] = [
                kCGImagePropertyTIFFDictionary: [kCGImagePropertyTIFFArtist: label],
                kCGImagePropertyExifDictionary: [kCGImagePropertyExifUserComment: label],
                kCGImagePropertyOrientation: 6,
            ]
            CGImageDestinationAddImage(dest, original, properties as CFDictionary)
            guard CGImageDestinationFinalize(dest), let source = CGImageSourceCreateWithData(data, nil) else {
                throw Failure("Création de l’image de test impossible.")
            }
            let image = try Media.photo(source, full: false)
            guard max(image.w, image.h) == 540, let comma = image.data.firstIndex(of: ","),
                let bytes = Data(base64Encoded: String(image.data[image.data.index(after: comma)...])),
                bytes.range(of: Data(label.utf8)) == nil
            else {
                throw Failure("Métadonnée conservée ou dimensions incorrectes")
            }
            if type == .jpeg {
                guard (data as Data).range(of: Data(label.utf8)) != nil, image.h > image.w else {
                    throw Failure("Le témoin doit contenir le marqueur et la rotation doit être appliquée.")
                }
            }
        }
        print("OK · PNG, JPEG, TIFF, HEIC et BMP, rotation JPEG et suppression du marqueur de métadonnées")
    }
}
