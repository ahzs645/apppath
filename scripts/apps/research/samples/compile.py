#!/usr/bin/env python3
"""Type-check the sample apps against UIKitWeb and SwiftUIWeb, file by file and
page by page. Nothing of the samples is linked or run. Run setup.sh first.

  python3 -I scripts/apps/research/samples/compile.py [project …] [--save] [--mac]

--mac needs only Xcode, after setup.sh mac. The frameworks are then Mac modules, so that
the samples also have Apple's Objective-C runtime. Without @objc the counts are close.
"""
import json
import re
import shutil
import subprocess
import sys
from collections import Counter, defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
WEB = ROOT / ".runtimes/samples/web-framework"
SCRATCH = WEB / "Examples/SampleCheck/.build/wasm"
STAGE = ROOT / ".runtimes/samples/stage"
OUT = ROOT / "dist/samples"
TARGET = "wasm32-unknown-wasip1"
VERSION = "swift-6.4.4-RELEASE_wasm"
SDK = Path.home() / ".swiftpm/swift-sdks" / (VERSION + ".artifactbundle") / VERSION / TARGET
CHECK = ["-swift-version", "5", "-parse-as-library", "-diagnostic-style", "llvm", "-no-color-diagnostics",
         "-continue-building-after-errors", "-suppress-warnings", "-enable-bare-slash-regex"]
MACROS = ["SwiftUIWebMacros", "SwiftDataMacros", "FoundationModelsMacros"]
SWIFTC = shutil.which("swiftc") or "/opt/swift-6.4.4/usr/bin/swiftc"


def mac_compiler():
    products = WEB / "Examples/SampleCheckMac/.build/out/Products/Debug"
    if not (products / "SwiftUI.swiftmodule").exists():
        sys.exit("Run setup.sh mac first")
    sdk = subprocess.run(["xcrun", "--sdk", "macosx", "--show-sdk-path"], capture_output=True, text=True).stdout.strip()
    command = ["/usr/bin/swiftc", "-typecheck", "-target", "arm64-apple-macos27.0", "-sdk", sdk,
               "-disable-cross-import-overlays", "-module-cache-path", STAGE / "cache", *CHECK, "-I", products]
    for macros in MACROS:
        command += ["-load-plugin-executable", f"{products / macros}#{macros}"]
    return command + includes([(products, "include")])


def includes(more):
    command = []
    for lib, pattern in [
        (WEB, "Packages/UIKitWeb/Sources/UIKitWebCTypes"),
        (WEB, "Packages/UIKitWeb/Sources/UIKitSubmodules/include"),
        (WEB, "Packages/WebGraphics/Sources/*/include"),
        (WEB, "Packages/WebGraphics/Sources/WebGraphicsCType"),
        (WEB, "Sources/*/include"), *more,
    ]:
        for folder in sorted(lib.glob(pattern)):
            if folder.is_dir():
                command += ["-I", folder]
    return command


def compiler():
    if "--mac" in sys.argv:
        return mac_compiler()
    # The flags of scripts/apps/research/release-imports.py, for our own checkout.
    products = SCRATCH / "out/Products/Release-webassembly-wasm32"
    if not (SDK / "WASI.sdk").is_dir() or not (products / "UIKit.swiftmodule").exists():
        sys.exit("Run setup.sh first: it needs the Swift 6.4.4 WebAssembly SDK and builds the frameworks")
    command = [SWIFTC, "-typecheck", "-target", TARGET, "-sdk", SDK / "WASI.sdk",
               "-resource-dir", SDK / "swift.xctoolchain/usr/lib/swift_static", "-static-stdlib", *CHECK, "-I", products]
    for macros in MACROS:
        tool = SCRATCH / "out/Products/Release-linux-x86_64" / macros
        if tool.exists():
            command += ["-load-plugin-executable", f"{tool}#{macros}"]
    return command + includes([
        (SCRATCH, "checkouts/JavaScriptKit/Sources/_C*/include"),
        (WEB, "Packages/Shadows/Sources/*/include"), (products, "include"),
    ])


IMPORT = re.compile(r"^([ \t]*)((?:@\w+(?:\([^)]*\))?[ \t]+)*import[ \t]+(?:struct |class |enum |func |protocol )?([A-Za-z_]\w*)[\w.]*)", re.M)


