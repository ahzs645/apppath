"""Project-only, private copies of the game, pack, Pokédex and ledger screens.

The original SwiftUI body and its source location remain in the manifest.
Only the generated copies drop service work, writes, and remote image loaders.
The app's LocalSampleCatalog and bundled inventory supply the example values.
"""
import re
from textwrap import dedent, indent

GAME = "Services/GamePackageStore.swift"
GAMES = "Views/Components/OfflineDownloadsView.swift"
SCANNER = "Views/Components/ScannerAssetInstallRow.swift"
DOWNLOAD = "Views/Components/OfflinePackSetRow.swift"
PACK = "Views/PackSelectionSheet.swift"
DEX = "Views/PokedexView.swift"
LOCAL = "Services/LocalStore.swift"
SAMPLES = "Services/LocalSampleCatalog.swift"
MANAGER = "Services/PackOfflineDownloadManager.swift"
DAY = 'Date(timeIntervalSince1970: 1735732800)'


def rows(build):
    if build != "project":
        return []
    return [
        ("community-cards", "Community library with two sample printings", "CommunityGameLibraryView",
         "NavigationStack { CommunityGameLibraryView(package: package, cards: cards) }",
         ["Pokémon", "Pikachu", "Pikachu ex"]),
        ("game-offline", "Pokémon offline options", "GameOfflineDownloadsSheet",
         "GameOfflineDownloadsSheet(game: .pokemon)",
         ["Pokémon Offline", "Offline Packs", "Not available while offline"]),
        ("offline-packs", "Pack sets available for offline use", "OfflinePackDownloadsView",
         "NavigationStack { OfflinePackDownloadsView(game: .pokemon) }",
         ["Offline Packs", "Base Set", "Pitch Black"]),
        ("pack-review", "Review a simulated opening", "PackOpeningReviewSheet",
         "PackOpeningReviewSheet(session: session, onSaved: {})",
         ["Save simulation", "Simulated opening", "Pikachu ex"]),
        ("pack-possible", "A sample card pool", "PackPossiblePullsSheet",
         "PackPossiblePullsSheet(poolID: pool.id, cardPools: [pool])",
         ["Possible Cards", "1 total", "Pikachu ex"]),
        ("pack-set", "Base Set without a downloaded pack", "PackSetBrowserView",
         "NavigationStack { PackSetBrowserView(packSet: set, cardPools: [], selectedPackID: option.id, "
         "remoteAssetsUsable: false, onSelect: { _ in }, onDone: {}) }",
         ["Base Set", "Pack Unavailable", "Connect to the internet"]),
        ("species", "Two Pikachu printings", "PokedexSpeciesDetailView",
         "NavigationStack { PokedexSpeciesDetailView(species: pikachu, cards: cards) }",
         ["#25 Pikachu", "2 printings", "Surging Sparks"]),
        ("pokedex", "Pokédex filtered to Pikachu", "PokedexView",
         "PokedexView(species: species, cards: cards)",
         ["Pokédex", "Species collected", "All regions"]),
        ("opened-sale", "Unsaved sale form for a sample pull", "RecordOpenedCardSaleSheet",
         "RecordOpenedCardSaleSheet(card: opened, onSaved: {})",
         ["Record Sale", "Pikachu ex", "Total proceeds"]),
        ("sealed-ledger", "An example opening ledger", "SealedLedgerDetailSheet",
         "SealedLedgerDetailSheet(ledger: ledger, onChanged: {})",
         ["Surging Sparks Booster Box", "Invested", "Pikachu ex"]),
        ("sealed-opening", "Unsaved opening form", "RecordSealedOpeningSheet",
         "RecordSealedOpeningSheet(item: inventory, onSaved: {})",
         ["Record Opening", "Surging Sparks Booster Box", "No collection cards found"]),
    ]


def replace(s, old, new):
    if s.count(old) != 1:
        raise ValueError("Unexpected Swift fragment " + old[:90])
    return s.replace(old, new)


def between(s, start, end, new=""):
    a = s.index(start)
    b = s.index(end, a + len(start))
    return s[:a] + new + s[b:]


def private(s):
    return s if s.startswith("private ") else "private " + s


def inactive(s):
    forbidden = (r"https?://|\.shared\b|\b(Task|await|APIService|authToken|ProcessInfo|UserDefaults|FileManager"
                 r"|AsyncImage|CachedAsyncImage|URLSession|NotificationCenter|HapticManager|NetworkMonitor)\b"
                 r"|\.(task|refreshable|onReceive|refreshManifest|download|install|save|artworkURL)\b")
    hit = re.search(forbidden, s)
    if hit:
        raise ValueError("Unexpected side effect in isolated Swift: " + hit[0])


