"""Carry app-local identifiers into the private SDK's accessibility snapshot.

No new layout nodes, hit surfaces or spoken labels. Container identifiers are
kept distinct from identifiers attached to each specific control. Consumers
must still check visibility and uniqueness before selecting a target.

SwiftAnywhere 0.1.0 is compiled without library evolution. Replacing the
public accessibilityIdentifier methods with a different opaque result can
break callers already compiled with the original Self layout. Leave the
public methods intact. Compile the small private extension into each app
file that uses it and only add read access to the SDK's snapshot function.
"""
import json
from pathlib import Path
import runpy
import subprocess
import tempfile


def once(source, old, new):
    if source.count(old) != 1:
        raise ValueError(f"Check SwiftAnywhere 0.1.0 AX hook for {old}")
    return source.replace(old, new)


def call_sites(sources, compiler):
    """Use the same host Swift parser as the view inventory. Never run the app sources."""
    audit = runpy.run_path(str(Path(__file__).parent / "walk/source-swift.py"))
    with tempfile.TemporaryDirectory(prefix="app-identifiers-") as temp:
        visitor = audit["compile_visitor"](Path(temp), compiler)
        rows = json.loads(subprocess.check_output([visitor, "--identifier-calls"],
                                                  input=json.dumps(sources).encode()))
    if sorted(sources) != sorted(r["file"] for r in rows) or any(r["errors"] for r in rows):
        raise ValueError("Check syntax in the staged identifier call sites")
    return {r["file"]: r["offsets"] for r in rows}


def identifiers(source, offsets):
    """Patch only parser-confirmed bytes. Swift's offsets count UTF-8 bytes."""
    if not offsets:
        return source
    if "appPathLayoutIdentifier" in source or "AppPathLayoutID" in source:
        raise ValueError("Expected unmodified app input")
    if offsets != sorted(set(offsets)):
        raise ValueError("Invalid identifier positions")
    name = b"accessibilityIdentifier"
    raw = source.encode()
    for i in reversed(offsets):
        if i <= 0 or raw[i:i+len(name)] != name:
            raise ValueError("The staged source changed after parsing")
        raw = raw[:i] + b"appPathLayoutIdentifier" + raw[i+len(name):]
    patched = raw.decode()
    if "import SwiftUI" not in source:
        raise ValueError("Expected an app view with a SwiftUI import")
    return patched + '''
private enum AppPathLayoutID: LayoutValueKey {
    static let defaultValue = ""
}

private extension View {
    func appPathLayoutIdentifier(_ identifier: String, isEnabled: Bool = true) -> some View {
        layoutValue(key: AppPathLayoutID.self,
                    value: isEnabled && !identifier.isEmpty ? "AppPath.UI.id/" + identifier : "")
    }
}
'''


def snapshot(source):
    # Keep ancestry scoped to the current recursive visit, including early
    # returns from text, hidden groups, controls, combined rows and lists.
    start = '    public func accessibilityJSON() -> String {'
    source = once(source, start, start + '''
        var identifierPath: [String] = []
        var directIdentifier: String?
        let appIdentifierPrefix = "AppPath.UI.id/"''')
    marker = '        func walk(_ n: _SCLayoutNode, inControl: Bool) {'
    source = once(source, marker, marker + '''
            let parentIdentifier = directIdentifier
            // Modifier nodes may inherit the child's layout values. Do
            // not repeat one identifier at every intermediate wrapper.
            var ownIdentifier: String?
            for case let tag as String in n.traits.layoutValues.values
                where tag.hasPrefix(appIdentifierPrefix) {
                let id = String(tag.dropFirst(appIdentifierPrefix.count))
                if id.isEmpty { continue }
                if let previous = ownIdentifier, previous != id {
                    ownIdentifier = nil
                    break
                }
                ownIdentifier = id
            }
            let appendIdentifier = ownIdentifier != nil && ownIdentifier != identifierPath.last
            directIdentifier = ownIdentifier
            if appendIdentifier, let ownIdentifier { identifierPath.append(ownIdentifier) }
            defer {
                directIdentifier = parentIdentifier
                if appendIdentifier { identifierPath.removeLast() }
            }''')
    value = r'            if let value { j.raw(",\"value\":"); j.str(value) }'
    return once(source, value, value + r'''
            if let directIdentifier {
                j.raw(",\"identifier\":")
                j.str(directIdentifier)
            }
            if !identifierPath.isEmpty {
                j.raw(",\"identifierPath\":[")
                for (index, token) in identifierPath.enumerated() {
                    if index != 0 { j.raw(",") }
                    j.str(token)
                }
                j.raw("]")
            }''')
