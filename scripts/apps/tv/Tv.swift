// Small screens with one part of a TV app each, to compare with Apple's simulator:
// npm run compare:tv. Each has the focus where tvOS puts it first.
import SwiftUI

struct ButtonsScreen: View {
    var body: some View {
        VStack(spacing: 40) {
            Button("Usual") {}
            Button("Another") {}
            Button("Prominent") {}.buttonStyle(.borderedProminent)
            Button("Tinted") {}.tint(.green)
            Button("Delete", role: .destructive) {}
            Button("Plain") {}.buttonStyle(.plain)
            Button("Off") {}.disabled(true)
        }
    }
}

struct WideScreen: View {
    var body: some View {
        HStack(spacing: 40) {
            Button {} label: { Label("Play", systemImage: "play.fill") }
            Button {} label: { Image(systemName: "plus") }
            Button("A longer name") {}
            Button {} label: { Text("Wide").frame(width: 400) }
        }
    }
}

struct TextsScreen: View {
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Large title").font(.largeTitle)
            Text("Title").font(.title)
            Text("Title 2").font(.title2)
            Text("Title 3").font(.title3)
            Text("Headline").font(.headline)
            Text("Subheadline").font(.subheadline)
            Text("Body")
            Text("Callout").font(.callout)
            Text("Footnote").font(.footnote)
            Text("Caption").font(.caption)
            Text("Caption 2").font(.caption2)
            Text("Secondary").foregroundStyle(.secondary)
        }
    }
}

struct ListScreen: View {
    var body: some View {
        NavigationStack {
            List {
                Text("One line")
                NavigationLink("A link") { Text("There") }
                NavigationLink {
                    Text("There")
                } label: {
                    VStack(alignment: .leading) {
                        Text("Two lines")
                        Text("The second").font(.caption).foregroundStyle(.secondary)
                    }
                }
                Button("A button") {}
                Label("A label", systemImage: "star.fill")
                LabeledContent("Name", value: "Value")
            }
            .navigationTitle("List")
        }
    }
}

struct SectionsScreen: View {
    @State private var on = true
    var body: some View {
        NavigationStack {
            List {
                Section("Header") {
                    Toggle("Toggle", isOn: $on)
                    Button("Row") {}
                }
                Section {
                    Button("Row") {}
                    Button("Row") {}
                } header: {
                    Text("Second")
                } footer: {
                    Text("A footer")
                }
            }
            .navigationTitle("Sections")
        }
    }
}

struct FormScreen: View {
    @State private var on = true
    @State private var name = ""
    @State private var trail = 1
    var body: some View {
        NavigationStack {
            Form {
                TextField("Name", text: $name)
                Toggle("On", isOn: $on)
                Picker("Trail", selection: $trail) {
                    Text("River").tag(0)
                    Text("Lookout").tag(1)
                }
                Button("Save") {}
            }
            .navigationTitle("Form")
        }
    }
}

struct PlainListScreen: View {
    var body: some View {
        HStack {
            List(1..<12) { n in
                Button("Row \(n)") {}
            }
            .frame(width: 700)
            Text("Beside").frame(maxWidth: .infinity)
        }
    }
}

struct TabsScreen: View {
    var body: some View {
        TabView {
            Button("In the first") {}
                .tabItem { Text("First") }
            Text("Two").tabItem { Text("Second") }
            Text("Three").tabItem { Label("Third", systemImage: "gear") }
        }
    }
}

struct IconTabsScreen: View {
    var body: some View {
        TabView {
            Tab("Home", systemImage: "house.fill") {
                NavigationStack { Text("Home").navigationTitle("Home") }
            }
            Tab("Films", systemImage: "film") { Text("Films") }
            Tab("Search", systemImage: "magnifyingglass") { Text("Search") }
        }
    }
}

struct TitleScreen: View {
    var body: some View {
        NavigationStack {
            VStack {
                Text("Middle")
                Button("Button") {}
            }
            .navigationTitle("Title")
        }
    }
}

