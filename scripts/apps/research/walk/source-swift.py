"""Audit pinned SwiftUI routes against the private SwiftAnywhere walk.

Usage from the apppath root:
    python3 scripts/apps/research/walk/source-swift.py
    python3 scripts/apps/research/walk/source-swift.py --refresh

Read Git objects in memory, even when the worktree is on a different commit.
No network, checkout, iOS compilation, test accounts or additional browser.
"""
from collections import Counter
from pathlib import Path
import argparse
import hashlib
import io
import json
import os
import re
import shutil
import subprocess
import tempfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
WALK = Path(os.environ.get("WALK_OUT", ROOT / "dist/new/walk")).resolve()
TRACES = Path(os.environ.get("TCGER_OUT", WALK / "tcger")).resolve()
OUT = WALK / "static"
PREFIX = "mobile-apps/ios/TCGer/TCGer/"
PINS = {"release": "320fdd093431665e543a8b31ff8a112778ecba46",
        "project": "33e53f52b67bf8fec9c873a4473b85427585f510"}
REPOS = {
    "release": [Path(os.environ.get("TCGER_RELEASE", ROOT / ".sources/store/tcger")),
                ROOT.parent / "scratch/ref/store-tcger/history"],
    "project": [Path(os.environ.get("TCGER_PROJECT", ROOT / ".sources/mobile/tcger"))],
}


def read_sources(build):
    sha = PINS[build]
    env = dict(os.environ, GIT_NO_LAZY_FETCH="1", GIT_OPTIONAL_LOCKS="0", GIT_ALLOW_PROTOCOL="")
    for path in REPOS[build]:
        if not path.is_dir():
            continue
        git = ["git", "-C", str(path)]
        if subprocess.run(git + ["cat-file", "-e", sha + "^{commit}"],
                          env=env, stderr=subprocess.DEVNULL).returncode == 0:
            break
    else:
        raise RuntimeError(f"Set TCGER_{build.upper()} to the local Git repository containing {sha}")
    tree = subprocess.check_output(git + ["ls-tree", "-rz", sha, "--", PREFIX], env=env)
    listing = {}
    for line in tree.decode().split("\0"):
        if not line.endswith(".swift"):
            continue
        head, name = line.split("\t", 1)
        mode, kind, blob = head.split()
        assert kind == "blob" and mode.startswith("100") and name.startswith(PREFIX)
        listing[name[len(PREFIX):]] = blob
    data = io.BytesIO(subprocess.check_output(git + ["cat-file", "--batch"], env=env,
                        input="".join(blob + "\n" for blob in listing.values()).encode()))
    sources = {}
    for name, blob in listing.items():
        head = data.readline().decode().split()
        if head[:2] != [blob, "blob"]:
            raise RuntimeError(f"Missing local object for {name} at {sha}. No fetch attempted.")
        sources[name] = data.read(int(head[2])).decode("utf-8")
        if data.readline() != b"\n":
            raise RuntimeError(f"Unexpected Git object boundary for {name}")
    assert len(sources) == {"release": 148, "project": 261}[build], "Unexpected app tree"
    return sources


def compile_visitor(temp, toolchain=None):
    # Swift toolchains already ship a matching parser and SwiftSyntax host library.
    local = ROOT / ".runtimes/exploration/swift-home/.local/share/swiftshot/0.1.0/toolchain/usr/bin/swiftc"
    compiler = toolchain or Path(os.environ.get("SWIFTC", local if local.exists() else shutil.which("swiftc") or "swiftc"))
    host = compiler.absolute().parents[1] / "lib/swift/host"
    if not (host / "SwiftSyntax.swiftmodule").exists():
        raise RuntimeError("Point SWIFTC to a Swift 6 toolchain with host SwiftSyntax and SwiftParser")
    parser = temp / "source-swift"
    subprocess.run([compiler, "-I", host, "-L", host, "-Xlinker", "-rpath", "-Xlinker", host,
                    "-module-cache-path", temp / "cache", HERE / "source-swift.swift", "-o", parser],
                   check=True, env=dict(os.environ, TMPDIR=str(temp)))
    return parser