def community(s):
    s = replace(s, '    let store: GamePackageStore\n', '')
    s = replace(s, '@State private var cards: [CommunityCatalogCard] = []', 'let cards: [CommunityCatalogCard]')
    s = replace(s, '.task { cards = (try? store.cards(for: package)) ?? [] }', '')
    # The fixture has no pricing, scanner, pack library, or installed capability.
    return replace(s, 'GamePackageCapabilitiesView(package: package, store: store)',
                   'Section("Optional features") { EmptyView() }')


COMMUNITY = '''let samples = LocalSampleCatalog.makeCards()
let printings = [samples.pikaBase, samples.pikaSurging]
let records: [[String: String]] = printings.map { card in
    ["id": card.id, "name": card.name, "setCode": card.setCode ?? "",
     "collectorNumber": card.collectorNumber ?? ""]
}
guard let payload = try? JSONEncoder().encode(records),
      let cards = try? JSONDecoder().decode([CommunityCatalogCard].self, from: payload),
      cards.count == 2 else { return missing }
let choices: [GamePackageFilterOption] = printings.map { card in
    GamePackageFilterOption(value: .string(card.setCode ?? ""), label: card.setName ?? "")
}
let facet = GamePackageFilter(id: "set", label: "Set", property: "setCode", help: nil,
    type: "multiSelect", options: choices, min: nil, max: nil, step: nil, trueLabel: nil,
    falseLabel: nil, mode: nil, maxLength: nil)
let game = GamePackageManifest.Game(id: "pokemon", name: TCGGame.pokemon.displayName,
    shortName: nil, description: nil, homepage: nil, accentColor: nil)
let asset = GamePackageAsset(url: "", bytes: 0, sha256: "", mediaType: nil)
let manifest = GamePackageManifest(schema: "sample", packageId: nil, packageVersion: "sample",
    publishedAt: "", update: nil, game: game, publisher: .init(id: nil, name: "", homepage: nil),
    catalog: .init(schema: "sample", asset: asset, cardCount: cards.count, setCount: 2),
    filters: [facet], definition: nil, scanner: nil, offlinePacks: nil, sealedProducts: nil)
let package = InstalledGamePackage(id: manifest.installedId, sourceURL: "",
    installedAt: Date(timeIntervalSince1970: 1735732800), manifest: manifest)'''


def game_offline(s):
    # Keep the contents and navigation stack, inject the shipped definitions
    # and the scanner's existing unavailable state without constructing stores.
    for field in ["catalogStore: CatalogStore", "scannerAssets: ScannerAssetStore",
                  "packDownloads: PackOfflineDownloadManager"]:
        s = replace(s, "    @ObservedObject var " + field + "\n", "")
    if "struct GameOfflineDownloadsSheet:" in s:
        return between(s, "            GameOfflineDownloadsView(\n", "            .environmentObject",
                       "            GameOfflineDownloadsView(game: game)\n")
    if s.count("ScannerAssetStore.downloadableGames.contains(game)") != 2:
        raise ValueError("Scanner availability changed")
    s = s.replace("ScannerAssetStore.downloadableGames.contains(game)", "game == .pokemon")
    s = replace(s, "ScannerAssetInstallRow(game: game, store: scannerAssets)", "ScannerAssetInstallRow(game: game)")
    s = replace(s, "OfflinePackDownloadsSection(game: game, manager: packDownloads)",
                "OfflinePackDownloadsSection(game: game)")
    return s.replace("packDownloads.definitions(for: game)", "PackOfflineSetDefinition.available.filter({ $0.game == game })")


def scanner_row(s):
    # Preserve the app's actual offline text, symbol, tint, photo placeholder
    # and action state. No store, package lookup or lifecycle task runs.
    s = replace(s, "    @ObservedObject var store: ScannerAssetStore\n", "")
    s = between(s, "                if isInstalling {", "                if let errorMessage")
    s = between(s, "        .popover(isPresented:", "    @ViewBuilder\n    private var gameImage:", "    }\n\n")
    return s[:s.index("    private var details:")] + '''    private var statusSummary: String { "Not available while offline" }
    private var statusSystemImage: String { "circle.dashed" }
    private var statusColor: Color { .secondary }
    private var actionState: DownloadableAssetActionControl.State {
        .button(title: "Unavailable", isEnabled: false)
    }
    private func performAction() {}
}'''