struct ToolbarScreen: View {
    var body: some View {
        NavigationStack {
            Text("Middle")
                .navigationTitle("Bar")
                .toolbar {
                    ToolbarItem(placement: .topBarLeading) { Button("Back") {} }
                    ToolbarItem(placement: .topBarTrailing) { Button {} label: { Image(systemName: "plus") } }
                }
        }
    }
}

struct CardsScreen: View {
    var body: some View {
        HStack(spacing: 60) {
            ForEach(1..<4) { n in
                Button {} label: {
                    VStack {
                        Color.teal.frame(width: 400, height: 225)
                        Text("Card \(n)").padding(.bottom, 16)
                    }
                }
                .buttonStyle(.card)
            }
        }
    }
}

struct ShelfScreen: View {
    var body: some View {
        ScrollView(.horizontal) {
            HStack(spacing: 40) {
                ForEach(1..<9) { n in
                    Button {} label: {
                        Color.indigo.frame(width: 300, height: 450)
                        Text("Film \(n)")
                    }
                    .buttonStyle(.borderless)
                }
            }
        }
        .scrollClipDisabled()
    }
}

struct PlainCardsScreen: View {
    var body: some View {
        HStack(spacing: 60) {
            ForEach(1..<4) { n in
                Button {} label: {
                    Color.orange.frame(width: 400, height: 225).overlay { Text("Plain \(n)") }
                }
                .buttonStyle(.plain)
            }
        }
    }
}

struct ControlsScreen: View {
    @State private var on = true
    @State private var off = false
    @State private var name = ""
    @State private var trail = 1
    var body: some View {
        VStack(spacing: 40) {
            Toggle("On", isOn: $on)
            Toggle("Off", isOn: $off)
            TextField("Name", text: $name)
            SecureField("Password", text: $name)
            Picker("Trail", selection: $trail) {
                Text("River").tag(0)
                Text("Lookout").tag(1)
                Text("Cedar").tag(2)
            }
            Menu("Menu") { Button("One") {} }
        }
        .frame(width: 900)
    }
}

struct SegmentsScreen: View {
    @State private var trail = 1
    var body: some View {
        VStack(spacing: 60) {
            Picker("Trail", selection: $trail) {
                Text("River").tag(0)
                Text("Lookout").tag(1)
                Text("Cedar").tag(2)
            }
            .pickerStyle(.segmented)
            ProgressView(value: 0.4)
            ProgressView(value: 0.4) { Text("Loading") }
            ProgressView()
        }
        .frame(width: 900)
    }
}

struct AlertScreen: View {
    @State private var shown = true
    var body: some View {
        Button("Open") { shown = true }
            .alert("Stop the walk?", isPresented: $shown) {
                Button("Stop", role: .destructive) {}
                Button("Cancel", role: .cancel) {}
            } message: {
                Text("It is not saved yet.")
            }
    }
}

struct DialogScreen: View {
    @State private var shown = true
    var body: some View {
        Button("Open") { shown = true }
            .confirmationDialog("Share", isPresented: $shown, titleVisibility: .visible) {
                Button("Photo") {}
                Button("Video") {}
            }
    }
}

struct SheetScreen: View {
    @State private var shown = true
    var body: some View {
        Color.teal.ignoresSafeArea()
            .sheet(isPresented: $shown) {
                VStack(spacing: 40) {
                    Text("In a sheet")
                    Button("Done") {}
                }
            }
    }
}

struct CoverScreen: View {
    @State private var shown = true
    var body: some View {
        Color.teal.ignoresSafeArea()
            .fullScreenCover(isPresented: $shown) {
                VStack(spacing: 40) {
                    Text("In a cover")
                    Button("Done") {}
                }
            }
    }
}

struct SearchScreen: View {
    @State private var text = ""
    var body: some View {
        NavigationStack {
            List(["River Loop", "Lookout", "Cedar Walk"], id: \.self) { Text($0) }
                .searchable(text: $text)
        }
    }
}