def parse(parser, sources):
    files = json.loads(subprocess.check_output([parser], input=json.dumps(sources).encode()))
    assert sorted(x["file"] for x in files) == sorted(sources)
    errors = [x["file"] for x in files if x["errors"]]
    if errors:
        raise RuntimeError("Syntax recovery required in " + ", ".join(errors))
    return files


def check_parser(parser):
    fixture = """
    struct First: View {
        var body: some View {
            // .sheet { CommentOnly() }
            NavigationStack {
                Text("NavigationLink { InAString() }")
                NavigationLink(value: Route()) { Row() }
                    .sheet(
                       item: $active, onDismiss: { After() }
                    ) { _ in NavigationStack { RealScreen().padding() } }
                    .navigationDestination(for: Route.self) { _ in Detail() }
                    .alert("Alert", isPresented: $failed) { Button("OK") {} }
            }
        }
    }
    #Preview { NavigationStack { NavigationLink { PreviewOnly() } label: { Row() } } }
    """
    audit, = parse(parser, {"Fixture.swift": fixture})
    sites = audit["sites"]
    assert Counter(s["api"] for s in sites) == dict(NavigationStack=2, NavigationLink=1,
                                                      sheet=1, navigationDestination=1, alert=1)
    index = {x["api"]: x for x in sites}
    assert index["sheet"]["builders"] == ["RealScreen"] and index["sheet"]["line"] == 8
    assert index["navigationDestination"]["builders"] == ["Detail"]
    assert index["NavigationLink"]["key"] == "Route" and not index["NavigationLink"].get("builders")


def write(name, data):
    target = OUT / name
    with tempfile.NamedTemporaryFile("w", dir=OUT, delete=False) as tmp:
        if isinstance(data, str):
            tmp.write(data)
        else:
            json.dump(data, tmp, ensure_ascii=False, indent=2)
            tmp.write("\n")
    os.replace(tmp.name, target)


# The following builders contain a system view, computed property or helper
# instead of a named app View. Keys are private identifiers for these two pins.
INLINE = {
    ("ContentView", "moreTabsView"): "more",
    ("WishlistsView", "createWishlistSheet"): "new-wishlist",
    ("PricingSourceSettingsView", "Form"): "pricing-defaults",
    ("PricingSourceSettingsView", "providerConfigurationPage"): "provider-configuration",
    ("CatalogInstallRow", "catalogDetails"): "catalog-details",
    ("ScannerAssetInstallRow", "details"): "asset-details",
    ("DeckCardPicker", "Form"): "deck-card-selection",
    ("ScannerPrintingPicker", "List"): "scanner-printing",
}
SHELL = {"RootView", "MainContentView", "ContentView"}


