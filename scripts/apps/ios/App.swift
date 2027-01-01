import UIKit
import SwiftUI
import JavaScriptKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    var window: UIWindow?
    func application(_ app: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // UIKit's feedback generators and SwiftUI's sensoryFeedback both arrive
        // here. The page vibrates where it can and shows the pulse on the phone.
        HapticFeedback.handler = { feedback in
            _ = JSObject.global.appPathHaptic.function?(feedback.name, feedback.intensity)
        }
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
    var note = ""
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
    // The browser build only uses opaque 6-digit colors. Avoid Foundation
    // Scanner and locale-dependent formatting in the WebAssembly target.
    init(hex: String) {
        let value = Int(hex.filter { $0 != "#" }, radix: 16) ?? 0x007AFF
        self.init(red: Double(value >> 16) / 255, green: Double((value >> 8) & 255) / 255,
                  blue: Double(value & 255) / 255)
    }
    static func fromHex(_ color: String) -> Color { Color(hex: color) }
    func toHex() -> String {
        let c = resolve(in: EnvironmentValues())
        return [c.red, c.green, c.blue].map { component in
            let value = String(Int((component * 255).rounded()), radix: 16, uppercase: true)
            return value.count == 1 ? "0" + value : value
        }.joined()
    }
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

@MainActor
final class EnvironmentStore: ObservableObject {
    @Published var tab = AppTab.home { didSet { updateBar() } }
    @Published var selected: String?
    @Published var showPricing = true { didSet { share() } }
    struct Accent { let color = Color.blue }
    let accentColorChoice = Accent()
    @Published var collections = EnvironmentStore.samples { didSet { share() } }
    private static let samples = [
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

    // The whole phone keeps the collection between two visits and draws TCGer's widgets
    // from it. The app itself leaves the same numbers in updateWidgetData.
    private let kept = JSObject.global.appPathCollection.object
    init() {
        guard let kept else { return }
        if let saved = kept.saved.object {
            if let shown = saved.showPricing.boolean { showPricing = shown }
            if let binders = saved.collections.object { collections = Self.read(binders) }
        }
        // The binder that a widget opens.
        if let name = kept.binder.string, collections.contains(where: { $0.id == name }) {
            selected = name
            tab = .collections
        }
    }
    private static func list(_ array: JSObject) -> [JSObject] {
        (0..<Int(array.length.number ?? 0)).compactMap { array[$0].object }
    }
    /// What a card looks like stays in this file. Only its name and copies are kept.
    private static func read(_ binders: JSObject) -> [Collection] {
        let known = samples.flatMap { $0.cards }
        return list(binders).compactMap { binder in
            guard let name = binder.name.string else { return nil }
            let cards = (binder.cards.object.map(list) ?? []).compactMap { saved -> CollectionCard? in
                guard var card = known.first(where: { $0.id == saved.name.string }) else { return nil }
                card.copies = max(1, Int(saved.copies.number ?? 1))
                return card
            }
            return Collection(id: name, colorHex: binder.colorHex.string ?? "#007AFF", cards: cards,
                              note: binder.note.string ?? "")
        }
    }
    private func share() {
        guard let kept, kept.changed.function != nil else { return }
        let binders = collections.map { binder -> JSValue in
            let cards = binder.cards.map { card -> JSValue in
                ["name": card.id.jsValue, "tcg": card.tcg.jsValue, "price": card.price.jsValue,
                 "copies": card.copies.jsValue].jsValue
            }
            return ["name": binder.name.jsValue, "colorHex": binder.colorHex.jsValue,
                    "note": binder.note.jsValue, "cards": cards.jsValue].jsValue
        }
        _ = kept.changed!(["showPricing": showPricing.jsValue, "collections": binders.jsValue].jsValue)
    }
    @Published var creating = false { didSet { updateBar() } }
    @Published var adding = false { didSet { updateBar() } }
    @Published var searching = false { didSet { updateBar() } }

    // Composite the tabs above the scroller so cards show through the
    // glass. Selection, labels and presentation state still live in Swift.
    private let bar = JSObject.global.appPathTabs.object
    private var selection: JSClosure?
    let visibleTabs: [AppTab] = [.home, .collections, .settings]
    // The canvas renderer offers only the insets. TCGer's own TabView then
    // draws the bar in the same display list as the screen.
    var usesMaterialBar: Bool { bar?.add.function != nil }
    var safeTop: CGFloat { CGFloat(bar?.safeTop.number ?? 0) }
    // The rounded ends of an iPhone on its side, or iPhone Duo's side controls.
    var safeLeading: CGFloat { CGFloat(bar?.safeLeading.number ?? 0) }
    var safeTrailing: CGFloat { CGFloat(bar?.safeTrailing.number ?? 0) }
    func attachBar() {
        guard usesMaterialBar, let bar, selection == nil else { return }
        let callback = JSClosure { [weak self] args in
            MainActor.assumeIsolated {
                guard let self, let raw = args.first?.string else { return }
                if raw == "expand" {
                    TabBarMinimizer.restore()
                } else if raw == "back" {
                    if self.creating { self.creating = false }
                    else if self.adding { self.adding = false }
                    else if self.searching { self.searching = false }
                    else { self.selected = nil }
                } else if let tab = AppTab(rawValue: raw), self.visibleTabs.contains(tab) {
                    self.openTab(tab)
                }
            }
            return .undefined
        }
        selection = callback
        for tab in visibleTabs { _ = bar.add!(tab.rawValue, tab.title, tab.systemImage) }
        _ = bar.bind!(callback.jsValue)
        TabBarMinimizer.onChange = { minimized in _ = bar.minimize.function?(minimized) }
        updateBar()
    }
    private func updateBar() {
        guard let bar, selection != nil else { return }
        _ = bar.update!(tab.rawValue, creating || adding || searching)
    }

    func openTab(_ next: AppTab) {
        selected = nil
        creating = false
        adding = false
        searching = false
        TabBarMinimizer.restore()
        tab = next
    }
    func create(name: String, note: String, color: Color) {
        guard !collections.contains(where: { $0.name == name }) else { return }
        collections.insert(Collection(id: name, colorHex: color.toHex(), cards: [], note: note), at: 0)
        creating = false
        selected = name
    }
    var choices: [CollectionCard] {
        var seen = Set<String>()
        return collections.reversed().flatMap { $0.cards }.filter { seen.insert($0.id).inserted }
    }
    func add(_ card: CollectionCard) {
        guard let i = collections.firstIndex(where: { $0.id == selected }) else { return }
        if let j = collections[i].cards.firstIndex(where: { $0.id == card.id }) {
            collections[i].cards[j].copies += 1
        } else {
            var copy = card
            copy.copies = 1
            collections[i].cards.append(copy)
        }
        adding = false
        HapticManager.notification(.success)
    }
    func open(_ collection: Collection) {
        searching = false
        selected = collection.id
    }
    func change(_ card: CollectionCard, by count: Int) {
        guard let i = collections.firstIndex(where: { $0.id == selected }),
              let j = collections[i].cards.firstIndex(where: { $0.id == card.id }) else { return }
        collections[i].cards[j].copies = max(1, card.copies + count)
    }
}

// A toolbar is drawn into the SwiftUIWeb canvas. It cannot rely on the
// browser's CSS backdrop layer. Draw the material, rim and pressed state
// in the same display list as the button label.
struct GlassTool: ButtonStyle {
    var icon = false
    var primary = false
    var available = true
    @Environment(\.colorScheme) private var scheme
    @Environment(\.isEnabled) private var enabled
    @Environment(\.accessibilityReduceMotion) private var reducedMotion

    func makeBody(configuration: Configuration) -> some View {
        let interactive = available && enabled
        let active = configuration.isPressed && interactive
        let prominent = primary && interactive
        let dark = scheme == .dark
        return configuration.label
            .font(.system(size: icon ? 20 : 17, weight: primary ? .semibold : .medium))
            .foregroundColor(prominent ? .white : (interactive ? .primary : .secondary))
            .padding(.horizontal, icon ? 0 : 13)
            .frame(minWidth: 44, minHeight: 44)
            .background(Capsule().fill(prominent ? Color.blue : Color.clear))
            .glassEffect(.regular.interactive(), in: Capsule())
            .overlay(Capsule().stroke(Color.primary.opacity(dark ? 0.18 : 0.09), lineWidth: 0.65))
            .overlay(Capsule().stroke(LinearGradient(
                colors: [.white.opacity(0.68), .clear, .white.opacity(0.38)],
                startPoint: .topLeading, endPoint: .bottomTrailing), lineWidth: 1))
            .shadow(color: .black.opacity(active ? 0.16 : 0.08), radius: active ? 5 : 3, x: 0, y: 1)
            .opacity(active ? 0.84 : 1)
            .scaleEffect(active && !reducedMotion ? 1.07 : 1)
    }
}

private struct CardSearch: View {
    @ObservedObject var store: EnvironmentStore
    @State private var query = ""

    private var matches: [Collection] {
        let needle = query.lowercased()
        return store.collections.filter { binder in
            needle.isEmpty || binder.name.lowercased().contains(needle) ||
                binder.cards.contains { $0.id.lowercased().contains(needle) || $0.tcg.lowercased().contains(needle) }
        }
    }

    private func summary(_ binder: Collection) -> String {
        let needle = query.lowercased()
        let cards = binder.cards.filter { !needle.isEmpty &&
            ($0.id.lowercased().contains(needle) || $0.tcg.lowercased().contains(needle)) }
        return cards.isEmpty ? "\(binder.totalCopies) copies" : cards.map(\.id).joined(separator: ", ")
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Text("Search Cards").font(.title.bold())
                Spacer()
                Button("Cancel") { store.searching = false }.buttonStyle(GlassTool())
            }
            HStack(spacing: 8) {
                Image(systemName: "magnifyingglass").foregroundColor(.secondary)
                TextField("Search cards or binders", text: $query)
                    .textFieldStyle(.plain)
                if !query.isEmpty {
                    Button {
                        query = ""
                    } label: {
                        Image(systemName: "xmark.circle.fill").foregroundColor(.secondary)
                            .frame(width: 36, height: 44)
                    }.accessibilityLabel("Clear search").buttonStyle(.plain)
                }
            }
            .padding(.leading, 14).padding(.trailing, 6)
            .frame(height: 44)
            .background(Capsule().fill(Color.secondary.opacity(0.14)))
            Text("My Collection").font(.headline).padding(.top, 8)
            ScrollView {
                if matches.isEmpty {
                    Text("No matching cards or binders").foregroundColor(.secondary).padding()
                }
                ForEach(matches) { binder in
                    Button {
                        store.open(binder)
                    } label: {
                        HStack(spacing: 12) {
                            Image(systemName: "folder.fill").foregroundColor(Color(hex: binder.colorHex))
                            VStack(alignment: .leading, spacing: 4) {
                                Text(binder.name).font(.headline).lineLimit(1)
                                Text(summary(binder)).foregroundColor(.secondary).lineLimit(1)
                            }
                            Spacer()
                            Image(systemName: "chevron.right").foregroundColor(.secondary)
                        }.padding(.vertical, 12)
                    }.buttonStyle(.plain)
                    Divider()
                }
            }
        }.padding(.horizontal).padding(.top, 6)
    }
}

