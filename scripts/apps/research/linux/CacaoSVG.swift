import SwiftUI
import CacaoRender
import Cacao
import Foundation

// Record the layout graph's drawing commands independently of the SDL host.
// Use only the label frames the graph actually draws when choosing taps.
struct Snapshot {
    var labels: [(String, CGRect)] = []
    var svg = #"<svg xmlns="http://www.w3.org/2000/svg" width="402" height="874" viewBox="0 0 402 874"><rect width="402" height="874" fill="white"/>"#
    var discarded: Set<String> = []
    var nextID = 0

    private func escape(_ string: String) -> String {
        string.replacingOccurrences(of: "&", with: "&amp;")
            .replacingOccurrences(of: "<", with: "&lt;")
            .replacingOccurrences(of: ">", with: "&gt;")
    }
    mutating func accessible(_ item: AccessibilityElement) {
        let r = item.frame
        if item.role == .button && !item.label.isEmpty && r.width > 0 && r.height > 0 &&
            r.minY < 874 && r.maxY > 0 && r.minX < 402 && r.maxX > 0 {
            let title = escape(item.label).replacingOccurrences(of:"\"",with:"&quot;")
            svg += "<rect role=\"button\" aria-label=\"\(title)\" tabindex=\"0\" x=\"\(r.minX)\" y=\"\(r.minY)\" width=\"\(r.width)\" height=\"\(r.height)\" fill=\"transparent\" pointer-events=\"none\"/>"
        }
        for child in item.children { accessible(child) }
    }

    private func pathString(_ path: CacaoRender.Path) -> String {
        func point(_ p: CGPoint) -> String { "\(p.x) \(p.y)" }
        var d = ""
        path.forEach { part in
            switch part {
            case .move(let p): d += "M"+point(p)
            case .line(let p): d += "L"+point(p)
            case .curve(let p,let a,let b): d += "C"+point(a)+" "+point(b)+" "+point(p)
            case .quadCurve(let p,let a): d += "Q"+point(a)+" "+point(p)
            case .closeSubpath: d += "Z"
            }
        }
        return d
    }
    private func matrix(_ m: Transform2D) -> String {
        "matrix(\(m.a) \(m.b) \(m.c) \(m.d) \(m.tx) \(m.ty))"
    }

    private mutating func draw(_ content: DrawingContent) {
        // A Canvas and the built-in symbols have a separate local coordinate
        // system. Clip paths have their own transforms, independent of the
        // transform in effect when the operation was recorded.
        for op in content.operations {
            let state = op.state
            if !state.masks.isEmpty { discarded.insert("drawing mask") }
            if !state.filters.isEmpty { discarded.insert("drawing filter") }
            if state.blendMode != .normal { discarded.insert("blend mode") }
            for clip in state.clips {
                nextID += 1
                if clip.isInverse { discarded.insert("inverse clip") }
                let rule = clip.isEOFilled ? "evenodd" : "nonzero"
                svg += "<clipPath id=\"c\(nextID)\"><path transform=\"\(matrix(clip.transform))\" d=\"\(pathString(clip.path))\" clip-rule=\"\(rule)\"/></clipPath>"
                svg += "<g clip-path=\"url(#c\(nextID))\">"
            }
            svg += "<g transform=\"\(matrix(state.transform))\" opacity=\"\(state.opacity)\">"
            switch op {
            case .shape(let shape, _):
                record(DisplayList(items: [.init(frame:.zero, identity:0, version:0, value:.content(.shape(shape)))]))
            case .text(let text,let r,_):
                record(DisplayList(items: [.init(frame:r,identity:0,version:0,value:.content(.text(text)))]))
            case .items(let items,_): record(DisplayList(items:items))
            case .layer(let nested,_): draw(nested)
            case .image, .tiledImage: discarded.insert("image")
            }
            svg += String(repeating:"</g>",count:1+state.clips.count)
        }
    }

    private mutating func filter(_ primitive: String) -> String {
        nextID += 1
        svg += "<filter id=\"f\(nextID)\" x=\"-50%\" y=\"-50%\" width=\"200%\" height=\"200%\" color-interpolation-filters=\"sRGB\">\(primitive)</filter>"
        return "filter=\"url(#f\(nextID))\""
    }

