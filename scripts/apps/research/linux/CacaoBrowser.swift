import Cacao
import CacaoRender
import SwiftUI
import Foundation

// This target is a single-threaded WASI reactor. The DOM host reads a
// length-delimited SVG immediately after each render and copies it before
// invoking Swift again. No app data or source strings cross into Swift.
@main struct Browser {
    static func main() {}
}

@MainActor private var root: ViewGraph?
@MainActor private var output = [UInt8]()

@MainActor @_cdecl("labStart")
public func labStart(_ cards: Int32) {
    root = cards != 0 ? ViewGraph(rootView: TCGerRoot(),textEngine:BrowserText()) : ViewGraph(rootView: ContentView(),textEngine:BrowserText())
}

@MainActor @_cdecl("labTap")
public func labTap(_ x: Double, _ y: Double) {
    guard let graph = root else { return }
    let p = CGPoint(x:x, y:y)
    let time = graph.time
    graph.pointer(.began, at:p, time:time + 0.1)
    graph.pointer(.ended, at:p, time:time + 0.2)
}

@MainActor @_cdecl("labScroll")
public func labScroll(_ x: Double, _ y: Double, _ amount: Double) -> Int32 {
    guard let graph = root else { return 0 }
    return graph.scroll(by: CGSize(width:0,height:amount),at:CGPoint(x:x,y:y)) ? 1 : 0
}

@MainActor @_cdecl("labDraw")
public func labDraw() -> Int32 {
    guard let graph = root else { return 0 }
    let size = CGSize(width:402,height:874)
    graph.layout(in:size)
    graph.advanceAnimations(to:graph.time+1)
    graph.layout(in:size)
    var frame = Snapshot()
    frame.record(graph.displayList())
    frame.accessible(graph.accessibilityTree())
    let omitted = frame.discarded.sorted().joined(separator:",")
    output = Array((frame.svg+"<metadata>\(omitted)</metadata></svg>").utf8)
    return Int32(output.count)
}

@MainActor @_cdecl("labBytes")
public func labBytes() -> UnsafePointer<UInt8>? {
    output.withUnsafeBufferPointer { $0.baseAddress }
}
