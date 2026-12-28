import Cocoa

struct PrintStep: Decodable, Sendable {
    let title, note: String
    let image: Int
    let target: Area?
    let trap: PrintTrap?
    var drop: Area? = nil
}

struct PrintTrap: Decodable, Sendable {
    let text: String
    let box: Area?

    init(text: String, box: Area? = nil) {
        self.text = text
        self.box = box
    }
}
struct PrintImage: Decodable, Sendable { let data: String }
struct PrintedGuide: Decodable, Sendable {
    let title, author: String
    let images: [PrintImage]
    let steps: [PrintStep]
}

enum Brochure {
    private static let ink = NSColor(srgbRed: 0.075, green: 0.106, blue: 0.094, alpha: 1)
    private static let quiet = NSColor(srgbRed: 0.28, green: 0.32, blue: 0.30, alpha: 1)
    private static let tint = NSColor(srgbRed: 0.945, green: 0.957, blue: 0.925, alpha: 1)
    private static let lime = NSColor(srgbRed: 0.82, green: 0.977, blue: 0.41, alpha: 1)
    private static let ochre = NSColor(srgbRed: 0.59, green: 0.28, blue: 0.1, alpha: 1)
    private static let aqua = NSColor(srgbRed: 0.5, green: 0.88, blue: 0.85, alpha: 1)

    static func render(_ guide: PrintedGuide) throws -> Data {
        guard (1...80).contains(guide.steps.count) else {
            throw Failure("Ce guide ne contient pas d’étape imprimable.")
        }
        let output = NSMutableData()
        var page = CGRect(x: 0, y: 0, width: 841.89, height: 595.28)
        let meta = [kCGPDFContextTitle: guide.title, kCGPDFContextCreator: "Déclic"] as CFDictionary
        guard let consumer = CGDataConsumer(data: output),
            let cg = CGContext(consumer: consumer, mediaBox: &page, meta)
        else { throw Failure("Impossible de créer le PDF.") }
        let graphics = NSGraphicsContext(cgContext: cg, flipped: true)
        for (index, step) in guide.steps.enumerated() {
            guard guide.images.indices.contains(step.image) else { throw Failure("Il manque une image.") }
            try autoreleasepool {
                let image = try Media.decode(guide.images[step.image].data)
                cg.beginPDFPage(nil)
                cg.saveGState()
                cg.translateBy(x: 0, y: page.height)
                cg.scaleBy(x: 1, y: -1)
                NSGraphicsContext.saveGraphicsState()
                NSGraphicsContext.current = graphics
                draw(guide, image, index, cg)
                NSGraphicsContext.restoreGraphicsState()
                cg.restoreGState()
                cg.endPDFPage()
            }
        }
        cg.closePDF()
        return output as Data
    }

    private static func label(
        _ text: String, _ rect: CGRect, _ size: CGFloat, _ weight: NSFont.Weight = .regular,
        _ color: NSColor = ink, _ align: NSTextAlignment = .left, _ mono: Bool = false
    ) {
        let clean = text.split(whereSeparator: { $0.isWhitespace }).joined(separator: " ") as NSString
        let paragraph = NSMutableParagraphStyle()
        paragraph.lineBreakMode = .byWordWrapping
        paragraph.alignment = align
        paragraph.lineSpacing = 1.4
        let options: NSString.DrawingOptions = [.usesLineFragmentOrigin, .usesFontLeading]
        var pt = size
        while pt >= 5 {
            let font =
                mono
                ? NSFont.monospacedSystemFont(ofSize: pt, weight: weight)
                : NSFont.systemFont(ofSize: pt, weight: weight)
            let attrs: [NSAttributedString.Key: Any] = [
                .font: font, .foregroundColor: color, .paragraphStyle: paragraph,
            ]
            let required = clean.boundingRect(
                with: CGSize(width: rect.width, height: 5000), options: options, attributes: attrs)
            if required.height <= rect.height - 1 || pt == 5 {
                clean.draw(with: rect, options: options, attributes: attrs)
                return
            }
            pt -= 0.5
        }
    }

    private static func shape(_ rect: CGRect, _ color: NSColor, radius: CGFloat = 0) {
        color.setFill()
        NSBezierPath(roundedRect: rect, xRadius: radius, yRadius: radius).fill()
    }

