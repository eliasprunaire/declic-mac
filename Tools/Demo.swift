import AVFoundation
// Le film d’exercice est entièrement dessiné. Il ne lit ni écran, ni caméra, ni fichier utilisateur.
import AppKit
import CoreText

private struct Drawing {
    let cg: CGContext
    let ink = 0x112F39
    let teal = 0x075952
    let cream = 0xFBFAF4
    let gold = 0xFFCE69
    let gray = 0x536663

    func color(_ rgb: Int, _ alpha: CGFloat = 1) -> NSColor {
        NSColor(
            srgbRed: CGFloat(rgb >> 16) / 255, green: CGFloat(rgb >> 8 & 255) / 255,
            blue: CGFloat(rgb & 255) / 255, alpha: alpha)
    }

    func box(_ x: CGFloat, _ y: CGFloat, _ w: CGFloat, _ h: CGFloat, _ r: CGFloat, _ rgb: Int, _ a: CGFloat = 1) {
        cg.setFillColor(color(rgb, a).cgColor)
        cg.addPath(
            CGPath(
                roundedRect: CGRect(x: x, y: y, width: w, height: h), cornerWidth: r, cornerHeight: r, transform: nil)
        )
        cg.fillPath()
    }

    func dot(_ x: CGFloat, _ y: CGFloat, _ r: CGFloat, _ rgb: Int, _ a: CGFloat = 1) {
        cg.setFillColor(color(rgb, a).cgColor)
        cg.fillEllipse(in: CGRect(x: x - r, y: y - r, width: r * 2, height: r * 2))
    }

    func shape(_ points: [(CGFloat, CGFloat)], _ rgb: Int, line: CGFloat = 0) {
        let path = CGMutablePath()
        path.addLines(between: points.map { CGPoint(x: $0.0, y: $0.1) })
        cg.addPath(path)
        if line == 0 {
            cg.setFillColor(color(rgb).cgColor)
            cg.fillPath()
        } else {
            cg.setLineWidth(line)
            cg.setStrokeColor(color(rgb).cgColor)
            cg.strokePath()
        }
    }

    func text(
        _ s: String, _ x: CGFloat, _ y: CGFloat, _ size: CGFloat, _ rgb: Int,
        _ weight: NSFont.Weight = .regular, centered: Bool = false
    ) {
        let font = NSFont.systemFont(ofSize: size, weight: weight)
        let line = CTLineCreateWithAttributedString(
            NSAttributedString(
                string: s,
                attributes: [
                    .font: font, .foregroundColor: color(rgb),
                ]))
        let dx = centered ? CGFloat(CTLineGetTypographicBounds(line, nil, nil, nil)) / 2 : 0
        cg.saveGState()
        cg.translateBy(x: x - dx, y: y + font.capHeight / 2)
        cg.scaleBy(x: 1, y: -1)
        cg.textMatrix = .identity
        cg.textPosition = .zero
        CTLineDraw(line, cg)
        cg.restoreGState()
    }

    func gradient(_ from: Int, _ to: Int, _ y1: CGFloat, _ y2: CGFloat) {
        let colors = [color(from).cgColor, color(to).cgColor] as CFArray
        let paint = CGGradient(colorsSpace: CGColorSpace(name: CGColorSpace.sRGB)!, colors: colors, locations: nil)!
        cg.drawLinearGradient(
            paint, start: CGPoint(x: 0, y: y1), end: CGPoint(x: 0, y: y2),
            options: [.drawsBeforeStartLocation, .drawsAfterEndLocation])
    }

    func sparkle(_ x: CGFloat, _ y: CGFloat, _ r: CGFloat, _ rgb: Int) {
        shape(
            [
                (x, y - r), (x + r * 0.24, y - r * 0.24), (x + r, y), (x + r * 0.24, y + r * 0.24),
                (x, y + r), (x - r * 0.24, y + r * 0.24), (x - r, y), (x - r * 0.24, y - r * 0.24),
            ], rgb)
    }

