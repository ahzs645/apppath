import Foundation
import SwiftUI

// Send only event data to the live Swift scene. All button IDs and the
// hierarchy they refer to are allocated by SwiftUILinux on each render.
@main struct SceneLab {
    static func main() {}
}

private var active: PreviewSession?
private var output = [UInt8]()
private let capacity = 8192
private let input = UnsafeMutablePointer<UInt8>.allocate(capacity: capacity)

private func encode(_ scene: String) -> Int32 {
    output = Array(scene.utf8)
    return Int32(output.count)
}

@_cdecl("sceneStart")
public func sceneStart(_ cards: Int32) -> Int32 {
    let session = cards == 1 ? PreviewSession(factory:{ TCGerRoot() }) : PreviewSession(factory:{ ContentView() })
    active = session
    return encode(session.renderJSON())
}

@_cdecl("sceneInput")
public func sceneInput() -> UnsafeMutablePointer<UInt8> { input }

@_cdecl("sceneEvent")
public func sceneEvent(_ count: Int32) -> Int32 {
    guard let session = active, count > 0, count <= capacity else { return 0 }
    let bytes = UnsafeBufferPointer(start: input,count:Int(count))
    return encode(session.handleJSON(String(decoding:bytes,as:UTF8.self)))
}

@_cdecl("sceneBytes")
public func sceneBytes() -> UnsafePointer<UInt8>? {
    output.withUnsafeBufferPointer { $0.baseAddress }
}