def inventory(build, files):
    def records(key):
        return sorted((row for f in files for row in f[key]),
                      key=lambda r: (r["file"], r["line"], r["column"]))

    def sort_keys(obj):
        if isinstance(obj, dict):
            return {k: sort_keys(obj[k]) for k in sorted(obj)}
        if isinstance(obj, list):
            return [sort_keys(x) for x in obj]
        return obj

    declarations = records("declarations")
    apps = [d for d in declarations if d["kind"] == "App"]
    assert len(apps) == 1 and apps[0]["main"]
    views = {d["name"]: d for d in declarations if d["kind"] == "View"}
    adapters = {d["name"]: d for d in declarations if d["kind"].endswith("Representable")}
    assert len(declarations) == len(views) + len(adapters) + len(apps)
    routes = records("routes")
    tab_enum, = [d for d in routes if d["name"] == "AppTab"]
    tabs, links = [], []
    for switch in records("switches"):
        if switch["member"] == "destination":
            name, = switch.pop("builders")
            case, = switch.pop("cases")
            assert name in views
            tabs.append(dict(switch, tab=case, target=name))
        else:
            if not switch["cases"]:
                switch["fallback"] = "AppTab" if build == "project" else "ignore"
            links.append(switch)
    assert [t["tab"] for t in tabs] == tab_enum["cases"]
    launches = [s for s in records("launches") if s["target"] in views]
    sites = records("sites")
    candidates = {}

    def add(target, site, role):
        if target in SHELL or target in adapters:
            return
        location = f"{site['file']}:{site['line']}:{site['column']}"
        row = candidates.setdefault(target, {"id": target, "origins": []})
        row["origins"].append({"site": location, "role": role})

    for site in launches:
        add(site["target"], site, "launch")
    for tab in tabs:
        add(tab["target"], tab, "tab")
    for row in sites:
        builders = row.pop("builders", [])
        if row["kind"] not in {"modal", "navigation"} and row["api"] not in {"Tab", "WindowGroup"}:
            continue
        targets = sorted((set(views) | set(adapters)) & set(builders))
        if row["owner"] == "ContentView" and ("destination" in builders or row.get("key") == "tab"):
            row["dispatch"] = "AppTab"
            continue
        if row["api"] == "NavigationLink" and row.get("argument") == "value":
            match, = [s for s in sites if s["api"] == "navigationDestination"
                      and s.get("key") == row.get("key") and row["owner"] == s["owner"]]
            row["dispatch"] = row["key"]
            row["resolvedBy"] = f"{match['file']}:{match['line']}:{match['column']}"
            continue
        if not targets:
            inline, = [INLINE[(row["owner"], name)] for name in builders if (row["owner"], name) in INLINE]
            targets = ["inline-" + inline]
        row["targets"] = targets
        for target in targets:
            add(target, row, row["api"])
    for row in views.values():
        row["classification"] = ("destinationCandidate" if row["name"] in candidates else
                                 "shell" if row["name"] in SHELL else "otherView")
    # These positions remain anchored in the original files, prior to WASI staging.
    api_counts = dict(sorted(Counter(r["api"] for r in sites).items()))
    ordered = lambda items: [items[k] for k in sorted(items)]
    return sort_keys({
        "commit": PINS[build],
        "swiftFiles": [f["file"] for f in files],
        "parseErrors": [],
        "main": apps[0],
        "appShortcuts": records("shortcuts"),
        "launchBranches": launches,
        "routeTypes": routes,
        "tabs": tabs,
        "urlDispatch": links,
        "swiftUIViews": ordered(views),
        "platformAdapters": ordered(adapters),
        "sites": sites,
        "apiCounts": api_counts,
        "destinationCandidates": ordered(candidates),
    })


# Hand-reviewed joins to capture IDs, not title substrings. Several states of
# a single sheet can support one candidate. Matching it never credits every
# call site, sibling path, alert or variation of that same sheet.
COMMON = {
    "DashboardView": "dashboard",
    "CollectionsView": "collections smart-folder-list",
    "CollectionDetailView": "binder binder-priced binder-priced-list binder-hidden card-print-row",
    "CreateBinderSheet": "binder-new",
    "SmartFolderEditorSheet": "smart-folder-new smart-folder-all smart-folder-any",
    "SmartFolderDetailView": "smart-folder smart-folder-matches",
    "WishlistsView": "wishlists",
    "WishlistDetailView": "wishlist-grails wishlist-want",
    "inline-new-wishlist": "wishlist-new",
    "CardSearchView": "search search-start wishlist-find",
    "CardSearchFilterSheet": "search-filters",
    "CardSearchSetPicker": "search-sets",
    "AddCardToBinderFromSearchView": "binder-add-card binder-first-card binder-add-again",
    "CardScannerView": "scanner",
    "SettingsView": "settings price-switch",
    "TabBarCustomizationView": "settings-tabs",
    "TransactionsView": "transactions",
    "CreateTransactionSheet": "transaction-new",
    "ScannerDebugView": "scanner-debug",
    "ScannerReferenceBrowserView": "scanner-references",
    "ScannerAssetDiagnosticsSheet": "scanner-assets",
    "ScannerDevModeSessionsView": "scanner-sessions",
    "BinderPagesView": "binder-pages",
    "BulkMoveSheet": "binder-move",
    "BulkConditionSheet": "binder-condition",
    "EditCollectionCardSheet": "card-edit",
    "inline-more": "more",
    "CollectionGuidesView": "guides",
    "CollectionGuideDetailView": "guide-clay guide-ditto guide-art",
    "SealedInventoryView": "sealed",
    "SealedProductCatalogSheet": "sealed-catalog",
    "SealedBarcodeScannerSheet": "sealed-scan",
    "SetBrowserView": "sets",
    "SetDetailView": "set-kaiba",
    "BulkBinderPicker": "set-choose-binder",
    "WishlistPickerSheet": "set-choose-wishlist set-track",
    "AddToWishlistSheet": "set-card-wishlist search-wishlist",
    "AddSetsToWishlistSheet": "wishlist-sets sets-wishlist",
}

