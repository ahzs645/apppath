"""Project-only, noninteractive snapshots of the library, deck and trade UI.

Use source-derived private copies. None of these examples may authenticate,
load an endpoint, register a task, reserve a copy, or submit a transaction.
The app's regular navigation, private types and repositories stay unchanged.
"""
import re


ROWS = [
    ("physical-storage", "Physical storage", "PhysicalStorageView",
     "NavigationStack { PhysicalStorageView(containers: [sample.container]) }",
     ["Physical Storage", "Favorites Binder", "2 sections · 3 placed"]),
    ("storage-page", "Binder slots", "StorageContainerEditorView",
     "NavigationStack { StorageContainerEditorView(container: sample.container, onChanged: {}) }",
     ["Favorites Binder", "Audit this location", "Charizard ex", "Pikachu"]),
    ("assign-slot", "Assign an empty slot", "AssignStorageSlotSheet",
     "AssignStorageSlotSheet(container: sample.container, target: .init(compartment: sample.page, slot: 2), onSaved: {})",
     ["Assign Card", "Showcase · Slot 3", "Collection entry ID"]),
    ("new-section", "Add a binder section", "CreateCompartmentSheet",
     "CreateCompartmentSheet(container: sample.container, onCreated: {})",
     ["Add Section", "Capacity", "Lock after creation"]),
    ("storage-audit", "Check the expected cards", "StorageAuditView",
     "NavigationStack { StorageAuditView(container: sample.container, compartment: sample.page) }",
     ["Audit location", "Slot 1 · Charizard ex", "Slot 2 · Pikachu", "Preview audit"]),
    ("deck-detail", "Sample Pokémon deck", "DeckDetailView",
     "NavigationStack { DeckDetailView(deckID: sample.deck.id, deck: sample.deck) }",
     ["Spark", "Charizard ex", "Pikachu"]),
    ("deck-search", "Find a card for a deck", "DeckCardPicker",
     "DeckCardPicker(deck: sample.deck, onAdded: {})",
     ["Add Card", "Search for Cards", "Done"]),
    ("deck-edit", "Edit a deck entry", "EditDeckCardSheet",
     "EditDeckCardSheet(deckID: sample.deck.id, card: sample.lead, onSaved: {})",
     ["Edit Card", "Charizard ex", "Quantity: 2", "Zone"]),
    ("deck-refile", "Sample refiling list", "DeckCheckoutView",
     "NavigationStack { DeckCheckoutView(deckId: sample.deck.id, deckName: sample.deck.name, session: sample.checkout) }",
     ["Spark Checkout", "Deck has been checked in", "Charizard ex", "Pikachu"]),
    ("trade-matches", "Sample trading partner", "TradeMatchesSheet",
     "TradeMatchesSheet(matches: [sample.match], onSelect: { _ in })",
     ["Suggested Matches", "Sample collector", "You offer 1 · They offer 1"]),
    ("trade-proposal", "Draft trade", "ProposeTradeSheet",
     "ProposeTradeSheet(match: sample.match, onPropose: { _ in false })",
     ["Propose Trade", "Charizard ex", "Pikachu", "Optional note"]),
    ("trade-detail", "Sample outgoing trade", "TradeDetailView",
     "NavigationStack { TradeDetailView(trade: sample.trade, action: { _ in }) }",
     ["Trade", "Pending", "Charizard ex", "Pikachu"]),
]

# Source-local types are embedded beside the private snapshots. The location
# metadata for these types is collected by extra-previews.py as for other forms.
HELPERS = {
    "PhysicalStorageView": ("OperationLoadState",),
    "StorageContainerEditorView": ("StoragePlacementTarget", "StorageSlotView"),
    "AssignStorageSlotSheet": ("StoragePlacementTarget",),
    "DeckDetailView": ("DeckCardRow",),
    "TradeDetailView": ("TradeSideSection",),
}

