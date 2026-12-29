"""Source-derived, capture-only TCGer details under AppPathExtraPreviews.

These only represent layouts in the on-device fixture host. The live scanner,
server, catalog and backup gates remain mandatory for real navigation. Never
attach these copies to the production view hierarchy. Keep outbound requests
blocked and the enclosing host noninteractive.
"""
import re
from textwrap import dedent


def rows(build):
    # The single-line heading is wider than the 402 pt project's text area.
    # Verify its exact visible ending and the full source title independently.
    recent_title = "Recent Debug Captur…" if build == "project" else "Recent Debug Captures"
    shared = [
        ("debug-recent", "Recent debug captures with one offline sample", "RecentDebugCapturesSheet",
         "RecentDebugCapturesSheet(captures: [SampleCapture()], color: .accentColor)",
         [recent_title, "Charizard ex", "Unreviewed"]),
        ("debug-detail", "Offline scanner capture details", "DebugCaptureDetailSheet",
         "DebugCaptureDetailSheet(capture: SampleCapture(), color: .accentColor)",
         ["Charizard ex", "Unreviewed", "Metadata", "Capture ID"]),
    ]
    if build == "project":
        shared += [
            ("guide-art", "Crown Zenith Connected Art", "CollectionGuideDetailView",
             "NavigationStack { CollectionGuideDetailView(guide: guide) }",
             ["Crown Zenith Connected Art", "Curated by TCGer", "9 cards", "Add to Wishlist"]),
            ("recovery-detail", "Recovery point details", "RecoveryPointDetailView",
             "NavigationStack { RecoveryPointDetailView(recoveryPoint: LocalRecoveryPoint()) }",
             ["Recovery Point", "Created", "TCGer JSON snapshot", "Restore This Recovery Point"]),
            ("set-paf", "Paldean Fates sample set", "SetDetailView",
             "NavigationStack { SetDetailView(set: paf, cards: [card], ownedCardIds: [card.id]) }",
             ["Paldean Fates", "PAF", "1 of 1 owned", "Charizard ex"]),
        ]
    return shared


def once(text, old, new=""):
    if text.count(old) != 1:
        raise ValueError("Expected exactly one " + repr(old))
    return text.replace(old, new)


def cut(text, start, end=None, replacement=""):
    """Remove from a unique opening anchor up to, but not including, the closing anchor."""
    if text.count(start) != 1:
        raise ValueError("Expected exactly one " + repr(start))
    begin = text.index(start)
    stop = text.index(end, begin + len(start)) if end else len(text)
    return text[:begin] + replacement + text[stop:]


def unchanged(text):
    return text


# Read-only projection of Services/APIService+Scan.swift. Deliberately no token,
# image paths, URLs or user notes. Both screens receive the very same literal.
CAPTURE = '''
private struct SampleCapture: Identifiable {
    struct Match {
        let name: String? = "Charizard ex"
        let tcg: String? = "pokemon"
        let externalId = "sample-pokemon-charizard"
        let confidence: Double? = 0.98
        let distance: Double? = 4
    }

    let id = "offline-scan-01"
    let createdAt = "2025-01-01T12:00:00Z"
    let captureSource: String? = "Offline sample"
    let requestedTcg: String? = "pokemon"
    let feedbackStatus = CardScanDebugFeedbackStatus.unreviewed
    let reviewTags: [CardScanReviewTag] = []
    let notes: String? = nil
    let bestMatch: Match? = Match()
}
'''
BACK = "CachedAsyncImage(url: nil, fallbackAssetName: TCGGame.pokemon.cardBackAssetName)"


def debug_row(text):
    text = once(text, "APIService.ScanDebugCaptureResponse", "SampleCapture")
    text = once(text, "CachedAsyncImage(url: previewURL)", BACK)
    text = cut(text, "    private var previewURL:", "    private var matchSubtitle:")
    return text + "\n" + CAPTURE


def debug_list(text):
    # Extract only the populated list and toolbar. Omit account, login,
    # server refresh and sheet actions instead of fabricating a sign-in.
    text = cut(text, "struct RecentDebugCapturesSheet: View {", "    let color:",
               "private struct RecentDebugCapturesSheet: View {\n    let captures: [SampleCapture]\n")
    text = cut(text, "            Group {", "            .navigationTitle(",
               "            content\n")
    text = once(text, "                        Task { await reload() }\n")
    text = cut(text, "                        if isLoading {", '                            Image(systemName: "arrow.clockwise")')
    text = once(text, '                            Image(systemName: "arrow.clockwise")\n                        }',
                '                        Image(systemName: "arrow.clockwise")')
    text = once(text, "                    .disabled(isLoading || environmentStore.authToken == nil)\n")
    text = cut(text, "        .task(id:", "            ScrollView {",
               "    }\n\n    private var content: some View {\n")
    text = once(text, "                            selectedCapture = capture\n")
    return cut(text, "            .refreshable {", replacement="    }\n}")


