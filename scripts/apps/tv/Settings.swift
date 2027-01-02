// AppPath's own Settings for a TV. Its rows change the TV that it runs on: each sends its choice
// to the page as a link, `apppath:bold=1`, and reads back what the TV says. Laid out after the
// Settings of tvOS 27, with its own drawing.
import SwiftUI

struct Choice: Identifiable, Hashable {
    let id: String
    let name: String
}

let filters = [
    Choice(id: "", name: "Off"),
    Choice(id: "grey", name: "Greyscale"),
    Choice(id: "protan", name: "Red/Green, Protanopia"),
    Choice(id: "deutan", name: "Green/Red, Deuteranopia"),
    Choice(id: "tritan", name: "Blue/Yellow, Tritanopia"),
]
let zones = [
    Choice(id: "", name: "UTC"),
    Choice(id: "America/Vancouver", name: "Vancouver"),
    Choice(id: "America/New_York", name: "New York"),
    Choice(id: "Europe/London", name: "London"),
    Choice(id: "Europe/Berlin", name: "Berlin"),
    Choice(id: "Asia/Dubai", name: "Dubai"),
    Choice(id: "Asia/Tokyo", name: "Tokyo"),
    Choice(id: "Australia/Sydney", name: "Sydney"),
]
let languages = [
    Choice(id: "", name: "English (US)"),
    Choice(id: "en-GB", name: "English (UK)"),
    Choice(id: "fr-FR", name: "French"),
    Choice(id: "de-DE", name: "German"),
    Choice(id: "ja-JP", name: "Japanese"),
    Choice(id: "ar", name: "Arabic"),
    Choice(id: "he", name: "Hebrew"),
]
let sizes: [(name: String, size: DynamicTypeSize)] = [
    ("", .large), ("xLarge", .xLarge), ("xxLarge", .xxLarge), ("xxxLarge", .xxxLarge),
    ("accessibility1", .accessibility1), ("accessibility2", .accessibility2), ("accessibility3", .accessibility3),
    ("accessibility4", .accessibility4), ("accessibility5", .accessibility5),
]

/// What the page said when the app started, for what an app cannot ask its TV.
func told(_ name: String) -> String {
    let start = name + "="
    return ProcessInfo.processInfo.arguments.first { $0.hasPrefix(start) }.map { String($0.dropFirst(start.count)) } ?? ""
}

/// A page: its drawing and what the row with the focus does at the left, and the rows at the right.
struct Page<Rows: View>: View {
    let title: String
    let symbol: String
    var about = ""
    @ViewBuilder var rows: Rows

    var body: some View {
        HStack(alignment: .top, spacing: 0) {
            VStack(spacing: 46) {
                Image(systemName: symbol)
                    .font(.system(size: 220, weight: .medium))
                    .foregroundStyle(.secondary)
                    .frame(width: 540, height: 540)
                    .background(.quaternary, in: .rect(cornerRadius: 130))
                Text(about)
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .multilineTextAlignment(.center)
                    .frame(width: 850)
            }
            .frame(width: 890)
            .padding(.top, 93)
            // Apple's letters are larger there than in the list of an app.
            Form { rows.font(.headline) }
                .frame(width: 780)
                .scrollClipDisabled()
                .padding(.leading, 90)
                .padding(.top, 10)
        }
        .navigationTitle(title)
    }
}

/// The name of a group of rows.
struct Heading: View {
    let text: String
    init(_ text: String) { self.text = text }
    var body: some View {
        Text(text).font(.footnote).fontWeight(.semibold).textCase(.uppercase).padding(.top, 18).padding(.bottom, 8)
    }
}

/// A list of choices. The one that is chosen has a check mark.
struct Choices: View {
    let title: String
    let symbol: String
    let about: String
    let all: [Choice]
    @Binding var chosen: String

    var body: some View {
        Page(title: title, symbol: symbol, about: about) {
            ForEach(all) { one in
                Button {
                    chosen = one.id
                } label: {
                    HStack {
                        Text(one.name)
                        Spacer()
                        if chosen == one.id { Image(systemName: "checkmark").foregroundStyle(.secondary) }
                    }
                }
            }
        }
    }
}

