"""Prepare explicitly opt-in, capture-only TCGer views for offline WASI tests.

Run python3 -B scripts/apps/research/walk/extra-previews.py after source-swift.py
and the TCGer walk. The default 23 cases stay in dist/new/walk/extra-previews.
Use --expanded for more cases under dist/new/walk/expanded-preview, or --check
to compare either generated bundle with its saved files without writing.
Use each build's AppPathExtraPreviews.swift in that staged module, passing the
listed isolated-* id explicitly under the existing disposable on-device stores.
Keep network and user input blocked. These samples never count as a route or
an app-declared #Preview. The script does not compile or run Swift.
"""
import argparse
from collections import Counter
import json
from pathlib import Path
import re
import runpy
from textwrap import dedent, indent

HERE = Path(__file__).resolve().parent
PREVIEW = runpy.run_path(str(HERE / "preview-sources.py"))
OFFLINE = runpy.run_path(str(HERE / "offline-cases.py"))
OVERLAYS = runpy.run_path(str(HERE / "inline-cases.py"))
LIBRARY = runpy.run_path(str(HERE / "library-cases.py"))
PACKS = runpy.run_path(str(HERE / "pack-cases.py"))
DETAIL = runpy.run_path(str(HERE / "detail-cases.py"))
AUDIT = PREVIEW["AUDIT"]
save, sha, location, require = (PREVIEW[k] for k in ("save", "sha", "location", "require"))
WALK = AUDIT["ROOT"] / "dist/new/walk"
OUT = WALK / "extra-previews"
EXPANDED = WALK / "expanded-preview"

# Short ID, display title, destination, construction, expected text fragments.
# The root view bypasses navigation deliberately. Keep each requirement explicit.
COMMON = [
    ("welcome", "Get started", "ServerSetupView",
     "NavigationStack { ServerSetupView() }.disabled(true)", ["Get Started", "Works fully offline"]),
    ("sealed-match", "Barcode result from the catalog", "ScannedSealedProductSheet",
     "ScannedSealedProductSheet(product: product, onAdd: { _, _ in })",
     ["Add Sealed Product", "Surging Sparks Booster Box"]),
]
RELEASE = [
    ("copy", "Choose a copy", "CopySelectionSheet",
     "CopySelectionSheet(card: sample, onSelect: { _ in })", ["Select Copy", "Copy #1"]),
    ("choose-binder", "Binder selection", "BinderSelectionSheet",
     'BinderSelectionSheet(binders: binders, selectedBinderId: .constant("sample-binder-1"))',
     ["Choose Binder", "Favorites Binder", "Trade Binder"]),
    ("details", "Card details", "CardDetailSheet",
     "CardDetailSheet(card: sample.previewCard, showPricing: true, showCardNumbers: true)",
     ["Card Details", "Charizard ex"]),
    ("tilt", "Tilt demo at rest", "TiltTesterView",
     "TiltTesterView(cards: [])", ["Tilt Card Demo", "Barry"]),
]
PROJECT = [
    ("libraries", "Install a game", "GameInstallationView",
     "GameInstallationView(catalogStore: CatalogStore.shared)", ["Game Libraries", "Install a Game"]),
    ("decks", "Decks offline", "DecksView", "DecksView()", ["Connect a Server for Decks"]),
    ("trades", "Trades offline", "TradesView", "TradesView()", ["Connect a Server for Trades"]),
    ("activity", "Activity offline", "ActivityView", "ActivityView()", ["Connect a Server for Activity"]),
    ("operations", "Library operations offline", "LibraryOperationsView",
     "NavigationStack { LibraryOperationsView() }", ["Library Operations", "Connect a Server"]),
    ("create-deck", "New deck", "CreateDeckSheet", "CreateDeckSheet(onCreated: { _ in })",
     ["New Deck", "Format (optional)"]),
    ("import-deck", "Import deck", "ImportDeckSheet", "ImportDeckSheet(onImported: { _ in })",
     ["Import Deck", "Deck name (optional)"]),
    ("create-storage", "New storage", "CreateStorageContainerSheet",
     "CreateStorageContainerSheet(onCreated: {})", ["New Storage", "Unsorted queue"]),
    ("entry", "Rapid set entry", "RapidSetEntryView", "NavigationStack { RapidSetEntryView() }",
     ["Rapid Set Entry", "Add and Keep Typing"]),
    ("provenance", "Price provenance", "PricingProvenanceView", "NavigationStack { PricingProvenanceView() }",
     ["Price Provenance", "Load Tracked Quote"]),
    ("cert", "PSA intake", "PSACertIntakeView", "NavigationStack { PSACertIntakeView() }",
     ["PSA Intake", "Look Up"]),
    ("identity", "Printed identity", "PrintedIdentityEditorView", "NavigationStack { PrintedIdentityEditorView() }",
     ["Printed Identity", "Save Printed Identity"]),
    ("cost", "Cost split form", "AcquisitionCostSplitterView", "NavigationStack { AcquisitionCostSplitterView() }",
     ["Cost Split", "Record Exact-Cent Split"]),
    ("bulk-binder", "Binder for a set", "BulkBinderPicker",
     "BulkBinderPicker(collections: binders, onSelect: { _ in })", ["Choose Binder", "Favorites Binder"]),
    ("bulk-condition", "Batch condition", "BulkConditionSheet",
     "BulkConditionSheet(selectedCount: 1, onSelect: { _ in })", ["Change Condition", "Near Mint"]),
]