def without_objc(text):
    """The second pass: UIKitWeb's target has no Objective-C runtime, so @objc and
    #selector hide what else is missing. The line numbers stay the same."""
    text = re.sub(r"@(?:objc(?:\([^)]*\)|Members)?|IBOutlet|IBAction|IBInspectable|IBDesignable|NSManaged)(?=\s)", "", text)
    out, at = [], 0
    for found in re.finditer(r"#selector\(", text):
        if found.start() < at:
            continue
        depth, end = 1, found.end()
        while depth and end < len(text):
            depth += {"(": 1, ")": -1}.get(text[end], 0)
            end += 1
        inner = text[found.end():end - 1]
        out += [text[at:found.start()], 'Selector("x")' + "\n" * inner.count("\n")]
        at = end
    return "".join(out) + text[at:]


# The target-action calls that UIKitWeb has only with an Objective-C runtime. They
# do nothing: this pass asks what else is missing.
TARGET_ACTION = """import UIKit
import Foundation
extension UIControl {
    func addTarget(_ target: Any?, action: Selector, for events: Event) {}
    func removeTarget(_ target: Any?, action: Selector?, for events: Event) {}
}
extension UIGestureRecognizer {
    func addTarget(_ target: Any, action: Selector) {}
}
extension NotificationCenter {
    func addObserver(_ observer: Any, selector: Selector, name: Notification.Name?, object: Any?) {}
    func removeObserver(_ observer: Any, name: Notification.Name?, object: Any?) {}
}
"""
# Also a result of the missing runtime: UIKitWeb makes these initializers required,
# as nothing can create a class by its name.
RUNTIME = re.compile(r"Objective-C|@objc|@IB|'#(?:selector|keyPath)'|'required' (?:initializer|modifier)|find 'setValue'")


def stage(project, files, drop, edit):
    folder = STAGE / project["name"]
    shutil.rmtree(folder, ignore_errors=True)
    top = ROOT / ".sources/samples" / project.get("folder", project["name"])
    result = []
    for file in files:
        text = file.read_text()
        # The browser runs the app's iPhone branch, as UIKitWeb's own apps do.
        text = re.sub(r"\bos\(iOS\)", "true", text)
        text = IMPORT.sub(lambda m: m[1] + "// " + m[2] if m[3] in drop else m[0], text)
        if edit:
            text = without_objc(text)
        copy = folder / file.relative_to(top)
        copy.parent.mkdir(parents=True, exist_ok=True)
        copy.write_text(text)
        result.append(copy)
    if edit:
        copy = folder / "TargetAction.swift"
        copy.write_text(TARGET_ACTION)
        result.append(copy)
    return folder, result


ERROR = re.compile(r"^(/[^\n]+?\.swift):(\d+):\d+: error: (.*)$", re.M)


def check(command, project, files, drop, edit, flags):
    """All errors of a project. One with several modules is checked in their order."""
    units = project.get("modules") or {"Sample": project["sources"]}
    folder, copies = stage(project, files, drop - units.keys(), edit)
    names = [f"-D{flag}" for flag in flags]
    if project.get("mainActor"):
        names += ["-default-isolation", "MainActor"]
    errors = set()
    for unit, sources in units.items():
        mine = [c for c in copies if c.parent == folder or any(c.is_relative_to(folder / s) for s in sources)]
        run = subprocess.run([*command, *names, "-I", folder, "-module-name", unit, *mine], capture_output=True, text=True)
        found = {(str(Path(file).relative_to(folder)), int(line), message)
                 for file, line, message in ERROR.findall(run.stderr) if file.startswith(str(folder))}
        if run.returncode and not found:
            raise RuntimeError(project["name"] + ": " + run.stderr[-1500:])
        errors |= found
        if len(units) > 1:
            emit = [part for part in command if part != "-typecheck"]
            subprocess.run([*emit, *names, "-I", folder, "-module-name", unit, "-emit-module", "-emit-module-path",
                            folder / (unit + ".swiftmodule"), "-Xfrontend",
                            "-experimental-allow-module-with-compiler-errors", *mine], capture_output=True)
    return sorted(errors)


