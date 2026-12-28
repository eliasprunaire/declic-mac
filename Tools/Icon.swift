import Cocoa

// Le tracé est défini dans un repère de 1 024 points, origine en haut à gauche
private func icon(_ size: Int) -> Data {
    let colorSpace = CGColorSpace(name: CGColorSpace.sRGB)!
    let cg = CGContext(
        data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: 0,
        space: colorSpace, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    func rgb(_ r: Double, _ g: Double, _ b: Double, _ alpha: Double = 1) -> CGColor {
        CGColor(colorSpace: colorSpace, components: [r / 255, g / 255, b / 255, alpha])!
    }
    cg.scaleBy(x: CGFloat(size) / 1024, y: CGFloat(size) / 1024)
    cg.translateBy(x: 0, y: 1024)
    cg.scaleBy(x: 1, y: -1)
    let square = CGPath(
        roundedRect: CGRect(x: 101, y: 98, width: 822, height: 822), cornerWidth: 196, cornerHeight: 196,
        transform: nil)
    cg.saveGState()
    cg.setShadow(offset: CGSize(width: 0, height: -11), blur: 20, color: rgb(8, 21, 6, 0.28))
    cg.setFillColor(rgb(165, 200, 76))
    cg.addPath(square)
    cg.fillPath()
    cg.restoreGState()
    cg.saveGState()
    cg.addPath(square)
    cg.clip()
    let colors = [rgb(239, 255, 164), rgb(208, 248, 99), rgb(175, 223, 56)]
    let background = CGGradient(colorsSpace: colorSpace, colors: colors as CFArray, locations: [0, 0.45, 1])!
    cg.drawLinearGradient(
        background, start: CGPoint(x: 300, y: 100), end: CGPoint(x: 760, y: 925),
        options: [.drawsBeforeStartLocation, .drawsAfterEndLocation])
    cg.addPath(square)
    cg.setLineWidth(16)
    cg.setStrokeColor(rgb(246, 255, 220, 0.48))
    cg.strokePath()
    cg.restoreGState()

    let tip = CGMutablePath()
    tip.move(to: CGPoint(x: 413, y: 373))
    tip.addLine(to: CGPoint(x: 798, y: 516))
    tip.addQuadCurve(to: CGPoint(x: 798, y: 573), control: CGPoint(x: 841, y: 544))
    tip.addLine(to: CGPoint(x: 636, y: 638))
    tip.addLine(to: CGPoint(x: 571, y: 799))
    tip.addQuadCurve(to: CGPoint(x: 515, y: 797), control: CGPoint(x: 541, y: 842))
    tip.addLine(to: CGPoint(x: 371, y: 415))
    tip.addQuadCurve(to: CGPoint(x: 413, y: 373), control: CGPoint(x: 350, y: 353))
    tip.closeSubpath()
    cg.saveGState()
    cg.setShadow(offset: CGSize(width: 0, height: -9), blur: 14, color: rgb(33, 49, 10, 0.22))
    cg.setFillColor(rgb(17, 35, 19))
    cg.addPath(tip)
    cg.fillPath()
    cg.restoreGState()
    cg.saveGState()
    cg.addPath(tip)
    cg.clip()
    let arrow = CGGradient(
        colorsSpace: colorSpace, colors: [rgb(44, 63, 33), rgb(13, 28, 21)] as CFArray, locations: [0, 1])!
    cg.drawLinearGradient(
        arrow, start: CGPoint(x: 400, y: 356), end: CGPoint(x: 650, y: 735),
        options: [.drawsBeforeStartLocation, .drawsAfterEndLocation])
    cg.restoreGState()
    cg.setLineWidth(58)
    cg.setLineCap(.round)
    cg.setStrokeColor(rgb(22, 39, 23))
    for (a, b, c, d) in [
        (255, 254, 318, 317), (447, 201, 447, 280), (199, 445, 275, 445), (554, 322, 614, 261), (316, 555, 254, 616),
    ] {
        cg.move(to: CGPoint(x: a, y: b))
        cg.addLine(to: CGPoint(x: c, y: d))
    }
    cg.strokePath()
    return NSBitmapImageRep(cgImage: cg.makeImage()!).representation(using: .png, properties: [:])!
}

let directory = URL(fileURLWithPath: ".build/Declic.iconset", isDirectory: true)
try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
for size in [16, 32, 128, 256, 512] {
    for n in 1...2 {
        let name = "icon_\(size)x\(size)" + (n == 2 ? "@2x" : "") + ".png"
        try icon(size * n).write(to: directory.appendingPathComponent(name), options: .atomic)
    }
}
