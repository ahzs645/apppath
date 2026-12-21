"""Use Swift 6.4.2's installed SwiftSyntax for host-only macros in disposable build copies."""
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

root = Path.cwd()
mode = sys.argv[1]
work = root / ".runtimes" / ("host-" + mode)
work.mkdir(exist_ok=True)
swiftc = Path(shutil.which("swiftc"))
host = swiftc.parent.parent / "lib/swift/host"
if not (host / "SwiftSyntax.swiftmodule").exists():
    raise RuntimeError("Expected the Swift.org 6.4.2 Linux compiler on PATH")


def compile_host(*args):
    subprocess.run([swiftc, "-I", host, "-L", host, "-Xlinker", "-rpath",
                    "-Xlinker", host, *args], check=True)


if mode == "dom":
    src = root / ".runtimes/SwiftUIWeb/Tools/SwiftUIWebLowering/Sources"
    obj = work / "LoweringCore.o"
    compile_host("-whole-module-optimization", "-emit-module", "-emit-object",
                 "-module-name", "LoweringCore", *sorted((src / "LoweringCore").glob("*.swift")), "-o", obj)
    compile_host("-I", work, src / "swiftuiweb-lowering/main.swift", obj, "-o", work / "lower")
    sys.exit()

# Only compiler and optimization settings change. The renderer and application sources stay intact.
cross = mode == "cross"
runner = "crossswift" if cross else "swiftui-web"
js = work / "JavaScriptKit"
project = work / runner

def snapshot(repo, dest):
    dest.mkdir(exist_ok=True)
    archive = work / "snapshot.tar"
    subprocess.run(["git", "-C", root / ".runtimes" / repo, "archive", "HEAD", "-o", archive], check=True)
    subprocess.run(["tar", "xf", archive, "-C", dest], check=True)
    archive.unlink()


snapshot("lab-js-" + mode, js)
snapshot(runner, project)
plugin = root / ".runtimes/lab-syntax/Sources/SwiftCompilerPlugin/CompilerPlugin.swift"
compile_host("-emit-library", "-emit-module", "-module-name", "SwiftCompilerPlugin",
             plugin, "-o", work / "libSwiftCompilerPlugin.so")

def use_host(manifest):
    body = manifest.read_text()
    body = re.sub(r'\.package\(url: "https://github.com/swiftwasm/JavaScriptKit.git", [^)]*\)',
                  f'.package(path: {json.dumps(str(js))})', body)
    if ".macro(" in body:
        body = re.sub(r'\.product\(name: "Swift(SyntaxMacros|CompilerPlugin)", package: "swift-syntax"\),?', "", body)
        search = json.dumps(["-I",str(host),"-I",str(work)])
        link = json.dumps(["-L",str(host),"-L",str(work),"-lSwiftCompilerPlugin",
                           "-Xlinker","-rpath","-Xlinker",str(host),"-Xlinker","-rpath","-Xlinker",str(work)])
        body += f"""
for t in package.targets where t.type == .macro {{
  t.swiftSettings = [.unsafeFlags({search})]
  t.linkerSettings = [.unsafeFlags({link})]
}}
"""
    manifest.write_text(body)


use_host(js / "Package.swift")
use_host(project / "Package.swift")
if cross:
    src = project / "Sources/CrossXcodeBuild"
    catalog = src / "CrossSwiftCatalog.swift"
    lines = catalog.read_text().splitlines()
    assert "javaScriptKitRepositoryURL" in lines[9]
    lines[9] = "    " + json.dumps(f'.package(path: "{js}")')
    catalog.write_text("\n".join(lines)+"\n")
    flags = src / "SwiftPMBackend.swift"
    flags.write_text(flags.read_text().replace('"-Xswiftc", "-Osize"', '"-Xswiftc", "-Onone"'))
else:
    for name in ["Packages/WebGraphics", "Packages/UIKitWeb", "Examples/Counter", "Examples/UIKitSettings"]:
        use_host(project / name / "Package.swift")
    script = project / "scripts/build-wasm.sh"
    script.write_text(script.read_text().replace("-Xswiftc -Osize", "-Xswiftc -Onone")
                      .replace("package --disable-sandbox", "package --jobs 2 --disable-sandbox"))