def debug_detail(text):
    text = cut(text, "    @EnvironmentObject", "    var body: some View {", """    let capture: SampleCapture
    let color: Color
    private let isUpdating = false
    private let errorMessage: String? = nil

    init(capture: SampleCapture, color: Color) {
        self.capture = capture
        self.color = color
    }

""")
    text = cut(text, "                    if hasArtifactImages {", "                }\n                .padding()")
    text = once(text, 'Button("Done") { dismiss() }', 'Button("Done") {}')
    text = once(text, "CachedAsyncImage(url: primaryPreviewURL)", BACK)
    text = once(text, "                        Task { await updateCapture(feedbackStatus: status, reviewTags: nil) }\n")
    text = cut(text, "                        var tags = capture.reviewTags", "                    } label: {")
    text = cut(text, "    private var artifactStrip:", "    private var statusColor:")
    text = cut(text, "    private func updateCapture(", "    private func statusColor(for ")
    text = cut(text, "    private func timingRows(", "    private func formattedTimestamp(")
    return cut(text, "    private func shortIdentifier(", replacement="}")


def recovery_row(text):
    # The original initializer reads a file URL. Retain only the actual
    # formattedSize implementation and the two values rendered by the list.
    return cut(text, "private struct LocalRecoveryPoint:", "    var formattedSize:", """private struct LocalRecoveryPoint {
    let createdAt = Date(timeIntervalSince1970: 1735732800)
    let byteCount: Int64 = 24576

""")


def recovery_detail(text):
    text = cut(text, "    @Environment(", "    let recoveryPoint:")
    text = once(text, "    let onRecoveryPointsChanged: () -> Void\n")
    for action in ["pendingConfirmation = .restore", "shareRequest = RecoveryPointShareRequest(urls: [recoveryPoint.url])",
                   "pendingConfirmation = .delete"]:
        text = once(text, "                    " + action + "\n")
    return cut(text, "        .sheet(item:", replacement="    }\n}")


def set_detail(text):
    text = "private " + once(text, "    private let apiService = APIService()\n", """    init(set: TcgSet, cards: [Card], ownedCardIds: Set<String>) {
        self.set = set
        self.cards = cards
        self.ownedCardIds = ownedCardIds
    }
""")
    text = once(text, "    @State private var cards: [Card] = []", "    let cards: [Card]")
    text = once(text, "    @State private var ownedCardIds: Set<String> = []", "    let ownedCardIds: Set<String>")
    text = once(text, "var isLoading = true", "var isLoading = false")
    text = once(text, "var ownershipLoaded = false", "var ownershipLoaded = true")
    text = once(text, "set: { environmentStore.updateSetCompletionMode($0) }", "set: { _ in }")
    text = once(text, "                        Task { await loadCards() }\n")
    # Preserve original header, progress, filter/menu affordances and cell.
    # The fixture has no selection, modal, add-to-binder or camera action.
    text = cut(text, "                                    .cardPreviewContextMenu(", "                                    })\n")
    text = once(text, "                                    })\n")
    text = cut(text, "                                    if isSelecting {\n                                        toggleSelection",
               "                                } label: {")
    text = cut(text, "        .safeAreaBar(edge:", "    private func accessibilityValue(for ", "    }\n\n")
    return cut(text, "    @MainActor\n    private func loadOwnershipData(", replacement="}")


def guide_input(sources, require):
    service = sources["Services/APIService+Guides.swift"]
    literal = re.search(r'CollectionGuide\(\n            id: "local-guide-pokemon-crown-zenith-connected-art",'
                        r'.*?\n        \)', service, re.S)
    cards = re.search(r'^    private static func localConnectedArtItems\(\).*?^    \}', service, re.M | re.S)
    require(literal and cards and "type: .manual" in literal[0] and "cardCountHint: 9" in literal[0]
            and len(re.findall(r'\("GG\d+", "', cards[0])) == 9, "Connected Art guide fixture")
    data, count = re.subn(r'((?:coverImageUrl|imageUrl|imageUrlSmall|provenanceUrl): )"https://[^"\n]+"',
                          r'\1nil', literal[0] + "\n" + cards[0])
    require(count == 4 and "https://" not in data, "Local images only")
    guide, items = data.split("\n    private static func ", 1)
    return "let guide = " + dedent("        " + guide), "    private static func " + items