FOLDER = ("chase-folder", "Pokémon chase cards", "SmartFolderDetailView",
          "SmartFolderDetailView(folder: chase)", ["Pokémon chase cards", "cards match", "Charizard ex"])
ADDITIONS = {
    "release": [
        ("select-print", "Lightning Bolt printings", "SelectPrintSheet",
         "SelectPrintSheet(card: first, selectedPrint: .constant(first), initialPrints: prints)",
         ["Select a Print", "Magic 2010", "Double Masters"]),
        FOLDER,
    ],
    "project": [
        FOLDER,
        ("binder-search", "Find a card for Favorites Binder", "AddCardToBinderFromSearchView",
         "AddCardToBinderFromSearchView(binderId: favorites.id)", ["Add Card to Binder", "Add a Card"]),
        ("wishlist-rule", "Add cards by name", "AddWishlistRuleSheet",
         "AddWishlistRuleSheet(wishlist: wish, onComplete: nil)", ["Add in Bulk", "Every printing"]),
        ("wishlist-sets", "Track Paldean Fates", "AddSetsToWishlistSheet",
         "AddSetsToWishlistSheet(sets: [paf], initialSetIDs: [paf.id], wishlist: wish)",
         ["Add Sets to Wishlist", "Paldean Fates", "Add 1 Set"]),
        ("track-set", "Choose a wishlist for a set", "WishlistPickerSheet",
         'WishlistPickerSheet(title: "Track Set In", onSelect: { _ in })', ["Track Set In", "Want List", "Grails"]),
        ("scanner-choice", "Choose a scanner", "ScannerGameChoicePrompt",
         "ScannerGameChoicePrompt(store: offline, request: .init(modes: [.pokemon, .mtg, .yugioh]), "
         "onSelect: { _ in }, onCancel: {})", ["Choose a scanner", "Download required"]),
        ("scanner-offline", "Scanner package offline", "ScannerAssetInstallPrompt",
         "ScannerAssetInstallPrompt(store: offline, request: .init(game: .pokemon, kind: .install), "
         "onChooseAnotherScanner: nil)", ["Install before scanning", "Connect to the internet to load package details"]),
    ],
}


def case_table(build, expanded=False):
    rows = COMMON + {"release": RELEASE, "project": PROJECT}[build]
    if expanded:
        rows += ADDITIONS[build] + OFFLINE["rows"](build) + OVERLAYS["rows"](build)
        rows += PACKS["rows"](build) + DETAIL["rows"](build)
        if build == "project":
            rows += LIBRARY["ROWS"]
    require(len({r[0] for r in rows}) == len(rows), build + " duplicate case")
    grouped = {}
    for key, _, component, *_ in rows:
        grouped.setdefault(component, []).append(key)
    repeated = {n: tuple(ids) for n, ids in grouped.items() if len(ids) > 1}
    expected = {OFFLINE["PICKER"]: OFFLINE["PICKER_IDS"]} if expanded else {}
    require(repeated == expected, build + " duplicate component")
    return rows