private struct BinderEditor: View {
    @ObservedObject var store: EnvironmentStore
    @State private var name = ""
    @State private var note = ""
    @State private var color = Color.binderColors[0]

    private var cleanedName: String {
        name.split(whereSeparator: { $0.isWhitespace }).joined(separator: " ")
    }
    private var duplicate: Bool {
        store.collections.contains { $0.name.lowercased() == cleanedName.lowercased() }
    }
    private var canCreate: Bool { !cleanedName.isEmpty && !duplicate }

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                Button("Cancel") { store.creating = false }.buttonStyle(GlassTool())
                Spacer()
                Text("New Binder").font(.headline)
                Spacer()
                Button("Create") { store.create(name: cleanedName, note: note, color: color) }
                    .buttonStyle(GlassTool(primary: true, available: canCreate))
                    .disabled(!canCreate)
            }.padding(.horizontal).padding(.vertical, 6)
            Form {
                NameDescriptionColorSections(namePlaceholder: "Binder Name", name: $name,
                    description: $note, selectedColor: $color)
                if duplicate {
                    Text("A binder already has this name.").foregroundColor(.red)
                }
            }
        }
    }
}

private struct SamplePicker: View {
    @ObservedObject var store: EnvironmentStore
    var body: some View {
        VStack(spacing: 0) {
            HStack {
                Button("Cancel") { store.adding = false }.buttonStyle(GlassTool())
                Spacer()
                Text("Add a sample card").font(.headline)
                Spacer()
            }.padding(.horizontal).padding(.vertical, 6)
            ScrollView {
                VStack(spacing: 14) {
                    ForEach(store.choices) { card in
                        Button {
                            store.add(card)
                        } label: {
                            HStack(spacing: 14) {
                                CardPreviewImage(card: card)
                                VStack(alignment: .leading, spacing: 4) {
                                    Text(card.id).font(.headline)
                                    Text(card.tcg).foregroundColor(.secondary)
                                }
                                Spacer()
                                Image(systemName: "plus.circle.fill").foregroundColor(.blue).font(.title2)
                            }
                        }.buttonStyle(.plain)
                    }
                }.padding().padding(.bottom, 34)
            }
        }
    }
}