SPECIFIC = {
    "release": {
        "AddCardToBinderSheet": "set-card",
        "CardDetailSheet": "search-details",
        "MarkAsSoldSheet": "card-sale",
        "AddWishlistRuleSheet": "wishlist-bulk",
        "SelectPrintSheet": "card-print card-print-start",
        "MoveCardToBinderSheet": "card-move",
        "BinderSelectionSheet": "card-destination",
        "CopySelectionSheet": "card-choose-copy",
        "CollectionImportSheet": "import",
        "PricingSourceSettingsView": "settings-pricing",
    },
    "project": {
        "AddCardToBinderSheet": "search-add binder-matched-card",
        "BinderSelectionSheet": "card-destination",
        "MoveCardToBinderSheet": "card-move card-move-single",
        "EditSealedInventorySheet": "sealed-edit",
        "SealedProductDetailSheet": "sealed-product sealed-contents",
        "SealedSetCardsSheet": "sealed-cards",
        "SharedWebSessionSettingsView": "scanner-share",
        "OnlineCodeEditorSheet": "codes-edit",
        "AddToWishlistSheet": "card-wishlist set-card-wishlist search-wishlist",
        "MarkAsSoldSheet": "card-sale",
        "OnlineCodeScannerSheet": "codes-camera",
        "PackOpeningView": "sealed-packs",
        "PackSelectionSheet": "sealed-pack-sets",
        "AddWishlistRuleSheet": "wishlist-add-bulk",
        "BinderShareLinksView": "binder-links",
        "CardAcquisitionEditorSheet": "card-purchase",
        "CardDetailSheet": "search-details owned-details grid-details catalog-details",
        "CollectionImportSheet": "collections-import",
        "CollectionHistorySheet": "collections-history",
        "PricingSourceSettingsView": "pricing",
        "inline-pricing-defaults": "pricing-defaults",
        "inline-provider-configuration": "pricing-setup",
        "CurrencySettingsView": "currency",
        "GradingWorkspaceView": "grading",
        "GameStoreView": "game-store",
        "InstallGamePackageView": "game-package",
        "InventoryRecoveryView": "pending",
        "PackSimulationHistoryView": "simulations",
        "TransactionDetailSheet": "transaction-detail",
        "LocalDataBackupView": "backup",
        "RecoveryPointsView": "recovery",
        "RecoveryPointDetailView": "recovery-detail",
        "ScannerPerformanceSettings": "scanner-performance",
        "ScannerOptionsPopover": "scanner-options",
        "ScannerDefaultsView": "scanner-defaults",
        "OnlineCodesView": "codes",
        "ManualOnlineCodeSheet": "codes-add",
        "PricesView": "prices prices-hidden",
        "AnalyticsView": "analytics analytics-hidden",
        "CostReturnsView": "cost",
    },
}

# Other presentation evidence stays outside the destination totals.
OTHER = {
    "release": [("SealedProductCatalogSheet", "alert", 455, "sealed-price")],
    "project": [("TabBarCustomizationView", "alert", 42, "tabs-order"),
                ("UnsavedChangesGuard", "confirmationDialog", 18, "smart-folder-discard"),
                ("CardSearchView", "alert", 257, "wishlist-success"),
                ("PricingSourceSettingsView", "pickerStyle", 158, "pricing-provider")],
}