# Read the same two opt-in cards used by the isolated scanner picker. The
# placements, deck, allocation history and trade are examples in memory only.
# Slot indices are zero-based as in LibraryOperationsContractTests.swift.
SAMPLE = '''private struct IsolatedLibrary {
    let binder: Collection
    let first: CollectionCard
    let second: CollectionCard
    let date = "2025-01-01T00:00:00Z"

    init?(_ binders: [Collection]) {
        guard let binder = binders.first(where: { $0.id == "sample-binder-1" }),
              binder.name == "Favorites Binder",
              let first = binder.cards.first(where: { $0.id == "sample-cc-1" }),
              let second = binder.cards.first(where: { $0.id == "sample-cc-5" }),
              first.name == "Charizard ex", second.name == "Pikachu",
              first.tcg == "pokemon", second.tcg == first.tcg, first.cardId != second.cardId,
              first.quantity >= 2, second.quantity >= 1 else { return nil }
        self.binder = binder
        self.first = first
        self.second = second
    }

    var page: StorageCompartment {
        let placements = [
            StoragePlacement(id: "example-p1", collectionEntryId: first.id, slotIndex: 0,
                quantity: 2, stackKey: nil, cardName: first.name, printedName: nil),
            StoragePlacement(id: "example-p2", collectionEntryId: second.id, slotIndex: 1,
                quantity: 1, stackKey: nil, cardName: second.name, printedName: nil)
        ]
        return StorageCompartment(id: "example-front", label: "Showcase", order: 0, pageNumber: 1,
            rows: 3, columns: 3, capacity: 9, locked: false, placements: placements)
    }

    var container: StorageContainer {
        let spare = StorageCompartment(id: "example-spare", label: "Extras", order: 1, pageNumber: 2,
            rows: 3, columns: 3, capacity: 9, locked: false, placements: [])
        return StorageContainer(id: "example-storage", binderId: binder.id, name: binder.name,
            kind: .binder, order: 0, isUnsorted: false, locked: false, compartments: [page, spare])
    }

    private func entry(_ card: CollectionCard, quantity: Int) -> DeckCard {
        DeckCard(id: "deck-" + card.id, externalId: card.cardId, tcg: card.tcg, name: card.name,
            quantity: quantity, zone: "main", isCommander: false, isSideboard: false,
            imageUrl: nil, imageUrlSmall: nil, setCode: card.setCode, setName: card.setName, cardData: nil)
    }

    var lead: DeckCard { entry(first, quantity: 2) }

    var deck: Deck {
        Deck(id: "example-deck", name: "Spark", description: "Practice deck", tcg: first.tcg,
            format: nil, colorHex: nil, isPublic: false, cards: [lead, entry(second, quantity: 1)],
            cardCount: 3, createdAt: date, updatedAt: date)
    }

    var checkout: DeckCheckoutSession {
        let allocations = page.placements.map { placement in
            DeckCheckoutAllocation(id: "example-return-" + placement.id,
                deckCardId: "deck-" + placement.collectionEntryId, collectionEntryId: placement.collectionEntryId,
                quantity: placement.quantity, containerId: container.id, containerName: binder.name,
                compartmentId: page.id, compartmentLabel: page.label, slotIndex: placement.slotIndex,
                cardName: placement.cardName, printedName: nil, refilledAt: nil)
        }
        return DeckCheckoutSession(id: "example-return", deckId: deck.id, status: "checked_in",
            note: "Practice deck", checkedOutAt: date, checkedInAt: "2025-01-02T00:00:00Z",
            allocations: allocations)
    }

    var match: TradeMatch {
        TradeMatch(userId: "example-recipient", username: "Sample collector",
            theyHave: [.init(externalId: second.cardId, tcg: second.tcg, name: second.name)],
            youHave: [.init(externalId: first.cardId, tcg: first.tcg, name: first.name)], matchScore: 90)
    }

    var trade: Trade {
        let give = TradeCard(id: "example-give", side: "sender", externalId: first.cardId,
            tcg: first.tcg, name: first.name, quantity: 1, imageUrl: nil, estimatedValue: nil)
        let receive = TradeCard(id: "example-receive", side: "receiver", externalId: second.cardId,
            tcg: second.tcg, name: second.name, quantity: 1, imageUrl: nil, estimatedValue: nil)
        return Trade(id: "example-trade", senderId: "example-sender", receiverId: match.userId,
            status: "pending", message: "Sample exchange", cards: [give, receive],
            createdAt: date, updatedAt: date)
    }
}'''


