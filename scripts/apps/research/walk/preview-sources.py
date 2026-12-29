"""Extract TCGer's pinned #Preview examples for a private SwiftAnywhere build.

Run from the repository root with Python 3.10 or newer. No checkout, compiler
or network is used. For each revision add only AppPathPreviews.swift to the
staged TCGer module and render AppPathPreviews(id: ...) under its existing
on-device environment. Keep the simulator frame offline and disposable.
The original expressions are private source excerpts and stay in dist/.
"""
import hashlib
import json
from pathlib import Path
import re
import runpy
import textwrap

HERE = Path(__file__).resolve().parent
AUDIT = runpy.run_path(str(HERE / "source-swift.py"))
OUT = AUDIT["ROOT"] / "dist/new/walk/swift-previews"

# These are reviewed examples in two immutable source trees. Do not guess
# how to evaluate arbitrary preview macros, preview traits or macros in tests.
TITLES = {
    "CollectionGuideRow": "Collection guide row",
    "AddCardToBinderSheet": "Add card to binder",
    "CardPreviewStrip": "Card preview strip",
    "CollectionCardView": "Collection cards",
    "CollectionStatsCard": "Collection statistics",
    "ColorPickerGrid": "Binder colors",
    "EmptyCollectionsView": "Empty collections",
    "PokemonRarityBadge": "Pokémon rarity badges",
    "ProfileView": "Profile",
    "TabBarCustomizationView": "Customize tabs",
}
CONTAINERS = {
    "AddCardToBinderSheet": "PreviewWrapper",
    "CardPreviewStrip": "VStack",
    "CollectionCardView": "ScrollView",
    "ColorPickerGrid": "PreviewWrapper",
    "PokemonRarityBadge": "VStack",
    "TabBarCustomizationView": "NavigationStack",
}
ENVIRONMENT = {"AddCardToBinderSheet", "ProfileView", "TabBarCustomizationView"}
IMAGE_EXAMPLES = {"CardPreviewStrip", "CollectionCardView"}
HEADER = re.compile(r'^#Preview(?:\("([^"\n]+)"\))? \{\n', re.M)


def sha(text):
    return hashlib.sha256(text.encode()).hexdigest()


def require(valid, detail):
    if not valid:
        raise ValueError("Review the pinned #Preview adaptation for " + detail)


def save(path, content):
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    if path.is_file() and path.read_bytes() == content.encode():
        return
    temp = path.with_suffix(path.suffix + ".next")
    temp.write_bytes(content.encode())
    temp.chmod(0o600)
    temp.replace(path)


def location(source, start, end):
    """One-based inclusive lines and zero-based half-open UTF-8 offsets."""
    return {
        "line": source.count("\n", 0, start) + 1,
        "endLine": source.count("\n", 0, end - 1) + 1,
        "startByte": len(source[:start].encode()),
        "endByte": len(source[:end].encode()),
        "sha256": sha(source[start:end]),
    }


def extract(path, source):
    # In both revisions every macro is top-level, at the end of its file.
    # The only unindented closing brace after the header ends the macro.
    matches = list(HEADER.finditer(source))
    require(source.count("#Preview") == len(matches) == 1, path)
    header = matches[0]
    tail = source[header.end():]
    require(tail.endswith("}\n") and re.findall(r"^.*\S.*$", tail, re.M)[-1] == "}", path)
    require(all(line.startswith("    ") or not line.strip() for line in tail[:-2].splitlines()), path)
    body = tail[:-2]
    name = "CollectionGuideRow" if path == "Views/CollectionGuidesView.swift" else Path(path).stem
    require(name in TITLES and name + "(" in body, path)
    require(header[1] in (None, TITLES[name]), path)
    key = re.sub(r"(?<!^)([A-Z])", r"-\1", name).lower()
    info = {
        "id": key, "title": TITLES[name], "declaredName": header[1],
        "component": name, "rootExpression": CONTAINERS.get(name, name),
        "file": path, "declaration": location(source, header.start(), len(source) - 1),
        "expression": location(source, header.end(), len(source) - 2),
        "expressionFile": f"expressions/{key}.swift.txt",
        "privateTypes": [], "inheritedEnvironment": name in ENVIRONMENT,
        "changes": [], "requirements": [],
    }
    return info, body


