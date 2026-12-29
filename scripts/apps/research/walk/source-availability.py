"""Compare pinned SwiftUI definitions, existing WASI artifacts and runtime evidence.

Run python3 -B scripts/apps/research/walk/source-availability.py --help.
Reads local build files and reports. Does not compile Swift or run the app.
Use --expanded to inspect the expanded stages and results. A manifest-only
check needs no toolchain or staged WASM and writes no reports.
"""
import argparse
from collections import Counter, defaultdict
from hashlib import sha256
import json
import os
from pathlib import Path
import re
import runpy
import shutil
import subprocess

HERE = Path(__file__).resolve().parent
EXTRA = runpy.run_path(str(HERE / "extra-previews.py"))
AUDIT = EXTRA["AUDIT"]
WALK = AUDIT["WALK"]
HOME = AUDIT["ROOT"] / ".runtimes/exploration/swift-home"
OUT = WALK / "availability"
BUILDS = {"release": "tcg-store", "project": "tcg-forms"}


def read(file):
    return json.loads(file.read_bytes())


def config(template):
    args = read(template)["args"]
    target = args[args.index("-target") + 1]
    if target != "wasm32-unknown-wasip1":
        raise ValueError("Expected the SwiftAnywhere WASI build configuration")
    defines = sorted(args[i + 1] for i, x in enumerate(args) if x == "-D")
    roots = [Path(args[args.index("-I") + 1]), Path(args[args.index("-resource-dir") + 1]) / "wasi"]
    modules = {p.stem for root in roots for p in root.glob("*.swiftmodule")}
    # Only guards in the pinned stages. Reject new conditions rather than guessing.
    values = {name: name in defines for name in ("DEBUG", "TCGER_SHARED_PREVIEW", "HAS_NATIVE_APP_INTENTS")}
    values.update({"os(WASI)": True, "(targetEnvironment(simulator) || os(WASI))": True,
                   "(os(iOS) || os(WASI)) || os(tvOS) || os(visionOS)": True})
    return target, defines, modules, values


def active_lines(text, modules, values, guards):
    # Preserve line numbers, suppress literals, comments, and generated or macro examples.
    def blank(m):
        return "\n" * m[0].count("\n") + " "
    text = re.sub(r'//[^\n]*|/\*[\s\S]*?\*/|"""[\s\S]*?"""|"(?:\\.|[^"\\\n])*"', blank, text)
    active, stack = True, []
    for line, s in enumerate(text.splitlines(), 1):
        t = s.strip()
        if t.startswith(("#Preview", "struct AppPathPreviews:")):
            break  # Both pins place these blocks at EOF. All definitions checked below.
        if t.startswith("#if "):
            expr = t[4:].strip()
            check = re.fullmatch(r"canImport\((\w+)\)", expr)
            flag = check[1] in modules if check else values[expr.removeprefix("!")] != expr.startswith("!")
            guards[expr] = flag
            stack.append(active)
            active = active and flag
        elif t == "#else":
            active = stack[-1] and not active
        elif t == "#endif":
            active = stack.pop()
        elif t.startswith("#elseif"):
            raise ValueError(f"Unexpected conditional at line {line}")
        elif t:
            yield line, s, active
    if stack:
        raise ValueError("Unbalanced Swift conditional")


