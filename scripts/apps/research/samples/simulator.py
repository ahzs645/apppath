#!/usr/bin/env python3
"""Photograph the sample screens in Apple's iOS Simulator, to compare the instant
preview with. Unlike the other scripts here, this one RUNS the samples' own code,
inside a simulator that it makes for itself. Pictures go to dist/samples/ios.

  python3 -I scripts/apps/research/samples/simulator.py [project[/screen] …] [--dark] [--missing] [--keep]

It needs a Mac with Xcode. APPPATH_MAC names one to use over SSH, else it is this one. The
work there has a low priority, and one simulator, as others may use that Mac too. It stops
when that Mac runs out of memory or disk, and --missing takes the pictures that are not there.
A folder of Swift files of your own works too: --probe FOLDER, with a list of
screens in FOLDER/screens.json.
"""
import json
import os
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path

DEVICE = "com.apple.CoreSimulator.SimDeviceType.iPhone-17-Pro"
NAME = "AppPath samples"
BUNDLE = "app.apppath.samples."

HOST = """import SwiftUI
import TipKit

// Shows the screen that the script names in a file, and says when it is there.
@MainActor private final class AppPathChoice: ObservableObject {
    static let folder = URL.documentsDirectory
    @Published var name = ""
    init() {
        // A tip covers what the picture is taken for.
        Tips.hideAllTipsForTesting()
        Timer.scheduledTimer(withTimeInterval: 0.05, repeats: true) { _ in
            MainActor.assumeIsolated {
                let asked = (try? String(contentsOf: Self.folder.appending(path: "ask"), encoding: .utf8)) ?? ""
                guard asked != self.name else { return }
                UIView.setAnimationsEnabled(false)
                self.name = asked
                try? asked.write(to: Self.folder.appending(path: "shown"), atomically: true, encoding: .utf8)
            }
        }
    }
}
@main struct AppPathReference: App {
    @StateObject private var choice = AppPathChoice()
    var body: some Scene {
        WindowGroup { appPathScreen(choice.name).id(choice.name) }
    }
}
@MainActor private func appPathScreen(_ name: String) -> AnyView {
    switch name {
CASES
    default: return AnyView(Color.clear)
    }
}
"""


# ---- On the Mac with the simulator. It gets this file, and folders of source. ----
def simctl(*words, check=True, **more):
    run = subprocess.run(["xcrun", "simctl", *map(str, words)], capture_output=True, text=True, **more)
    if check and run.returncode:
        sys.exit(f"simctl {words[0]}: {run.stderr}")
    return run.stdout


def runtime():
    """The newest iOS that the simulator has, which can be older than Xcode's SDK."""
    found = [r["version"] for r in json.loads(simctl("list", "runtimes", "-j"))["runtimes"]
             if r["isAvailable"] and r["name"].startswith("iOS")]
    return max(found, key=lambda v: [int(n) for n in v.split(".")])


def build(folder):
    """One app from all Swift files of a folder, without an Xcode project."""
    plan = json.loads((folder / "plan.json").read_text())
    app = folder / "Sample.app"
    shutil.rmtree(app, ignore_errors=True)
    app.mkdir()
    sdk = subprocess.check_output(["xcrun", "--sdk", "iphonesimulator", "--show-sdk-path"], text=True).strip()
    version = runtime()
    files = sorted(map(str, (folder / "code").rglob("*.swift")))
    run = subprocess.run(["xcrun", "swiftc", "-sdk", sdk, "-target", f"arm64-apple-ios{version}-simulator",
                          "-swift-version", "5", "-parse-as-library", "-enable-bare-slash-regex", "-Onone",
                          "-suppress-warnings", "-module-name", "Sample", "-j", "4",
                          *[f"-D{flag}" for flag in plan["flags"]],
                          *(["-default-isolation", "MainActor"] if plan["mainActor"] else []),
                          "-o", app / "Sample", *files], capture_output=True, text=True)
    if run.returncode:
        errors = [line for line in run.stderr.splitlines() if "error:" in line]
        sys.exit("\n".join(errors[:25]) or run.stderr[-3000:])
    info = {"CFBundleIdentifier": BUNDLE + plan["id"], "CFBundleExecutable": "Sample", "CFBundleName": "Sample",
            "CFBundlePackageType": "APPL", "CFBundleVersion": "1", "CFBundleShortVersionString": "1.0",
            "MinimumOSVersion": version, "UILaunchScreen": {}, "UIDeviceFamily": [1],
            "UIApplicationSceneManifest": {"UIApplicationSupportsMultipleScenes": False}}
    for use in ["Camera", "Microphone", "PhotoLibrary", "LocationWhenInUse", "SpeechRecognition", "FaceID", "Motion"]:
        info[f"NS{use}UsageDescription"] = "Sample"
    import plistlib
    catalogs = sorted(map(str, (folder / "files").rglob("*.xcassets")))
    if catalogs:
        partial = folder / "assets.plist"
        made = subprocess.run(["xcrun", "actool", *catalogs, "--compile", app, "--platform", "iphonesimulator",
                               "--minimum-deployment-target", version, "--target-device", "iphone",
                               "--accent-color", "AccentColor", "--output-partial-info-plist", partial],
                              capture_output=True, text=True)
        if made.returncode:
            sys.exit(made.stdout[-2000:])
        info.update(plistlib.loads(partial.read_bytes()))
    for file in (folder / "files").rglob("*"):
        if file.is_file() and ".xcassets/" not in str(file):
            shutil.copy(file, app / file.name)
    (app / "Info.plist").write_bytes(plistlib.dumps(info))
    subprocess.run(["codesign", "-s", "-", "--force", app], check=True, capture_output=True)


