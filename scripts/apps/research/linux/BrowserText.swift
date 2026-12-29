import Foundation
import CacaoRender

// These samples use short, single-style labels. Give Cacao the real width
// of each one. Where it needs wrapping or caret estimates, preserve its own
// line breaking and use the average advance of this label in this font.
@_extern(wasm, module: "apppath", name: "measure")
private func measureLabel(_ address: Int32, _ count: Int32, _ size: Double, _ weight: Int32) -> Double

@MainActor struct BrowserText: TextEngine {
    private func engine(for text: ResolvedText) -> FixedTextEngine {
        let length = text.string.count
        let size = text.runs.map(\.font.size).max() ?? 0
        guard length > 0, size > 0 else { return FixedTextEngine() }
        let pixels = text.runs.reduce(0.0) { total, run in
            var part = run.string
            return total + part.withUTF8 { buffer in
                guard let base = buffer.baseAddress else { return 0.0 }
                return measureLabel(Int32(truncatingIfNeeded: Int(bitPattern: base)), Int32(buffer.count),
                                    Double(run.font.size), Int32(run.font.weight))
            }
        }
        let advance = CGFloat(pixels) / CGFloat(length) / size
        return FixedTextEngine(characterWidth: max(0.05, advance))
    }

    func layout(_ text: ResolvedText, in proposal: ProposedViewSize) -> TextLayout {
        engine(for:text).layout(text, in:proposal)
    }

    func measure(_ text: ResolvedText, in proposal: ProposedViewSize) -> TextMeasurement {
        engine(for:text).measure(text, in:proposal)
    }
}
