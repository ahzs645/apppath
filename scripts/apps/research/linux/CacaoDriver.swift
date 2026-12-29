import SwiftUI
import CacaoRender
import Cacao
import Foundation

@main struct Driver {
    enum Failure: Error { case missing(String), unchanged(String) }

    @MainActor static func main() throws {
        let dir = URL(fileURLWithPath: CommandLine.arguments[1],isDirectory:true)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        #if CARDS
        let graph = ViewGraph(rootView: TCGerRoot())
        let journey = [("First editions","Sunburst"),("+","3"),("‹ Back","143"),
                       ("Collections","Trade binder"),("Trade binder","North Star"),("‹ Back","3 cards"),("Settings","Show pricing")]
        #else
        let graph = ViewGraph(rootView: ContentView())
        let journey = [("Add copy","$84"),("Save stop","180053 saved"),("Remove","$42"),("Remove stop","180053")]
        #endif
        let size = CGSize(width:402,height:874)
        var frame = Snapshot()
        @MainActor func capture(_ i:Int) throws {
            graph.layout(in:size)
            graph.advanceAnimations(to:graph.time+1.0)
            graph.layout(in:size)
            frame = Snapshot()
            frame.record(graph.displayList())
            print("Frame", i, frame.labels.map(\.0).joined(separator:" | "))
            print("Omitted effects or content",frame.discarded.sorted())
            try (frame.svg+"</svg>").write(to:dir.appendingPathComponent("step-\(i).svg"),atomically:true,encoding:.utf8)
            let positioned = frame.labels.map { ["title":$0.0,"rect":NSStringFromRect($0.1)] }
            try JSONSerialization.data(withJSONObject:positioned, options:[.prettyPrinted,.sortedKeys])
                .write(to:dir.appendingPathComponent("step-\(i).json"))
        }
        try capture(0)
        for (index, step) in journey.enumerated() {
            let (label, expected) = step
            guard let pair = frame.labels.first(where:{ $0.0 == label }) else { throw Failure.missing(label) }
            let center = CGPoint(x:pair.1.midX, y:pair.1.midY)
            print("Tap", label, "at", center)
            let t = graph.time
            graph.pointer(.began,at:center,time:t+0.1)
            graph.pointer(.ended,at:center,time:t+0.2)
            try capture(index+1)
            if !expected.isEmpty && !frame.labels.contains(where:{$0.0.contains(expected)}) {
                throw Failure.unchanged(label)
            }
            #if CARDS
            let values = frame.labels.map(\.0)
            if index < 2 {
                guard let start = values.firstIndex(of:"Sunburst"), values[start+3] == (index == 0 ? "2":"3")
                    else { throw Failure.unchanged("Sunburst stepper") }
            } else if index == 2 {
                guard values.contains("$143.00"), values.contains("13"), values.contains("$104.00")
                    else { throw Failure.unchanged("Dashboard") }
            } else if index == 4 {
                guard ["Twilight","North Star","Tempest"].allSatisfy({values.contains($0)})
                    else { throw Failure.missing("Trade binder cards") }
            }
            #endif
            if label == "Remove stop" && frame.labels.contains(where:{$0.0.contains("180053 saved")}) {
                throw Failure.unchanged(label)
            }
        }
    }
}