# Review priorities for the known offline fixtures. These are manual leads,
# not claims of reachability. Only show them while there is no matched capture.
NEXT = {
    "CardDetailSheet": "Search → a result’s context menu → Card Details. Tapping the row can open the add form instead.",
    "ScannerReferenceBrowserView": "Settings → Live Scanner Debug → Recording & Replay → Browse Reference Sets. Stop before file selection.",
    "MoveCardToBinderSheet": "A single card’s Move action opens a different sheet from the bulk Move action. Inspect and cancel.",
    "CopySelectionSheet": "Choose Edit on a card with multiple copies. Expanding copies in the list does not open the picker.",
    "SmartFolderDetailView": "Open an existing smart folder. The rule editor and results are separate destinations.",
    "BinderSelectionSheet": "Open the binder selector on an Add Card form. The bulk destination picker is separate.",
    "MarkAsSoldSheet": "Inspect the Sold form only if the action can be isolated. Avoid a full swipe or saving a transaction.",
    "CardAcquisitionEditorSheet": "Binder → Edit card → Acquisition → Add purchase details or Purchased. Inspect without saving.",
    "BinderShareLinksView": "Open a named binder’s link toolbar button. Stop before creating, revoking or sharing a link.",
    "ScannerPerformanceSettings": "Settings → About → Version seven times → Developer Tools → Scanner Performance.",
    "GameOfflineDownloadsSheet": "Settings → Games → installed game’s cloud button. Stop before downloading anything.",
    "OfflinePackDownloadsView": "From an eligible game’s downloads sheet, open Offline Packs.",
    "CostReturnsView": "Prices → Cost & Returns requires pricing visibility and a nonempty collection.",
    "PackOpeningView": "If Sealed is available, inspect the pack opening entry before selecting a pack.",
    "ManualOnlineCodeSheet": "If Code Vault is available, inspect manual entry without using any redemption code.",
    "TransactionDetailSheet": "Settings → Transaction History → Sales → a sample sale. The new-transaction form is separate.",
    "InstallGamePackageView": "Settings → Game Store → Install from URL. Leave the address blank.",
    "CollectionHistorySheet": "Collections → Add → Collection History. The local mode can display a server requirement.",
}

# Group obvious prerequisites so the queue does not suggest a real account,
# a working camera or live server records were available in the review.
PREREQUISITES = {
    "outside-sample-launch": """
        ServerSetupView ServerVerificationView InitialSetupView LoginView SignupView
        BiometricLockScreen GameInstallationView
    """,
    "server-or-account": """
        ProfileView DeleteServerAccountView RecentDebugCapturesSheet
        RecordSealedOpeningSheet
        DecksView DeckDetailView DeckCardPicker DeckCheckoutView
        EditDeckCardSheet CreateDeckSheet ImportDeckSheet inline-deck-card-selection
        TradesView TradeMatchesSheet TradeDetailView ProposeTradeSheet ActivityView
        LibraryOperationsView PhysicalStorageView AcquisitionCostSplitterView RapidSetEntryView
        PSACertIntakeView PrintedIdentityEditorView PricingProvenanceView StorageAuditView
        CreateStorageContainerSheet StorageContainerEditorView AssignStorageSlotSheet CreateCompartmentSheet
    """,
    "scanner-input-or-device": """
        BinderPageReviewView BinderCardDetectionDetailView BinderCardMatchSearchView
        ScannerCardMatchSearchView ScanResultSheet ScannerMatchPickerView ScannerSessionReviewView
        ScannerCropAdjustView ScannerPhotoRecoveryView ScannerGameChoicePrompt ScannerAssetInstallPrompt
        ScannedSealedProductSheet OnlineCodeCaptureReviewSheet DebugCaptureDetailSheet
    """,
    "package-or-data": """
        PokedexView PokedexSpeciesDetailView CommunityGameLibraryView
        GameOfflineDownloadsSheet OfflinePackDownloadsView inline-catalog-details inline-asset-details
        PackOpeningReviewSheet PackSelectionSheet PackSetBrowserView PackPossiblePullsSheet
        BinderPageConflictReviewView OnlineCodeEditorSheet SealedLedgerDetailSheet
        RecordOpenedCardSaleSheet SealedSetCardsSheet
    """,
    "disabled-entry": "TiltTesterView",
}
PREREQUISITES = {target: key for key, names in PREREQUISITES.items() for target in names.split()}