def references(files, names, modules, values):
    guards, declarations, calls, imports = {}, {}, defaultdict(list), set()
    # Two observed ViewModifier bridges, including the extension on View.
    names = names | {"UnsavedChangesGuard", "CardPreviewContextMenuModifier"}
    has_tilt_action = False
    type_re = re.compile(r"\b(struct|extension|enum|class)\s+(\w+)\s*(<)?")
    call_re = re.compile(r"\b([A-Z]\w*)\s*(?:<[^{}\n]*>)?(?:\.init)?\s*[(\{]")
    for f in files:
        owners = []
        for line, s, active in active_lines(f.read_text(), modules, values, guards):
            indent = len(s) - len(s.lstrip())
            if active:
                while owners and indent <= owners[-1][0]:
                    owners.pop()
                if m := re.search(r"^\s*import (\w+)", s):
                    imports.add(m[1])
            if decl := type_re.search(s):
                if active:
                    owners.append((indent, decl[2]))
                if decl[1] == "struct" and decl[2] in names:
                    if decl[2] in declarations:
                        raise ValueError("Ambiguous declaration " + decl[2])
                    declarations[decl[2]] = {"line": line, "active": active, "generic": bool(decl[3])}
                continue
            owner = owners[-1][1] if owners else None
            if active and re.search(r"activeSheet\s*=\s*\.tiltTester\b", s):
                has_tilt_action = True
            if ".cardPreviewContextMenu(" in s:
                calls["View.cardPreviewContextMenu"].append({"owner": owner, "active": active})
            for hit in call_re.finditer(s):
                if hit[1] in names:
                    parent = "View.cardPreviewContextMenu" if hit[1] == "CardPreviewContextMenuModifier" else owner
                    calls[hit[1]].append({"owner": parent, "stage": f.name,
                                          "line": line, "active": active})
    for call in calls.get("TiltTesterView", []):
        if call["owner"] == "DashboardView" and not has_tilt_action:
            call["commentedTrigger"] = True
    reachable = {"TCGerApp"}
    while new := {v for v, sites in calls.items() if v not in reachable and any(
            s["active"] and not s.get("commentedTrigger") and s["owner"] in reachable for s in sites)}:
        reachable.update(new)
    return guards, declarations, calls, imports, reachable


def uint(f):
    """Unsigned LEB128, as used by WebAssembly section sizes and string lengths."""
    value = 0
    for shift in range(0, 35, 7):
        b = f.read(1)
        if not b or shift == 28 and b[0] > 15:
            break
        value |= (b[0] & 127) << shift
        if b[0] < 128:
            return value
    raise ValueError("Invalid WASM u32")


def sections(f, end):
    while f.tell() < end:
        kind = f.read(1)
        length = uint(f)
        bound = f.tell() + length
        if bound > end:
            raise ValueError("Section exceeds its container")
        yield kind[0], bound
        f.seek(bound)


def bodies(wasm, demangle):
    # Read only function names. Skip code, resources and data by byte length.
    symbols = []
    with wasm.open("rb") as f:
        if f.read(8) != b"\0asm\1\0\0\0":
            raise ValueError("Expected an uncompressed WebAssembly module")
        for part, end in sections(f, wasm.stat().st_size):
            if part != 0 or uint(f) != 4 or f.read(4) != b"name":
                continue
            for sub, stop in sections(f, end):
                if sub != 1:
                    continue
                for _ in range(uint(f)):
                    uint(f)  # function index
                    size = uint(f)
                    if f.tell() + size > stop:
                        raise ValueError("Malformed WASM name section")
                    sym = f.read(size)
                    if sym.startswith(b"$s5TCGer") and sym.endswith(b"4bodyQrvg"):
                        symbols.append(sym)
    if not symbols:
        return set()  # Absent or stripped names do not prove dead code.
    data = subprocess.check_output([demangle, "--compact"], input=b"\n".join(symbols) + b"\n")
    # Remove private Swift discriminators, keeping generated nested names distinct.
    text = re.sub(r"\((\w+) in _\w+\)", r"\1", data.decode())
    return set(re.findall(r"^TCGer\.([\w.]+)\.body\.getter\b", text, re.M))


def groups(expanded):
    return (("swift-previews", "examples"), ("expanded-preview" if expanded else "extra-previews", "isolated"))


