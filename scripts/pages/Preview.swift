// OpenPeach's embedded browser target. Generated sections come from the pinned iOS app.
import SwiftUI

let accent = Color(red: 0.18, green: 0.30, blue: 0.86)
let paper = Color(red: 0.94, green: 0.95, blue: 0.98)
func digits(_ n: Int) -> String {
    if n < 10 { return String(decoding: [UInt8(n + 48)], as: UTF8.self) }
    return digits(n / 10) + digits(n % 10)
}
extension Double {
    var priceText: String { "$" + digits(Int(self)) + ".00" }
}
extension Text {
    func fontWeight(_ weight: Font.Weight) -> Text { self.font(.system(size: 22, weight: weight)) }
}
struct Wishlist {
    let name = "Want List"
    let totalCards = 2
    let ownedCards: Int
    var completionPercent: Int { ownedCards * 100 / totalCards }
}
struct Card {
    let name: String
    let set: String
    var quantity: Int
    let price: Double?
}
struct Collection {
    let index: Int
    let name: String
    let color: Color
    var cards: [Card]
    let isUnsortedBinder = false
    // METRICS
}
enum DemoStore {
    static func sample() -> [Collection] {
        [
            Collection(index: 0, name: "Favorites Binder", color: accent, cards: [
                Card(name: "Charizard ex", set: "Paldean Fates", quantity: 1, price: 42),
                Card(name: "Pikachu", set: "Base Set", quantity: 2, price: 12)
            ]),
            Collection(index: 1, name: "Trade Binder", color: .orange, cards: [
                Card(name: "Lightning Bolt", set: "Magic 2010", quantity: 3, price: 3),
                Card(name: "Blue-Eyes White Dragon", set: "Starter Deck", quantity: 1, price: 38)
            ])
        ]
    }
}
// Camera and vision are replaced at the capture boundary. No camera permission.
enum DemoScanner {
    static func capture() -> Card { Card(name: "Mew ex", set: "Paldean Fates", quantity: 1, price: 18) }
}
struct DashboardView: View {
    let collections: [Collection]
    let showPricing: Bool
    let open: (AppTab) -> Void
    let onSelect: (Collection) -> Void
    var recentCollections: [Collection] { Array(collections.prefix(3)) }
    var body: some View {
        VStack(alignment: .leading, spacing: 20) {
            // DASHBOARD
        }
    }
}
struct Row: View {
    let name: String
    let hint: String
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            HStack(spacing: 8) {
                VStack(alignment: .leading, spacing: 5) {
                    Text(name).font(.headline).foregroundColor(.primary)
                    Text(hint).font(.footnote).foregroundColor(.secondary)
                }
                Spacer()
                Text("›").font(.title).foregroundColor(accent)
            }.padding(14).background(paper).cornerRadius(12)
        }
    }
}
struct RootView: View {
    @State private var tab: AppTab = .home
    @State private var binders = DemoStore.sample()
    @State private var selected = -1
    @State private var detail = -1
    @State private var pricing = true
    @State private var scanned = false
    @State private var wanted = false
    @State private var creating = false
    @State private var name = "Showcase"
    @State private var listOpen = false
    private func open(_ page: AppTab) {
        tab = page
        selected = -1
        detail = -1
        creating = false
        scanned = false
        listOpen = false
    }
    private func select(_ collection: Collection) {
        open(.collections)
        selected = collection.index
    }
    var heading: String {
        if creating { return "New binder" }
        if detail >= 0 { return "Card details" }
        if selected >= 0 { return binders[selected].name }
        return tab == .home ? "Dashboard" : tab.title
    }
    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            HStack {
                Text("TCGer").font(.headline).foregroundColor(accent)
                Spacer()
                Button(action: { open(.settings) }) { Text("Settings").font(.subheadline).padding(6) }
            }
            Text(heading).font(.title).bold().foregroundColor(.primary)
            page
            Spacer()
            Divider()
            HStack(spacing: 3) {
                nav(.home, "Home")
                nav(.collections, "Binders")
                nav(.scan, "Scan")
                nav(.wishlists, "Wants")
                nav(.analytics, "Stats")
            }
        }.frame(width: 344, height: 700, alignment: .topLeading)
    }
    func nav(_ t: AppTab, _ label: String) -> some View {
        Button(action: { open(t) }) {
            Text(label).font(.system(size: 14, weight: .semibold))
                .foregroundColor(t == tab ? .white : accent)
                .frame(width: 66, height: 44).background(t == tab ? accent : paper).cornerRadius(12)
        }
    }
    @ViewBuilder var page: some View {
        if tab == .home {
            DashboardView(collections: binders, showPricing: pricing, open: open, onSelect: select)
        } else if tab == .collections {
            collections
        } else if tab == .scan {
            scanner
        } else if tab == .wishlists {
            VStack(alignment: .leading, spacing: 14) {
                if !listOpen {
                    Button(action: { listOpen = true }) {
                        WishlistRow(wishlist: Wishlist(ownedCards: wanted ? 2 : 1)).padding(12).background(paper).cornerRadius(12)
                    }
                } else {
                Button("‹  Want List") { listOpen = false }
                Row(name: "Mew ex", hint: wanted ? "Owned • Tap to mark wanted" : "Wanted • Tap to mark owned", action: { wanted.toggle() })
                Row(name: "Charizard ex", hint: "Owned • View in Favorites Binder", action: { select(binders[0]) })
                }
            }
        } else if tab == .analytics {
            VStack(alignment: .leading, spacing: 16) {
                Text("Copies by binder").font(.headline)
                ForEach(binders) { binder in
                    Row(name: binder.name, hint: digits(binder.totalCopies) + " copies", action: { select(binder) })
                    Rectangle().fill(binder.color).frame(width: min(328, 4 + Double(binder.totalCopies)*25), height: 8).cornerRadius(4)
                }
            }
        } else {
            VStack(alignment: .leading, spacing: 14) {
                Text("On this device").font(.headline)
                Row(name: "Show pricing", hint: pricing ? "On • Hide values" : "Off • Show values", action: { pricing.toggle() })
                Row(name: "Reset sample library", hint: "Restore the original two binders", action: {
                    binders = DemoStore.sample()
                    pricing = true
                    wanted = false
                    open(.home)
                })
                Text("Session only. Camera and storage are simulated.").font(.footnote).foregroundColor(.secondary)
            }
        }
    }
    @ViewBuilder var collections: some View {
        if creating {
            VStack(alignment: .leading, spacing: 14) {
                Text("Choose a sample name").font(.headline)
                ForEach(["Showcase", "Foils", "First editions"]) { title in
                    Row(name: title, hint: name.utf8.elementsEqual(title.utf8) ? "Selected" : "Use this name", action: { name = title })
                }
                Row(name: "Create Binder", hint: "Add to this library", action: {
                    let index = binders.count
                    binders.append(Collection(index: index, name: name, color: .teal, cards: []))
                    creating = false
                    selected = index
                })
                Button("Cancel") { creating = false }
            }
        } else if selected < 0 {
            VStack(alignment: .leading, spacing: 12) {
                ForEach(binders) { binder in
                    Button(action: { select(binder) }) {
                        CollectionCardView(collection: binder, showPricing: pricing)
                    }
                }
                if binders.count < 4 {
                    Row(name: "+  New binder", hint: "Create a collection", action: { name = "Showcase"; creating = true })
                }
            }
        } else if detail < 0 {
            VStack(alignment: .leading, spacing: 14) {
                Button("‹  All binders") { selected = -1 }
                ForEach(0..<binders[selected].cards.count) { i in
                    let card = binders[selected].cards[i]
                    Row(name: card.name, hint: card.set + "  •  " + digits(card.quantity) + " owned", action: { detail = i })
                }
                Row(name: "Scan a card", hint: "Try a sample capture", action: { open(.scan) })
            }
        } else {
            cardDetail
        }
    }
    var cardDetail: some View {
        let card = binders[selected].cards[detail]
        return VStack(alignment: .leading, spacing: 15) {
            Button("‹  Back to binder") { detail = -1 }
            Text(card.name).font(.title2).bold()
            Text(card.set).foregroundColor(.secondary)
            Text(digits(card.quantity) + (card.quantity == 1 ? " copy" : " copies")).font(.headline)
            if pricing { Text((card.price ?? 0).priceText + " per copy").foregroundColor(.green) }
            Row(name: "+  Add a copy", hint: "Update the binder total", action: { binders[selected].cards[detail].quantity += 1 })
            if card.quantity > 1 {
                Row(name: "Remove a copy", hint: "Keep at least one", action: { binders[selected].cards[detail].quantity -= 1 })
            }
        }
    }
    var scanner: some View {
        VStack(alignment: .leading, spacing: 16) {
            Text("Simulated camera").font(.headline)
            if !scanned {
                Row(name: "Capture sample", hint: "Use a preselected card", action: { scanned = true })
            } else {
                Text(DemoScanner.capture().name).font(.title2).bold()
                ForEach(binders) { binder in
                    Row(name: "Add to " + binder.name, hint: "Save this scan", action: {
                        select(binder)
                        if let i = binder.cards.firstIndex(where: { $0.name.utf8.elementsEqual(DemoScanner.capture().name.utf8) }) {
                            binders[selected].cards[i].quantity += 1
                        } else {
                            binders[selected].cards.append(DemoScanner.capture())
                        }
                        wanted = true
                    })
                }
            }
        }
    }
}
@main struct TCGerApp: App {
    // The embedded WindowGroup evaluates its closure on every tick. Keep the state boxes alive.
    private let root = RootView()
    var body: some Scene { WindowGroup { root } }
}
