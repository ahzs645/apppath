// PGMaps supplies the Swift tab methods. UIKitWeb supplies the bar, selection
// actions and sheet sizes. The host draws browser-accessible hit targets and
// supplies vectors for symbols the Wasm painter cannot resolve.
import UIKit
import JavaScriptKit

@MainActor
enum MapControls {
    static func install(on api: JSObject) -> [JSClosure] {
        let tabs = JSClosure { args in
            let result = JSObject.global.Object.function!.new()
            let ok = MainActor.assumeIsolated {
                guard let spec = args.first?.object, let items = spec.items.object,
                      let count = items.length.number, (1...12).contains(count),
                      let width = spec.width.number, width.isFinite, width > 0 else { return false }
                let view = MapTabsView()
                view.tabs = (0..<Int(count)).compactMap { index -> [String: String]? in
                    guard let item = items[index].object, let id = item.id.string,
                          let title = item.title.string, let image = item.ios.string else { return nil }
                    return ["id": id, "title": title, "ios": image]
                }
                view.selectedTab = spec.selected.string ?? ""
                let bar = view.bar
                guard let entries = bar.items, entries.count == Int(count) else { return false }
                bar.frame = CGRect(x: 0, y: 0, width: width, height: 83)
                bar.layoutIfNeeded()
                let controls = bar.subviews.compactMap { $0 as? UIControl }
                guard controls.count == entries.count else { return false }
                if let tapped = spec.tap.number, tapped >= 0, tapped < count {
                    controls[Int(tapped)].sendActions(for: .primaryActionTriggered)
                }
                let frame = bar.platterFrame
                result.width = .number(Double(frame.width))
                result.height = .number(Double(frame.height))
                result.buttonWidth = .number(Double(bar.buttonWidth))
                result.pitch = .number(Double(bar.buttonPitch))
                result.selected = .number(Double(bar.selectedItem?.tag ?? -1))
                if let event = view.event { result.event = .string(event) }
                let labels = JSObject.global.Array.function!.new()
                for entry in entries {
                    let item = JSObject.global.Object.function!.new()
                    item.label = .string(entry.accessibilityLabel ?? "")
                    item.identifier = .string(entry.accessibilityIdentifier ?? "")
                    _ = labels.push!(item)
                }
                result.items = .object(labels)
                return true
            }
            return ok ? .object(result) : .undefined
        }
        let detent = JSClosure { args in
            let value = MainActor.assumeIsolated { () -> Double? in
                guard args.count == 2, let maximum = args[1].number,
                      maximum.isFinite, maximum > 0 else { return nil }
                let context = SheetContext(maximum: CGFloat(maximum))
                let size: UISheetPresentationController.Detent
                switch args[0].string {
                case "medium": size = .medium()
                case "large": size = .large()
                default:
                    guard let height = args[0].number, height.isFinite, height > 0 else { return nil }
                    size = .custom(identifier: .init("apppath-height")) { min(CGFloat(height), $0.maximumDetentValue) }
                }
                guard let height = size.resolvedValue(in: context) else { return nil }
                return Double(height)
            }
            return value.map(JSValue.number) ?? .undefined
        }
        api.mapTabs = tabs.jsValue
        api.detentHeight = detent.jsValue
        return [tabs, detent]
    }

    private final class SheetContext: UISheetPresentationControllerDetentResolutionContext {
        let maximumDetentValue: CGFloat
        var containerTraitCollection: UITraitCollection { UIScreen.main.traitCollection }
        init(maximum: CGFloat) { self.maximumDetentValue = maximum }
    }
}