    mutating func record(_ list: DisplayList) {
        for item in list.items {
            let r = item.frame
            let rect = "x=\"\(r.minX)\" y=\"\(r.minY)\" width=\"\(r.width)\" height=\"\(r.height)\""
            switch item.value {
            case .content(let content):
                switch content {
                case .text(let string):
                    labels.append((string.string,r))
                    guard let run = string.runs.first else { continue }
                    let style = "font-family=\"system-ui,sans-serif\" font-size=\"\(run.font.size)\" font-weight=\"\(run.font.weight)\""
                    let y = r.midY + 0.35 * run.font.size
                    if !string.string.isEmpty && r.width > 0 {
                        svg += "<text x=\"\(r.minX)\" y=\"\(y)\" fill=\"\(run.color)\" \(style) textLength=\"\(r.width)\" lengthAdjust=\"spacingAndGlyphs\">\(escape(string.string))</text>"
                    }
                case .color(let color):
                    svg += "<rect \(rect) fill=\"\(color)\"/>"
                case .roundedRectangle(let shape):
                    svg += "<rect \(rect) fill=\"\(shape.color)\" rx=\"\(shape.cornerRadius)\"/>"
                case .shape(let shape):
                    let d = pathString(shape.path)
                    let style: String
                    switch shape.drawing {
                    case .fill(let fill): style = "fill=\"\(shape.color)\" fill-rule=\"\(fill.isEOFilled ? "evenodd":"nonzero")\""
                    case .stroke(let stroke):
                        var line = "fill=\"none\" stroke=\"\(shape.color)\" stroke-width=\"\(stroke.lineWidth)\""
                        line += " stroke-linecap=\"\(stroke.lineCap)\" stroke-linejoin=\"\(stroke.lineJoin)\""
                        if !stroke.dash.isEmpty {
                            let dash = stroke.dash.map { String(describing:$0) }.joined(separator:" ")
                            line += " stroke-dasharray=\"\(dash)\" stroke-dashoffset=\"\(stroke.dashPhase)\""
                        }
                        style = line
                    }
                    svg += "<path transform=\"translate(\(r.minX) \(r.minY))\" d=\"\(d)\" \(style)/>"
                case .image: discarded.insert("image")
                case .drawing(let drawing):
                    svg += "<g transform=\"translate(\(r.minX) \(r.minY))\">"
                    draw(drawing)
                    svg += "</g>"
                case .external: discarded.insert("external")
                case .backdrop: discarded.insert("backdrop")
                }
            case .effect(let effect, let children):
                var attr = ""
                var scrollOffset: CGPoint = .zero
                switch effect {
                case .opacity(let opacity): attr = "opacity=\"\(opacity)\""
                case .transform(let m): attr = "transform=\"matrix(\(m.a) \(m.b) \(m.c) \(m.d) \(m.tx) \(m.ty))\""
                case .clip(let clip):
                    nextID += 1
                    svg += "<clipPath id=\"c\(nextID)\"><path transform=\"translate(\(r.minX) \(r.minY))\" d=\"\(pathString(clip.path))\"/></clipPath>"
                    attr = "clip-path=\"url(#c\(nextID))\""
                case .scroll(let scroll):
                    nextID += 1
                    let v = scroll.viewport
                    svg += "<clipPath id=\"c\(nextID)\"><rect x=\"\(v.minX)\" y=\"\(v.minY)\" width=\"\(v.width)\" height=\"\(v.height)\"/></clipPath>"
                    attr = "clip-path=\"url(#c\(nextID))\""
                    scrollOffset = scroll.offset
                    if scroll.isClipDisabled { attr = "" }
                case .shadow(let shadow):
                    attr = filter("<feDropShadow dx=\"\(shadow.offset.width)\" dy=\"\(shadow.offset.height)\" stdDeviation=\"\(shadow.radius/2)\" flood-color=\"\(shadow.color)\"/>")
                case .blur(let blur):
                    attr = filter("<feGaussianBlur stdDeviation=\"\(blur.radius/2)\"/>")
                case .colorMatrix: discarded.insert("color matrix")
                case .mask: discarded.insert("mask")
                case .compositingGroup: break
                }
                svg += "<g \(attr)>"
                if scrollOffset != .zero { svg += "<g transform=\"translate(\(-scrollOffset.x) \(-scrollOffset.y))\">" }
                record(children)
                if scrollOffset != .zero { svg += "</g>" }
                svg += "</g>"
            }
        }
    }
}
