// Send events to the preview framework, then validate the returned render tree.
import Foundation
import SwiftUI

@main struct SceneChecks {
    static func main() throws {
        let session = PreviewSession(factory: { ContentView() })
        let dir = URL(fileURLWithPath:CommandLine.arguments[1])
        func record(_ name: String, expected: String) throws {
            let json = session.lastJSON
            guard json.contains(expected) else { throw BadScene(name:name) }
            try Data(json.utf8).write(to:dir.appendingPathComponent(name + ".json"))
            print("OK",name,expected)
        }
        func tap(_ index: Int, _ label: String) throws {
            let buttons = session.ids(kind:"button")
            guard buttons.indices.contains(index), session.lastJSON.contains(label) else {
                throw BadScene(name:label)
            }
            session.send(type:"tap",id:buttons[index])
        }
        session.renderJSON()
        try record("start",expected:"$42")
        try tap(1,"Add copy")
        try record("copy",expected:"$84")
        try tap(2,"Save stop")
        try record("saved",expected:"Stop 180053 saved")
        try tap(0,"Remove")
        try record("subtract",expected:"$42")
        try tap(2,"Remove stop")
        try record("reset",expected:"Save stop")
        guard !session.lastJSON.contains("Stop 180053 saved") else { throw BadScene(name:"reset") }
    }
    struct BadScene: Error { let name: String }
}
