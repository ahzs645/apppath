"""Run with python3 -B scripts/apps/research/test-swift-ax.py.

The syntax test uses SWIFTC or the same Swift 6 toolchain as source-swift.py.
It parses the fixture as text. No TCGer checkout or WebAssembly build is needed.
"""
import os
from pathlib import Path
import tempfile
import unittest

from swift_ax import call_sites, identifiers, snapshot
from swift_ax_build import check_outputs


class CallSiteTests(unittest.TestCase):
    def test_parser(self):
        prelude = '''import SwiftUI
// .accessibilityIdentifier("comment")
let sample = #"""
  .accessibilityIdentifier("quotation")
  """#
let caption = "Tête-à-tête 🗺"
struct Sample: View {
    var body: some View {
        Text(caption)
            .accessibilityLabel("keep me")
            . /* decoration */ '''
        first = 'accessibilityIdentifier("a")\n            .\n            '
        second = 'accessibilityIdentifier("b", isEnabled: false)\n    }\n}\n'
        source = prelude + first + second
        docs = {"Demo.swift": source, "Plain.swift": 'let accessibilityIdentifier = "abc"\n'}
        offsets = call_sites(docs, None)
        self.assertEqual(offsets["Plain.swift"], [])
        self.assertEqual(offsets["Demo.swift"], [len(prelude.encode()), len((prelude + first).encode())])
        edited = identifiers(source, offsets["Demo.swift"])
        self.assertTrue(edited.startswith(prelude))
        self.assertIn('appPathLayoutIdentifier("b", isEnabled: false)', edited)
        self.assertIn('appPathLayoutIdentifier("a")', edited)
        self.assertNotIn('func accessibilityIdentifier', edited)
        self.assertIn('layoutValue(key:', edited)
        with self.assertRaises(ValueError):
            identifiers(edited, offsets["Demo.swift"])

    def test_offsets(self):
        source = 'import SwiftUI\nText("a").accessibilityIdentifier("a")'
        position = source.index("accessibilityIdentifier")
        self.assertEqual(identifiers(source, []), source)
        for bad in [[0], [-1], [position + 1], [position, position], [position, 12]]:
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                identifiers(source, bad)
        with self.assertRaisesRegex(ValueError, "changed"):
            identifiers(" " + source, [position])

    def test_snapshot(self):
        source = r'''
    public func accessibilityJSON() -> String {
        func walk(_ n: _SCLayoutNode, inControl: Bool) {
            if let value { j.raw(",\"value\":"); j.str(value) }
        }
    }
'''
        hook = snapshot(source)
        self.assertIn("defer {", hook)
        self.assertIn("identifierPath.removeLast()", hook)
        self.assertIn("directIdentifier = parentIdentifier", hook)
        self.assertIn("ownIdentifier != identifierPath.last", hook)
        self.assertNotIn("accessibilityIdentifier(", hook)
        with self.assertRaises(ValueError):
            snapshot(source + source)

    def test_staging_validation(self):
        with tempfile.TemporaryDirectory() as temp:
            folder = Path(temp)
            src, obj = folder / 'Demo.swift', folder / 'Demo.o'
            src.write_text("demo")
            obj.write_bytes(b"example")
            os.utime(src, (1, 1))
            (folder / ".apppath-ax").write_text("stamp")
            (folder / "files").write_text(str(src) + "\n")
            (folder / "apps.rsp").write_text(str(obj) + "\n")
            def verify():
                check_outputs(folder, 'stamp', [src], [obj], {'Demo': 'demo'})

            verify()
            os.utime(obj, (0, 0))
            with self.assertRaisesRegex(ValueError, "stale"):
                verify()
            src.write_bytes(b"demo\r\n")
            with self.assertRaisesRegex(ValueError, "Demo.swift"):
                verify()


if __name__ == "__main__":
    unittest.main()
