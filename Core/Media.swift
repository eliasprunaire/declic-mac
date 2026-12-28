import AVFoundation
import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers
import Vision

struct Failure: LocalizedError, Sendable {
    let message: String
    init(_ message: String) { self.message = message }
    var errorDescription: String? { message }
}

struct Area: Codable, Sendable {
    let x, y, w, h: Double
}

struct Label: Codable, Sendable {
    let text: String
    let box: Area
    let flag: String?
}

struct Picture: Codable, Sendable {
    let data: String
    let w, h: Int
    let words: [Label]
    let ocr: Bool
    var time: Double?
}

struct Preview: Codable, Sendable {
    let time: Double
    let thumb: String
    let primary: Bool
}

struct Timeline: Codable, Sendable {
    let duration: Double
    let frames: [Preview]
    let samples: Int
}

enum Media {
    static let maxEdge = 2560
    static let movieExtensions = ["mp4", "mov", "m4v"]
    static let pictureExtensions = ["png", "jpg", "jpeg", "heic", "heif", "webp", "tiff", "tif", "bmp"]
    static let allowedExtensions = movieExtensions + pictureExtensions

    static func decode(_ url: String) throws -> CGImage {
        guard url.utf8.count < 44_000_000,
            url.hasPrefix("data:image/png;base64,") || url.hasPrefix("data:image/jpeg;base64,"),
            let comma = url.firstIndex(of: ","),
            let bytes = Data(base64Encoded: String(url[url.index(after: comma)...])),
            let source = CGImageSourceCreateWithData(bytes as CFData, nil),
            let kind = CGImageSourceGetType(source) as String?,
            [UTType.jpeg.identifier, UTType.png.identifier].contains(kind),
            let props = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any],
            let w = props[kCGImagePropertyPixelWidth] as? Int, (1...maxEdge).contains(w),
            let h = props[kCGImagePropertyPixelHeight] as? Int, (1...maxEdge).contains(h),
            let image = CGImageSourceCreateImageAtIndex(source, 0, nil)
        else { throw Failure("L’image est illisible ou trop grande.") }
        return image
    }

    static func encode(_ image: CGImage, jpeg: Double? = nil) throws -> String {
        let bytes = NSMutableData()
        let type = jpeg == nil ? UTType.png : UTType.jpeg
        guard let dest = CGImageDestinationCreateWithData(bytes, type.identifier as CFString, 1, nil)
        else { throw Failure("Impossible de préparer l’image.") }
        let options: [CFString: Any] = jpeg.map { [kCGImageDestinationLossyCompressionQuality: $0] } ?? [:]
        CGImageDestinationAddImage(dest, image, options as CFDictionary)
        guard CGImageDestinationFinalize(dest) else { throw Failure("Impossible d’enregistrer l’image.") }
        return (jpeg == nil ? "data:image/png;base64," : "data:image/jpeg;base64,")
            + (bytes as Data).base64EncodedString()
    }

    private static let patterns: [(NSRegularExpression, String)] = [
        (#"[^\s@]+@[^\s@]+\.[\p{L}]{2,}"#, "Adresse électronique"),
        (#"(?:\+33\s?[1-9]|0[1-9])(?:[ .\x{00a0}-]?\d{2}){4}\b"#, "Téléphone"),
        (#"\b(?!127\.0\.0\.1\b)\d{1,3}(?:\.\d{1,3}){3}\b"#, "Adresse IP"),
        (#"(?:/Users/|/home/|[A-Z]:\\Users\\)\S+"#, "Dossier personnel"),
        (#"\b(?:mot de passe|password|token|secret|clé API|api[ _-]?key)\s*[:=]\s*\S+"#, "Identifiant"),
        (#"\b[A-Za-z0-9_\-+/]{32,}={0,2}\b"#, "Identifiant long"),
    ].map { (try! NSRegularExpression(pattern: $0.0, options: [.caseInsensitive]), $0.1) }

    static func sensitive(_ text: String) -> String? {
        let range = NSRange(text.startIndex..., in: text)
        return patterns.first { $0.0.firstMatch(in: text, range: range) != nil }?.1
    }

    private static func labels(_ image: CGImage) throws -> [Label] {
        let request = VNRecognizeTextRequest()
        request.recognitionLevel = .accurate
        request.recognitionLanguages = ["fr-FR", "en-US"]
        request.usesLanguageCorrection = false
        request.minimumTextHeight = 0.006
        let handler = VNImageRequestHandler(cgImage: image, options: [:])
        try handler.perform([request])
        return (request.results ?? []).prefix(800).compactMap { observation in
            guard let item = observation.topCandidates(1).first, item.confidence > 0.2 else { return nil }
            let r = observation.boundingBox.intersection(CGRect(x: 0, y: 0, width: 1, height: 1))
            guard !r.isNull, r.width > 0, r.height > 0 else { return nil }
            let text = item.string.trimmingCharacters(in: .whitespacesAndNewlines)
            guard !text.isEmpty else { return nil }
            let flag = sensitive(text)
            return Label(
                text: flag == nil ? String(text.prefix(256)) : "",
                box: Area(
                    x: r.minX, y: 1 - r.maxY,
                    w: r.width, h: r.height), flag: flag)
        }
    }

    // Le nouveau tampon aplati ne reprend ni les métadonnées ni les pixels transparents de la source
    static func picture(_ image: CGImage, time: Double? = nil, full: Bool = true) throws -> Picture {
        guard
            let context = CGContext(
                data: nil, width: image.width, height: image.height, bitsPerComponent: 8,
                bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!,
                bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)
        else { throw Failure("Mémoire insuffisante pour lire cette image.") }
        let rect = CGRect(x: 0, y: 0, width: image.width, height: image.height)
        context.setFillColor(gray: 1, alpha: 1)
        context.fill(rect)
        context.draw(image, in: rect)
        guard let flat = context.makeImage() else { throw Failure("Impossible de lire les pixels.") }
        let words = full ? try? labels(flat) : nil
        var encoded = try encode(flat, jpeg: full ? nil : 0.82)
        if encoded.utf8.count > 3_900_000 { encoded = try encode(flat, jpeg: 0.92) }
        return Picture(
            data: encoded, w: flat.width, h: flat.height, words: words ?? [], ocr: words != nil, time: time)
    }

    static func photo(_ url: URL, full: Bool = true) throws -> Picture {
        guard url.isFileURL, let source = CGImageSourceCreateWithURL(url as CFURL, nil)
        else { throw Failure("Cette image ne peut pas être ouverte.") }
        return try photo(source, full: full)
    }

    static func photo(_ source: CGImageSource, full: Bool = true) throws -> Picture {
        let options: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceThumbnailMaxPixelSize: full ? maxEdge : 540,
        ]
        guard let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary)
        else { throw Failure("Impossible de décoder cette image.") }
        return try picture(image, full: full)
    }

    private static func generator(_ asset: AVAsset, edge: Int, tolerance: Double = 0) -> AVAssetImageGenerator {
        let generator = AVAssetImageGenerator(asset: asset)
        generator.appliesPreferredTrackTransform = true
        generator.maximumSize = CGSize(width: edge, height: edge)
        let slack = CMTime(seconds: tolerance, preferredTimescale: 600)
        generator.requestedTimeToleranceBefore = slack
        generator.requestedTimeToleranceAfter = slack
        return generator
    }

    private static func asset(_ url: URL) throws -> AVURLAsset {
        guard url.isFileURL && movieExtensions.contains(url.pathExtension.lowercased())
        else { throw Failure("Choisissez une vidéo locale au format MP4, MOV ou M4V.") }
        return AVURLAsset(
            url: url,
            options: [
                AVURLAssetAllowsCellularAccessKey: false,
                AVURLAssetReferenceRestrictionsKey: AVAssetReferenceRestrictions.forbidAll.rawValue,
            ])
    }

    static func video(_ url: URL, at seconds: Double, full: Bool) async throws -> Picture {
        let movie = try asset(url)
        let duration = try await movie.load(.duration).seconds
        guard seconds.isFinite, duration.isFinite, duration > 0 else { throw Failure("Durée vidéo inconnue.") }
        let time = max(0, min(seconds, duration - 0.012))
        let generator = generator(movie, edge: full ? maxEdge : 1220)
        let value = try await generator.image(at: CMTime(seconds: time, preferredTimescale: 60_000))
        try Task.checkCancellation()
        return try autoreleasepool { try picture(value.image, time: value.actualTime.seconds, full: full) }
    }

    private static func thumbnailLuma(_ image: CGImage) throws -> [UInt8] {
        let width = 240
        let height = 135
        var data = [UInt8](repeating: 0, count: width * height)
        try data.withUnsafeMutableBytes { pointer in
            guard
                let context = CGContext(
                    data: pointer.baseAddress, width: width, height: height, bitsPerComponent: 8,
                    bytesPerRow: width, space: CGColorSpaceCreateDeviceGray(),
                    bitmapInfo: CGImageAlphaInfo.none.rawValue)
            else { throw Failure("Impossible d’analyser la vidéo.") }
            context.interpolationQuality = .low
            context.draw(image, in: CGRect(x: 0, y: 0, width: width, height: height))
        }
        return data
    }

    static func scan(_ url: URL, progress: @Sendable (Double) -> Void = { _ in }) async throws -> Timeline {
        let movie = try asset(url)
        let duration = try await movie.load(.duration).seconds
        guard duration.isFinite, duration > 0, !(try await movie.loadTracks(withMediaType: .video)).isEmpty
        else { throw Failure("Cette vidéo ne contient pas d’image lisible.") }
        let count = max(1, Int(ceil(min(720, duration * 4))))
        let interval = duration / Double(count)
        let times = (0..<count).map { CMTime(seconds: Double($0) * interval, preferredTimescale: 60_000) }
        let generator = generator(movie, edge: 400, tolerance: min(0.10, interval * 0.35))
        var samples = [VideoSample]()
        var failures = 0
        for await frame in generator.images(for: times) {
            if Task.isCancelled {
                generator.cancelAllCGImageGeneration()
                throw CancellationError()
            }
            switch frame {
            case .success(_, let image, let actual):
                let luma = try autoreleasepool { try thumbnailLuma(image) }
                samples.append(VideoSample(time: actual.seconds, luma: luma))
            case .failure: failures += 1
            }
            if (samples.count + failures) % 8 == 0 {
                progress(0.8 * Double(samples.count + failures) / Double(count))
            }
        }
        guard !samples.isEmpty, failures <= count / 10 else {
            throw Failure("Trop d’images sont illisibles. Essayez un fichier MP4 ou MOV au format H.264.")
        }
        samples.sort { $0.time < $1.time }
        let cuts = Scenes.extract(samples)
        let preview = self.generator(movie, edge: 540)
        var frames: [Preview] = []
        for (index, cut) in cuts.enumerated() {
            try Task.checkCancellation()
            let frame = try await preview.image(at: CMTime(seconds: cut.time, preferredTimescale: 60_000))
            frames.append(
                Preview(
                    time: frame.actualTime.seconds, thumb: try encode(frame.image, jpeg: 0.84), primary: cut.primary))
            progress(0.8 + 0.2 * Double(index + 1) / Double(cuts.count))
        }
        return Timeline(duration: duration, frames: frames, samples: samples.count)
    }
}