def manifest_tokens(expanded):
    """Verify cases and calculate the same per-launch tokens as launches.cjs."""
    tokens = {}
    for folder, kind in groups(expanded):
        root = WALK / folder
        bundles = read(root / "summary.json")["builds"]
        if set(bundles) != set(BUILDS):
            raise ValueError("Expected both pinned revisions in " + folder)
        for build, bundle in bundles.items():
            entries = bundle["previews"]
            swift = (root / bundle["swift"]).read_bytes()
            if (bundle["revision"] != AUDIT["PINS"][build] or bundle["count"] != len(entries)
                    or sha256(swift).hexdigest() != bundle["sha256"]):
                raise ValueError("Unexpected revision, count or Swift digest for " + folder + "/" + build)
            if kind == "isolated":
                for path, entry in bundle.get("factories", {}).items():
                    digest = sha256((root / entry["source"]).read_bytes()).hexdigest()
                    if digest != entry["sha256"] or f"// {path} {digest}\n".encode() not in swift:
                        raise ValueError("Unexpected staged input for " + path)
                expected = [("isolated-" + key, component, title, markers)
                            for key, title, component, _, markers in EXTRA["case_table"](build, expanded)]
                found = [(v["id"], v["component"], v["title"], v["markers"]) for v in entries]
                if expected != found or not all(v["captureOnly"] is True for v in entries):
                    raise ValueError("Unexpected isolated cases for " + build)
            elif len(entries) != {"release": 9, "project": 10}[build]:
                raise ValueError("Unexpected number of app previews for " + build)
            for entry in entries:
                ident = f"{build}-example-{entry['id']}"
                expression = (root / build / entry["expressionFile"]).read_bytes()
                if (ident in tokens or swift.count(f'case "{entry["id"]}":'.encode()) != 1
                        or sha256(expression).hexdigest() != entry["expression"]["sha256"]):
                    raise ValueError("Missing, altered or duplicate example " + ident)
                params = dict(id=ident, build=build, url=f"?tcger={build}&focus=1&jump={ident}",
                              source=bundle["sha256"], expression=entry["expression"]["sha256"])
                tokens[ident] = sha256(json.dumps(params, separators=(",", ":")).encode()).hexdigest()[:24]
    if len(tokens) != 19 + sum(len(EXTRA["case_table"](build, expanded)) for build in BUILDS):
        raise ValueError("Unexpected total preview count")
    return tokens


def examples(build, app, linked, original, expanded=False):
    rows = {}
    for folder, output in groups(expanded):
        bundle = read(WALK / folder / "summary.json")["builds"][build]
        swift = (WALK / folder / bundle["swift"]).read_bytes()
        if (bundle["revision"] != AUDIT["PINS"][build] or sha256(swift).hexdigest() != bundle["sha256"]
                or swift.decode() not in app):
            raise ValueError("Expected the pinned preview bundle in the staged app")
        for entry in bundle["previews"]:
            key, name, wrapper = entry["id"], entry["component"], entry["wrapper"]
            ident = f"{build}-example-{key}"
            copied = name in {t["type"] for t in entry["privateTypes"]}
            found = f"{wrapper}.{name}" in linked if copied else name in original
            if name in EXTRA["OVERLAYS"]["INLINE"]:
                owner, body, *_ = EXTRA["OVERLAYS"]["INLINE"][name]
                if (build != "project" or output != "isolated" or entry.get("owner") != owner
                        or entry.get("inlineBody") != body or not expanded):
                    raise ValueError("Unexpected inline presentation " + key)
                found = owner in original and f"{wrapper}.{body}" in linked
            if f'case "{key}":' not in swift.decode():
                raise ValueError("Missing example " + key)
            sample = dict(id=ident, kind=output, privateCopy=copied,
                          wrapperAndBodyFound=wrapper in linked and found)
            if "inlineBody" in entry:
                sample["inlineOwner"] = entry["owner"]
                sample["presentation"] = entry["presentation"]
            if name not in rows:
                rows[name] = sample
                continue
            # Keep one source destination and validate both independently
            # replayable picker states without counting the same view twice.
            first = rows[name]
            pair = tuple(f"{build}-example-isolated-{key}" for key in EXTRA["OFFLINE"]["PICKER_IDS"])
            if (not expanded or name != EXTRA["OFFLINE"]["PICKER"] or "variants" in first
                    or output != "isolated" or (first["id"], ident) != pair):
                raise ValueError("Duplicate example " + key)
            first["variants"] = [sample]
    return rows


def observations(runtime, visible, views):
    """Join the optional control samples by state and PNG. Mounted views can be behind a sheet."""
    controls = Path(os.getenv("TCGER_DEBUG_DIR", AUDIT["TRACES"] / "review")) / "controls"
    matched, mounted, front = 0, defaultdict(list), defaultdict(list)
    for key, receipt in sorted(runtime["captures"].items()):
        path = controls / (key + ".json")
        if key not in visible or receipt["evidence"] != "traced" or not path.is_file():
            continue
        sample = read(path)
        if (sample.get("id") != key or sample.get("state") != receipt["state"]
                or sample.get("hash") != sha256((AUDIT["TRACES"] / (key + ".png")).read_bytes()).hexdigest()):
            continue
        matched += 1
        for name in views.keys() & set(sample.get("mounted", [])):
            mounted[name].append(key)
            if "overlays" in sample and name in sample.get("front", []):
                front[name].append(key)
    return matched, mounted, front