    private static func fit(_ image: CGImage, into region: CGRect, in cg: CGContext) -> CGRect {
        let scale = min(region.width / CGFloat(image.width), region.height / CGFloat(image.height))
        let w = CGFloat(image.width) * scale
        let h = CGFloat(image.height) * scale
        let rect = CGRect(x: region.midX - w / 2, y: region.midY - h / 2, width: w, height: h)
        cg.saveGState()
        cg.translateBy(x: rect.minX, y: rect.maxY)
        cg.scaleBy(x: 1, y: -1)
        cg.interpolationQuality = .high
        cg.draw(image, in: CGRect(x: 0, y: 0, width: w, height: h))
        cg.restoreGState()
        return rect
    }

    private static func outline(_ frame: CGRect, _ area: Area, alternative: Bool = false, finish: Bool = false) {
        let r = CGRect(
            x: frame.minX + frame.width * area.x, y: frame.minY + frame.height * area.y,
            width: frame.width * area.w, height: frame.height * area.h
        )
        .insetBy(dx: alternative ? 0 : -1.5, dy: alternative ? 0 : -1.5)
        let box = NSBezierPath(roundedRect: r, xRadius: 3, yRadius: 3)
        if alternative {
            box.lineWidth = 2.4
            NSColor.white.setStroke()
            box.stroke()
            box.setLineDash([3, 2], count: 2, phase: 0)
            box.lineWidth = 1.5
            ochre.setStroke()
            box.stroke()
            return
        }
        ink.setStroke()
        box.lineWidth = 3.8
        box.stroke()
        if finish { box.setLineDash([5, 2], count: 2, phase: 0) }
        (finish ? aqua : lime).setStroke()
        box.lineWidth = 2
        box.stroke()
    }

    private static func gesture(_ frame: CGRect, _ source: Area, _ end: Area) {
        let line = NSBezierPath()
        let a = CGPoint(
            x: frame.minX + (source.x + source.w / 2) * frame.width,
            y: frame.minY + (source.y + source.h / 2) * frame.height)
        let b = CGPoint(
            x: frame.minX + (end.x + end.w / 2) * frame.width, y: frame.minY + (end.y + end.h / 2) * frame.height)
        line.move(to: a)
        line.line(to: b)
        ink.setStroke()
        line.lineWidth = 3
        line.stroke()
        lime.setStroke()
        line.lineWidth = 1.4
        line.stroke()
        for (center, caption, fill) in [(a, "1", lime), (b, "2", aqua)] {
            let r = CGRect(x: center.x - 7, y: center.y - 7, width: 14, height: 14)
            shape(r.insetBy(dx: -1, dy: -1), ink, radius: 8)
            shape(r, fill, radius: 7)
            label(caption, CGRect(x: center.x - 7, y: center.y - 5.8, width: 14, height: 15), 9, .bold, ink, .center)
        }
    }

    private static func detail(
        _ image: CGImage, _ area: Area, _ cg: CGContext,
        in areaRect: CGRect = CGRect(x: 601, y: 225, width: 195, height: 117), finish: Bool = false
    ) {
        let width = CGFloat(image.width)
        let height = CGFloat(image.height)
        let targetWidth = area.w * width
        let targetHeight = area.h * height
        let w = min(width, max(260, targetWidth * 1.65, targetHeight * 3.1))
        let h = min(height, max(w / 1.76, targetHeight * 1.4))
        let crop = CGRect(
            x: min(width - w, max(0, (area.x + area.w / 2) * width - w / 2)),
            y: min(height - h, max(0, (area.y + area.h / 2) * height - h / 2)), width: w, height: h
        )
        .integral.intersection(CGRect(x: 0, y: 0, width: width, height: height))
        guard let closeup = image.cropping(to: crop) else { return }
        let frame = fit(closeup, into: areaRect, in: cg)
        outline(
            frame,
            Area(
                x: (area.x * width - crop.minX) / crop.width, y: (area.y * height - crop.minY) / crop.height,
                w: targetWidth / crop.width, h: targetHeight / crop.height), finish: finish)
    }