def modules(command, names):
    """Which imports the frameworks have. Each is compiled alone."""
    found = {}
    probe = STAGE / "Probe.swift"
    STAGE.mkdir(parents=True, exist_ok=True)
    for name in sorted(names):
        probe.write_text(f"import {name}\n")
        run = subprocess.run([*command, probe], capture_output=True, text=True)
        found[name] = "no such module" not in run.stderr
    return found


def api(message):
    """The missing name in a compiler message, so that the same gap counts once."""
    for pattern, shape in [
        (r"'#selector' can only|Objective-C interoperability|@objc|@IBAction|@IBOutlet|@IBInspectable|'#keyPath'", "@objc, #selector and outlets"),
        (r"cannot (?:convert|assign) value of type '([^']+)'.* to (?:\w+ )*type '([^']+)'", "{0} given for {1}"),
        (r"argument passed to call that takes no|extra argument.* in call|argument labels? in call", "an initializer or method with these arguments"),
        (r"cannot find (?:type )?'([\w$]+)' in scope", "{0}"),
        (r"(?:value of type|type|reference to member) '([^']+)'(?: has no member| cannot be resolved)? '?(\w+)", "{0}.{1}"),
        (r"has no member '(\w+)'", ".{0}"),
        (r"reference to member '(\w+)' cannot be resolved", ".{0} (unclear type)"),
        (r"extra arguments? (?:at position.*|'([\w]+)').* in call", "argument {0}:"),
        (r"incorrect argument labels? in call \(have '([^']+)'", "arguments {0}"),
        (r"missing arguments? for parameters? (.*) in call", "missing {0}"),
        (r"does not conform to protocol '(\w+)'", "conformance to {0}"),
        (r"method does not override|property does not override|does not override any", "override of a missing member"),
    ]:
        found = re.search(pattern, message)
        if found:
            return re.sub(r"some \w+|<.*>", "…", shape.format(*[g or "" for g in found.groups()]))
    return message[:110]


DECL = re.compile(r"^(?:@\w+(?:\([^)\n]*\))?[ \t]*\n?)*(?:(?:public|private|fileprivate|internal|final|nonisolated|open)\s+)*"
                  r"(?:struct|class|enum|actor|extension|protocol)\s+(\w+)", re.M)


def declarations(folder_files):
    """Top-level types with their lines and text, to say which page an error is in.
    An extension of a system type counts for the code that uses one of its members."""
    own = {m[1] for text in folder_files.values() for m in DECL.finditer(text) if "extension" not in m[0]}
    found, members = defaultdict(list), {}
    for name, text in folder_files.items():
        starts = [(m.start(), m[1]) for m in DECL.finditer(text)]
        for (at, title), following in zip(starts, [*[s for s, _ in starts[1:]], len(text)]):
            body = text[at:following]
            first = text.count("\n", 0, at) + 1
            if title not in own:
                title = f"{title} {name}:{first}"
                members[title] = set(re.findall(r"\b(?:func|var|let|case)\s+(\w+)", body))
            found[title].append((name, first, first + body.count("\n"), body))
    return found, members


def pages(project, texts, errors):
    screens = project["screens"]
    if screens == "LabItem":
        screens = [dict(name=m[0], view=m[2]) for text in texts.values() for m in re.findall(
            r'LabItem\(\s*"([^"]+)",\s*"([^"]+)"[\s\S]*?\)\s*\{\s*(\w+\([^)]*\))\s*\}', text)]
    decls, members = declarations(texts)
    wrong = {title: [api(e[2]) for name, first, last, _ in parts for e in errors
                     if e[0] == name and first <= e[1] < max(last, first + 1)] for title, parts in decls.items()}
    uses = {}
    for title, parts in decls.items():
        body = "\n".join(part[3] for part in parts)
        dotted = set(re.findall(r"\.(\w+)", body))
        uses[title] = ({w for w in re.findall(r"\b[A-Z]\w+", body)} & decls.keys()
                       | {e for e, names in members.items() if names & dotted})
    result = {}
    for screen in screens:
        # The page and every type of the project that it reaches.
        todo, seen = [w for w in re.findall(r"\b[A-Z]\w+", screen["view"]) if w in decls], set()
        # The list of all pages reaches every page, so it is not followed.
        while todo:
            title = todo.pop()
            if title in seen or title in ("Catalog", "RootView", "AboutView") and screen["name"] != title:
                continue
            seen.add(title)
            todo += uses[title]
        result[screen["name"]] = sorted({gap for title in seen for gap in wrong[title]})
    return result


