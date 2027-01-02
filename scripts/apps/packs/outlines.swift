// Reads the shapes of the symbols of this Mac, for a pack that stays on it. See PACKS.md.
//   outlines <names file> <out file>
// Out: one line of JSON for each symbol:
//   frames  for the weights ultralight, regular and black: [w,h,baseline,x,y,w,h]. The first are the
//           frame that a layout sees, which a badge can be outside of. The last four are the part that
//           fills the space when the symbol is resizable.
//   shapes  for the same weights, the paths, from the top left of the frame
//   parts   the layers from the back, [mono,hierarchical,multicolor,level,colour,shape or parts].
//           The first three are 0 when this way does not have the layer, and 1 when the layer is cut out of those before it, plus 2 when it is drawn.
//   mode    how it is drawn when nobody asks for a mode: 1 mono, 3 hierarchical, as AppKit counts them
// Numbers are for a size of 1000 points. Apple does not document the names `vectorGlyph`,
// `monochromeLayers`, `isEraserLayer` and the others here, so a new macOS may need another way.
import AppKit

typealias GetPath = @convention(c) (AnyObject, Selector) -> Unmanaged<CGPath>?
struct Glyph { let shapes: [String], parts: [Any], frame: [CGFloat], mode: Int }

func short(_ v: CGFloat) -> String {
    let r = (v * 10).rounded() / 10
    return r == r.rounded() ? "\(Int(r))" : "\(r)"
}

/// Where the left and the top edge of what is drawn are in the frame of `image`.
func corner(_ image: NSImage) -> CGPoint? {
    let scale = 0.4, width = Int(image.size.width * scale) + 1, height = Int(image.size.height * scale) + 1
    guard let to = CGContext(data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: width * 4, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue),
          let pixels = to.data?.assumingMemoryBound(to: UInt8.self) else { return nil }
    // The top of the picture is the top of the bitmap.
    to.translateBy(x: 0, y: CGFloat(height) - image.size.height * scale)
    to.scaleBy(x: scale, y: scale)
    NSGraphicsContext.current = NSGraphicsContext(cgContext: to, flipped: false)
    image.draw(in: CGRect(origin: .zero, size: image.size))
    // How much of the first column and row with anything in it is covered says where the edge is.
    let columns = (0..<width).lazy.map { x in (0..<height).lazy.map { pixels[($0 * width + x) * 4 + 3] }.max() ?? 0 }
    let rows = (0..<height).lazy.map { y in (0..<width).lazy.map { pixels[(y * width + $0) * 4 + 3] }.max() ?? 0 }
    guard let x = columns.firstIndex(where: { $0 > 8 }), let y = rows.firstIndex(where: { $0 > 8 }) else { return nil }
    let edge = { (at: Int, full: UInt8) in (CGFloat(at) + 1 - CGFloat(full) / 255) / scale }
    return CGPoint(x: edge(x, columns[x]), y: edge(y, rows[y]))
}

func shape(_ layer: NSObject) -> CGPath? {
    let name = NSSelectorFromString("shape")
    guard layer.responds(to: name) else { return nil }
    return unsafeBitCast(layer.method(for: name), to: GetPath.self)(layer, name)?.takeUnretainedValue()
}