# File-private forms have no visible result without a server. The initial
# layout is still useful. Remove every async handler, including keyboard
# submits, from these isolated copies. Never alter the application's versions.
EMPTY_FORMS = {
    "CreateDeckSheet": ["create"], "ImportDeckSheet": ["importDeck"],
    "CreateStorageContainerSheet": ["create"], "RapidSetEntryView": ["add", "add", "undo"],
    "PricingProvenanceView": ["load"], "PSACertIntakeView": ["lookupCert", "intake"],
    "PrintedIdentityEditorView": ["save"], "AcquisitionCostSplitterView": ["split"],
}
LOCAL_TYPES = {
    "PricingProvenanceView": "OperationLoadState", "PSACertIntakeView": "OperationLoadState",
    "PrintedIdentityEditorView": "OperationLoadState",
    "AcquisitionCostSplitterView": "DecimalCentsRoundingBehavior",
}
# Some recent successful walks predate their mapping in source-swift.py.
# This table is solely for avoiding duplicate suggestions.
OTHER_MATCHES = {
    "project": {"BinderSelectionSheet": "card-destination", "SharedWebSessionSettingsView": "scanner-share",
                "SealedProductDetailSheet": "sealed-product", "SealedSetCardsSheet": "sealed-cards",
                "EditSealedInventorySheet": "sealed-edit"},
    "release": {"AddCardToBinderSheet": "search-add"},
}


def declaration(text, name):
    hits = list(re.finditer(r"^(?:private )?(?:final )?(?:struct|enum|class) "
                            + re.escape(name) + r"\b[^\n]*\{\n.*?^\}", text, re.M | re.S))
    require(len(hits) == 1, name)
    return hits[0]


def strip_actions(name, text):
    calls = re.findall(r"Task \{ await (\w+)\([^()\n]*\) \}", text)
    require(calls == EMPTY_FORMS[name], name + " callbacks")
    text = re.sub(r"Task \{ await \w+\([^()\n]*\) \}", "", text)
    text = text.replace("    private let apiService = APIService()\n", "")
    for func in sorted(set(calls)):
        text, count = re.subn(r"^    @MainActor\n    private func " + func +
                              r"\([^\n]*\) async \{\n.*?^    \}\n", "", text, flags=re.S | re.M)
        require(count == 1, name + "." + func)
    if name == "RapidSetEntryView":
        text = text.replace("        .onAppear { numberFocused = true }\n", "")
    require(not re.search(r"\b(Task|await|APIService|apiService|authToken|nilIfBlank)\b|\.task\b", text), name)
    return text


