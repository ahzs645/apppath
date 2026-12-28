import UIKit
import SwiftUI

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    var window: UIWindow?
    func application(_ app: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        let window = UIWindow(frame: UIScreen.main.bounds)
        window.rootViewController = UIHostingController(rootView: TCGerRoot())
        window.makeKeyAndVisible()
        self.window = window
        return true
    }
}

// Browser-only session. The real dashboard and components are staged from the iOS target.
struct CollectionCard: Identifiable {
    let id: String
    let tcg: String
    let icon: String
    let color: Color
    let price: Double
    var copies: Int
}

struct Collection: Identifiable {
    let id: String
    var name: String { id }
    let colorHex: String
    var cards: [CollectionCard]
    var isUnsortedBinder: Bool { false }
    var uniqueGames: Set<String> { Set(cards.map(\.tcg)) }
    var uniqueCards: Int { cards.count }
    var totalCopies: Int { cards.reduce(0) { $0 + $1.copies } }
    var totalValue: Double { cards.reduce(0) { $0 + $1.price * Double($1.copies) } }
}

extension Double {
    var priceText: String {
        let cents = Int((self * 100).rounded())
        return "$\(cents / 100)." + (cents % 100 < 10 ? "0" : "") + String(cents % 100)
    }
}
extension Color {
    static func fromHex(_ color: String) -> Color { color == "#007AFF" ? .blue : .purple }
}
enum AppSpacing { static let medium: CGFloat = 12 }
enum CollectionCopyText { static func total(_ n: Int) -> String { "\(n) copies" } }
struct GameBadge: View {
    let tcg: String
    var body: some View { Text(tcg).font(.caption.bold()).foregroundColor(.blue) }
}
struct CardPreviewImage: View {
    let card: CollectionCard
    var body: some View {
        ZStack {
            RoundedRectangle(cornerRadius: 6).fill(card.color)
            RoundedRectangle(cornerRadius: 4).stroke(Color.white.opacity(0.6), lineWidth: 1).padding(4)
            Image(systemName: card.icon).font(.title2).foregroundColor(.white)
        }.frame(width: 56, height: 80)
    }
}

final class EnvironmentStore: ObservableObject {
    @Published var tab = AppTab.home
    @Published var selected: String?
    @Published var showPricing = true
    struct Accent { let color = Color.blue }
    let accentColorChoice = Accent()
    @Published var collections = [
        Collection(id: "First editions", colorHex: "#007AFF", cards: [
            CollectionCard(id: "Sunburst", tcg: "Pokémon", icon: "sun.max.fill", color: .orange, price: 14, copies: 2),
            CollectionCard(id: "Thunder", tcg: "Pokémon", icon: "bolt.fill", color: .indigo, price: 25, copies: 1),
            CollectionCard(id: "Forest", tcg: "Pokémon", icon: "leaf.fill", color: .green, price: 5, copies: 3),
            CollectionCard(id: "Tide", tcg: "Pokémon", icon: "drop.fill", color: .blue, price: 7, copies: 1),
            CollectionCard(id: "Flame", tcg: "Pokémon", icon: "flame.fill", color: .red, price: 15, copies: 1)
        ]),
        Collection(id: "Trade binder", colorHex: "#AF52DE", cards: [
            CollectionCard(id: "Twilight", tcg: "Magic", icon: "moon.fill", color: .purple, price: 10, copies: 1),
            CollectionCard(id: "North Star", tcg: "Magic", icon: "star.fill", color: .pink, price: 8.5, copies: 2),
            CollectionCard(id: "Tempest", tcg: "Magic", icon: "cloud.fill", color: .teal, price: 12, copies: 1)
        ])
    ]
    func openTab(_ next: AppTab) { selected = nil; tab = next }
    func open(_ collection: Collection) { selected = collection.id }
    func change(_ card: CollectionCard, by count: Int) {
        guard let i = collections.firstIndex(where: { $0.id == selected }),
              let j = collections[i].cards.firstIndex(where: { $0.id == card.id }) else { return }
        collections[i].cards[j].copies = max(1, card.copies + count)
    }
}

struct TCGerRoot: View {
    @StateObject private var store = EnvironmentStore()
    var body: some View {
        VStack(spacing: 0) {
            if let collection = store.collections.first(where: { $0.id == store.selected }) {
                HStack {
                    Button("‹ Back") { store.selected = nil }
                    Spacer()
                    Text(collection.name).font(.headline)
                    Spacer()
                }.padding()
                ScrollView {
                    ForEach(collection.cards) { card in
                        HStack(spacing: 12) {
                            CardPreviewImage(card: card)
                            VStack(alignment: .leading) {
                                Text(card.id).font(.headline)
                                if store.showPricing { Text(card.price.priceText).foregroundColor(.secondary) }
                            }
                            Spacer()
                            Button("−") { store.change(card, by: -1) }.disabled(card.copies == 1)
                            Text("\(card.copies)")
                            Button("+") { store.change(card, by: 1) }
                        }.padding()
                    }
                }
            } else if store.tab == .home {
                DashboardView().environmentObject(store)
            } else if store.tab == .collections {
                Text("Collections").font(.largeTitle.bold()).frame(maxWidth: .infinity, alignment: .leading).padding()
                ScrollView {
                    VStack(spacing: 16) {
                        ForEach(store.collections) { binder in
                            Button { store.open(binder) } label: {
                                CollectionCardView(collection: binder, showPricing: store.showPricing)
                            }.buttonStyle(.plain)
                        }
                    }.padding()
                }
            } else {
                Text("Settings").font(.largeTitle.bold()).frame(maxWidth: .infinity, alignment: .leading).padding()
                Toggle("Show pricing", isOn: $store.showPricing).padding()
                Text("Local demo • TCGer for iOS").foregroundColor(.secondary)
                Spacer()
            }
            Divider()
            HStack {
                ForEach([AppTab.home, .collections, .settings]) { tab in
                    Button {
                        store.openTab(tab)
                    } label: {
                        VStack(spacing: 4) {
                            Image(systemName: tab.systemImage).font(.title3)
                            Text(tab.title).font(.caption)
                        }
                        .foregroundColor(tab == store.tab ? .blue : .secondary)
                        .frame(maxWidth: .infinity)
                    }.buttonStyle(.plain)
                }
            }.padding(.vertical, 12)
        }
    }
}