    private static func draw(_ doc: PrintedGuide, _ image: CGImage, _ i: Int, _ cg: CGContext) {
        let step = doc.steps[i]
        let author = doc.author.isEmpty ? "Déclic" : doc.author
        let numbering = String(format: "%02d / %02d", i + 1, doc.steps.count)
        shape(CGRect(x: 32, y: 24, width: 24, height: 24), lime, radius: 7)
        let cursor = NSBezierPath()
        cursor.move(to: NSPoint(x: 39, y: 30))
        cursor.line(to: NSPoint(x: 51, y: 35))
        cursor.line(to: NSPoint(x: 46, y: 37))
        cursor.line(to: NSPoint(x: 44, y: 42))
        cursor.close()
        ink.setFill()
        cursor.fill()
        label("Déclic", CGRect(x: 63, y: 26, width: 76, height: 25), 16, .heavy)
        label(doc.title, CGRect(x: 147, y: 23, width: 559, height: 32), 14, .medium, quiet)
        label(numbering, CGRect(x: 711, y: 26, width: 99, height: 25), 14, .medium, ink, .right, true)
        shape(CGRect(x: 32, y: 60, width: 778, height: 1), ink)
        label(step.title, CGRect(x: 32, y: 76, width: 778, height: 51), 29, .bold)
        label(step.note, CGRect(x: 33, y: 126, width: 776, height: 52), 15, .regular, quiet)
        let hasTarget = step.target != nil
        let field = CGRect(x: 32, y: 186, width: hasTarget ? 540 : 778, height: 325)
        shape(field, tint, radius: 12)
        let whole = fit(image, into: field.insetBy(dx: 10, dy: 10), in: cg)
        if let target = step.target {
            if let box = step.trap?.box { outline(whole, box, alternative: true) }
            outline(whole, target)
            shape(CGRect(x: 588, y: 186, width: 222, height: 170), tint, radius: 12)
            if let end = step.drop {
                outline(whole, end, finish: true)
                gesture(whole, target, end)
                for (n, item) in [target, end].enumerated() {
                    let y = CGFloat(196 + n * 78)
                    label(
                        n == 0 ? "1 · DÉPART" : "2 · ARRIVÉE", CGRect(x: 602, y: y, width: 193, height: 16), 10,
                        .semibold, ink, .left, true)
                    detail(image, item, cg, in: CGRect(x: 602, y: y + 15, width: 193, height: 55), finish: n == 1)
                }
            } else {
                label(
                    "DÉTAIL À REPÉRER", CGRect(x: 602, y: 199, width: 193, height: 20), 11, .semibold, ink, .left,
                    true)
                detail(image, target, cg)
            }
            let heading = step.trap == nil ? "REPÈRE" : "EN CAS D’HÉSITATION"
            let text =
                step.trap?.text
                ?? (step.drop == nil
                    ? "Sur l’image de gauche, le cadre indique l’endroit à repérer. Le détail ci-dessus montre la même zone en plus grand."
                    : "Appuyez au point 1. Gardez le bouton enfoncé, déplacez l’élément jusqu’au point 2, puis relâchez.")
            let marked = step.trap?.box != nil
            if marked {
                outline(
                    CGRect(x: 593, y: 379, width: 16, height: 11), Area(x: 0, y: 0, w: 1, h: 1), alternative: true)
            }
            label(
                heading, CGRect(x: marked ? 618 : 592, y: 378, width: 188, height: 23), 11, .semibold,
                marked ? ochre : quiet, .left, true)
            label(text, CGRect(x: 592, y: 402, width: 214, height: 111), 13, .regular)
        }
        shape(CGRect(x: 32, y: 534, width: 778, height: 1), .lightGray)
        label(author, CGRect(x: 32, y: 549, width: 368, height: 31), 12, .semibold, quiet)
        let n = doc.steps.count
        let gap = min(CGFloat(5), 104 / CGFloat(n))
        let width = (205 - gap * CGFloat(n - 1)) / CGFloat(n)
        for k in 0..<n {
            shape(
                CGRect(x: 604 + CGFloat(k) * (width + gap), y: 555, width: width, height: 5),
                k <= i ? ink : .lightGray, radius: min(2, width / 2))
        }
    }
}
