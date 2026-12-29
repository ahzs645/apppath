// React owns the screen state and measures each control. UIKitWeb owns its view,
// drawing, and target/action dispatch. Only the web host touches the DOM.
import UIKit
import WebGraphics
import WebGraphicsCanvas
import JavaScriptKit
import JavaScriptEventLoop

@main
struct Bridge {
    static func main() {
        JavaScriptEventLoop.installGlobalExecutor()
        MainActor.assumeIsolated { install() }
    }

    @MainActor private static var buttons: [Int: UIButton] = [:]
    @MainActor private static var callbacks: [JSClosure] = []

    // Canvas2DTextEngine caches widths by UIKit font and text before the
    // browser applies tracking, numeric variants and the exact CSS weight.
    // Share that cache only among labels with the same browser font.
    private struct LabelFont: Hashable {
        let size, weight: Double
        let family, style, spacing, numerals: String?
    }
    @MainActor private static var labelEngines: [LabelFont: Canvas2DTextEngine] = [:]

    @MainActor private static func engine(for font: LabelFont, measuringWith context: JSObject) -> Canvas2DTextEngine {
        if let cached = labelEngines[font] { return cached }
        // Keep the number of independent caches bounded for animated styles.
        if labelEngines.count >= 64 { labelEngines.remove(at: labelEngines.startIndex) }
        let engine = Canvas2DTextEngine(context: context, bridge: JSObject.global.__swiftuiweb.object!)
        labelEngines[font] = engine
        return engine
    }

    @MainActor private static func install() {
        let window = JSObject.global
        let document = window.document.object!
        let painter = document.createElement!("script").object!
        painter.textContent = .string(PainterScript.source)
        _ = document.head.object!.appendChild!(painter)
        let context = document.createElement!("canvas").object!.getContext!("2d").object!
        let scene = UIKitScene.shared
        scene.textEngine = Canvas2DTextEngine(context: context, bridge: window.__swiftuiweb.object!)
        scene.configureScreen(size: CGSize(width: 402, height: 874), scale: 2)
        let api = window.Object.function!.new()
        api.name = .string(UIKitWebMarker.implementation)
        let paint = JSClosure { args in
            .boolean(MainActor.assumeIsolated {
                draw(args[0].object!, into: args[1].object!, measuringWith: context)
            })
        }
        let press = JSClosure { args in
            .boolean(MainActor.assumeIsolated {
                let id = Int(args[0].number!)
                guard let button = buttons[id], button.isEnabled else { return false }
                button.sendActions(for: .primaryActionTriggered)
                return true
            })
        }
        let release = JSClosure { args in
            MainActor.assumeIsolated {
                buttons[Int(args[0].number!)] = nil
            }
            return .undefined
        }
        callbacks = [paint, press, release] + MapControls.install(on: api)
        api.paint = paint.jsValue
        api.press = press.jsValue
        api.release = release.jsValue
        window.appPathUIKit = .object(api)
    }

    @MainActor private static func draw(_ spec: JSObject, into context: JSObject, measuringWith scratch: JSObject) -> Bool {
        let width = spec.width.number!, height = spec.height.number!, scale = spec.scale.number!
        let size = CGSize(width: width, height: height)
        let color = UIColor(red: spec.red.number!, green: spec.green.number!,
                            blue: spec.blue.number!, alpha: spec.alpha.number!)
        let kind = spec.kind.string!
        let scene = UIKitScene.shared
        let previous = scene.textEngine
        defer { if kind == "UILabel" { scene.textEngine = previous } }
        let view: UIView
        switch kind {
        case "UILabel":
            let label = UILabel()
            label.text = spec.text.string
            label.textColor = color
            let weight = spec.weight.number ?? 400, fontSize = spec.fontSize.number!
            let font = LabelFont(size: fontSize, weight: weight, family: spec.fontFamily.string,
                                 style: spec.fontStyle.string, spacing: spec.letterSpacing.string,
                                 numerals: spec.fontVariantNumeric.string)
            scene.textEngine = engine(for: font, measuringWith: scratch)
            let fontWeight: UIFont.Weight = weight >= 800 ? .heavy : weight >= 700 ? .bold :
                weight >= 600 ? .semibold : weight >= 500 ? .medium : .regular
            label.font = .systemFont(ofSize: fontSize, weight: fontWeight)
            label.textAlignment = spec.align.string == "center" ? .center :
                spec.align.string == "right" ? .right : .left
            label.numberOfLines = Int(spec.lines.number!)
            if label.numberOfLines == 1 {
                label.adjustsFontSizeToFitWidth = true
                label.minimumScaleFactor = 0.88
            } else {
                label.lineBreakMode = .byWordWrapping
                // Keep the browser's wrapping for long copy that needs more space than its layout box.
                if label.sizeThatFits(CGSize(width: width, height: 10000)).height > height + 2 {
                    return false
                }
            }
            view = label
        case "UIButton":
            let id = Int(spec.id.number!)
            let button = buttons[id] ?? UIButton(type: .custom)
            if buttons[id] == nil {
                button.addAction(UIAction { _ in
                    _ = JSObject.global.appPathUIKit.object?.activate?(id)
                }, for: .primaryActionTriggered)
                buttons[id] = button
            }
            button.isEnabled = !(spec.disabled.boolean ?? false)
            button.accessibilityLabel = spec.title.string
            view = button
        default:
            view = UIView()
        }
        if kind != "UILabel" {
            view.backgroundColor = color
            view.layer.cornerRadius = min(spec.radius.number ?? 0, min(width, height) / 2)
        }
        let tree = UIKitHostedTree()
        defer { tree.dismantle() }
        tree.setRootView(view)
        tree.layout(size: size)
        var list = DisplayList()
        tree.paint(into: &list, context: PaintContext(origin: .zero, scale: scale))
        let encoded = DisplayListEncoder.encode(list, font: DisplayListEncoder.cssFont)
        let strings = JSObject.global.Array.function!.new()
        for string in encoded.strings { _ = strings.push!(string) }
        _ = JSObject.global.__swiftuiweb.object!.paint!(
            context, JSTypedArray<Double>(encoded.ops), strings, scale, width, height,
            JSObject.global.Array.function!.new())
        return !encoded.ops.isEmpty || kind == "UIButton"
    }
}
