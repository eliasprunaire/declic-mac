import Cocoa
import PDFKit

@main
struct PrintTests {
    static func main() throws {
        let file = URL(fileURLWithPath: ".build/photos.json")
        let all = try JSONDecoder().decode([String: Picture].self, from: Data(contentsOf: file))
        let image = all["ask"]!
        let spot = Area(x: 0.34, y: 0.23, w: 0.04, h: 0.04)
        let step = PrintStep(
            title: "Exercice d’impression", note: "Élève, vérifiez l’aperçu.", image: 0, target: spot, trap: nil)
        let long = PrintStep(
            title: String(repeating: "À propos du réglage ", count: 6),
            note: String(repeating: "Le réglage protège vos données. ", count: 14) + "Dernier.",
            image: 0, target: spot, trap: PrintTrap(text: String(repeating: "À gauche du bouton. ", count: 12)))
        let guide = PrintedGuide(
            title: "Guide pour débuter", author: "Atelier", images: [PrintImage(data: image.data)],
            steps: [step, long])
        let data = try Brochure.render(guide)
        guard let pdf = PDFDocument(data: data), pdf.pageCount == 2,
            let text = pdf.string, text.contains("Exercice"), text.contains("Dernier."),
            pdf.page(at: 0)!.bounds(for: .mediaBox).width > 840
        else {
            throw Failure("Le PDF doit contenir deux pages A4 et les phrases jusqu’à la fin.")
        }
        try data.write(to: URL(fileURLWithPath: ".build/controle.pdf"), options: .atomic)
        print("OK · PDF A4, deux pages, accents et consigne longue")
    }
}