struct EdgesScreen: View {
    var body: some View {
        Color.blue.background(.red)
    }
}

struct GlassScreen: View {
    var body: some View {
        ZStack {
            LinearGradient(colors: [.teal, .indigo], startPoint: .top, endPoint: .bottom).ignoresSafeArea()
            VStack(spacing: 40) {
                Button("Usual") {}
                Button("Another") {}
                Button("Glass") {}.buttonStyle(.glass)
                Text("On material").padding(40).background(.regularMaterial, in: .rect(cornerRadius: 24))
            }
        }
    }
}

struct SplitScreen: View {
    @State private var chosen: Int? = 1
    var body: some View {
        NavigationSplitView {
            List(1..<5, selection: $chosen) { n in
                NavigationLink("Trail \(n)", value: n)
            }
            .navigationTitle("Trails")
        } detail: {
            Text("Trail \(chosen ?? 0)")
        }
    }
}

// What has the focus first is chosen in these.
struct FocusTintScreen: View {
    @FocusState private var focused: Int?
    var body: some View {
        VStack(spacing: 40) {
            Button("Usual") {}
            Button("Tinted") {}.tint(.green).focused($focused, equals: 1)
            Button("Prominent") {}.buttonStyle(.borderedProminent).tint(.orange)
            Button("Bordered") {}.buttonStyle(.bordered)
            Button("Small") {}.controlSize(.small)
            Button("Borderless") {}.buttonStyle(.borderless)
        }
        .defaultFocus($focused, 1)
    }
}

struct FocusDeleteScreen: View {
    @FocusState private var focused: Int?
    var body: some View {
        VStack(spacing: 40) {
            Button("Usual") {}
            Button("Delete", role: .destructive) {}.focused($focused, equals: 1)
            Button("Plain") {}.buttonStyle(.plain)
        }
        .defaultFocus($focused, 1)
    }
}

struct FocusProminentScreen: View {
    @FocusState private var focused: Int?
    var body: some View {
        VStack(spacing: 40) {
            Button("Usual") {}
            Button("Prominent") {}.buttonStyle(.borderedProminent).tint(.orange).focused($focused, equals: 1)
        }
        .defaultFocus($focused, 1)
    }
}

struct FocusPlainScreen: View {
    @FocusState private var focused: Int?
    var body: some View {
        VStack(spacing: 40) {
            Button("Usual") {}
            Button("Plain") {}.buttonStyle(.plain).focused($focused, equals: 1)
            TextField("Name", text: .constant("")).frame(width: 900)
        }
        .defaultFocus($focused, 1)
    }
}

struct FocusFieldScreen: View {
    @FocusState private var focused: Int?
    @State private var on = false
    var body: some View {
        VStack(spacing: 40) {
            Toggle("Off", isOn: $on)
            TextField("Name", text: .constant("")).focused($focused, equals: 1)
            TextField("Name", text: .constant("Filled"))
        }
        .frame(width: 900)
        .defaultFocus($focused, 1)
    }
}

struct PostersScreen: View {
    var body: some View {
        HStack(spacing: 60) {
            ForEach(1..<4) { n in
                Button {} label: {
                    Image(systemName: "mountain.2.fill")
                        .resizable()
                        .frame(width: 400, height: 225)
                        .background(.indigo)
                    Text("Film \(n)")
                    Text("2027").foregroundStyle(.secondary)
                }
                .buttonStyle(.borderless)
            }
        }
    }
}

struct FocusBelowScreen: View {
    @FocusState private var focused: Int?
    var body: some View {
        TabView {
            Button("In the first") {}
                .focused($focused, equals: 1)
                .tabItem { Text("First") }
            Text("Two").tabItem { Text("Second") }
        }
        .defaultFocus($focused, 1)
    }
}

