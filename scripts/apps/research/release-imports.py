#!/usr/bin/env python3
"""Check the imports of TCGer's pinned iOS release against SwiftUI-Web for WASI."""

import argparse
import json
import os
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
WEB = ROOT / ".runtimes/mobile-uikit"
IOS = Path("mobile-apps/ios/TCGer/TCGer")
TREE = "320fdd093431665e543a8b31ff8a112778ecba46"
KIT = "46bd8402fa113ff47eda08cf617eb8f2b33592f1"
TARGET = "wasm32-unknown-wasip1"
VERSION = "swift-6.4.4-RELEASE_wasm"
SDK = Path.home() / ".swiftpm/swift-sdks" / (VERSION + ".artifactbundle") / VERSION / TARGET
PRODUCTS = {
    "UIKitWeb": ["UIKit"],
    "JavaScriptKit": ["JavaScriptKit"],
    "SwiftUIWeb": "SwiftUI WebKit PhotosUI CryptoKit CoreMotion AVFoundation WidgetKit".split(),
    "Shadows": ("Foundation Accelerate Combine CoreGraphics CoreImage ImageIO LocalAuthentication "
                "Network OSLog Security UniformTypeIdentifiers Vision").split(),
}


def git(root, *args):
    return subprocess.check_output(["git", "-C", root, *args], text=True).strip()


def sources(root):
    if git(root, "rev-parse", "HEAD") != TREE:
        raise ValueError("Set TCGER_RELEASE to the pinned release checkout at " + TREE)
    files = [root / p for p in git(root, "ls-files", "--", str(IOS) + "/*.swift").splitlines()]
    if len(files) != 148 or git(root, "diff", "--name-only", "HEAD", "--", str(IOS)):
        raise ValueError("Expected 148 unmodified Swift files from the iOS release")
    names = set()
    for path in files:
        # Keep submodule names. CoreImage can import without CIFilterBuiltins.
        names.update(re.findall(r"^[ \t]*import[ \t]+([A-Za-z_][\w.]*)", path.read_text(), re.M))
    return files, sorted(names)


def package():
    # Place a disposable, import-only package next to the normal app. Do not
    # edit the checkout's package manifest or the public dashboard target.
    template = ROOT / "scripts/apps/uikit"
    manifest = (template / "Package.swift").read_text()
    dependencies, imports = [], []
    for owner, modules in PRODUCTS.items():
        for module in modules:
            dependencies.append(f'                .product(name: "{module}", package: "{owner}"),')
            imports.append(f'import {module}')
    if manifest.count("    dependencies: [\n") < 1 or manifest.count("    targets: [\n") != 1:
        raise ValueError("Review the UIKitWeb package layout")
    manifest = manifest.split("    targets: [\n")[0].replace(
        '    dependencies: [\n', '    dependencies: [\n        .package(name: "Shadows", path: "../../Packages/Shadows"),\n', 1)
    manifest += """    targets: [
        .executableTarget(
            name: "ReleaseImports",
            dependencies: [
""" + "\n".join(dependencies) + """
            ],
            swiftSettings: [.swiftLanguageMode(.v5), .defaultIsolation(MainActor.self)]
        )
    ]
)
"""
    path = WEB / "Examples/AppPathImports"
    path.mkdir(exist_ok=True)
    source = path / "Sources/ReleaseImports"
    source.mkdir(parents=True, exist_ok=True)
    for dest, data in [
        (path / "Package.swift", manifest),
        (path / "Package.resolved", (template / "Package.resolved").read_text()),
        (source / "ModuleTest.swift", "\n".join(imports) + "\n@main struct ModuleTest { static func main() {} }\n"),
    ]:
        if dest.exists() and dest.read_text() != data:
            raise ValueError(f"Review existing file {dest} before regenerating")
        dest.write_text(data)
    return path


def build(path):
    # Use the same cross-compile setup as the paired app.
    subprocess.run(["bash", "-ec", """
        source scripts/env.sh
        cd "$1"
        swift build --disable-automatic-resolution --swift-sdk "$2" --scratch-path .build/wasm \\
          -c release -Xswiftc -Osize -Xswiftc -Xfrontend -Xswiftc -disable-incremental-llvm-codegen \\
          -Xswiftc -Xfrontend -Xswiftc -internalize-at-link -j 2 --target ReleaseImports
    """, "build", path, VERSION], cwd=WEB, check=True)
    return path / ".build/wasm"


def compiler(scratch, sdk):
    products = scratch / "out/Products/Release-webassembly-wasm32"
    if not (sdk / "WASI.sdk").is_dir() or not (products / "UIKit.swiftmodule").exists():
        raise ValueError("Expected the Swift WASI SDK and built UIKitWeb modules")
    command = ["swiftc", "-typecheck", "-target", TARGET, "-sdk", sdk / "WASI.sdk",
               "-resource-dir", sdk / "swift.xctoolchain/usr/lib/swift_static", "-static-stdlib",
               "-swift-version", "5", "-parse-as-library", "-default-isolation", "MainActor",
               "-diagnostic-style", "llvm", "-I", products,
               # Xcode turns on /regex/ literals. The macros expand #Preview.
               "-enable-bare-slash-regex", "-load-plugin-executable",
               str(scratch / "out/Products/Release-linux-x86_64/SwiftUIWebMacros") + "#SwiftUIWebMacros"]
    for lib, pattern in [
        (WEB, "Packages/UIKitWeb/Sources/UIKitWebCTypes"),
        (WEB, "Packages/UIKitWeb/Sources/UIKitSubmodules/include"),
        (scratch, "checkouts/JavaScriptKit/Sources/_C*/include"),
        (WEB, "Packages/WebGraphics/Sources/*/include"),
        (WEB, "Packages/WebGraphics/Sources/WebGraphicsCType"),
        (WEB, "Packages/Shadows/Sources/*/include"),
        (WEB, "Sources/*/include"), (products, "include"),
    ]:
        for folder in sorted(lib.glob(pattern)):
            if folder.is_dir():
                command.extend(["-I", folder])
    return command


