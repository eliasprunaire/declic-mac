import Foundation

struct VideoSample: Sendable {
    let time: Double
    let luma: [UInt8]
}

struct Scene: Sendable {
    let time: Double
    let start: Double
    let end: Double
    let primary: Bool
}

enum Scenes {
    // Une poignée de pixels suffit à déplacer le pointeur mais pas à ouvrir un bouton
    static func distinct(_ a: [UInt8], _ b: [UInt8], major: Bool = false) -> Bool {
        guard a.count == b.count else { return true }
        let needed = max(24, a.count / (major ? 180 : 1_100))
        var changed = 0
        for i in a.indices where abs(Int(a[i]) - Int(b[i])) > 25 {
            changed += 1
            if changed >= needed { return true }
        }
        return false
    }

    static func extract(_ samples: [VideoSample], limit: Int = 32) -> [Scene] {
        guard !samples.isEmpty, limit > 0 else { return [] }
        var runs: [ClosedRange<Int>] = []
        var origin = 0
        for index in samples.indices.dropFirst() {
            if distinct(samples[origin].luma, samples[index].luma) {
                if index > origin + 1 { runs.append(origin...(index - 1)) }
                origin = index
            }
        }
        if origin < samples.count - 1 { runs.append(origin...(samples.count - 1)) }
        if runs.isEmpty {
            // Pas d'arrêt détectable, montrer des instants distincts et laisser la main au montage
            let count = min(limit, max(2, 1 + Int((samples.last?.time ?? 0) / 8)), samples.count)
            for i in 0..<count {
                let position = i * (samples.count - 1) / max(1, count - 1)
                runs.append(position...position)
            }
        }
        var retained: [ClosedRange<Int>] = []
        for run in runs {
            if let last = retained.last,
                !distinct(samples[last.lowerBound].luma, samples[run.lowerBound].luma)
            {
                if run.count > last.count { retained[retained.count - 1] = run }
            } else {
                retained.append(run)
            }
        }
        if retained.count > limit {
            retained = (0..<limit).map { retained[$0 * (retained.count - 1) / max(1, limit - 1)] }
        }
        // Les petits changements restent disponibles dans le film, même hors de la présélection
        var featured = Set<Int>()
        var first: Int?
        var best = 0
        for (i, run) in retained.enumerated() {
            if let anchor = first, !distinct(samples[anchor].luma, samples[run.lowerBound].luma, major: true) {
                if run.count > retained[best].count { best = i }
            } else {
                if first != nil { featured.insert(best) }
                first = run.lowerBound
                best = i
            }
        }
        featured.insert(best)
        if featured.count == 1, retained.count > 1 {
            featured.insert(0)
            featured.insert(retained.count - 1)
        }
        return retained.enumerated().map { index, run in
            let mid = run.lowerBound + run.count / 2
            return Scene(
                time: samples[mid].time, start: samples[run.lowerBound].time,
                end: samples[run.upperBound].time, primary: featured.contains(index))
        }
    }
}