def collect_evidence(build, checks):
    captures, excluded = {}, []
    for group, session in checks.get("sessions", {}).items():
        if session.get("ok") is not True or any(session.get(k) for k in ("blocked", "pageErrors", "errors")):
            excluded.append({"session": group, "reason": "incomplete-or-failed"})
            continue
        rows = {r["id"]: r for r in session.get("rows", [])}
        stops = {s["id"]: s for s in session.get("stops", [])}
        nodes = session.get("nodes", {})
        events = session.get("events", [])
        if any(event["from"] not in nodes or event["to"] not in nodes
               or (i and events[i - 1]["to"] != event["from"])
               or event["changed"] != (event["from"] != event["to"])
               or not event["action"].get("kind") for i, event in enumerate(events)):
            excluded.append({"session": group, "reason": "inconsistent-trace"})
            continue
        for capture in session.get("captures", []):
            key = capture["id"]
            if not re.fullmatch(build + "-[a-z0-9-]+", key) or key in captures:
                raise ValueError(f"Unexpected or duplicate capture ID in {build}")
            row = rows.get(key, {})
            image = TRACES / (key + ".png")
            if (row.get("image") != image.name or row.get("build") != build or not row.get("steps")
                    or not image.is_file() or not capture.get("expected")
                    or hashlib.sha256(image.read_bytes()).hexdigest() != capture.get("hash")):
                excluded.append({"id": key, "reason": "unverified-capture"})
                continue
            record = {"session": group, "evidence": "captureOnly"}
            if key in stops:
                stop = stops[key]
                state, after = stop["state"], stop["after"]
                matches = key in nodes.get(state, {}).get("captures", [])
                traced = (0 <= after <= len(events) and
                          (events[after - 1]["to"] == state if after else key == build + "-dashboard"))
                if not (matches and traced):
                    excluded.append({"id": key, "reason": "inconsistent-stop"})
                    continue
                record.update(evidence="traced", state=state, after=after)
            captures[key] = record
    return captures, excluded


def compare(build, inv, checks):
    captures, excluded = collect_evidence(build, checks)
    joins = COMMON | SPECIFIC[build]
    ids = {row["id"] for row in inv["destinationCandidates"]}
    assert not joins.keys() - ids, joins.keys() - ids
    initial = {"home", "collections", "wishlists", "scan", "settings"} if build == "project" else {
        "home", "collections", "sets", "wishlists"}
    tabs = {tab["target"]: tab["tab"] for tab in inv["tabs"]}
    rows, matched = [], set()
    for item in inv["destinationCandidates"]:
        target = item["id"]
        matches = [build + "-" + k for k in joins.get(target, "").split() if build + "-" + k in captures]
        matched.update(matches)
        level = ("traced" if any(captures[k]["evidence"] == "traced" for k in matches) else
                 "captureOnly" if matches else "unmatched")
        row = {"id": target, "evidence": level, "captures": matches, "origins": item["origins"]}
        if target in tabs:
            row["tab"] = tabs[target]
            row["initialPlacement"] = ("primary" if row["tab"] in initial else
                                       "more" if build == "release" else "outside-sample-order")
        if not matches:
            row["reviewContext"] = PREREQUISITES.get(target, "inspect")
            if target in NEXT:
                row["reviewLead"] = NEXT[target]
        rows.append(row)
    others = []
    for owner, api, line, short_id in OTHER[build]:
        site, = [s for s in inv["sites"] if s["owner"] == owner and s["api"] == api and s["line"] == line]
        key = build + "-" + short_id
        if key in captures:
            matched.add(key)
            others.append({"site": site, "capture": key, "evidence": captures[key]["evidence"]})
    counts = lambda data: dict(sorted(Counter(r["evidence"] for r in data).items()))
    return {"commit": PINS[build], "captureCounts": counts(captures.values()),
            "candidateCounts": counts(rows), "excluded": excluded, "captures": captures,
            "destinations": rows, "otherPresentations": others,
            "capturesWithoutDirectJoin": sorted(set(captures) - matched)}


