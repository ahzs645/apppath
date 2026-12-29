import Foundation
import UIKit
import OpenUIKit

// A self-contained control check. The bar and its events come from PGMaps.
// The explanatory labels and the tap target below belong to this test.
@main struct BarTest {
    @MainActor static func main() throws {
        // Linux has no Apple outline fonts. Supply the documented open font
        // fallback for glyphs missing from OpenUIKit's measured tables.
        let prefix = ProcessInfo.processInfo.environment["DEJAVU_DIR"] ?? "/usr/share/fonts/truetype/dejavu"
        OpenUIKitRuntime.fontPaths = [
            "system": prefix+"/DejaVuSans.ttf",
            "medium": prefix+"/DejaVuSans-Bold.ttf",
            "semibold": prefix+"/DejaVuSans-Bold.ttf",
            "bold": prefix+"/DejaVuSans-Bold.ttf"
        ]
        OpenUIKitRuntime.systemFontCut = .iOS
        OpenUIKitRuntime.imageScreenScale = 2
        let folder = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
        let window = UIWindow(frame: CGRect(x: 0, y: 0, width: 402, height: 874))
        window.backgroundColor = .white
        window.makeKeyAndVisible()
        func label(_ text:String, _ top:CGFloat, _ size:CGFloat, bold:Bool = false) -> UILabel {
            let l = UILabel(frame: CGRect(x:24, y:top, width:354, height:size*1.4))
            l.font = bold ? .boldSystemFont(ofSize:size) : .systemFont(ofSize:size)
            l.text = text
            l.textColor = .black
            window.addSubview(l)
            return l
        }
        _ = label("PGMaps", 78, 34, bold:true)
        _ = label("Swift tab test", 141, 22)
        _ = label("Tap an icon at the bottom to update", 183, 17)
        _ = label("the label through the tab bar delegate.", 206, 17)
        _ = label("Selected section", 262, 13)
        let heading = label("Explore", 293, 28, bold:true)
        _ = label("UIKit checks", 355, 18, bold:true)
        let r = actionResults()
        _ = label("Primary action events   \(r["buttonCalls"] ?? -1) of 2", 397, 17)
        _ = label("Text events   \(r["onEditingEvent"] ?? -1) of 1", 421, 17)
        _ = label("Navigation   \(r["navigation"] ?? -1) of 1", 445, 17)
        var actualTaps = 0
        let button = UIButton(type: .system, primaryAction: UIAction(title:"Tap to count"){ _ in actualTaps += 1 })
        button.frame = CGRect(x:24,y:498,width:130,height:48)
        window.addSubview(button)
        let tapCount = label("0 taps", 555,17)
        let module = MapTabsView()
        module.tabs = mapItems
        module.selectedTab = "explore"
        let bar = module.bar
        bar.frame = CGRect(x:0, y:755, width:402,height:83)
        window.addSubview(bar)
        window.layoutIfNeeded()
        // OpenUIKit draws the normal item image even in the selected state.
        // In the optional second run, resolve the desired artwork on change.
        func applyIcons() throws {
            guard CommandLine.arguments.count == 3, let items = bar.items else { return }
            let art = URL(fileURLWithPath: CommandLine.arguments[2], isDirectory: true)
            for item in items {
                let key = mapItems[item.tag]["ios"]! + (item === bar.selectedItem ? ".fill" : "")
                let imageData = try Data(contentsOf: art.appendingPathComponent(key+".png"))
                guard let image = UIImage(data: Array(imageData), scale: 3) else { throw Failure.image }
                item.image = image
            }
            bar.items = items
            window.layoutIfNeeded()
        }
        try applyIcons()
        func send(_ x:CGFloat, _ y:CGFloat, _ time:Double) {
            let point = CGPoint(x:x, y:y)
            window.sendTouch(.began, at:point, timestamp:time)
            window.sendTouch(.ended, at:point, timestamp:time+0.09)
            window.layoutIfNeeded()
        }
        func capture(_ id:String) throws {
            let data = UIRenderer.render(window,scale:2).pngData()
            try Data(data).write(to:folder.appendingPathComponent(id+".png"))
        }
        try capture("explore")
        send(85,522,1)
        send(85,522,2)
        tapCount.text = "\(actualTaps) taps"
        print("Button touches", actualTaps)
        for (i, x) in [158,244,330,72].enumerated() {
            send(CGFloat(x),787,Double(i+3))
            let key = module.event ?? "none"
            let expected = mapItems[(i+1)%4]["id"]!
            print("Tab", x, expected, key, bar.selectedItem?.tag ?? -1)
            guard key == expected, bar.selectedItem?.tag == (i+1)%4 else {
                try capture("failed")
                throw Failure.touch
            }
            module.selectedTab = key
            try applyIcons()
            heading.text = key.capitalized
            try capture("selected-"+key)
        }
    }
    enum Failure: Error { case touch, image }
}