private struct CopyCounter: View {
    @ObservedObject var store: EnvironmentStore
    let card: CollectionCard

    var body: some View {
        HStack(spacing: 0) {
            Button {
                store.change(card, by: -1)
            } label: {
                Text("−").font(.title3).opacity(card.copies > 1 ? 1 : 0.35)
                    .frame(width: 44, height: 44).contentShape(Rectangle())
            }.buttonStyle(.plain).disabled(card.copies <= 1)
            Text("\(card.copies)").font(.body.monospacedDigit()).frame(minWidth: 18)
            Button {
                store.change(card, by: 1)
            } label: {
                Text("+").font(.title3).frame(width: 44, height: 44).contentShape(Rectangle())
            }.buttonStyle(.plain)
        }
        .background(Capsule().fill(Color.secondary.opacity(0.12)))
    }
}

struct TCGerRoot: View {
    @StateObject private var store = EnvironmentStore()

    private var selection: Binding<AppTab> {
        Binding(get: { store.tab }, set: { store.openTab($0) })
    }

    var body: some View {
        Group {
            if store.usesMaterialBar || store.creating || store.adding || store.searching {
                screen(store.tab)
            } else {
                TabView(selection: selection) {
                    ForEach(store.visibleTabs) { tab in
                        Tab(value: tab) {
                            screen(tab)
                        } label: {
                            Label(tab.title, systemImage: tab.systemImage)
                        }
                    }
                }
            }
        }
        .tabBarMinimizeBehavior(.onScrollDown)
        .onAppear { store.attachBar() }
    }