def main():
    only = [a for a in sys.argv[1:] if not a.startswith("-")]
    command = compiler()
    projects = [p for p in json.loads((HERE / "projects.json").read_text()) if not only or p["name"] in only]
    sources = {}
    for project in projects:
        top = ROOT / ".sources/samples" / project.get("folder", project["name"])
        sources[project["name"]] = [f for s in project["sources"] for f in sorted((top / s).rglob("*.swift"))]
    names = {m[2] for files in sources.values() for f in files for m in IMPORT.findall(f.read_text())}
    have = modules(command, names)
    print("Imports without a module:", ", ".join(n for n, ok in have.items() if not ok and not any(n in p.get("modules", {}) for p in projects)) or "none", flush=True)
    report, gaps = [], defaultdict(lambda: [0, set(), set()])
    for project in projects:
        files = sources[project["name"]]
        flags = project.get("flags", [])
        own = {n for f in files for m in IMPORT.findall(f.read_text()) for n in [m[2]]}
        drop = {n for n in own if not have[n]}
        row = {"project": project["name"], "files": len(files),
               "missingModules": sorted(drop - set(project.get("modules", {})))}
        top = ROOT / ".sources/samples" / project.get("folder", project["name"])
        for key, edit in [("asWritten", False), ("withoutObjC", True)]:
            errors = check(command, project, files, drop, edit, flags)
            if edit:
                errors = [e for e in errors if not RUNTIME.search(e[2])]
            bad = {e[0] for e in errors}
            texts = {str(f.relative_to(top)): f.read_text() for f in files}
            drawn = tuple(project.get("draw", project["sources"]))
            shown = pages(project, {n: t for n, t in texts.items() if n.startswith(drawn)}, errors) if project["screens"] else {}
            row[key] = {"errors": len(errors), "filesOk": len(files) - len(bad),
                        "pages": len(shown), "pagesOk": sum(not v for v in shown.values()),
                        "badPages": {k: v for k, v in shown.items() if v},
                        "gaps": Counter(api(e[2]) for e in errors).most_common(),
                        "list": [f"{f}:{n}: {m}" for f, n, m in errors]}
            if edit:
                for file, _, message in errors:
                    gap = gaps[api(message)]
                    gap[0] += 1
                    gap[1].add((project["name"], file))
                    gap[2].add(project["name"])
        report.append(row)
        a, b = row["asWritten"], row["withoutObjC"]
        print(f"{project['name']:<44}{a['filesOk']:>4}/{len(files):<4} files as written ({a['errors']} errors), "
              f"{b['filesOk']:>4}/{len(files):<4} without @objc ({b['errors']})"
              + (f" · pages {a['pagesOk']}, {b['pagesOk']} of {b['pages']}" if b["pages"] else ""), flush=True)
    OUT.mkdir(parents=True, exist_ok=True)
    if not only:
        (OUT / "compile.json").write_text(json.dumps(report, indent=1) + "\n")
    if not only and "--save" in sys.argv:
        path = HERE / "results.json"
        results = json.loads(path.read_text()) if path.exists() else {}
        results["compiledOnMac" if "--mac" in sys.argv else "compiled"] = {row["project"]: {"files": row["files"], **{
            key: {k: row[key][k] for k in ("errors", "filesOk", "pages", "pagesOk")} for key in ("asWritten", "withoutObjC")}}
            for row in report}
        path.write_text(json.dumps(results, indent=2) + "\n")
    print("\nMissing after @objc: errors, files, projects")
    for name, (count, where, who) in sorted(gaps.items(), key=lambda g: (-len(g[1][2]), -len(g[1][1])))[:45]:
        print(f"{count:>5}{len(where):>5}{len(who):>4}  {name}")


if __name__ == "__main__":
    main()