    // Le paysage est identique d’une construction à l’autre.
    func lake() {
        cg.saveGState()
        cg.translateBy(x: 76, y: 163)
        cg.addPath(
            CGPath(
                roundedRect: CGRect(x: 0, y: 0, width: 622, height: 837),
                cornerWidth: 36, cornerHeight: 36, transform: nil))
        cg.clip()
        gradient(0x102542, 0xF79063, 0, 490)
        for i in 1...61 {
            let x = CGFloat((i * 113 + 53) % 620)
            let y = CGFloat((i * i * 31 + 17 * i) % 312)
            if i % 10 == 0 { sparkle(x, y, 7, gold) } else { dot(x, y, CGFloat(i % 3 + 1) * 0.75, 0xFFEAD1, 0.82) }
        }
        dot(402, 249, 153, gold, 0.08)
        dot(402, 249, 121, gold, 0.14)
        dot(402, 249, 90, 0xFFDB8C)
        let horizon: CGFloat = 506
        shape(
            [(0, 297), (85, 351), (183, 259), (324, 369), (469, 302), (623, 398), (623, horizon), (0, horizon)],
            0x905E70)
        shape(
            [(0, 255), (101, 296), (260, 425), (332, 441), (576, 266), (623, 280), (623, horizon), (0, horizon)],
            0x464E71)
        shape([(0, 347), (128, 411), (268, 406), (430, 494), (470, horizon), (0, horizon)], 0x263F5F)
        shape([(183, horizon), (397, 451), (529, 361), (622, 336), (624, horizon)], 0x17394C)
        box(0, horizon, 624, 340, 0, 0x477786)
        cg.saveGState()
        cg.clip(to: CGRect(x: 0, y: horizon, width: 623, height: 340))
        gradient(0xE88268, 0x1C4E62, horizon, 688)
        cg.restoreGState()
        for i in 0..<62 {
            let w = CGFloat((41 * i) % 72 + 14)
            let x = CGFloat((i * 103 + 17) % 657) - 32
            let y = horizon + CGFloat(i * 17 % 250)
            box(x, y, w, CGFloat(i % 3 + 1), 1.5, 0x85B3BD, 0.42)
        }
        for i in 0..<21 {
            let w = CGFloat((i * 43) % 96 + 32) * (1 - CGFloat(i) / 33)
            box(406 - w / 2 + CGFloat(i * 23 % 39) - 19, horizon + CGFloat(i * 7), w, 3, 1, gold, 0.86)
        }
        func tree(_ x: CGFloat, _ y: CGFloat, _ h: CGFloat, _ color: Int) {
            box(x - h * 0.018, y - h * 0.65, h * 0.036, h * 0.65, 0, color)
            for i in 0..<4 {
                let w = h * (0.11 + CGFloat(i) * 0.037)
                let t = y - h + CGFloat(i) * h * 0.17
                shape([(x, t), (x + w, t + h * 0.37), (x - w, t + h * 0.37)], color)
            }
        }
        for i in 0..<22 {
            let d = CGFloat(i) * 10
            tree(d, 506, CGFloat(225 - i * 10) * CGFloat(i % 4 + 3) / 6, 0x132F43)
            tree(622 - d * 0.9, 512, CGFloat(152 - i * 6) * CGFloat(i % 4 + 4) / 7, 0x103044)
        }
        shape([(0, 478), (112, 494), (266, 514), (0, 548)], 0x132F43)
        shape([(622, 478), (527, 500), (406, 514), (622, 530)], 0x103044)
        shape([(194, 602), (320, 602), (297, 620), (215, 620)], 0x132F43)
        shape([(255, 597), (255, 506), (315, 597)], 0xFFEBC4)
        shape([(245, 530), (245, 597), (206, 597)], 0xF8A764)
        shape([(0, 580), (60, 614), (187, 678), (309, 719), (622, 636), (622, 850), (0, 850)], 0x0D283B)
        for i in 0..<10 {
            tree(CGFloat(i * 20), 680, CGFloat(345 - i * 29) * CGFloat(5 + i % 4) / 8, 0x0D283B)
            tree(CGFloat(630 - i * 17), 689, CGFloat(268 - i * 24) * CGFloat(5 + i % 3) / 7, 0x0D283B)
        }
        text("L’heure bleue", 47, 747, 43, cream, .semibold)
        text("Collection imaginaire", 49, 793, 22, 0xBCD5D3, .medium)
        cg.restoreGState()
    }

    func pictogram(_ n: Int, _ y: CGFloat) {
        let background = 0xE4EEE9
        box(856, y - 38, 76, 76, 20, background)
        switch n {
        case 0:
            box(872, y - 18, 44, 36, 6, teal)
            box(876, y - 14, 36, 28, 3, background)
            dot(901, y - 7, 4, teal)
            shape([(875, y + 9), (887, y - 3), (895, y + 6), (902, y + 1), (913, y + 10)], teal, line: 3)
        case 1:
            box(870, y - 14, 48, 32, 7, teal)
            box(883, y - 20, 22, 10, 3, teal)
            dot(894, y + 2, 11, background)
            dot(894, y + 2, 7, teal)
        default:
            box(885, y - 24, 18, 31, 9, teal)
            cg.setStrokeColor(color(teal).cgColor)
            cg.setLineWidth(4)
            cg.addArc(center: CGPoint(x: 894, y: y - 2), radius: 16, startAngle: 0, endAngle: .pi, clockwise: false)
            cg.strokePath()
            shape([(894, y + 14), (894, y + 22)], teal, line: 4)
            box(884, y + 20, 20, 4, 2, teal)
        }
    }