def download(s):
    s = replace(s, "    @ObservedObject var manager: PackOfflineDownloadManager\n", "")
    if "struct OfflinePackDownloadsSection:" in s:
        s = replace(s, "OfflinePackDownloadsView(game: game, manager: manager)", "OfflinePackDownloadsView(game: game)")
        s = replace(s, "manager.definitions(for: game)", "PackOfflineSetDefinition.available.filter { $0.game == game }")
        return between(s, "        let downloadedCount = definitions.reduce", '        return "\\(downloadedCount)',
                       "        let downloadedCount = 0\n")
    if "struct OfflinePackDownloadsView:" in s:
        s = replace(s, "ForEach(manager.definitions(for: game))", "ForEach(PackOfflineSetDefinition.available.filter { $0.game == game })")
        return replace(s, "OfflinePackSetRow(definition: definition, manager: manager)", "OfflinePackSetRow(definition: definition)")
    s = between(s, "            if case .downloading", "        .padding(.vertical, 4)", "        }\n")
    s = between(s, "        switch manager.status", "    private var actionButton:",
                '''        DownloadableAssetStatusLabel(
            text: "Not downloaded", systemImage: "icloud.and.arrow.down", tint: .secondary
        )
    }

''')
    return s[:s.index("    private var actionState:")] + '''    private var actionState: DownloadableAssetActionControl.State {
        .button(title: "Download", isEnabled: false)
    }
    private func performAction() {}
}'''


PULL = '''let card = LocalSampleCatalog.makeCards().pikaSurging
guard let setCode = card.setCode, let setName = card.setName, let rarity = card.rarity,
      let number = card.collectorNumber else { return missing }
let pull = PackOpeningPull(cardId: card.id, name: card.name, rarity: rarity, tier: "chase",
    collectorNumber: number, tcg: card.tcg, setCode: setCode, setName: setName,
    imageUrl: "", imageUrlSmall: "")'''
PACK_SET = '''guard let definition = PackOfflineSetDefinition.available.first(where: { $0.id == "base1" }) else { return missing }
let option = PackOpeningInterfaceState.PackOption(id: definition.id, label: definition.name,
    setID: definition.id, setLabel: definition.name, variationLabel: nil,
    packPoolID: definition.packPool, oddsReference: nil)
let set = PackOpeningInterfaceState.PackSet(id: definition.id, label: definition.name, options: [option])'''


def pack_review(s):
    s = between(s, "                            AsyncImage(", "                            .frame(width: 40",
                "                            Color.secondary.opacity(0.1)\n")
    return between(s, '                    Button("Save history") {', '                    }.disabled(isSaving)',
                   '                    Button("Save history") {\n')


def pull_card(s):
    return between(s, "            CachedAsyncImage(", "            .aspectRatio(2.5",
                   '''            Image(systemName: "rectangle.portrait.slash")
                .font(.largeTitle)
                .foregroundStyle(.secondary)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
''')


def pack_set(s):
    s = replace(s, "    @ObservedObject var downloadManager: PackOfflineDownloadManager\n", "")
    s = replace(s, "        downloadManager: PackOfflineDownloadManager,\n", "")
    s = replace(s, "        self.downloadManager = downloadManager\n", "")
    s = between(s, "        downloadManager.canOpen(", "    var body: some View", "        remoteAssetsUsable\n    }\n\n")
    s = replace(s, "                    HapticManager.selection()\n", "")
    return between(s, "            if let oddsReference = ", "        .padding(16)", "        }\n")


POKEDEX = '''let samples = LocalSampleCatalog.makeCards()
let cards = [samples.pikaBase, samples.pikaSurging]
let species = PokedexProgressBuilder.build(catalogCards: cards, collections: [])'''


def dex(s):
    # Keep the original filtering, progress header, generation picker and
    # navigation. Inject the two real sample printings with no owned cards.
    s = between(s, "    @EnvironmentObject", "    @State private var errorMessage:",
                '''    let species: [PokedexSpeciesProgress]
    let catalogCardsBySpecies: [Int: [Card]]
    private let isLoading = false
''')
    s = replace(s, '    @State private var searchText = ""', '    @State private var searchText = "Pikachu"')
    s = between(s, "    @State private var collectionRevision", "    private let columns")
    s = between(s, "    init(parentProvidesNavigation:", "    private var filteredSpecies:", '''    init(species: [PokedexSpeciesProgress], cards: [Card]) {
        self.parentProvidesNavigation = false
        self.species = species
        self.catalogCardsBySpecies = [25: cards]
    }

''')
    s = between(s, "    private var featurePackages:", "    var body: some View")
    s = replace(s, "Task { await load() }", "")
    s = between(s, "        .task(id: packageFeatureRevision)", "    private var progressHeader:", "    }\n\n")
    return s[:s.index("    @MainActor\n    private func load(")] + "}"