def fixture(name, body, source):
    changes, requirements, guards = [], [], []
    if name == "ServerSetupView":
        changes.append("Disable the setup controls to prevent configuration changes.")
        requirements.append("Launch directly on the on-device setup page before normal routing.")
    elif name == "GameInstallationView":
        requirements.append("AppFeatureDependencies and CatalogStore.shared from the test app.")
    elif name == "ScannedSealedProductSheet":
        requirements.append("Use sealed-product-1 from the built-in catalog. No scan or inventory write.")
        guards.append('let product = LocalStore.shared.getSealedProducts().first(where: { $0.id == "sealed-product-1" })')
    elif name in {"BinderSelectionSheet", "BulkBinderPicker", "CopySelectionSheet", "CardDetailSheet"}:
        requirements.append("Read only the two named sample binders from LocalStore.")
        guards.append("binders.count == 2")
        if name in {"CopySelectionSheet", "CardDetailSheet"}:
            guards.append('let sample = binders.first?.cards.first(where: { $0.id == "sample-cc-1" })')
            guards.append('sample.name == "Charizard ex"')
            if name == "CopySelectionSheet":
                guards.append("sample.copies.count == 2")
    elif name == "TiltTesterView":
        require("private static let demoCards:" in source and "enableMotion: true" in source, name)
        body = "private " + body.replace("enableMotion: true", "enableMotion: false")
        body = body.replace("enableDrag: true", "enableDrag: false")
        changes.append("Use the original demo cards with motion and dragging turned off.")
        requirements.append("The release dashboard hides the trigger. Artwork requires bundled assets.")
    elif name in {"DecksView", "TradesView", "ActivityView"}:
        load = body[body.index("private func load() async"):]
        require(load.index("guard !environmentStore.serverConfiguration.isOnDevice") <
                load.index("try await apiService."), name)
        requirements.append("Use the on-device server requirement message. The loader exits before any request.")
    elif name == "LibraryOperationsView":
        require("if environmentStore.serverConfiguration.isOnDevice" in body, name)
        requirements.append("Render the on-device branch only.")
    elif name in EMPTY_FORMS:
        body = strip_actions(name, body)
        changes.append("Keep the blank form and remove server handlers and their tasks.")
        if name == "RapidSetEntryView":
            changes.append("Suppress automatic focus for the static capture.")
    elif name == "BulkConditionSheet":
        requirements.append("One selection for layout only. Changing condition has no effect.")
    else:
        raise ValueError(name)
    return body, changes, requirements, guards


def sample_folder(project):
    """Reuse the first Swift literal without executing the method that installs it."""
    path = "Services/EnvironmentStore.swift"
    text = project[path]
    match = re.search(r"^    func loadSampleSmartFolders\(\) \{\n        let samples = \[\n"
                      r"(            SmartFolder\(\n.*?^            \)),", text, re.M | re.S)
    require(match and 'name: "Pokémon chase cards"' in match[1] and "matchMode: .any" in match[1]
            and match[1].count("SmartFolderRule(") == 2, "project sample folder")
    return dedent(match[1]), {"build": "project", "revision": AUDIT["PINS"]["project"],
                             "file": path, **location(text, *match.span(1))}