struct FocusedStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        Plate(configuration: configuration)
    }
    struct Plate: View {
        let configuration: Configuration
        @Environment(\.isFocused) private var focused
        var body: some View {
            configuration.label
                .padding(30)
                .background(focused ? .yellow : .gray, in: .capsule)
                .foregroundStyle(focused ? .black : .white)
                .scaleEffect(focused ? 1.2 : 1)
        }
    }
}

struct OwnStyleScreen: View {
    @FocusState private var focused: String?
    var body: some View {
        VStack(spacing: 60) {
            Button("Own style") {}.buttonStyle(FocusedStyle()).focused($focused, equals: "own")
            Button("Other") {}.buttonStyle(FocusedStyle())
            Text(focused ?? "nothing")
            Text("A view").padding(30).background(.blue).focusable()
        }
    }
}

struct SideTabsScreen: View {
    var body: some View {
        TabView {
            Tab("Home", systemImage: "house") { Text("Home") }
            TabSection("Library") {
                Tab("Films", systemImage: "star") { Text("Films") }
                Tab("A longer name of a tab", systemImage: "heart") { Text("Long") }
            }
        }
        .tabViewStyle(.sidebarAdaptable)
        .tabViewSidebarHeader { Label("Somebody", systemImage: "star.fill") }
        .tabViewSidebarFooter { Text("Version 1") }
    }
}

struct SplitTitleScreen: View {
    @State private var chosen: Int? = 2
    var body: some View {
        NavigationSplitView {
            List(selection: $chosen) {
                Section("Near") {
                    ForEach(1..<5) { n in Label("Trail \(n)", systemImage: "star").tag(n) }
                }
            }
            .navigationTitle("Trails")
        } detail: {
            VStack { Button("Walk") {}; Button("Other") {} }.navigationTitle("Detail")
        }
    }
}

struct MaterialsScreen: View {
    private let backs: [Color] = [.black, Color(white: 0.5), .white, .blue, .red]
    private let box = RoundedRectangle(cornerRadius: 20)
    private var clear: some View { Color.clear.frame(width: 300, height: 110) }
    var body: some View {
        HStack(spacing: 0) {
            ForEach(0..<5) { n in
                ZStack {
                    backs[n]
                    VStack(spacing: 20) {
                        clear.background(.ultraThinMaterial, in: box)
                        clear.background(.thinMaterial, in: box)
                        clear.background(.regularMaterial, in: box)
                        clear.background(.thickMaterial, in: box)
                        clear.background(.ultraThickMaterial, in: box)
                        clear.glassEffect(.regular, in: box)
                        clear.glassEffect(.clear, in: box)
                    }
                }
            }
        }
        .ignoresSafeArea()
    }
}

struct FormPageScreen: View {
    @State private var size = 1
    @State private var on = true
    var body: some View {
        NavigationStack {
            Form {
                Section("Quality") {
                    Picker("Size", selection: $size) { Text("Small").tag(0); Text("Medium").tag(1) }
                    Button("Press") {}
                    Button("Delete", role: .destructive) {}
                }
                Section { Toggle("On", isOn: $on) } footer: { Text("Under it is a text that says more.") }
                Section { Text("Text") } header: { Label("Own", systemImage: "star") }
            }
            .navigationTitle("Settings")
        }
    }
}

struct LooseFormScreen: View {
    @State private var size = 1
    var body: some View {
        Form {
            Picker("Size", selection: $size) { Text("Small").tag(0); Text("Medium").tag(1) }
            NavigationLink("No stack") { Text("There") }
            Button("Press") {}
        }
        .tint(.cyan)
    }
}

struct QuestionScreen: View {
    var body: some View {
        Button("Ask") {}
            .confirmationDialog("Remove this?", isPresented: .constant(true), titleVisibility: .visible) {
                Button("This one", role: .destructive) {}
                Button("All of them", role: .destructive) {}
            } message: { Text("It does not come back.") }
    }
}