# Hand-reviewed joins and gates supplement the route audit at the two pinned revisions.
MORE = {"project": {"MarkAsSoldSheet": "card-sale", "AddToWishlistSheet": "card-wishlist"}, "release": {}}
GATES = {"RecentDebugCapturesSheet": "server-or-account", "RecordSealedOpeningSheet": "server-or-account",
         "SmartFolderDetailView": "needs-existing-folder", "OnlineCodeScannerSheet": "device-fallback",
         "SealedBarcodeScannerSheet": "device-fallback", "CardScannerView": "simulator-tools"}
LEADS = {"OnlineCodeScannerSheet": "Code Vault → Add → Scan Printed or QR Codes. Check the unavailable state only.",
         "PackOpeningView": "Sealed → Open packs in the toolbar. Inspect the opening page without choosing a pack.",
         "CollectionHistorySheet": "Collections → Add → Collection History. Check the offline state.",
         "CollectionImportSheet": "Collections → Add → Import Collection. Stop before choosing a file.",
         "SmartFolderEditorSheet": "Collections → Add → New Smart Folder. Cancel before saving.",
         "GameOfflineDownloadsSheet": "Settings → Games → cloud icon on an installed game. Inspect only.",
         "SetDetailView": "Sets → a populated set. Open the set before changing filters or adding cards.",
         "CardDetailSheet": "Search → hold a result → Card Details. The ordinary tap can open Add instead."}


def review(build, stage, inv, settings, demangle, expanded=False):
    paths = [Path(x) for x in (stage / "files").read_text().splitlines()]
    files = {p.name: p for p in paths}
    if (inv["commit"] != AUDIT["PINS"][build] or len(files) != len(paths)
            or any(Path(x).name not in files for x in inv["swiftFiles"])
            or not read(stage / "out/result.json").get("ok")):
        raise ValueError("Unexpected stage or source inventory for " + build)
    views = {v["name"]: v for v in inv["swiftUIViews"] + inv["platformAdapters"]}
    target, defines, modules, conditions = settings
    guards, declarations, calls, imports, reachable = references(paths, set(views), modules, conditions)
    linked = bodies(stage / "out/app.wasm", demangle)
    original = {x.split(".")[-1] for x in linked if not x.startswith("AppPath")}
    app = files["TCGerApp.swift"].read_text()
    if "serverConfiguration = .onDevice" not in app or "enableLocalSession(force: true)" not in app:
        raise ValueError("Expected a local sample launch")
    samples = examples(build, app, linked, original, expanded)
    inline = {d["id"]: d["origins"] for d in inv["destinationCandidates"] if d["id"] not in views}
    if samples.keys() - views.keys() - inline.keys():
        raise ValueError("Example has no corresponding source declaration")
    for key in inline.keys() & samples.keys():
        if samples[key].get("presentation") not in inline[key]:
            raise ValueError("Missing inline origin " + key)
    rows = []
    for name in sorted(views.keys() | {d["id"] for d in inv["destinationCandidates"]}):
        view = views.get(name, {})
        role = view.get("classification", "platformAdapter" if view else "inline")
        row = {"name": name, "role": role}
        if view:
            decl = declarations.get(name)
            sites = calls.get(name, [])
            path = ("missing" if not decl else "inactive" if not decl["active"] else
                    "app-reference" if name in reachable else "no-calls" if not sites else
                    "trigger-commented" if all(c.get("commentedTrigger") for c in sites) else
                    "inactive-calls" if not any(c["active"] for c in sites) else "no-root-chain")
            row.update(source=view["file"], line=view["line"], stage=decl, reference=path, calls=sites)
            if view["kind"] == "View":
                row["bodyGetterFound"] = name in original
        if name in samples:
            row["example"] = samples[name]
        rows.append(row)
    return dict(commit=inv["commit"], launch="on-device-sample", target=target, defines=defines, guards=guards,
                swiftModulesNotLocated=sorted(imports - modules), stageFiles=len(paths),
                disabledShortcuts=[s["name"] for s in inv["appShortcuts"]
                                   if guards.get("HAS_NATIVE_APP_INTENTS") is False],
                rows=rows)