def expanded_fixture(name, body, sources, folder):
    """Read-only inputs for public-in-module Swift views. Keep all app copies unmodified."""
    changes, requirements, guards, setup = [], [], [], []
    require(body.startswith("struct "), name + " access")
    if name == "SelectPrintSheet":
        require("if let initialPrints" in body and "else if prints.count <= 1" in body, name)
        setup.append('let prints = LocalStore.shared.getCardPrints(tcg: "magic", cardId: "sample-magic-lightning-bolt-m10")')
        guards += ["prints.count == 2", "let first = prints.first",
                   'first.id == "sample-magic-lightning-bolt-m10"', 'first.setName == "Magic 2010"',
                   'prints.last?.id == "sample-magic-lightning-bolt-2xm"', 'prints.last?.setName == "Double Masters"']
        requirements.append("Supply both Lightning Bolt printings from LocalStore. A single print dismisses the sheet.")
        changes.append("Use a constant selection. Supplying initial prints skips the loader.")
    elif name == "SmartFolderDetailView":
        service = sources["Services/APIService+Collections.swift"]
        require(re.search(r"if config\.isOnDevice \{\s+return (?:LocalStore\.shared|localStore)\.getCollections\(\)",
                          service) and "folder.matches(card:" in body, name)
        setup.append("let chase = " + folder[0])
        guards += ['let sample = binders.first?.cards.first(where: { $0.id == "sample-cc-1" })',
                   'sample.name == "Charizard ex"', "chase.matches(card: sample)"]
        requirements.append("Use the on-device collection reader and the sample Charizard ex.")
        changes.append("Reuse the project's Pokémon chase cards value in memory. No saved folder is installed.")
    elif name == "AddCardToBinderFromSearchView":
        require("if searchModel.hasSearched && !searchModel.normalizedQuery.isEmpty" in body
                and ".task" not in body and "async -> Void = { _ in }" in body, name)
        guards += ['let favorites = binders.first(where: { $0.id == "sample-binder-1" })',
                   'favorites.name == "Favorites Binder"']
        requirements.append("Open the blank search for Favorites Binder without submitting or starting a scan.")
    elif name in {"AddWishlistRuleSheet", "AddSetsToWishlistSheet"}:
        guards += ['let wish = LocalStore.shared.getWishlists().first(where: { $0.id == "sample-wishlist-1" })',
                   'wish.name == "Want List"']
        if name == "AddWishlistRuleSheet":
            require("private var mode: Mode = .name" in body and "if mode == .set { await loadSets() }" in body, name)
            requirements.append("Use the default name rule for Want List. The initial mode skips set loading.")
        else:
            require("if fixedWishlist == nil {\n            await loadWishlists()" in body
                    and "if availableSets.isEmpty {\n            await loadSets()" in body, name)
            guards += ['let paf = LocalStore.shared.getSets(tcg: "pokemon").first(where: { $0.code == "PAF" })',
                       'paf.tcg == "pokemon"', 'paf.name == "Paldean Fates"']
            requirements.append("Supply Want List and Paldean Fates to skip both initial sheet loaders.")
            changes.append("Preselect the single local set without adding it to the wishlist.")
    elif name == "WishlistPickerSheet":
        require("if config.isOnDevice { return localStore.getWishlists() }" in
                sources["Services/APIService+Wishlists.swift"] and "await wishlistStore.load(" in body, name)
        setup.append("let lists = LocalStore.shared.getWishlists()")
        guards += ['lists.contains(where: { $0.id == "sample-wishlist-1" && $0.name == "Want List" })',
                   'lists.contains(where: { $0.id == "sample-wishlist-2" && $0.name == "Grails" })']
        requirements.append("Use the inherited on-device WishlistStore and wait for both sample wishlists.")
        changes.append("Leave the selection callback empty.")
    elif name in {"ScannerGameChoicePrompt", "ScannerAssetInstallPrompt"}:
        # The install prompt refreshes its own manifest even if the store's
        # initializer does not. Both possible URL sources must be absent.
        service = sources["Services/ScannerAssetStore.swift"]
        fetch = service[service.index("private func fetchManifest(for game: String)"):]
        require("if refreshOnInit" in service and "let sources = packageSources().filter" in service
                and fetch.index("guard let url = package?.url ?? baseURL?") <
                fetch.index("throw StoreError.unavailable }", fetch.index("guard let url =")) <
                fetch.index("try await session.data(for: request)"), name)
        setup.append("let offline = ScannerAssetStore(baseURL: nil, packageSources: { [] }, refreshOnInit: false)")
        guards += ["offline.installedVersions.isEmpty", "offline.manifests.isEmpty"]
        requirements.append("Use a disposable scanner asset store with no packages, manifests or download URLs.")
        changes.append("Show only the offline prompt. No camera, scanner session or installation runs.")
    else:
        raise ValueError(name)
    return changes, requirements, guards, setup


def save_generated(path, content, check):
    if check:
        require(path.is_file() and path.read_bytes() == content.encode(), str(path))
    else:
        save(path, content)