struct SettingsApp: View {
    var body: some View {
        NavigationStack {
            Page(title: "Settings", symbol: "gearshape.fill") {
                NavigationLink("General") { General() }
                NavigationLink("Accessibility") { Accessibility() }
            }
        }
    }
}

struct General: View {
    @Environment(\.colorScheme) private var scheme
    @Environment(\.timeZone) private var zone
    @Environment(\.openURL) private var openURL
    @State private var language = told("locale")
    @State private var clock = told("clock")
    @FocusState private var at: String?

    private var about: String {
        switch at {
        case "appearance": "Choose whether apps are dark or light."
        case "language": "Changes dates and numbers, and the direction of the screen. Apps keep their own words."
        case "zone": "The time that an app sees."
        case "clock": "Without it, every app starts at 9:41 on June 9, 2025, so that pictures of it stay the same."
        default: ""
        }
    }
    private func tell(_ choice: String) {
        if let url = URL(string: "apppath:" + choice) { openURL(url) }
    }
    private func name(_ all: [Choice], _ id: String) -> String {
        all.first { $0.id == id }?.name ?? id
    }

    var body: some View {
        let isLight = scheme == .light
        let place = zones.contains { $0.id == zone.identifier } ? zone.identifier : ""
        Page(title: "General", symbol: "gearshape.fill", about: about) {
            Section {
                NavigationLink("About") { About() }
                NavigationLink {
                    Choices(
                        title: "Appearance", symbol: "circle.lefthalf.filled", about: "",
                        all: [Choice(id: "light", name: "Light"), Choice(id: "", name: "Dark")],
                        chosen: Binding(get: { isLight ? "light" : "" }, set: { tell("scheme=" + $0) })
                    )
                } label: {
                    LabeledContent("Appearance", value: isLight ? "Light" : "Dark")
                }
                .focused($at, equals: "appearance")
            }
            Section {
                NavigationLink {
                    Choices(
                        title: "Apple TV Language", symbol: "globe", about: "",
                        all: languages,
                        chosen: Binding(get: { language }, set: { language = $0; tell("locale=" + $0) })
                    )
                } label: {
                    LabeledContent("Language", value: name(languages, language))
                }
                .focused($at, equals: "language")
            } header: {
                Heading("Language & Region")
            }
            Section {
                NavigationLink {
                    Choices(
                        title: "Time Zone", symbol: "clock.fill", about: "",
                        all: zones,
                        chosen: Binding(get: { place }, set: { tell("zone=" + $0) })
                    )
                } label: {
                    LabeledContent("Time Zone", value: name(zones, place))
                }
                .focused($at, equals: "zone")
                Toggle("Set Automatically", isOn: Binding(
                    get: { clock == "real" },
                    set: { clock = $0 ? "real" : ""; tell("clock=" + clock) }
                ))
                .focused($at, equals: "clock")
            } header: {
                Heading("Time")
            }
        }
    }
}

struct About: View {
    var body: some View {
        Page(title: "About", symbol: "tv.fill", about: "This is not an Apple TV. AppPath draws it in your browser.") {
            LabeledContent("Name", value: "AppPath")
            LabeledContent("Behaves Like", value: "tvOS 27")
            LabeledContent("Resolution", value: "1920 × 1080")
            LabeledContent("Apps", value: "SwiftUI")
        }
    }
}

struct Accessibility: View {
    var body: some View {
        Page(title: "Accessibility", symbol: "accessibility.fill") {
            Section {
                NavigationLink("Display & Text Size") { Display() }
                NavigationLink("Motion") { Motion() }
            } header: {
                Heading("Vision")
            }
        }
    }
}

struct Display: View {
    @Environment(\.legibilityWeight) private var weight
    @Environment(\.colorSchemeContrast) private var contrast
    @Environment(\.accessibilityReduceTransparency) private var solid
    @Environment(\.accessibilityDifferentiateWithoutColor) private var shapes
    @Environment(\.openURL) private var openURL
    @State private var filter = told("filter")
    @FocusState private var at: String?