# The views that normally load from the server keep only their display helper.
# A successful load is represented by an immutable input to the copied type.
LOADS = {
    "PhysicalStorageView": ("@State private var containers: [StorageContainer] = []",
                            "let containers: [StorageContainer]", "placementCount"),
    "DeckDetailView": ("@State private var deck: Deck?", "let deck: Deck?", "groupedCards"),
    "DeckCheckoutView": ("@State private var session: DeckCheckoutSession?",
                         "let session: DeckCheckoutSession?", "orderedAllocations"),
}

# Pin the expected callbacks before erasing them, including handlers on
# failure, destructive swipe actions and the manual storage audit buttons.
CALLS = {
    "PhysicalStorageView": ["load"],
    "StorageContainerEditorView": ["remove", "update", "update", "update", "updateContainerLock"],
    "AssignStorageSlotSheet": ["save"],
    "CreateCompartmentSheet": ["add"],
    "StorageAuditView": ["runPreview", "commit"],
    "DeckCheckoutView": ["load", "checkin", "checkout"],
    "DeckDetailView": ["load", "remove", "runChecks", "exportYDK"],
    "EditDeckCardSheet": ["save"],
}


def inert(name, text, require):
    require(not re.search(r"\b(?:Task|await|APIService|apiService|authToken|environmentStore|ShareLink|"
                          r"CachedAsyncImage|CatalogCardSearchModel|URLSession|UserDefaults|FileManager)\b|"
                          r"\.(?:task|refreshable|onSubmit|sheet)\b|https?://", text), name + " offline boundary")
    return text


def helper(name, body, require):
    if name == "DeckCardRow":
        # The fixture has no external images. Remove its unused network branch.
        body, count = re.subn(r"^            if let value = card\.imageUrlSmall .*?^            \}\n",
                              "", body, flags=re.M | re.S)
        require(count == 1, "DeckCardRow artwork")
    return inert(name, body, require)