def refresh(build, data, runtime, visible, tokens, isolated_results):
    """Recompute transient evidence, including failures and removals, without re-reading WASM."""
    rows = data["rows"]
    views = {r["name"]: r for r in rows if "stage" in r}
    samples = {r["name"]: [r["example"], *r["example"].get("variants", [])]
               for r in rows if "example" in r}
    cases = [case for variants in samples.values() for case in variants]
    observed, mounted, front = observations(runtime, visible, views)
    destinations = {d["id"]: d for d in runtime["destinations"]}
    categories = EXTRA["OTHER_MATCHES"][build] | MORE[build]
    leads = {}
    for kind in ("examples", "isolated"):
        results = (isolated_results if kind == "isolated" else WALK / kind) / "results.json"
        items = {r["id"]: r for r in read(results)["items"]} if results.exists() else {}
        for e in cases:
            if e["kind"] != kind:
                continue
            ident = e["id"]
            item = items.get(ident)
            png = results.parent / (ident + ".png")
            passed = (item and item.get("passed") is True and item.get("state") == "ready"
                      and item.get("build") == build and ident == f"{build}-example-{item.get('example')}"
                      and item.get("token") == tokens[ident] and not item.get("icons") and not item.get("missing")
                      and not item.get("errors") and not item.get("blocked")
                      and png.is_file())
            if passed and item["example"] == "isolated-scan-match":
                proof = item.get("matchCards", {})
                passed = len(proof.get("cards", [])) == 2 and proof.get("sha256") == sha256(png.read_bytes()).hexdigest()
            e["capture"] = "passed" if passed else "pending" if not item else "unverified"
    for row in rows:
        name = row["name"]
        for key, evidence in (("mounted", mounted), ("front", front)):
            row.pop(key, None)
            if name in evidence:
                row[key] = evidence[name]
        if name in destinations:
            hit = set(destinations[name]["captures"])
            if name in categories:
                hit.add(build + "-" + categories[name])
            row["captures"] = sorted(hit & visible & runtime["captures"].keys())
            row["prerequisite"] = GATES.get(name, AUDIT["PREREQUISITES"].get(name, "inspect"))
            passed = any(e.get("capture") == "passed" for e in samples.get(name, []))
            row["evidence"] = "walk" if row["captures"] else "example-only" if passed else "unmatched"
            if not row["captures"] and name in LEADS and row.get("reference") == "app-reference":
                leads[name] = LEADS[name]
    swift = [r for r in rows if "bodyGetterFound" in r]
    counts = {"views": len(swift), "foundBodyGetters": sum(r["bodyGetterFound"] for r in swift),
              "controlSnapshots": observed, "mountedTypes": len(mounted), "foregroundTypes": len(front),
              "reference": dict(Counter(r["reference"] for r in swift)),
              "generic": sum(bool((r["stage"] or {}).get("generic")) for r in swift),
              "destinations": len(destinations), "directMatches": sum(bool(r.get("captures")) for r in rows),
              "destinationEvidence": dict(Counter(r["evidence"] for r in rows if "evidence" in r))}
    for kind in ("examples", "isolated"):
        group = [e for e in cases if e["kind"] == kind]
        counts[kind] = {"cases": len(group), "wrappersAndBodies": sum(e["wrapperAndBodyFound"] for e in group),
                        "privateCopies": sum(e["privateCopy"] for e in group),
                        "results": dict(Counter(e["capture"] for e in group))}
    data.update(counts=counts, leads=leads)