def report(source, comparison):
    names = {"release": "iOS 1.0", "project": "Project iOS"}
    builds = source["builds"]
    result = comparison["builds"]
    lines = [
        "# TCGer source and runtime review",
        "",
        "This private report compares two pinned Swift app trees with the offline SwiftAnywhere sessions.",
        "A destination can appear in many captures, and a single sheet can lead to several destinations.",
        "",
        "| Item | iOS 1.0 | Project iOS |",
        "| --- | ---: | ---: |",
    ]

    def pair(label, get):
        lines.append(f"| {label} | " + " | ".join(str(get(b)) for b in PINS) + " |")

    pair("Git revision", lambda b: "`" + PINS[b][:8] + "`")
    pair("Swift app files parsed", lambda b: len(builds[b]["swiftFiles"]))
    pair("SwiftUI view declarations, including reusable components", lambda b: len(builds[b]["swiftUIViews"]))
    pair("UIKit adapters", lambda b: len(builds[b]["platformAdapters"]))
    pair("Tab destinations", lambda b: len(builds[b]["tabs"]))
    for api in ("NavigationLink", "navigationDestination", "sheet", "fullScreenCover", "popover",
                "alert", "confirmationDialog"):
        pair(f"`{api}` calls", lambda b: builds[b]["apiCounts"].get(api, 0))
    pair("Distinct destination candidates", lambda b: len(builds[b]["destinationCandidates"]))
    for key, title in [("traced", "Matched to a capture with an action trace"),
                       ("captureOnly", "Matched only to a capture without a complete trace"),
                       ("unmatched", "No reviewed capture match")]:
        pair(title, lambda b: result[b]["candidateCounts"].get(key, 0))
    lines += [
        "",
        "Only successful sessions with a matching PNG digest, expected markers and directions qualify.",
        "A traced stop must also point to a recorded state in its session. Launch can have zero actions.",
        "The final four rows count distinct targets, including inline builders and launch branches. They exclude layout shells,",
        "adapters, alerts, controls and other view declarations. Matching a target does not test every path to it.",
        "",
        "## Entry points and gating",
        "",
        "Both versions start at the app window, then choose a launch branch before displaying the main tabs.",
        "The release has four primary tabs followed by More. Its URL handler covers Scan, Wishlists and Collections.",
        "The project also handles search, pack opening and individual binder or wishlist requests.",
        "It registers scanner and search shortcuts in `Intents/TCGerAppShortcuts.swift`.",
        "These are source findings. Opening a tab does not establish that shortcuts or external URLs work.",
        "",
        "The project sample starts with Home, Collections, Wishlists, Scan and Settings.",
        "The source defines a different default order. In an isolated sample session the tab customization reset",
        "may expose more tabs. Server features, installed games and pricing preferences still apply.",
        "Decks, Trades and Activity require a server. Pokédex requires a compatible game feature.",
        "A scanner availability notice or pricing-disabled screen only confirms the visible state. It cannot confirm capture or price data.",
        "The release tilt demo has a destination branch but its button is commented out.",
        "",
        "See `Services/EnvironmentStore.swift` lines 704–710 and 803–812, `Models/AppTab.swift` lines 94–138",
        "and `ContentView.swift` lines 158–188 in the project, plus `Views/DashboardView.swift` lines 57–68",
        "and 100–109 in the release. Line numbers in the JSON refer to the pinned source before browser adaptation.",
    ]
    for b, name in names.items():
        rows = result[b]["destinations"]
        excluded = [x.get("id", x.get("session")) for x in result[b]["excluded"]]
        tabs = {v["tab"]: v for v in rows if "tab" in v}
        lines += ["", "## " + name, "", "| Tab | Initial placement | Evidence |", "| --- | --- | --- |"]
        for item in builds[b]["tabs"]:
            tab = item["tab"]
            row = tabs[tab]
            placement = {"primary": "Primary", "more": "More", "outside-sample-order": "Outside sample order"}[row["initialPlacement"]]
            evidence = {"traced": "Trace", "captureOnly": "Capture only", "unmatched": "No match"}[row["evidence"]]
            title = {"onlineCodes": "Code Vault", "pokedex": "Pokédex"}.get(tab, tab.capitalize())
            lines.append(f"| {title} | {placement} | {evidence} |")
        if excluded:
            lines += ["", "Excluded failed, incomplete or inconsistent records include " +
                      ", ".join(f"`{s}`" for s in excluded) + "."]
        leads = [row for row in rows if "reviewLead" in row]
        if leads:
            lines += ["", "### Selected paths without a reviewed capture", ""]
            for row in leads:
                path = row["origins"][0]["site"].rsplit(":", 1)[0]
                lines.append("- " + row["reviewLead"] + " See `" + path + "`.")
    lines += [
        "",
        "## Evidence files",
        "",
        "- [Source inventory](swift.json) lists the app entry, branches, tab dispatch, route declarations, URLs, view declarations and presentation sites.",
        "- [Comparison](comparison.json) links candidates to capture IDs and records unmatched candidates, prerequisites and unassigned captures.",
        "- [Runtime sessions](../tcger/checks.json) contain the recorded actions and visual checks. The comparison stores a digest of the exact input.",
        "",
        "The comparison uses explicit, reviewed capture IDs. An unmatched candidate can be unavailable, vary by data,",
        "lack a successful session, or simply lack a mapping. The browser adapts some navigation and hardware paths.",
        "Native behavior needs separate iOS tests. This report omits source bodies, credentials and activation URLs.",
    ]
    return "\n".join(lines) + "\n"


