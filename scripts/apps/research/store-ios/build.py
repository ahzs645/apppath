r"""Rebuild the App Store era Swift project with a SwiftAnywhere 0.1.0 toolchain.

Use the compiler options and framework objects from a local TCGer dev plan
for that toolchain. Every app source and object comes from this checkout.
This bypasses hot-reload and compiler recovery edits in the dev server.

Use the iOS project with AppInfo.plist, TCGer.xcodeproj, the 148 app
sources, and its original CardBacks, DemoCards, MTGIcon, OnePieceIcon,
PokemonIcon and YugiohIcon asset sets. Use a trusted local dev plan and
an isolated home. Example from the AppPath repository:

    python3 -B scripts/apps/research/store-ios/build.py "$PROJECT" "$WORK" \
        --shot "$SHOT" --plan "$OBJECTS/plan.json"
    APPPATH_TCGER_STORE=1 node scripts/apps/research/standalone-ios.cjs \
        "$WORK/out" "$WORK/TCGer-Store.html"
    APP_FILE="$WORK/TCGer-Store.html" FULL_OUT="$WORK/test" \
        node scripts/apps/research/store-ios/test.js --routes

Use APPPATH_PRIVATE_REFERENCE=1 only for private font comparisons.
"""
import argparse
import json
import os
from pathlib import Path
import subprocess
import sys
import time

sys.dont_write_bytecode = True
from prepare import prepare


def run():
    parser = argparse.ArgumentParser(description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("project", type=Path, help="TCGer iOS project, 320fdd09")
    parser.add_argument("work", type=Path, help="dedicated build directory")
    parser.add_argument("--shot", type=Path, required=True, help="SwiftShot 0.1.0 root")
    parser.add_argument("--plan", type=Path, required=True, help="TCGer hot plan.json")
    parser.add_argument("--menu-object", type=Path, help="Optional SwiftUI.o from swift_menu.py")
    args = parser.parse_args()
    project, work, shot = (x.resolve() for x in (args.project, args.work, args.shot))
    if not args.plan.is_file() or not (shot / "toolchain").is_dir():
        parser.error("Need the framework plan and installed toolchain")
    if any(work.is_relative_to(x) or x.is_relative_to(work) for x in (project, shot)):
        parser.error("Use a separate scratch directory")
    work.mkdir(parents=True, exist_ok=True)
    build, objects = work / "out", work / "objects"
    wasm, imported = work / "TCGer.wasm", work / "import"
    result = build / "result.json"
    objects.mkdir(exist_ok=True)
    os.environ.update(
        SWIFTSHOT_ROOT=str(shot), SWIFTSHOT_HOME=str(work / "swiftshot"),
        SC_REPO_ROOT=str(shot / "repo"), SC_TOOLCHAIN=str(shot / "toolchain"),
        SC_FW_ROOT=str(shot / "repo/.build/dev/fw/swiftcanvas3"),
        SC_DEV_JOBS="2", SC_NO_APPLE_MACROS="1", SDKROOT=str(shot / "sysroot"),
        SC_INT64_KEPT_DIR=str(work / "int64"), SC_DEV_APPS=str(work / "devapps"),
        SC_LOCALE="en_CA", HOME=str(work), TMPDIR=str(work), PYTHONDONTWRITEBYTECODE="1",
        PATH=os.pathsep.join([str(shot / x) for x in [
            "rel/Tools/package/linux-bin", "libs/tools/bin", "python/bin", "rel/helper/node/bin"
        ]] + [os.environ["PATH"]]),
    )
    sys.path.insert(0, str(shot / "rel/Tools/sc"))
    import sc
    import devloop
    sc.APPS = str(work / "devapps")
    Path(sc.APPS).mkdir(exist_ok=True)

    since = time.monotonic()

    def log(*args):
        print(f"[{time.monotonic() - since:.1f}s]", *args, flush=True)

    def command(label, argv):
        log(label)
        path = work / (label + ".log")
        with path.open("w") as output:
            proc = subprocess.run(argv, cwd=work, stdout=output, stderr=subprocess.STDOUT)
        if proc.returncode:
            raise SystemExit(f"{label} exited {proc.returncode}. See {path}.")

    staged = work / "project"
    prepare(project, staged)
    command("import", sc.importer_cmd(str(shot / "rel/Tools/import/sc-import"))
            + [str(staged), "-o", str(imported), "--scheme", "TCGer"])
    m = json.loads((imported / "manifest.json").read_text())
    sources = m["sources"] + m["generatedSources"]
    if len(m["sources"]) != 148 or m.get("softFail", {}).get("edited"):
        raise SystemExit(f"Unexpected source list. Inspect {imported}/manifest.json")
    images = json.loads((imported / "assets.json").read_text())["images"]
    required = {"MTGIcon", "YugiohIcon", "PokemonIcon", "OnePieceIcon",
                "YugiohCardBack", "MagicCardBack", "PokemonCardBack"}
    if missing := required - images.keys():
        raise SystemExit("Missing original TCGer image assets: " + ", ".join(sorted(missing)))
    log(len(m["sources"]), "app and", len(m["generatedSources"]), "generated Swift files")
    plan = json.loads(args.plan.read_text())
    if args.menu_object:
        sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
        from swift_menu import with_menu_objects
        plan["depObjects"] = with_menu_objects(plan["depObjects"], args.menu_object)
    argv, objs = devloop.compile_args(plan, str(objects), sources)
    argv[argv.index("-module-cache-path") + 1] = str(work / "modulecache")
    command("compile", argv)
    command("link", devloop.link_args(plan, str(objects), objs, str(wasm))
            + ["-Xlinker", "--threads=2"])
    log("bundle")
    sc.VISUAL.clear()
    sc.VISUAL.update(on=True, live=False, imagePlaceholders=False)
    sc.bundle(m, str(imported), str(wasm), str(build), "TCGer", False, cache_dir=str(objects))
    result.write_text(json.dumps({
        "ok": True, "bundle": "full", "focus": None, "name": "TCGer",
        "menuTitles": bool(args.menu_object),
        "input": str(staged), "out": str(build), "index": str(build / "index.html"),
        "wasm": str(build / "app.wasm"), "wasmBytes": (build / "app.wasm").stat().st_size
    }, indent=2) + "\n")
    log("done", result)


if __name__ == "__main__":
    run()