def generate(build, inventory, sources, *, folder=None, check=False):
    declarations = {r["name"]: r for r in inventory["swiftUIViews"]}
    expanded = folder is not None
    dest = (EXPANDED if expanded else OUT) / build
    additions = {r[2] for r in ADDITIONS[build]}
    scratch = {r[2] for r in OFFLINE["rows"](build)}
    nested, cases, rows, factories, extensions = {}, [], [], {}, {}
    library = {r[2] for r in LIBRARY["ROWS"]} if expanded and build == "project" else set()
    packs = {r[2] for r in PACKS["rows"](build)} if expanded else set()
    details = {r[2] for r in DETAIL["rows"](build)} if expanded else set()
    if library:
        nested["IsolatedLibrary"] = LIBRARY["SAMPLE"]
    if expanded and build == "project":
        OVERLAYS["check_prints"](sources["Services/LocalSampleCatalog.swift"], require)
    for key, title, name, constructor, markers in case_table(build, expanded):
        key = "isolated-" + key
        inline = OVERLAYS["INLINE"].get(name)
        owner = inline[0] if inline else name
        data = declarations[owner]
        require(inline or data["classification"] == "destinationCandidate", name)
        path = data["file"]
        text = sources[path]
        original = declaration(text, owner)
        start, end = original.span()
        loc = location(text, start, end)
        require(loc["line"] == data["line"], path)
        if inline:
            source = next(d for d in inventory["destinationCandidates"] if d["id"] == name)
            site, = source["origins"]
            require(site["site"].startswith(path + ":"), name)
            line = int(site["site"].rsplit(":", 2)[1])
            require(("." + site["role"] + "(") in text.splitlines()[line - 1], name)
            item = OVERLAYS["build"](name, original[0], require)
            if item["extension"]:
                extensions[path] = item["extension"]
            expr = "expressions/" + key + ".swift.txt"
            block = location(text, start + item["start"], start + item["end"])
            save_generated(dest / expr, original[0][item["start"]:item["end"]], check)
            nested[constructor] = item["body"]
            cases.append('        case "' + key + '":')
            cases.extend(indent(step, "            ") for step in item["setup"])
            if item["guards"]:
                cases.append("            guard " + ",\n                  ".join(item["guards"]) + " else { return missing }")
            cases.append("            return AnyView(" + constructor + "(" + item["arguments"] + "))")
            rows.append({
                "id": key, "title": title, "declaredName": None, "component": name, "rootExpression": constructor,
                "inlineBody": constructor, "owner": owner, "presentation": site, "file": path, "declaration": loc,
                "expression": block, "expressionFile": expr, "privateTypes": [],
                "inheritedEnvironment": True, "changes": item["changes"], "requirements": item["requirements"],
                "wrapper": "AppPathExtraPreviews", "markers": markers, "captureOnly": True,
            })
            continue
        body = re.search(r"^    var body: some View \{\n(.*?)^    \}", original[0], re.M | re.S)
        require(body is not None, name)
        block = location(text, start + body.start(1), start + body.end(1))
        expr = "expressions/" + key + ".swift.txt"
        save_generated(dest / expr, body[1], check)
        privacy = []
        if name in packs:
            rendering, changes, requirements, guards, setup, helpers = PACKS["prepare"](
                name, original[0], sources, declaration, require)
            for src, symbol, helper, body_text in helpers:
                require(symbol not in nested, "duplicate helper " + symbol)
                nested[symbol] = body_text
                privacy.append({"type": symbol, "file": src, **location(sources[src], *helper.span())})
        elif name in details:
            rendering, changes, requirements, guards, setup, helpers = DETAIL["fixture"](
                name, original[0], sources, require)
            for helper, adapt in helpers.items():
                item = declaration(text, helper)
                require(helper not in nested, helper + " duplicate helper")
                nested[helper] = adapt(item[0])
                privacy.append({"type": helper, **location(text, *item.span())})
        elif name in library:
            rendering, changes, requirements, guards, setup = LIBRARY["fixture"](name, original[0], require)
        elif name in OFFLINE["STARTUP"]:
            rendering, changes, requirements, guards, setup = OFFLINE["startup"](build, name, original[0], require)
        elif name in scratch:
            factory, changes, requirements, guards, setup = OFFLINE["scanner"](build, name, constructor, require)
            factories.setdefault(path, []).append(factory)
            rendering = ""
        elif name in additions:
            rendering = original[0]
            changes, requirements, guards, setup = expanded_fixture(name, rendering, sources, folder)
        else:
            rendering, changes, requirements, guards = fixture(name, original[0], text)
            setup = []
        if rendering.startswith("private "):
            changes.append("Nest the destination in the isolated host to preserve file privacy.")
            helpers = LIBRARY["HELPERS"].get(name, ()) if name in library else ()
            for helper in ((LOCAL_TYPES[name],) if name in LOCAL_TYPES else helpers):
                item = declaration(text, helper)
                helper_body = LIBRARY["helper"](helper, item[0], require) if name in library else item[0]
                require(helper not in nested or nested[helper] == helper_body, helper + " duplicate helper")
                nested[helper] = helper_body
                privacy.append({"type": helper, **location(text, *item.span())})
            nested[name] = rendering
            privacy.append({"type": name, **loc})
        cases.append('        case "' + key + '":')
        cases.extend(indent(step, "            ") for step in setup)
        if guards:
            cases.append("            guard " + ",\n                  ".join(guards) + " else { return missing }")
        if name in scratch or name in library:
            constructor += ".disabled(true)"
        cases.append("            return AnyView(" + constructor + ")")
        rows.append({
            "id": key, "title": title, "declaredName": None, "component": name,
            "rootExpression": constructor.split("(", 1)[0].split(" ", 1)[0], "file": path,
            "declaration": loc, "expression": block, "expressionFile": expr, "privateTypes": privacy,
            "inheritedEnvironment": True, "changes": changes, "requirements": requirements,
            "wrapper": "AppPathExtraPreviews", "markers": markers, "captureOnly": True,
        })
        if name == "SmartFolderDetailView":
            rows[-1]["fixtureSource"] = folder[1]
    files = {}
    if expanded:
        model = OFFLINE["MODEL"]
        factories[model] = [OFFLINE["picker_model"](build, sources[model], require)]
    for path in sorted(factories.keys() | extensions.keys()):
        methods = factories.get(path, [])
        owner = "CardScannerViewModel" if path == OFFLINE["MODEL"] else "AppPathExtraPreviews"
        text = "\n#if os(WASI)\n"
        if methods:
            text += "extension " + owner + " {\n" + "\n\n".join(methods) + "\n}\n"
        text += extensions.get(path, "") + "#endif\n"
        require(not re.search(r"https?://|\b(Task|await|APIService|authToken|ProcessInfo)\b|\.task\b", text), path)
        rel = "factories/" + path + ".txt"
        save_generated(dest / rel, text, check)
        files[path] = {"source": build + "/" + rel, "sha256": sha(text)}
    swift = '''// Private source study. The host must explicitly supply an isolated-* key.
#if os(WASI)
import Foundation
import SwiftUI

struct AppPathExtraPreviews: View {
    let id: String
    @EnvironmentObject private var environmentStore: EnvironmentStore

    init(id: String) { self.id = id }

    var body: some View {
        if environmentStore.serverConfiguration.isOnDevice {
            example.allowsHitTesting(false)
        } else {
            Text("Offline sample required")
        }
    }

    private var binders: [Collection] {
        let entries = LocalStore.shared.getCollections()
        return ["sample-binder-1", "sample-binder-2"].compactMap { sampleID in
            entries.first(where: { $0.id == sampleID })
        }
    }

    private var missing: AnyView { AnyView(Text("Sample unavailable")) }

    private var example: AnyView {
        switch id {
''' + "\n".join(cases) + '''
        default: return missing
        }
    }

''' + indent("\n\n".join(nested.values()), "    ") + "\n}\n#endif\n"
    for path, factory in files.items():
        # The example token must change if the private input changes.
        swift += "// " + path + " " + factory["sha256"] + "\n"
    require(not re.search(r"https?://|\b(Task|await|APIService|authToken|ProcessInfo)\b|\.task\b", swift), build)
    save_generated(dest / "AppPathExtraPreviews.swift", swift, check)
    return {"revision": inventory["commit"], "swift": build + "/AppPathExtraPreviews.swift",
            "sha256": sha(swift), "count": len(rows), "previews": rows,
            **({"factories": files} if files else {})}