func read(_ name: String, _ weight: NSFont.Weight) -> Glyph? {
    let style = NSImage.SymbolConfiguration(pointSize: 1000, weight: weight, scale: .medium)
    guard let image = NSImage(systemSymbolName: name, accessibilityDescription: nil)?.withSymbolConfiguration(style),
          let symbol = image.representations.first, symbol.responds(to: NSSelectorFromString("vectorGlyph")),
          let glyph = symbol.value(forKey: "vectorGlyph") as? NSObject,
          let layers = glyph.value(forKey: "monochromeLayers") as? [NSObject],
          let inner = (glyph.value(forKey: "alignmentRect") as? NSValue)?.rectValue,
          let corner = corner(image) else { return nil }
    let hierarchical = glyph.value(forKey: "hierarchicalLayers") as? [NSObject] ?? []
    let multicolor = glyph.value(forKey: "multicolorLayers") as? [NSObject] ?? []
    let levels = glyph.value(forKey: "hierarchyLevels") as? [Int] ?? []
    let names = glyph.value(forKey: "multicolorLayerColorNames") as? [String] ?? []
    var shapes: [CGPath] = []
    func does(_ layer: NSObject) -> Int {
        (layer.value(forKey: "isEraserLayer") as? Bool == true ? 1 : 0) + (layer.value(forKey: "opacity") as? Double ?? 1 > 0 ? 2 : 0)
    }
    func part(_ layer: NSObject) -> Any? {
        if let path = shape(layer), !path.isEmpty {
            shapes.append(path)
            return shapes.count - 1
        }
        let inside = (layer.value(forKey: "sublayers") as? [NSObject] ?? []).compactMap { one in
            part(one).map { [does(one), does(one), does(one), 0, "", $0] as [Any] }
        }
        return inside.isEmpty ? nil : inside
    }
    func level(_ at: Int) -> Int { levels.count == hierarchical.count ? levels[at] : 0 }
    func color(_ at: Int) -> String {
        guard names.count == multicolor.count else { return "" }
        let name = names[at] == "custom" ? sample(glyph, at, image.size) ?? "" : names[at]
        // Glass is see-through: `tintColor@30` is 30%.
        let strong = multicolor[at].value(forKey: "opacity") as? Double ?? 1
        return strong > 0 && strong < 1 ? (name.isEmpty ? "tintColor" : name) + "@" + short(strong * 100) : name
    }
    // The other ways to draw it mostly have the same shapes in the same order. Otherwise they have
    // parts of their own, which the first way does not draw.
    func same(_ others: [NSObject]) -> Bool {
        others.count == layers.count && zip(others, layers).allSatisfy { shape($0)?.boundingBoxOfPath == shape($1)?.boundingBoxOfPath }
    }
    let (levelsToo, colorsToo) = (same(hierarchical), same(multicolor))
    var parts = layers.enumerated().compactMap { at, layer -> [Any]? in
        part(layer).map { [
            does(layer), levelsToo ? does(hierarchical[at]) : 0, colorsToo ? does(multicolor[at]) : 0,
            levelsToo ? level(at) : 0, colorsToo ? color(at) : "", $0,
        ] }
    }
    if !levelsToo {
        parts += hierarchical.enumerated().compactMap { at, layer in part(layer).map { [0, does(layer), 0, level(at), "", $0] } }
    }
    if !colorsToo {
        parts += multicolor.enumerated().compactMap { at, layer in part(layer).map { [0, 0, does(layer), 0, color(at), $0] } }
    }
    // What is drawn starts where the first shape that can be seen does.
    let seen = parts.filter { ($0[0] as! Int) & 2 > 0 }.flatMap { all($0[5]) }.map { shapes[$0].boundingBoxOfPath }
    let box = seen.reduce(CGRect.null) { $0.union($1) }
    guard !box.isNull else { return nil }
    let (dx, dy) = (corner.x - image.alignmentRect.minX - box.minX, corner.y - box.minY)
    let at = { (p: CGPoint) in "\(short(p.x + dx)) \(short(p.y + dy))" }
    let text = shapes.map { path -> String in
        var out = ""
        path.applyWithBlock { element in
            let p = element.pointee.points
            switch element.pointee.type {
            case .moveToPoint: out += "M\(at(p[0]))"
            case .addLineToPoint: out += "L\(at(p[0]))"
            case .addQuadCurveToPoint: out += "Q\(at(p[0])) \(at(p[1]))"
            case .addCurveToPoint: out += "C\(at(p[0])) \(at(p[1])) \(at(p[2]))"
            case .closeSubpath: out += "Z"
            @unknown default: break
            }
        }
        return out
    }
    return Glyph(shapes: text, parts: parts, frame: [
        image.alignmentRect.width, image.size.height, image.alignmentRect.minY,
        inner.minX, image.size.height - inner.maxY, inner.width, inner.height,
    ], mode: glyph.value(forKey: "preferredRenderingMode") as? Int ?? 1)
}

/// The shapes in a part, also those of the parts inside of it that are drawn.
func all(_ part: Any) -> [Int] {
    if let one = part as? Int { return [one] }
    return (part as? [[Any]] ?? []).filter { ($0[0] as! Int) & 2 > 0 }.flatMap { all($0[5]) }
}

/// The colour `#rrggbb` of a layer that has one without a name.
func sample(_ glyph: NSObject, _ layer: Int, _ size: CGSize) -> String? {
    let name = NSSelectorFromString("drawMulticolorLayerAtIndex:inContext:withColorResolver:")
    let scale = 0.1, width = Int(size.width * scale) + 1, height = Int(size.height * scale) + 1
    guard glyph.responds(to: name),
          let to = CGContext(data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: width * 4, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue),
          let pixels = to.data?.assumingMemoryBound(to: UInt8.self) else { return nil }
    to.scaleBy(x: scale, y: scale)
    typealias Draw = @convention(c) (AnyObject, Selector, Int, CGContext, AnyObject?) -> Void
    unsafeBitCast(glyph.method(for: name), to: Draw.self)(glyph, name, layer, to, nil)
    guard let at = (0..<width * height).max(by: { pixels[$0 * 4 + 3] < pixels[$1 * 4 + 3] }), pixels[at * 4 + 3] > 0 else { return nil }
    return "#" + (0..<3).map { String(format: "%02x", min(255, Int(pixels[at * 4 + $0]) * 255 / Int(pixels[at * 4 + 3]))) }.joined()
}

let words = CommandLine.arguments
let names = try String(contentsOfFile: words[1], encoding: .utf8).split(separator: "\n").map(String.init)
var lines: [String] = []
for name in names {
    autoreleasepool {
        let all = [NSFont.Weight.ultraLight, .regular, .black].compactMap { read(name, $0) }
        guard all.count == 3 else { return }
        let line: [String: Any] = ["name": name, "frames": all.map(\.frame), "shapes": all.map(\.shapes), "parts": all[1].parts, "mode": all[1].mode]
        if let data = try? JSONSerialization.data(withJSONObject: line) { lines.append(String(decoding: data, as: UTF8.self)) }
    }
}
try (lines.joined(separator: "\n") + "\n").write(toFile: words[2], atomically: true, encoding: .utf8)