def check(command, files, names):
    results = {}
    with tempfile.TemporaryDirectory(prefix="apppath-imports-") as tmp:
        source = Path(tmp) / "Probe.swift"
        for name in names:
            source.write_text("import " + name + "\n")
            run = subprocess.run([*command, source], text=True, capture_output=True)
            if run.returncode and "no such module '" + name + "'" not in run.stderr:
                raise RuntimeError(run.stderr[:500])
            results[name] = "missing" if run.returncode else "ok"
            print(name, results[name], flush=True)
        # Importing a framework and typechecking the entire application are
        # independent tests. Keep the latter diagnostic local.
        run = subprocess.run([*command, "-module-name", "TCGer", *files], capture_output=True, text=True)
        if run.returncode:
            error = next((line.split("error: ", 1)[1] for line in run.stderr.splitlines() if "error: " in line), None)
            if not error or run.returncode < 0:
                raise RuntimeError(run.stderr[:500])
            print("First source error", error[:200])
    return {"tcger": TREE, "swiftUIWeb": KIT, "sdk": VERSION, "sources": len(files),
            "imports": results, "typechecked": run.returncode == 0}


# UIKitWeb's CGFloat is Double, and WebAssembly has no Objective-C runtime.
EDITS = {
    "PokemonFoilMath.swift": [("""extension Double {
    var clampedToUnit: Double { clampValue(self, min: 0, max: 1) }
}
""", "")],
    "CardScannerCamera.swift": [
        ("UITapGestureRecognizer(target: self, action: #selector(focusCamera(_:)))", "UITapGestureRecognizer()"),
        ("@objc private func focusCamera", "private func focusCamera"),
    ],
}


def edited(files, folder):
    """Copy the files that need an edit. The checkout stays as it is."""
    result, left = [], dict(EDITS)
    for file in files:
        changes = left.pop(Path(file).name, None)
        if changes:
            text = Path(file).read_text()
            for old, new in changes:
                if text.count(old) != 1:
                    raise ValueError("Review the edit to " + Path(file).name)
                text = text.replace(old, new)
            file = folder / Path(file).name
            file.write_text(text)
        result.append(file)
    if left:
        raise ValueError("Missing " + ", ".join(left))
    return result


def stubbed(command, files):
    """Typecheck the application with stand-ins for the frameworks that have no
    WASI version. This measures what else is missing. The stand-ins only throw
    or report that the feature is unavailable."""
    stubs = Path(__file__).with_name("release-stubs")
    with tempfile.TemporaryDirectory(prefix="apppath-stubs-") as tmp:
        command = [*command, "-I", tmp]
        emit = [part for part in command if part != "-typecheck"]
        at = emit.index("-default-isolation")
        del emit[at:at + 2]
        # Later modules import the earlier ones.
        for name in ["CoreVideo", "CoreMedia", "VideoToolbox", "CoreML", "VisionKit"]:
            subprocess.run([*emit, "-emit-module", "-module-name", name, "-emit-module-path",
                            Path(tmp) / (name + ".swiftmodule"), stubs / (name + ".swift")], check=True)
        run = subprocess.run([*command, "-continue-building-after-errors", "-module-name", "TCGer", *edited(files, Path(tmp)), stubs / "App.swift"],
                             capture_output=True, text=True)
    errors = sorted(set(re.findall(r"^(?:.*/)?([^/\n]+\.swift):(\d+):\d+: error: (.*)$", run.stderr, re.M)))
    if run.returncode and not errors:
        raise RuntimeError(run.stderr[-800:])
    for file, line, message in errors:
        print(f"{file}:{line}: {message}")
    return {"errors": len(errors), "files": len({file for file, _, _ in errors}), "edited": len(EDITS),
            "typechecked": run.returncode == 0}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--scratch", type=Path, help="Reuse a WASM build directory with the same shadow products")
    parser.add_argument("--prepare", action="store_true", help="Stage the import-only Swift package and stop")
    parser.add_argument("--sdk", type=Path, default=SDK)
    parser.add_argument("--output", type=Path, default=ROOT / "dist/new/release-imports.json")
    parser.add_argument("--check", action="store_true", help="Compare the result with the checked-in run")
    args = parser.parse_args()
    root = Path(os.environ.get("TCGER_RELEASE", ROOT / ".sources/store/tcger")).resolve()
    files, names = sources(root)
    if git(WEB, "rev-parse", "HEAD") != KIT:
        raise ValueError("Expected the pinned UIKitWeb checkout")
    if args.prepare:
        print(package())
        return
    if shutil.which("swiftc") is None:
        raise ValueError("Put Swift 6.4.4 on PATH")
    scratch = args.scratch or build(package())
    command = compiler(scratch, args.sdk)
    data = check(command, files, names)
    data["withStubs"] = stubbed(command, files)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(data, indent=2) + "\n")
    snapshot = ROOT / "scripts/lab/support/release-imports.json"
    if args.check and data != json.loads(snapshot.read_text()):
        raise ValueError("Review the changes to the iOS import results")


if __name__ == "__main__":
    main()
