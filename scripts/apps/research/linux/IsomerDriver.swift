import SwiftUI
import IsomerSwiftUICore
import IsomerSwiftUI
import CoreGraphics

private final class TreePainter: TreeRenderer {
    let semanticNavigation = false
    func render(tree: RenderNode) { Runtime.shared.drawTree(root: tree) }
}

@main struct AppPath {
    @MainActor static func main(){
        let runtime = Runtime()
        Runtime.run(in: runtime) {
            let host = RecordingHost()
            var positions: [String: CGRect] = [:]
            host.onText = { if positions[$0] == nil { positions[$0] = $1 } }
            Renderer.bind(TreePainter())
            let taps: [String]
            if CommandLine.arguments.last == "cards" {
                runtime.installRootView { TCGerRoot() }
                taps = ["First editions", "+", "‹ Back", "Collections", "Trade binder", "‹ Back", "Settings"]
            } else {
                runtime.installRootView { ContentView() }
                taps = ["Add copy", "Save stop", "Remove", "Remove stop"]
            }
            runtime.start(host: host, width: 402, height: 874)
            host.time = 1
            runtime.renderFrame()
            @MainActor func printFrame(_ name: String) {
                print("== " + name + " ==")
                print(host.output)
            }
            @MainActor func tap(_ label: String) {
                guard let rect = positions[label] else {
                    preconditionFailure("Missing label " + label)
                }
                positions.removeAll()
                for phase in [0, 1] {
                    runtime.pointerEvent(kind: phase, x: Double(rect.midX), y: Double(rect.midY))
                }
                host.time += 0.5
                runtime.renderFrame()
                printFrame(label)
            }
            printFrame("Start")
            for label in taps { tap(label) }
        }
    }
}