def guide_detail(text, items):
    text = cut(text, "    @EnvironmentObject private var environmentStore:", "    @State private var guide:")
    text = once(text, "    private let apiService = APIService()\n")
    text = once(text, "var isLoading = true", "var isLoading = false")
    text = once(text, "        _guide = State(initialValue: guide)",
                "        _guide = State(initialValue: guide)\n"
                "        _cards = State(initialValue: Self.localConnectedArtItems().map(\\.card))")
    text = cut(text, "                if let catalogInstallGame {", "                if isLoading",
               "                filters\n\n")
    text = once(text, 'Button("Try Again") { Task { await load() } }', 'Button("Try Again") {}')
    text = cut(text, "        .task { await load() }", "    private var hero:", "    }\n\n")
    text = once(text, "CachedAsyncImage(url: guide.coverImageUrl.flatMap(URL.init(string:)))", BACK)
    text = cut(text, "                    if guide.followed {", "                } label: {")
    text = cut(text, "    private func catalogInstallPrompt(", "    private func guideCard(")
    return cut(text, "    @MainActor\n    private func load()", replacement=items + "\n}")


def fixture(name, text, sources, require):
    helpers, guards, setup = {}, [], []
    if name in {"RecentDebugCapturesSheet", "DebugCaptureDetailSheet"}:
        dto = sources["Services/APIService+Scan.swift"]
        require("struct ScanDebugCaptureResponse:" in dto and "let bestMatch: ScanDebugBestMatchResponse?" in dto
                and "let feedbackStatus: CardScanDebugFeedbackStatus" in dto
                and "let reviewTags: [CardScanReviewTag]" in dto, name + " response")
        if name == "RecentDebugCapturesSheet":
            text = debug_list(text)
            require('.navigationTitle("Recent Debug Captures")' in text, name + " navigation title")
            helpers["DebugCaptureRow"] = debug_row
        else:
            text = debug_detail(text)
            helpers["DebugMetricRow"] = unchanged
        needs = ["Synthetic match, local card back, fixed time and invented score. No uploaded image or account."]
        changes = ["Use a private display-only projection of the scan response with no diagnostic artifacts.",
                   "Remove server and session dependencies, reload, review, dismissal and navigation actions."]
    elif name == "RecoveryPointDetailView":
        helpers["LocalRecoveryPoint"] = recovery_row
        text = recovery_detail(text)
        needs = ["Fixed in-memory date and 24 KiB only. No backup, file or file metadata access."]
        changes = ["Keep the original list and size formatter. Omit confirmation, restore, export and delete handlers."]
    elif name == "CollectionGuideDetailView":
        literal, items = guide_input(sources, require)
        setup.append(literal)
        text = guide_detail(text, items)
        needs = ["Read the manual Crown Zenith guide and nine-item array from Services/APIService+Guides.swift."]
        changes = ["Use those literals in memory with bundled card backs and no external links.",
                   "Remove load, catalog installation, follow and wishlist callbacks."]
    elif name == "SetDetailView":
        helpers = {k: unchanged for k in ("SetCardCell", "SetCardFilter", "SetCardSort", "SetSearchPresenter")}
        text = set_detail(text)
        setup += ["let card = LocalSampleCatalog.makeCards().charizard",
                  'let paf = TcgSet(code: card.setCode ?? "", name: card.setName ?? "", tcg: card.tcg,\n'
                  '                 releaseDate: nil, totalCards: 1, standardCards: nil, iconUrl: nil, logoUrl: nil)']
        guards += ['card.id == "sample-pokemon-charizard"', 'card.name == "Charizard ex"',
                   'paf.code == "PAF"', 'paf.name == "Paldean Fates"', 'paf.tcg == "pokemon"',
                   'card.imageUrl == "PokemonCardBack"', 'card.imageUrlSmall == "PokemonCardBack"']
        needs = ["One-card demonstration from LocalSampleCatalog, marked owned. Not an installed catalog total."]
        changes = ["Use the app’s one-card set construction with local art and the original progress calculator.",
                   "Remove loading, refresh, preference writes, sheets, context menus and bulk actions."]
    else:
        raise ValueError(name)
    require(text.startswith("private struct " + name + ":") and not re.search(
        r'\b(Task|await|APIService|apiService|authToken|URL|FileManager|LocalStore|UserDefaults|ProcessInfo)\b'
        r'|\.(task|sheet|refreshable|onReceive|onAppear)\b|https?://', text), name + " isolation")
    return text, changes, needs, guards, setup, helpers