def fixture(name, source, require):
    """Reuse the initial SwiftUI body, with no server tasks or outbound callbacks."""
    require(name in {r[2] for r in ROWS}, name)
    changes = ["Keep the initial layout in a disabled copy. Omit network methods, nested presentations "
               "and submission handlers. No changes are handed back to the application."]
    requirements = ["Use Charizard ex and Pikachu from the opt-in Favorites Binder. All storage, deck "
                    "and trade records are illustrative values kept only in memory."]
    display = re.search(r"^    var body: some View \{\n.*?^    \}", source, re.M | re.S)
    require(display, name + " body")
    text = source[:display.end()]
    if not text.startswith("private "):
        text = "private " + text
    text = text.replace("    @EnvironmentObject private var environmentStore: EnvironmentStore\n", "")
    text = text.replace("    private let apiService = APIService()\n", "")
    if name in LOADS:
        before, after, method = LOADS[name]
        ending = "\n        .refreshable { await load() }\n        .task { await load() }"
        require(text.count(before) == text.count(ending) == 1, name + " initial load")
        text = text.split(ending, 1)[0].replace(before, after) + "\n    }"
        fn = re.search(r"^    private func " + method + r"\(.*?^    \}", source, re.M | re.S)
        require(fn, name + " display helper")
        text += "\n\n" + fn[0]
        if name == "PhysicalStorageView":
            text = text.replace("OperationLoadState = .loading", "OperationLoadState = .loaded")
            text = text.replace("container: container, onChanged: load", "container: container, onChanged: {}")
        else:
            text = text.replace("@State private var isLoading = true", "@State private var isLoading = false")
        changes.append("Pass a local record as the completed load. Skip startup and pull-to-refresh requests.")
    if name == "StorageContainerEditorView":
        ending = "\n        .sheet(isPresented: $showingAddCompartment)"
        require(text.count(ending) == 1 and "$placementTarget" in text, name + " secondary editors")
        text = text.split(ending, 1)[0] + "\n    }"
    elif name == "StorageAuditView":
        text, count = re.subn(r"^        \.onChange\(of: \w+\) \{ invalidatePreview\(\) \}\n",
                              "", text, flags=re.M)
        require(count == 3, name + " observation handlers")
    elif name == "DeckDetailView":
        text, count = re.subn(r"^                if let ydkExport \{\n.*?^                \}\n",
                              "", text, flags=re.M | re.S)
        require(count == 1, name + " sharing")
        text = text.replace("    @State private var ydkExport: DeckYDKExport?\n", "")
        text = text.replace("    @State private var activeSheet: DeckDetailSheet?\n", "")
        text, count = re.subn(r"activeSheet = \.(?:editCard\(card\)|addCard|checkout)", "", text)
        require(count == 3, name + " child actions")
        changes.append("Remove the unused share action and the empty artwork branch.")
    elif name == "DeckCardPicker":
        # CatalogCardSearchModel constructs APIService and a shared cache even
        # before submission. Keep the real empty branch and bind the field locally.
        fields = "    @State private var searchModel = CatalogCardSearchModel()"
        body = "    var body: some View {"
        opening = "        NavigationStack {\n            Group {"
        empty = 'ContentUnavailableView("Search for Cards", systemImage: "magnifyingglass")'
        title = '            .navigationTitle("Add Card")'
        submit = "            .onSubmit(of: .search)"
        toolbar = "            .toolbar"
        sheet = "            .sheet(item: $selectedCard)"
        require(text.count(sheet) == 1, name + " selection sheet")
        text = text.split(sheet, 1)[0]
        parts = [fields, body, opening, empty, title, submit, toolbar]
        require(all(text.count(part) == 1 for part in parts), name + " search layout")
        offsets = [text.index(part) for part in parts]
        require(offsets == sorted(offsets), name + " search order")
        header = text[:text.index(fields)] + '    @State private var query = ""\n\n'
        modifiers = text[text.index(title):text.index(submit)].replace("$searchModel.query", "$query")
        controls = text[text.index(toolbar):]
        text = (header + body + "\n" + opening + "\n                " + empty + "\n            }\n"
                + modifiers + controls + "        }\n    }")
        require("searchModel" not in text and "$query" in text, name + " query")
        changes.append("Use the initial empty search branch and a local text field, without the catalog service.")
    elif name == "TradeDetailView":
        text, count = re.subn(r'^            if trade\.status == "pending", trade\.receiverId == '
                              r'environmentStore\.currentUser\?\.id \{\n.*?^            \}\n',
                              "", text, flags=re.M | re.S)
        require(count == 1, name + " receiver actions")
        changes.append("Show the outgoing side only. Omit account checks and acceptance controls.")
    elif name == "ProposeTradeSheet":
        text, count = re.subn(r"^                        Task \{\n.*?^                        \}\n",
                              "", text, flags=re.M | re.S)
        require(count == 1, name + " send action")
    actions = r"Task \{ await (\w+)\([^\n{}]*\) \}"
    require(re.findall(actions, text) == CALLS.get(name, []), name + " action list")
    text = re.sub(actions, "", text).replace("onRemove: { placement in  }", "onRemove: { _ in }")
    return (inert(name, text + "\n}", require), changes, requirements,
            ["let sample = IsolatedLibrary(binders)"], [])