    private var about: String {
        switch at {
        case "size": "Make text larger in apps that support it."
        case "solid": "Makes what shines through solid, so that text is easier to read."
        case "contrast": "Makes the difference between text and what is behind it stronger."
        case "shapes": "Asks apps to show what colours mean in another way too."
        case "filter": "Changes all colours, for people who see some of them alike."
        default: ""
        }
    }
    private func tell(_ choice: String) {
        if let url = URL(string: "apppath:" + choice) { openURL(url) }
    }

    var body: some View {
        Page(title: "Display & Text Size", symbol: "textformat.size", about: about) {
            Section {
                Toggle("Bold Text", isOn: Binding(get: { weight == .bold }, set: { tell($0 ? "bold=1" : "bold=") }))
                NavigationLink("Text Size") { TextSize() }.focused($at, equals: "size")
            } header: {
                Heading("Text")
            }
            Section {
                Toggle("Reduce Transparency", isOn: Binding(get: { solid }, set: { tell($0 ? "transparency=reduce" : "transparency=") }))
                    .focused($at, equals: "solid")
                Toggle("Increase Contrast", isOn: Binding(get: { contrast == .increased }, set: { tell($0 ? "contrast=more" : "contrast=") }))
                    .focused($at, equals: "contrast")
            } header: {
                Heading("Contrast")
            }
            Section {
                Toggle("Differentiate Without Colour", isOn: Binding(get: { shapes }, set: { tell($0 ? "colour=1" : "colour=") }))
                    .focused($at, equals: "shapes")
                NavigationLink {
                    Choices(
                        title: "Colour Filters", symbol: "paintpalette.fill", about: "",
                        all: filters,
                        chosen: Binding(get: { filter }, set: { filter = $0; tell("filter=" + $0) })
                    )
                } label: {
                    LabeledContent("Colour Filters", value: filter.isEmpty ? "Off" : "On")
                }
                .focused($at, equals: "filter")
            } header: {
                Heading("Display Accommodations")
            }
        }
    }
}

struct Motion: View {
    @Environment(\.accessibilityReduceMotion) private var still
    @Environment(\.openURL) private var openURL

    var body: some View {
        Page(title: "Motion", symbol: "circle.dotted", about: "Asks apps to move less.") {
            Toggle("Reduce Motion", isOn: Binding(
                get: { still },
                set: { if let url = URL(string: $0 ? "apppath:motion=reduce" : "apppath:motion=") { openURL(url) } }
            ))
        }
    }
}

/// Left and Right move the thumb over the nine sizes.
struct TextSize: View {
    @Environment(\.dynamicTypeSize) private var size
    @Environment(\.openURL) private var openURL
    private var index: Int { sizes.firstIndex { $0.size == size } ?? 0 }

    private func move(_ by: Int) {
        let next = min(max(index + by, 0), sizes.count - 1)
        if next != index, let url = URL(string: "apppath:text=" + sizes[next].name) { openURL(url) }
    }

    var body: some View {
        VStack(spacing: 40) {
            Text("Text Size").font(.title2).fontWeight(.bold)
            Text("Apps that support it use the size that you choose here.")
                .font(.body)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
                .frame(maxWidth: 900)
            HStack(spacing: 60) {
                Text("A").font(.system(size: 25, weight: .medium)).foregroundStyle(.secondary)
                VStack(spacing: 24) {
                    ZStack(alignment: .leading) {
                        Capsule().fill(.quaternary).frame(width: 1040, height: 20)
                        Capsule().fill(.white).frame(width: 98, height: 58).offset(x: CGFloat(index) * 117.7)
                    }
                    HStack(spacing: 111.7) {
                        ForEach(0..<9) { _ in Circle().fill(.secondary).frame(width: 6, height: 6) }
                    }
                }
                .focusable()
                .onMoveCommand { direction in
                    if direction == .left { move(-1) }
                    if direction == .right { move(1) }
                }
                .accessibilityLabel("Text Size")
                .accessibilityValue("\(index + 1) of 9")
                Text("A").font(.system(size: 72, weight: .medium)).foregroundStyle(.secondary)
            }
            .padding(.top, 60)
        }
    }
}

#Preview {
    SettingsApp()
}