def species_tile(s):
    s = replace(s, "                CachedAsyncImage(url: species.artworkURL) { phase in\n", "")
    fallback = s[s.index("                            Text(String(species.entry.name.prefix(1)))"):s.index("                        @unknown default:")]
    return between(s, "                        switch phase {", "                .frame(maxWidth: .infinity)",
                   indent(dedent(fallback), "                        ") + "                    }\n")


def species_detail(s):
    fallback = s[s.index("                                    RoundedRectangle(cornerRadius: 10)"):s.index("                                }\n                            }\n                            Text(card.setName")]
    return between(s, "                            CachedAsyncImage(", "                            Text(card.setName",
                   indent(dedent(fallback), "                            ") + "\n")


OPENED = '''let card = LocalSampleCatalog.makeCards().pikaSurging
guard let quote = card.price else { return missing }
let opened = SealedLedgerCard(id: card.id, collectionId: nil, externalId: card.id,
    tcg: card.tcg, cardName: card.name, quantity: 1, status: "active",
    liveValue: quote, realizedProceeds: 0, soldAt: nil)'''
LEDGER = '''let cost = inventory.purchasePrice ?? 0
let ledger = SealedOpeningLedger(id: "example-opening", inventoryId: inventory.id,
    productName: inventory.product.name, openedQuantity: 1, openedAt: inventory.createdAt,
    invested: cost, liveValue: quote, realizedProceeds: 0, profitLoss: quote - cost,
    activeCopies: 1, soldCopies: 0, cards: [opened])'''


def inventory(sources):
    # Recover the sample product and its existing in-memory quantity, cost
    # and date. Never insert inventory or create a transaction.
    text = sources[LOCAL]
    box, = re.findall(r'^\s*(SealedProduct\(id: "sealed-product-1".*?\)),\s*$', text, re.M)
    item, = re.findall(r'sampleInventory\.append\((SealedInventoryItem\(id: "sample-si-1".*?\))\)', text)
    box = replace(box, 'LocalStore.cardBack(for: "pokemon")', 'nil')
    item = replace(item, 'createdAt: now', 'createdAt: "2025-01-01T12:00:00Z"')
    return "let boosterBox = " + box + "\nlet inventory = " + item


def form(s):
    s = replace(s, "    @EnvironmentObject private var environmentStore: EnvironmentStore\n", "")
    s = replace(s, "    private let apiService = APIService()\n", "")
    s = replace(s, "Task { await save() }", "")
    s = replace(s, " = Date()", " = " + DAY)
    if "struct RecordSealedOpeningSheet:" in s:
        s = replace(s, "    @State private var isLoadingCards = true", "    @State private var isLoadingCards = false")
        s = replace(s, "            .task { await loadCards() }\n", "")
    return s[:s.index("    @MainActor\n    private func ")] + "}"


def ledger(s):
    return replace(s, "                    await onChanged()\n", "")