struct ManyTabsScreen: View {
    @State private var tab = 0
    var body: some View {
        TabView(selection: $tab) {
            ForEach(0..<11, id: \.self) { n in Tab("A tab \(n)", systemImage: "star", value: n) { Text("In \(n)") } }
        }
    }
}

struct GuidesScreen: View {
    func box(_ width: CGFloat, _ height: CGFloat) -> some View {
        Color.orange.opacity(0.7).frame(width: width, height: height)
    }
    var body: some View {
        VStack(spacing: 50) {
            HStack(alignment: .bottom) {
                box(80, 80)
                box(60, 40).alignmentGuide(.bottom) { $0[.top] - 10 }
                box(60, 40).alignmentGuide(.bottom) { _ in 0 }.padding(5)
            }
            VStack(alignment: .leading) {
                box(200, 30)
                box(200, 30).alignmentGuide(.leading) { $0.width / 4 }
            }
            box(200, 60).overlay(alignment: .bottomTrailing) { box(40, 40).alignmentGuide(.bottom) { $0[.top] - 8 } }
            Button("Here") {}
        }
    }
}

// Symbols in every weight and size, and stretched to a frame.
struct SymbolsScreen: View {
    private let names = ["heart.fill", "square.and.arrow.up", "film", "person.crop.circle.badge.plus", "wifi.slash", "gearshape", "chevron.right", "cloud.sun.rain.fill"]
    private let weights: [Font.Weight] = [.ultraLight, .light, .regular, .medium, .semibold, .bold, .heavy, .black]
    var body: some View {
        VStack(alignment: .leading, spacing: 24) {
            ForEach(Array(zip(names, weights)), id: \.0) { name, weight in
                HStack(spacing: 24) {
                    ForEach([Image.Scale.small, .medium, .large], id: \.self) { scale in
                        Image(systemName: name).imageScale(scale).border(.red)
                    }
                    Text(name)
                    Image(systemName: names[0]).border(.red)
                    Image(systemName: name).resizable().frame(width: 120, height: 60).border(.red)
                    Image(systemName: name).resizable().scaledToFit().frame(width: 120, height: 60).border(.red)
                    Image(systemName: name).resizable().scaledToFill().frame(width: 60, height: 60).border(.red)
                }
                .font(.system(size: 48, weight: weight))
            }
        }
    }
}

// The ways to paint the layers of a symbol, and its variants.
struct SymbolLooksScreen: View {
    private let names = ["cloud.sun.rain.fill", "speaker.wave.3.fill", "person.crop.circle.badge.plus", "inset.filled.rectangle.and.person", "externaldrive.badge.wifi", "cloud.rainbow.crop.fill", "battery.100.bolt"]
    var body: some View {
        ZStack {
            Color.black.ignoresSafeArea()
            HStack(spacing: 50) {
                ForEach(names, id: \.self) { name in
                    VStack(spacing: 30) {
                        Image(systemName: name)
                        Image(systemName: name).symbolRenderingMode(.monochrome)
                        Image(systemName: name).symbolRenderingMode(.hierarchical)
                        Image(systemName: name).symbolRenderingMode(.palette).foregroundStyle(.red, .green, .blue)
                        Image(systemName: name).foregroundStyle(.white, .orange)
                        Image(systemName: name).symbolRenderingMode(.multicolor)
                        Image(systemName: name).symbolRenderingMode(.multicolor).foregroundStyle(.pink)
                    }
                }
                VStack(spacing: 30) {
                    Image(systemName: "bell").symbolVariant(.fill)
                    Image(systemName: "bell").symbolVariant(.slash)
                    Image(systemName: "bell").symbolVariant(.circle)
                    Image(systemName: "bell").symbolVariant(.circle.fill)
                    Image(systemName: "bell.fill").symbolVariant(.slash)
                    Image(systemName: "gearshape").symbolVariant(.slash)
                    Image(systemName: "no.such.symbol").border(.red)
                }
            }
            .font(.system(size: 80))
        }
    }
}