def busy(least=6):
    """Why this Mac has no room for a simulator now. Others may use it too."""
    free = shutil.disk_usage(Path.home()).free / 1e9
    if free < least:
        return f"only {free:.1f} GB of the disk is free"
    level = subprocess.check_output(["sysctl", "-n", "kern.memorystatus_vm_pressure_level"], text=True)
    return "its memory is nearly full" if int(level) > 1 else ""


def calm(least, seconds=90):
    """Waits for room on this Mac, and says why there is still none."""
    end = time.time() + seconds
    while (why := busy(least)) and time.time() < end:
        time.sleep(3)
    return why


def picture(udid, file, last):
    """A picture of the screen when it stands still and is not the one before. A busy Mac
    shows the screen before for some time. Some screens never stand still."""
    before = b""
    end = time.time() + 5
    while True:
        simctl("io", udid, "screenshot", file)
        now = file.read_bytes()
        if now == before and now != last or time.time() > end:
            return now
        before = now
        time.sleep(0.25)


def device():
    for devices in json.loads(simctl("list", "devices", "-j"))["devices"].values():
        for found in devices:
            if found["name"] == NAME and found.get("isAvailable"):
                udid = found["udid"]
                break
        else:
            continue
        break
    else:
        udid = simctl("create", NAME, DEVICE).strip()
    simctl("boot", udid, check=False)
    simctl("bootstatus", udid, "-b")
    simctl("status_bar", udid, "override", "--time", "9:41", "--batteryState", "discharging", "--batteryLevel", "100",
           "--cellularBars", "4", "--wifiBars", "3")
    return udid


def is_running(process):
    # An app in the simulator is a process of the Mac.
    try:
        os.kill(process, 0)
        return True
    except OSError:
        return False


def photograph(folder, dark):
    plan = json.loads((folder / "plan.json").read_text())
    udid, bundle = device(), BUNDLE + plan["id"]
    out = folder / "pictures"
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir()
    simctl("install", udid, folder / "Sample.app")
    simctl("privacy", udid, "grant", "all", bundle, check=False)
    documents = Path(simctl("get_app_container", udid, bundle, "data").strip()) / "Documents"
    looks = ["light", "dark"] if dark else ["light"]
    for look in looks:
        simctl("ui", udid, "appearance", look)
        running = 0
        last = b""
        # The change of look and the first start take longer: the picture was black without this.
        settle = 3
        for name in plan["screens"]:
            if why := calm(least=3):
                print(f"  Stopped before {name}, as {why}. Go on later with --missing.", flush=True)
                return
            for attempt in range(2):
                if not running:
                    (documents / "shown").unlink(missing_ok=True)
                    (documents / "ask").write_text(name)
                    running = int(simctl("launch", "--terminate-running-process", udid, bundle).split()[-1])
                (documents / "ask").write_text(name)
                end = time.time() + 8
                shown = documents / "shown"
                while time.time() < end and not (shown.exists() and shown.read_text() == name):
                    time.sleep(0.03)
                alive = shown.exists() and shown.read_text() == name
                # Charts, maps and glass need a moment. A sheet that is open slides in.
                time.sleep(plan["wait"] + settle)
                settle = 0
                if alive and is_running(running):
                    last = picture(udid, out / f"{name}-{look}.png", last)
                    break
                running = 0
            else:
                print("  stopped:", name, flush=True)
    simctl("terminate", udid, bundle, check=False)
    simctl("uninstall", udid, bundle, check=False)


# ---- On this computer. ----
IMPORT = re.compile(r"^([ \t]*)((?:@\w+(?:\([^)]*\))?[ \t]+)*import[ \t]+([A-Za-z_]\w*)[^\n]*)", re.M)


def lab_items(text):
    """ComponentLab lists its pages in the code, as instant.js reads them."""
    item = re.compile(r'LabItem\(\s*"([^"]+)",\s*"([^"]+)"[\s\S]*?\)\s*\{\s*(\w+\([^)]*\))\s*\}')
    return [{"name": m[1], "view": f"NavigationStack {{ {m[3]} }}"} for m in item.finditer(text)]


def opener(number, screen):
    """Swift reads one long switch slowly, so each screen is a function."""
    return f'\n@MainActor func appPathScreen{number}() -> AnyView {{ AnyView(Group {{ {screen["view"]} }}) }}\n'


