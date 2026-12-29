"""Link a trusted TCGer dev build against a local SwiftUI menu override.

Provide the same SwiftAnywhere 0.1.0 toolchain, plan, app objects and
full visual bundle from one successful build. --objects accepts either
link-app-objects.rsp or Objects.LinkFileList. No upstream files are edited.
Example from the AppPath root, using a dedicated directory on the same host

    python3 -B scripts/apps/research/swift_relink.py --shot "$SHOT" \
        --plan "$OBJECTS/plan.json" --base "$PREVIOUS_OUT" \
        --objects "$OBJECTS/link-app-objects.rsp" --menu-object "$MENU/SwiftUI.o" \
        --work "$NEW_WORK"
"""
import argparse
import json
import os
from pathlib import Path
import shlex
import subprocess
import sys

from swift_menu import with_menu_objects


def link():
    parser = argparse.ArgumentParser(description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    for opt in ("shot", "plan", "objects", "base", "menu-object", "work"):
        parser.add_argument("--" + opt, type=Path, required=True)
    args = parser.parse_args()
    shot, base, work = (x.resolve() for x in (args.shot, args.base, args.work))
    plan = json.loads(args.plan.read_text())
    info = json.loads((base / "result.json").read_text())
    if (plan.get("module") != "TCGer" or info.get("name") != "TCGer" or not info.get("ok")
            or info.get("focus") or info["bundle"] not in ("fast", "full")):
        parser.error("Expected a full TCGer build")
    if any(work.is_relative_to(d) or d.is_relative_to(work) for d in (shot, base, args.plan.resolve().parent)):
        parser.error("Use a dedicated build directory")
    app_objects = shlex.split(args.objects.read_text())
    deps = plan["depObjects"]
    if app_objects[:len(deps)] == deps:
        app_objects = app_objects[len(deps):]
    if not app_objects or any(not p.endswith(".o") or not Path(p).is_file() or
                              not Path(p).is_absolute() or p in deps for p in app_objects):
        parser.error("Supply the app object list and matching dev plan")
    plan["depObjects"] = with_menu_objects(deps, args.menu_object)
    out = work / "out"
    out.mkdir(parents=True, exist_ok=True)
    for filename in ("host", "sc", "index.html", "assets"):
        dest = out / filename
        source = (base / filename).resolve(strict=True)
        if dest.exists() or dest.is_symlink():
            if not dest.is_symlink() or dest.resolve() != source:
                parser.error(f"Existing output for a different build at {dest}")
        else:
            dest.symlink_to(source)
    os.environ.update(SWIFTSHOT_ROOT=str(shot), SWIFTSHOT_HOME=str(work / "swiftshot"),
                      SC_REPO_ROOT=str(shot / "repo"), SC_TOOLCHAIN=str(shot / "toolchain"),
                      SC_NO_APPLE_MACROS="1", SDKROOT=str(shot / "sysroot"), HOME=str(work),
                      TMPDIR=str(work), SC_DEV_JOBS="1", PYTHONDONTWRITEBYTECODE="1")
    sys.path.insert(0, str(shot / "rel/Tools/sc"))
    import devloop
    wasm = work / "TCGer.wasm"
    argv = devloop.link_args(plan, str(work), app_objects, str(wasm))
    print(f"Linking {len(app_objects)} app objects with SwiftUI override", flush=True)
    subprocess.run([*argv, "-Xlinker", "--threads=1"], check=True, cwd=work)
    devloop.bundle_fast(str(wasm), str(out), str(work / "locale-sites.json"))
    info.update(bundle="fast", wasmBytes=(out / "app.wasm").stat().st_size, logs={},
                out=str(out), index=str(out / "index.html"), wasm=str(out / "app.wasm"),
                menuTitles=True)
    (out / "result.json").write_text(json.dumps(info, indent=2) + "\n")
    print("Ready", out, flush=True)


if __name__ == "__main__":
    link()