    func screen(blocked: Bool) {
        box(0, 0, 1920, 1080, 0, cream)
        box(76, 45, 65, 65, 19, ink)
        sparkle(106, 78, 22, gold)
        dot(126, 60, 4, 0xEFFDD1)
        text("Luciole", 160, 78, 40, ink, .bold)
        box(330, 59, 2, 37, 1, 0xC6D4CF)
        text("Studio photo", 364, 79, 26, gray, .medium)
        dot(1524, 77, 8, teal)
        text("Application fictive", 1548, 78, 27, teal, .semibold)
        lake()
        text("CONFIDENTIALITÉ", 788, 221, 22, teal, .bold)
        text("Accès du studio", 784, 299, 68, ink, .bold)
        text("Choisissez ce que Luciole peut utiliser.", 788, 372, 31, gray)
        let names = ["Photos", "Caméra", "Microphone"]
        let captions = ["Importer un fichier", "Prendre une photo", "Enregistrer un son"]
        for n in 0..<3 {
            let y = CGFloat(528 + 156 * n)
            box(788, y - 78, 1056, 2, 1, 0xCBD9D3)
            text("0\(n+1)", 790, y, 24, gray, .medium)
            pictogram(n, y)
            text(names[n], 965, y - 18, 31, ink, .semibold)
            text(captions[n], 965, y + 25, 23, gray)
            if n == 1 && blocked {
                box(1310, y - 30, 266, 60, 30, 0xFBE5D4)
                text("Caméra bloquée", 1443, y, 26, 0x923818, .semibold, centered: true)
            } else {
                text("Non testé", 1443, y, 25, gray, .medium, centered: true)
            }
            box(1630, y - 36, 183, 72, 19, teal)
            text("Tester", 1721, y, 29, 0xFFFFFF, .semibold, centered: true)
        }
        box(788, 917, 1056, 2, 1, 0xCBD9D3)
        text("Simulation locale", 789, 978, 23, teal, .semibold)
        text("Aucun appareil ne sera activé.", 1031, 978, 23, gray)
    }

    func dialog() {
        box(0, 0, 1920, 1080, 0, 0x061C28, 0.56)
        cg.saveGState()
        cg.setShadow(offset: CGSize(width: 0, height: -20), blur: 47, color: color(0x07152A, 0.26).cgColor)
        box(465, 215, 990, 650, 38, cream)
        cg.restoreGState()
        text("Accès à la caméra", 546, 311, 51, ink, .bold)
        box(546, 367, 828, 2, 1, 0xD4DDD8)
        text("Application", 549, 427, 30, gray, .medium)
        box(1099, 393, 273, 68, 34, 0xE0EEE7)
        sparkle(1150, 427, 17, teal)
        text("Luciole", 1189, 427, 32, teal, .semibold)
        text("Autoriser la prise de photos ?", 549, 531, 36, ink, .semibold)
        box(549, 595, 43, 43, 11, teal)
        shape([(559, 616), (568, 625), (583, 607)], 0xFFFFFF, line: 5)
        text("Mémoriser ce choix", 612, 615, 31, ink, .medium)
        box(548, 708, 389, 88, 22, 0xDEEAE5)
        text("Refuser", 742, 752, 32, teal, .semibold, centered: true)
        box(987, 708, 385, 88, 22, teal)
        text("Autoriser", 1179, 752, 32, 0xFFFFFF, .semibold, centered: true)
    }

    func pointer(_ x: CGFloat, _ y: CGFloat, pulse: Bool) {
        cg.saveGState()
        cg.translateBy(x: x, y: y)
        if pulse {
            cg.setStrokeColor(color(0xFFAE45).cgColor)
            cg.setLineWidth(11)
            cg.strokeEllipse(in: CGRect(x: -48, y: -48, width: 96, height: 96))
        }
        let points: [(CGFloat, CGFloat)] = [(0, 0), (46, 27), (25, 31), (15, 50), (0, 0)]
        shape(points, 0xFFFFFF, line: 8)
        shape(points, 0x11303A)
        cg.restoreGState()
    }
}

private enum DemoError: Error { case drawing, encoding }

@main
struct Demo {
    static let width = 1920
    static let height = 1080
    static let fps: Int32 = 12

    static func context(_ data: UnsafeMutableRawPointer? = nil, stride: Int = 0) throws -> CGContext {
        let options = CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue
        guard
            let ctx = CGContext(
                data: data, width: width, height: height, bitsPerComponent: 8, bytesPerRow: stride,
                space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: options)
        else { throw DemoError.drawing }
        ctx.setLineJoin(.round)
        ctx.setLineCap(.round)
        return ctx
    }