def assemble(parser):
    check_parser(parser)
    builds = {}
    for build in PINS:
        parsed = parse(parser, read_sources(build))
        builds[build] = inventory(build, parsed)
    return {"schema": 1, "root": PREFIX, "parser": "SwiftParser and SwiftSyntax",
            "scope": "Production app tree only. Includes conditional branches. Excludes previews, tests and widgets.",
            "builds": builds}


def snapshot(source):
    checks_file = TRACES / "checks.json"
    for _ in range(3):
        data = checks_file.read_bytes()
        checks = json.loads(data)
        results = {b: compare(b, source["builds"][b], checks[b]) for b in PINS}
        if checks_file.read_bytes() == data:
            return {"schema": 1, "checksSHA256": hashlib.sha256(data).hexdigest(),
                    "scope": "Reviewed candidate matches only. A capture is not evidence of testing all paths or native iOS.",
                    "builds": results}
    raise RuntimeError("The runtime walk changed while reading it. Refresh after the session finishes.")


def main():
    options = argparse.ArgumentParser(description=__doc__)
    options.add_argument("--refresh", action="store_true", help="reuse the static Swift inventory and update runtime joins")
    args = options.parse_args()
    os.umask(0o077)
    OUT.mkdir(parents=True, exist_ok=True)
    if args.refresh:
        source = json.loads((OUT / "swift.json").read_text())
        assert source["schema"] == 1 and {b: x["commit"] for b, x in source["builds"].items()} == PINS
    else:
        with tempfile.TemporaryDirectory(dir=OUT) as directory:
            source = assemble(compile_visitor(Path(directory)))
        write("swift.json", source)
    comparison = snapshot(source)
    write("comparison.json", comparison)
    write("README.md", report(source, comparison))
    for build, result in comparison["builds"].items():
        print(build, "candidate evidence", result["candidateCounts"], "capture evidence", result["captureCounts"])


if __name__ == "__main__":
    main()