def source_hints(text, name):
    """Source clues for triage. An explicit initializer may override stored inputs."""
    view = declaration(text, name)
    first = text.count("\n", 0, view.start()) + 1
    fields = re.findall(
        r"^    (?:@(Binding|ObservedObject|EnvironmentObject)\s+)?"
        r"(?:private )?(?:let|var) (\w+): ([^=\n{]+)$", view[0], re.M)
    return {
        "filePrivate": view[0].startswith("private "),
        "initializerLines": [first + i for i, line in enumerate(view[0].splitlines())
                             if re.match(r"    (?:private )?init\(", line)],
        "environmentObjects": [kind.strip() for attr, _, kind in fields if attr == "EnvironmentObject"],
        "storedInputs": [{"name": field, "type": kind.strip(), **({"wrapper": attr} if attr else {})}
                         for attr, field, kind in fields if attr != "EnvironmentObject"],
        "lifecycle": sorted(set(re.findall(r"\.(task|onAppear|onDisappear|onReceive|refreshable)\b", view[0]))),
    }


def review(build, inventory, bundle, evidence, screens, sources):
    isolated = {}
    for entry in bundle["previews"]:
        isolated.setdefault(entry["component"], []).append(entry["id"])
    visible = {s["id"] for s in screens if s["build"] == build}
    locations = {v["name"]: v for v in inventory["swiftUIViews"]}
    rows = []
    for item in evidence["destinations"]:
        name = item["id"]
        direct = set(item["captures"])
        extra = OTHER_MATCHES[build].get(name)
        if extra:
            direct.add(build + "-" + extra)
        visits = sorted(direct & visible & set(evidence["captures"]))
        decl = locations.get(name, {})
        cases = isolated.get(name, [])
        hints = source_hints(sources[decl["file"]], name) if decl and not visits else None
        rows.append({
            "component": name, "file": decl.get("file"), "line": decl.get("line"),
            "origins": item["origins"], "captures": visits, "isolated": cases[0] if cases else None,
            **({"isolatedVariants": cases[1:]} if len(cases) > 1 else {}),
            "state": "navigation" if visits else "isolated-candidate" if name in isolated else "needs-review",
            "dependency": AUDIT["PREREQUISITES"].get(name, "inspect"),
            "sourceHints": hints,
        })
    return {"commit": inventory["commit"], "counts": dict(Counter(s["state"] for s in rows)),
            "destinations": rows}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--expanded", action="store_true", help="Include startup, scanner and other local views")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true", help="Verify the saved Swift, expressions and manifest only")
    mode.add_argument("--ids", action="store_true", help="Print launch IDs without opening any private inputs")
    args = parser.parse_args()
    if args.ids:
        for build in ("release", "project"):
            for key, *_ in case_table(build, args.expanded):
                print(f"{build}-example-isolated-{key}")
        return
    out = EXPANDED if args.expanded else OUT
    inventory = json.loads((WALK / "static/swift.json").read_bytes())
    require({b: v["commit"] for b, v in inventory["builds"].items()} == AUDIT["PINS"], "Swift audit pins")
    if not args.check:
        evidence = AUDIT["snapshot"](inventory)
        screens = json.loads((AUDIT["TRACES"] / "screens.json").read_bytes())
    trees = {b: AUDIT["read_sources"](b) for b in inventory["builds"]}
    folder = sample_folder(trees["project"]) if args.expanded else None
    bundles, comparisons = {}, {}
    for build, inv in inventory["builds"].items():
        sources = trees[build]
        bundles[build] = generate(build, inv, sources, folder=folder, check=args.check)
        if not args.check:
            comparisons[build] = review(build, inv, bundles[build], evidence["builds"][build], screens, sources)
        print(build, bundles[build]["count"], bundles[build]["sha256"])
    for build, bundle in bundles.items():
        require(bundle["count"] == len(case_table(build, args.expanded)), build + " isolated count")
    data = {
        "scope": "Read-only isolated examples. No real route, scan, transaction, server or account is exercised.",
        "fileRoot": AUDIT["PREFIX"],
        "offsets": "One-based inclusive lines and half-open UTF-8 offsets in each original destination file.",
        "expressionRoot": "Original var body expressions relative to each build directory. No #Preview is implied.",
        "builds": bundles,
    }
    save_generated(out / "summary.json", json.dumps(data, indent=2, ensure_ascii=False) + "\n", args.check)
    if args.check:
        return
    review_data = {
        "scope": "Manual joins to checked navigation captures. Unmatched cases may require additional mappings.",
        "sourceHints": "Top-level typed fields without defaults help identify dependencies. Check explicit "
                       "initializer lines, private access and lifecycle methods before adding a new example.",
        "checksSHA256": evidence["checksSHA256"], "builds": comparisons,
    }
    save(out / "review.json", json.dumps(review_data, indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main()