def stage(project, top, stages, only):
    folder = stages / project["name"]
    shutil.rmtree(folder, ignore_errors=True)
    (folder / "code").mkdir(parents=True)
    (folder / "files").mkdir()
    listed, own = project["screens"] == "LabItem", set(project.get("modules", ()))
    screens = [] if listed else project["screens"]
    for source in project.get("draw") or project["sources"]:
        base = top / source
        for file in sorted(base.rglob("*")):
            name = file.relative_to(top)
            if file.is_dir() or any(part.startswith(".") for part in name.parts):
                continue
            if file.suffix == ".swift":
                text = re.sub(r"^([ \t]*)@main\b", r"\1", file.read_text(), flags=re.M)
                text = IMPORT.sub(lambda m: "" if m[3] in own else m[0], text)
                # Names of an earlier beta that the SDK on the Mac no longer has.
                for old, new in project.get("sdk", ()):
                    text = re.sub(old, new, text)
                if listed:
                    # The pages are private to their file, so the function goes there.
                    for item in lab_items(text):
                        text += opener(len(screens), item)
                        screens.append(item)
                target = folder / "code" / name
            elif file.suffix in {".storyboard", ".xib", ".plist", ".entitlements", ".md"}:
                continue
            else:
                target = folder / "files" / name
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(text) if file.suffix == ".swift" else shutil.copy(file, target)
    code = HOST.replace("CASES", "\n".join(
        f'    case {json.dumps(s["name"])}: return appPathScreen{i}()' for i, s in enumerate(screens)))
    if not listed:
        code += "".join(opener(i, s) for i, s in enumerate(screens))
    (folder / "code/AppPathReference.swift").write_text(code)
    (folder / "plan.json").write_text(json.dumps({
        "id": re.sub(r"[^A-Za-z0-9]", "", project["name"]), "flags": project.get("flags", []),
        "mainActor": bool(project.get("mainActor")), "wait": project.get("wait", 0.6),
        "screens": [s["name"] for s in screens if not only or s["name"] in only]}))
    return folder


def main():
    root = Path(__file__).resolve().parents[4]
    stages = root / ".runtimes/samples/simulator"
    words = sys.argv[1:]
    probe = Path(words.pop(words.index("--probe") + 1)).resolve() if "--probe" in words else None
    options = {word for word in words if word.startswith("--")}
    names = [word for word in words if not word.startswith("--")]
    if probe:
        projects = [{"name": probe.name, "sources": ["."], "top": probe,
                     "screens": json.loads((probe / "screens.json").read_text())}]
    else:
        projects = [p for p in json.loads((Path(__file__).parent / "projects.json").read_text()) if p["screens"]]
    chosen = {}
    for name in names:
        project, _, screen = name.partition("/")
        chosen.setdefault(project, set()).update([screen] if screen else [])
    mac = os.environ.get("APPPATH_MAC")
    work = "Library/Caches/apppath-samples"
    for project in projects:
        if chosen and project["name"] not in chosen:
            continue
        top = project.get("top") or root / ".sources/samples" / project["name"]
        folder = stage(project, top, stages, chosen.get(project["name"]))
        out = root / "dist/samples/ios" / project["name"]
        if "--missing" in options:
            looks = ["light", "dark"] if "--dark" in options else ["light"]
            plan = json.loads((folder / "plan.json").read_text())
            plan["screens"] = [name for name in plan["screens"]
                               if any(not (out / f"{name}-{look}.png").exists() for look in looks)]
            if not plan["screens"]:
                continue
            (folder / "plan.json").write_text(json.dumps(plan))
        began = time.time()
        more = ["--dark"] if "--dark" in options else []
        if mac:
            subprocess.run(["ssh", mac, "mkdir", "-p", work], check=True)
            subprocess.run(["rsync", "-a", "--delete", "--exclude", "Sample.app", "--exclude", "pictures",
                            __file__, folder, f"{mac}:{work}/"], check=True)
            there = ["ssh", mac, "nice", "python3", "-I", f"{work}/{Path(__file__).name}", "--on-mac", f"{work}/{folder.name}"]
        else:
            there = [sys.executable, "-I", __file__, "--on-mac", str(folder)]
        if subprocess.run([*there, *more]).returncode:
            print("FAILED", project["name"])
            continue
        out.mkdir(parents=True, exist_ok=True)
        source = f"{mac}:{work}/{folder.name}/pictures/" if mac else f"{folder}/pictures/"
        subprocess.run(["rsync", "-a", source, f"{out}/"], check=True)
        print(project["name"], len(list(out.glob("*.png"))), "pictures,", round(time.time() - began), "s", flush=True)
    if "--keep" not in options:
        # The simulator and the copies are ours, so they go again.
        clean = f"xcrun simctl shutdown '{NAME}'; xcrun simctl delete '{NAME}'"
        subprocess.run(["ssh", mac, clean + f"; rm -rf {work}"] if mac else ["bash", "-c", clean], capture_output=True)


if __name__ == "__main__":
    if "--on-mac" in sys.argv:
        there = Path(sys.argv[sys.argv.index("--on-mac") + 1]).resolve()
        if why := calm(least=6):
            sys.exit(f"Not now: on this Mac {why}.")
        build(there)
        photograph(there, "--dark" in sys.argv)
    else:
        main()