    private func screen(_ tab: AppTab) -> some View {
        VStack(spacing: 0) {
            if store.searching {
                CardSearch(store: store)
            } else if store.creating {
                BinderEditor(store: store)
            } else if store.adding {
                SamplePicker(store: store)
            } else if let collection = store.collections.first(where: { $0.id == store.selected }) {
                HStack {
                    Button {
                        store.selected = nil
                    } label: {
                        Image(systemName: "chevron.left")
                    }.buttonStyle(GlassTool(icon: true)).accessibilityLabel("‹ Back")
                    Spacer()
                    Text(collection.name).font(.headline).lineLimit(1)
                    Spacer()
                    Button {
                        store.adding = true
                    } label: {
                        Image(systemName: "plus")
                    }.buttonStyle(GlassTool(icon: true)).accessibilityLabel("Add card")
                }.padding(.horizontal).padding(.vertical, 6)
                ScrollView {
                    if !collection.note.isEmpty {
                        Text(collection.note).foregroundColor(.secondary).padding()
                    }
                    if collection.cards.isEmpty {
                        VStack(spacing: 12) {
                            Image(systemName: "rectangle.stack").font(.largeTitle).foregroundColor(.blue)
                            Text("No cards yet").font(.headline)
                            Button("Add a sample card") { store.adding = true }.buttonStyle(.borderedProminent)
                        }.padding(.top, 60)
                    }
                    ForEach(collection.cards) { card in
                        HStack(spacing: 12) {
                            CardPreviewImage(card: card)
                            VStack(alignment: .leading) {
                                Text(card.id).font(.headline)
                                if store.showPricing { Text(card.price.priceText).foregroundColor(.secondary) }
                            }
                            Spacer()
                            CopyCounter(store: store, card: card)
                        }.padding()
                    }
                    if store.usesMaterialBar { Color.clear.frame(height: 96) }
                }
                .scrollEdgeEffectStyle(.soft, for: .top)
            } else if tab == .home {
                // UIKitWeb leaves 14 pt above a navigation bar's buttons. On iOS 26
                // they start at the safe area.
                DashboardView().environmentObject(store).padding(.top, store.safeTop > 0 ? -14 : 0)
            } else if tab == .collections {
                HStack {
                    Text("Collections").font(.largeTitle.bold())
                    Spacer()
                    Button("New Binder") { store.creating = true }.buttonStyle(GlassTool())
                }.padding()
                ScrollView {
                    VStack(spacing: 16) {
                        ForEach(store.collections) { binder in
                            Button { store.open(binder) } label: {
                                CollectionCardView(collection: binder, showPricing: store.showPricing)
                            }.buttonStyle(.plain)
                        }
                    }.padding().padding(.bottom, store.usesMaterialBar ? 96 : 0)
                }
                .scrollEdgeEffectStyle(.soft, for: .top)
            } else {
                Text("Settings").font(.largeTitle.bold()).frame(maxWidth: .infinity, alignment: .leading).padding()
                Toggle("Show pricing", isOn: $store.showPricing).padding()
                VersionRow()
                Text("Local demo • TCGer for iOS").foregroundColor(.secondary).padding(.top, 8)
                Spacer()
            }
        }.padding(.top, store.safeTop)
            .padding(.leading, store.safeLeading).padding(.trailing, store.safeTrailing)
    }
}