def unique(paths):
    matches = sorted({p.resolve() for p in paths})
    if len(matches) != 1:
        raise ValueError("Specify the stage or swift-demangle path explicitly")
    return matches[0]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--expanded", action="store_true", help="Read the separate expanded-preview bundles and stages")
    parser.add_argument("--isolated-results", type=Path, help="Directory with isolated results.json and screenshots")
    for b in BUILDS:
        parser.add_argument(f"--{b}-stage", type=Path, help="Staged directory containing files and out/app.wasm")
    parser.add_argument("--template", type=Path, help="Shared frontend-template.json for the two isolated stages")
    parser.add_argument("--demangle", type=Path, help="Path to swift-demangle in the host toolchain")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--manifest-only", action="store_true", help="Check bundle counts, IDs and hashes without a stage")
    mode.add_argument("--check", action="store_true", help="Check the pinned stages without writing reports")
    mode.add_argument("--refresh", action="store_true", help="Reuse existing stage evidence and update captures")
    args = parser.parse_args()
    tokens = manifest_tokens(args.expanded)
    if args.manifest_only:
        print("Verified 19 source previews and", len(tokens) - 19, "isolated cases")
        return
    out = WALK / "expanded-preview/availability" if args.expanded else OUT
    isolated_results = args.isolated_results or WALK / ("expanded-preview/isolated" if args.expanded else "isolated")
    inventory = read(WALK / "static/swift.json")
    if {b: inv["commit"] for b, inv in inventory["builds"].items()} != AUDIT["PINS"]:
        raise ValueError("Unexpected inventory revision")
    inputs = ["static/swift.json", *(folder + "/summary.json" for folder, _ in groups(args.expanded))]
    signature = sha256(b"".join((WALK / name).read_bytes() for name in inputs)).hexdigest()
    if args.refresh:
        result = read(out / "summary.json")
        if result.get("inputsSHA256") != signature:
            raise ValueError("The source inventory or example bundles changed. Run without --refresh.")
    else:
        stage_name = "expanded-preview" if args.expanded else "isolated"
        stages = {b: getattr(args, b + "_stage") or unique(Path("/dev/shm").glob(f"{prefix}.*/{stage_name}"))
                  for b, prefix in BUILDS.items()}
        template = args.template or Path(read(stages["project"] / "out/result.json")["devdir"]) / "frontend-template.json"
        demangle = (args.demangle or shutil.which("swift-demangle")
                    or unique((HOME / ".local/share/swiftshot").glob("*/toolchain/usr/bin/swift-demangle")))
        settings = config(template)
        result = {"schema": 1, "inputsSHA256": signature, "builds": {
            b: review(b, stages[b], inventory["builds"][b], settings, demangle, args.expanded) for b in BUILDS}}
    snapshot = AUDIT["snapshot"](inventory)
    visible = {r["id"] for r in read(AUDIT["TRACES"] / "screens.json")}
    result["checksSHA256"] = snapshot["checksSHA256"]
    for b, data in result["builds"].items():
        refresh(b, data, snapshot["builds"][b], visible, tokens, isolated_results)
        print(b, data["counts"])
        if args.check:
            check(b, data, args.expanded)
    if not args.check:
        EXTRA["save"](out / "summary.json", json.dumps(result, indent=2, ensure_ascii=False) + "\n")


def check(build, data, expanded=False):
    """Regression checks for these specific unstripped stages and example bundles."""
    fixture = ('#if canImport(Absent)\nHidden()\n#else\n#if !DISABLED\nVisible() // Fake()\n'
               '#endif\n#endif\nlet s = "Unrelated()"\n#Preview { Example() }')
    code = list(active_lines(fixture, set(), {"DISABLED": False}, {}))
    assert [(i, s.strip(), a) for i, s, a in code] == [(2, "Hidden()", False), (5, "Visible()", True),
                                                       (8, "let s =", True)]
    by_name = {r["name"]: r for r in data["rows"]}
    counts = data["counts"]
    expected, generic, previews = (163, 3, 9) if build == "release" else (299, 7, 10)
    isolated = len(EXTRA["case_table"](build, expanded))
    assert counts["views"] == counts["foundBodyGetters"] == expected
    assert counts["generic"] == generic and not data["swiftModulesNotLocated"]
    assert all(r["stage"] and r["stage"]["active"] for r in by_name.values() if "stage" in r)
    assert all(set(r.get("front", [])) <= set(r.get("mounted", [])) for r in by_name.values())
    assert all(r["reference"] == "app-reference" for r in by_name.values() if r.get("captures")
               and r["role"] != "inline")
    for kind, total in (("examples", previews), ("isolated", isolated)):
        assert counts[kind]["cases"] == counts[kind]["wrappersAndBodies"] == total
    assert by_name["ImageUploadSheet"]["reference"] == "no-calls"
    assert by_name["CardPreviewContextView"]["reference"] == "app-reference"
    assert by_name["TiltTesterView"]["reference"] == ("trigger-commented" if build == "release" else "no-calls")
    if build == "project":
        assert len(data["disabledShortcuts"]) == 3
        assert by_name["PokemonFoilOverlay"]["reference"] == "app-reference"
        assert by_name["CreateDeckSheet"]["example"]["privateCopy"]
    else:
        assert by_name["TiltTesterView"]["example"]["privateCopy"]
    assert not by_name["ServerSetupView"]["example"]["privateCopy"]


if __name__ == "__main__":
    main()