    static func screen(_ step: Int) throws -> CGImage {
        let ctx = try context()
        ctx.translateBy(x: 0, y: CGFloat(height))
        ctx.scaleBy(x: 1, y: -1)
        let art = Drawing(cg: ctx)
        art.screen(blocked: step == 2)
        if step == 1 { art.dialog() }
        guard let image = ctx.makeImage() else { throw DemoError.drawing }
        return image
    }

    static func fill(_ buffer: CVPixelBuffer, screens: [CGImage], seconds: Double) throws {
        CVPixelBufferLockBaseAddress(buffer, [])
        defer { CVPixelBufferUnlockBaseAddress(buffer, []) }
        guard let data = CVPixelBufferGetBaseAddress(buffer) else { throw DemoError.drawing }
        let cg = try context(data, stride: CVPixelBufferGetBytesPerRow(buffer))
        let step = seconds < 6.5 ? 0 : (seconds < 13 ? 1 : 2)
        cg.draw(screens[step], in: CGRect(x: 0, y: 0, width: width, height: height))
        cg.translateBy(x: 0, y: CGFloat(height))
        cg.scaleBy(x: 1, y: -1)
        let art = Drawing(cg: cg)
        func movement(from start: Double) -> CGFloat {
            let t = CGFloat(max(0, min(1, (seconds - start) / 1.5)))
            return t * t * (3 - 2 * t)
        }
        switch step {
        case 0:
            let d = movement(from: 4.0)
            art.pointer(1540 + d * 247, 936 - d * 232, pulse: seconds >= 5.6)
        case 1:
            let d = movement(from: 10.1)
            art.pointer(1787 - d * 915, 704 + d * 59, pulse: seconds >= 12)
        default:
            let d = movement(from: 13.0)
            art.pointer(872 + d * 662, 763 - d * 27, pulse: false)
        }
    }

    static func main() async throws {
        let out = URL(fileURLWithPath: ".build/Luciole.mp4")
        let path = out.deletingLastPathComponent().appendingPathComponent(UUID().uuidString + ".mp4")
        let screens = try (0..<3).map(screen)
        let writer = try AVAssetWriter(outputURL: path, fileType: .mp4)
        let input = AVAssetWriterInput(
            mediaType: .video,
            outputSettings: [
                AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: width, AVVideoHeightKey: height,
                AVVideoCompressionPropertiesKey: [
                    AVVideoAverageBitRateKey: 4_000_000, AVVideoMaxKeyFrameIntervalKey: 24,
                    AVVideoAllowFrameReorderingKey: false,
                ],
            ])
        let adaptor = AVAssetWriterInputPixelBufferAdaptor(
            assetWriterInput: input,
            sourcePixelBufferAttributes: [
                kCVPixelBufferWidthKey as String: width, kCVPixelBufferHeightKey as String: height,
                kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
            ])
        guard writer.canAdd(input) else { throw DemoError.encoding }
        writer.add(input)
        guard writer.startWriting() else { throw writer.error ?? DemoError.encoding }
        writer.startSession(atSourceTime: .zero)
        guard let pool = adaptor.pixelBufferPool else { throw DemoError.encoding }
        let limit = ContinuousClock.now.advanced(by: .seconds(90))
        let count = Int(fps) * 20
        for frame in 0..<count {
            while !input.isReadyForMoreMediaData {
                guard writer.status == .writing, ContinuousClock.now < limit else {
                    throw writer.error ?? DemoError.encoding
                }
                try await Task.sleep(for: .milliseconds(4))
            }
            try autoreleasepool {
                var pixel: CVPixelBuffer?
                guard CVPixelBufferPoolCreatePixelBuffer(nil, pool, &pixel) == kCVReturnSuccess, let pixel
                else { throw DemoError.drawing }
                try fill(pixel, screens: screens, seconds: Double(frame) / Double(fps))
                let at = CMTime(value: Int64(frame), timescale: fps)
                guard adaptor.append(pixel, withPresentationTime: at) else {
                    throw writer.error ?? DemoError.encoding
                }
            }
        }
        input.markAsFinished()
        writer.endSession(atSourceTime: CMTime(value: Int64(count), timescale: fps))
        await writer.finishWriting()
        guard writer.status == .completed else { throw writer.error ?? DemoError.encoding }
        let files = FileManager.default
        if files.fileExists(atPath: out.path) {
            _ = try files.replaceItemAt(out, withItemAt: path)
        } else {
            try files.moveItem(at: path, to: out)
        }
    }
}