def implementation(build, info, source, body):
    name = info["component"]
    changes, requirements = info["changes"], info["requirements"]
    members = []
    if name == "CollectionGuideRow":
        # Nest copies to preserve Swift file privacy and avoid modifying or
        # recompiling the original CollectionGuidesView.swift.
        private = ["CollectionGuideProgress"] if build == "project" else []
        for symbol in private + ["CollectionGuideRow"]:
            match = re.search(r"^private struct " + symbol + r": [^\n]*\{\n.*?^\}", source, re.S | re.M)
            require(match is not None, symbol)
            info["privateTypes"].append({"type": symbol, **location(source, *match.span())})
            members.append(textwrap.indent(match[0], "    "))
        changes.append("Nest source-local guide types in the generated wrapper.")
    if name in ENVIRONMENT:
        # A separate EnvironmentStore() can use the app's default server.
        # The host already supplies a disposable, on-device store.
        if name == "AddCardToBinderSheet":
            body, count = re.subn(r"^        @StateObject private var environmentStore = EnvironmentStore\(\)\n\n",
                                  "", body, flags=re.M)
            require(count == 1, name)
            body, count = re.subn(r"^            \.environmentObject\(environmentStore\)\n", "", body, flags=re.M)
            require(count == 1, name)
            callback = "_, _, _" if build == "project" else "_, _"
            body, count = re.subn(r"^                onAdd: \{ [^\n]+ in\n +print\([^\n]*\)\n                \}",
                                  "                onAdd: { " + callback + " in }", body, flags=re.M)
            require(count == 1, name)
            changes.append("Replace the sample console callback with a no-op.")
        else:
            body, count = re.subn(r"^ +\.environmentObject\(EnvironmentStore\(\)\)\n", "", body, flags=re.M)
            require(count == 1, name)
        changes.append("Inherit the staged app's local EnvironmentStore.")
        requirements.append("Disposable on-device session with local sample data.")
        if name == "ProfileView":
            requirements.append("Profile state depends on the local user. Stop before editing account data.")
        if name == "TabBarCustomizationView":
            requirements.append("Changes to tab order affect the local sample session.")
    if name in IMAGE_EXAMPLES:
        body, count = re.subn(r'(imageUrl(?:Small)?: )"https://images\.ygoprodeck\.com/[^"\n]+"',
                              r'\g<1>nil', body)
        require(count == 4, name)
        changes.append("Set the four remote card image fields to nil.")
        requirements.append("Expect image placeholders in offline mode.")
    if name == "PokemonRarityBadge":
        requirements.append("Use bundled rarity artwork. Block fallback network requests.")
    if info["rootExpression"] == "PreviewWrapper":
        nested, tail = body.rsplit("\n\n    return ", 1)
        require(nested.startswith("    struct PreviewWrapper: View {") and tail == "PreviewWrapper()\n", name)
        members.append(nested)
        body = "    PreviewWrapper()\n"
        changes.append("Hoist the local PreviewWrapper into a nested view.")
    require(body.startswith("    " + info["rootExpression"] + "(") or
            body.startswith("    " + info["rootExpression"] + " {"), name)
    members.append("    var body: some View {\n" + textwrap.indent(body, "    ") + "    }")
    wrapper = "AppPathExample" + name
    info["wrapper"] = wrapper
    return (f"// {info['file']} line {info['declaration']['line']}\n"
            + f"private struct {wrapper}: View {{\n" + "\n\n".join(members) + "\n}\n")


def gallery(rows):
    cases, links = [], []
    for row in rows:
        key, title, wrapper = row["id"], row["title"], row["wrapper"]
        cases.append(f'        case "{key}": return AnyView({wrapper}())')
        links.append(f'                    NavigationLink {{ {wrapper}() }} label: {{ Text("{title}") }}')
    return '''struct AppPathPreviews: View {
    let id: String

    init(id: String = "") {
        self.id = id
    }

    static var requestedID: String? {
        ProcessInfo.processInfo.environment["APPPATH_SWIFT_PREVIEW"]
    }

    var body: some View {
        if id.isEmpty || id == "index" {
            NavigationStack {
                List {
''' + "\n".join(links) + '''
                }
                .navigationTitle("TCGer previews")
            }
        } else {
            example
        }
    }

    private var example: AnyView {
        switch id {
''' + "\n".join(cases) + '''
        default: return AnyView(Text("Unknown preview"))
        }
    }
}
'''


def generate(build, pin):
    dest = OUT / build
    files = AUDIT["read_sources"](build)
    rows, wrappers = [], []
    for path, source in sorted(files.items()):
        require("PreviewProvider" not in source, path)
        if "#Preview" not in source:
            continue
        info, body = extract(path, source)
        wrappers.append(implementation(build, info, source, body))
        rows.append(info)
        raw = source.encode()[info["expression"]["startByte"]:info["expression"]["endByte"]]
        require(raw == body.encode(), path)
        save(dest / info["expressionFile"], body)
    expected = set(TITLES) - ({"PokemonRarityBadge"} if build == "release" else set())
    require(len(rows) == len(expected) and {r["component"] for r in rows} == expected, build)
    require(len({r["id"] for r in rows}) == len(rows), build)
    swift = ("// Generated privately from TCGer " + pin + "\nimport Foundation\nimport SwiftUI\n\n"
             + gallery(rows) + "\n" + "\n".join(wrappers))
    require(not any(t in swift for t in ("https://", "http://", "#Preview", "EnvironmentStore()")), build)
    save(dest / "AppPathPreviews.swift", swift)
    return {"revision": pin, "swift": build + "/AppPathPreviews.swift", "sha256": sha(swift),
            "count": len(rows), "previews": rows}


if __name__ == "__main__":
    builds = {build: generate(build, pin) for build, pin in AUDIT["PINS"].items()}
    summary = {
        "scope": "Source examples only. These do not establish that navigation reaches a view.",
        "fileRoot": AUDIT["PREFIX"],
        "offsets": "Lines are one-based and inclusive. Byte ranges are half-open UTF-8 offsets.",
        "expressionRoot": "Paths are relative to the respective build directory.",
        "builds": builds,
    }
    save(OUT / "summary.json", json.dumps(summary, indent=2, ensure_ascii=False) + "\n")
    for build, report in builds.items():
        print(build, report["count"], report["swift"])
