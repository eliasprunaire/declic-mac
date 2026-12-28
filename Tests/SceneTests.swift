import Foundation

@main
struct SceneTests {
    static func main() {
        var count = 0
        func check(_ matches: @autoclosure () -> Bool, _ why: String) {
            guard matches() else { fatalError(why) }
            count += 1
        }
        let empty = [UInt8](repeating: 190, count: 32_400)
        func patch(_ b: [UInt8], _ index: Int, _ n: Int, _ v: UInt8) -> [UInt8] {
            var a = b
            a.replaceSubrange(index..<(index + n), with: repeatElement(v, count: n))
            return a
        }
        func list(_ arr: [[UInt8]], stride: Double = 0.34, limit: Int = 24) -> [Scene] {
            let input = arr.enumerated().map { VideoSample(time: Double($0.offset) * stride, luma: $0.element) }
            return Scenes.extract(input, limit: limit)
        }
        let dialog = patch(empty, 800, 2300, 40)
        let button = patch(dialog, 7000, 52, 4)
        let changes = (0..<40).map { patch(empty, $0 * 20, 9, 0) }
        let noise = (0..<10).map { i in empty.map { $0 + UInt8(i % 5) } }
        let flat = Array(repeating: empty, count: 20)
        check(list([]).isEmpty, "Aucune image")
        check(list([empty]).map(\.time) == [0], "Clip réduit à une image")
        check(list(flat).count == 1, "Pause")
        check(list(changes).count == 1, "Pointeur mobile")
        check(list(noise).count == 1, "Compression")
        check(list([empty, empty, dialog, empty, empty]).count == 1, "Flash transitoire")
        let path = list([empty, empty, empty, dialog, dialog, dialog, button, button, button, empty, empty, empty])
        check(path.count == 4, "Dialogue, petit bouton et retour au premier état")
        check(
            path.map(\.time).enumerated().allSatisfy { Int(($0.element + 0.001) / 1.02) == $0.offset }, "Ordre réel")
        let many = (0..<100).flatMap { i in Array(repeating: i % 2 == 0 ? empty : dialog, count: 3) }
        let bounded = list(many, limit: 9)
        check(bounded.count == 9, "Plafond strict")
        check(bounded.first!.time < 1 && bounded.last!.time > 100, "Conserver le début et la fin")
        check(zip(bounded, bounded.dropFirst()).allSatisfy { $0.time < $1.time }, "Instants distincts")
        let ramp = (0..<20).map { i in patch(empty, 0, (i + 1) * 500, 60) }
        let transitional = list(flat + ramp + Array(repeating: dialog, count: 4))
        check(transitional.count == 2, "Un défilement ne génère pas une rafale")
        check(list(ramp).count >= 2, "Mouvement continu sans pause")
        print("OK · \(count) contrôles du découpage")
    }
}