def prepare(name, original, sources, declaration, require):
    helpers, setup, guards = [], [], []
    changes = []
    requirements = ["Use the on-device capture host with input and external requests blocked."]

    def helper(file, symbol, transform=None):
        decl = declaration(sources[file], symbol)
        body = decl[0] if transform is None else transform(decl[0])
        helpers.append((file, symbol, decl, private(body)))

    def check(file, *fragments):
        for fragment in fragments:
            require(fragment in sources[file], file + " " + fragment)

    check(SAMPLES, "enum LocalSampleCatalog {", 'name: "Pikachu ex"', 'name: "Pikachu"',
          'setName: "Celebrations"', 'setName: "Surging Sparks"', 'price: 19.25')
    body = original
    if name == "CommunityGameLibraryView":
        check(GAME, "struct CommunityCatalogCard: Codable", "game: Game", "func value(at ")
        helper(GAME, "FilterControl")
        body = community(body)
        setup = [COMMUNITY]
        changes.append("Use an in-memory manifest, a two-set filter and two decoded sample rows. Omit file loading and all optional capability actions.")
        requirements.append("This is a synthetic display fixture. No game package is installed or validated.")
    elif name in {"GameOfflineDownloadsSheet", "OfflinePackDownloadsView"}:
        check(MANAGER, 'name: "Base Set"', 'name: "Pitch Black"', "return .notDownloaded")
        if name == "GameOfflineDownloadsSheet":
            check(SCANNER, 'return "Not available while offline"', 'return "circle.dashed"', '"Unavailable"')
            helper(GAMES, "GameOfflineDownloadsView", game_offline)
            helper(DOWNLOAD, "OfflinePackDownloadsSection", download)
            helper(SCANNER, "ScannerAssetInstallRow", scanner_row)
            body = game_offline(body)
            changes.append("Freeze the Pokémon scanner row in its unavailable state. Omit scanner stores, tasks and external actions.")
        else:
            helper(DOWNLOAD, "OfflinePackSetRow", download)
            body = download(body)
        changes.append("Read only PackOfflineSetDefinition.available. Show zero downloads and omit the manager, connectivity check and actions.")
    elif name in {"PackOpeningReviewSheet", "PackPossiblePullsSheet"}:
        setup = [PULL]
        if name == "PackOpeningReviewSheet":
            body = pack_review(body)
            setup.append('let session = PackOpeningPullSession(id: "example-simulation", packLabel: setName, '
                         'openedAt: "2025-01-01T12:00:00Z", packs: [[pull]], packClasses: nil, recap: nil)')
            changes.append("Remove history storage and use the original empty artwork placeholder.")
        else:
            setup.append("let pool = PackOpeningInterfaceState.CardPool(id: setCode, label: setName, cards: [pull])")
            helper(PACK, "PackPossiblePullsView")
            helper(PACK, "PackCardBrowser")
            helper(PACK, "PackPossiblePullCard", pull_card)
            changes.append("Use the existing missing-image branch for the sample card.")
        requirements.append("One illustrative Pikachu ex from the built-in catalog. No real pack contents, artwork, probabilities or ownership are implied.")
    elif name == "PackSetBrowserView":
        check(MANAGER, 'id: "base1"', 'return isConnected')
        body = pack_set(body)
        setup = [PACK_SET]
        changes.append("Show the disconnected Base Set gate with no installed assets. Omit the disk-backed manager, odds links and haptics.")
        requirements.append("The unavailable state does not demonstrate opening a pack.")
    elif name in {"PokedexView", "PokedexSpeciesDetailView"}:
        check("Models/PokedexProgress.swift", "enum PokedexProgressBuilder", "catalogCards: [Card]")
        setup = [POKEDEX]
        if name == "PokedexView":
            helper(DEX, "PokedexOwnershipFilter")
            helper(DEX, "PokedexSpeciesRoute")
            helper(DEX, "PokedexSpeciesTile", species_tile)
            body = dex(body)
            guards.append("species.contains(where: { $0.id == 25 && $0.printCount == 2 })")
            changes.append("Inject the real progress builder result, prefilter to Pikachu and use the original fallback initials. Drop observers, stores, refresh and loader tasks.")
        else:
            body = species_detail(body)
            guards += ["let pikachu = species.first(where: { $0.id == 25 })", "pikachu.printCount == 2"]
            changes.append("Keep both printings with the original rounded fallback shapes. No card art is fetched.")
        requirements.append("Build national progress from the two demo Pikachu cards and an empty collection.")
    elif name in {"SealedLedgerDetailSheet", "RecordOpenedCardSaleSheet", "RecordSealedOpeningSheet"}:
        if name != "RecordOpenedCardSaleSheet":
            setup.append(inventory(sources))
            requirements.append("Use an in-memory copy of sample-si-1 and sealed-product-1 with a fixed timestamp and no image URL.")
        if name != "RecordSealedOpeningSheet":
            setup.append(OPENED)
            requirements.append("Use one unsold sample Pikachu ex. No sale, deposit or opening was recorded.")
        if name == "SealedLedgerDetailSheet":
            setup.append(LEDGER)
            body = ledger(body)
            changes.append("Show a hypothetical one-box ledger at the demo unit cost and quote. Omit change callbacks.")
        else:
            body = form(body)
            changes.append("Keep the unsaved form. Fix the date, omit the account service and remove every write handler.")
            if name == "RecordSealedOpeningSheet":
                changes.append("Show the signed-out empty list immediately without loading collections.")
    else:
        raise ValueError(name)
    body = private(body)
    for block in [body, *setup, *guards, *(h[-1] for h in helpers)]:
        inactive(block)
        require(block.count("{") == block.count("}"), name + " generated block braces")
    return body, changes, requirements, guards, setup, helpers
