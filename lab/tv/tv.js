var nt=(n,e,t,o)=>({year:n,name:e,size:t,scale:3,...o}),M=(n,e,t,o,{top:l=59,corner:i=55,status:s=54}={})=>nt(n,e,t,{corner:i,top:l,bottom:34,status:s,cutout:"island",turned:{top:0,side:l,bottom:20},engine:o}),At=(n,e)=>nt(n,e,[390,844],{corner:47.33,top:47,bottom:34,status:47,cutout:"notch",turned:{top:0,side:47,bottom:21},engine:"iphone-16e"}),me={top:62,corner:62},Nt={duo:{year:"iPhone Duo",name:"iPhone Duo",scale:3,corner:55,engine:"iphone-duo",screens:{cover:{size:[466,678],corners:[8,59,59,8],cutout:"camera",upright:{top:20,bottom:34,right:77,rail:!0},turned:{top:20,bottom:20,right:77,rail:!0}},inner:{size:[951,669],corners:[55,55,55,55],cutout:"hidden",upright:{top:20,bottom:34,right:77,rail:!0},turned:{top:44,bottom:34}}}},"18-pro":M("iPhone 18","iPhone 18 Pro",[402,874],"iphone-17-pro",me),"18-pro-max":M("iPhone 18","iPhone 18 Pro Max",[440,956],"iphone-17-pro-max",me),"17e":At("iPhone 17","iPhone 17e"),17:M("iPhone 17","iPhone 17",[402,874],"iphone-17-pro",me),"17-pro":M("iPhone 17","iPhone 17 Pro",[402,874],"iphone-17-pro",me),"17-pro-max":M("iPhone 17","iPhone 17 Pro Max",[440,956],"iphone-17-pro-max",me),air:M("iPhone 17","iPhone Air",[420,912],"iphone-air",{top:68,corner:62}),"16e":At("iPhone 16","iPhone 16e"),16:M("iPhone 16","iPhone 16",[393,852],"iphone-15"),"16-plus":M("iPhone 16","iPhone 16 Plus",[430,932],"iphone-15-plus"),"16-pro":M("iPhone 16","iPhone 16 Pro",[402,874],"iphone-17-pro",me),"16-pro-max":M("iPhone 16","iPhone 16 Pro Max",[440,956],"iphone-17-pro-max",me),15:M("iPhone 15","iPhone 15",[393,852],"iphone-15"),"15-plus":M("iPhone 15","iPhone 15 Plus",[430,932],"iphone-15-plus"),"15-pro":M("iPhone 15","iPhone 15 Pro",[393,852],"iphone-15"),"15-pro-max":M("iPhone 15","iPhone 15 Pro Max",[430,932],"iphone-15-plus"),14:At("iPhone 14","iPhone 14"),"14-pro":M("iPhone 14","iPhone 14 Pro",[393,852],"iphone-15"),se:nt("iPhone SE","iPhone SE (3rd generation)",[375,667],{scale:2,corner:0,top:20,bottom:0,status:20,cutout:"none",turned:{top:0,side:0,bottom:0},engine:"iphone-se-3"})},Rs=["iPhone Duo","iPhone 18","iPhone 17","iPhone 16","iPhone 15","iPhone 14","iPhone SE"].map(n=>[n,Object.keys(Nt).filter(e=>Nt[e].year===n)]);var we=(n,e,t)=>nt("Android",n,e,{maker:"android",corner:40,top:40,bottom:24,status:40,cutout:"camera",turned:{top:28,side:40,right:0,bottom:24},...t}),yn=(n,e,t)=>we(n,e,{corner:t,turned:{top:40,side:0,bottom:24}}),Wi={android:we("Android phone",[412,915]),"android-small":we("Small Android phone",[360,740],{corner:28}),"android-tall":we("Tall Android phone",[384,960]),"android-short":we("Short Android phone",[360,640],{corner:20}),"android-large":we("Large Android phone",[448,997],{corner:44}),"android-cover":we("Foldable, closed",[369,905],{corner:24}),"android-inner":yn("Foldable, open",[852,883],28),"android-tablet":yn("Android tablet",[800,1280],20)};var Os={...Nt,...Wi};var xn={"en-US":"English (US)","en-GB":"English (UK)","en-CA":"English (Canada)","en-AU":"English (Australia)",ar:"Arabic","zh-Hans-CN":"Chinese (Simplified)","zh-Hant-TW":"Chinese (Traditional)","cs-CZ":"Czech","da-DK":"Danish","nl-NL":"Dutch","fi-FI":"Finnish","fr-FR":"French","fr-CA":"French (Canada)","de-DE":"German","el-GR":"Greek","he-IL":"Hebrew","hi-IN":"Hindi","hu-HU":"Hungarian","id-ID":"Indonesian","it-IT":"Italian","ja-JP":"Japanese","ko-KR":"Korean","nb-NO":"Norwegian","pl-PL":"Polish","pt-BR":"Portuguese (Brazil)","pt-PT":"Portuguese (Portugal)","ro-RO":"Romanian","ru-RU":"Russian","es-ES":"Spanish","es-MX":"Spanish (Mexico)","sv-SE":"Swedish","th-TH":"Thai","tr-TR":"Turkish","uk-UA":"Ukrainian","vi-VN":"Vietnamese",rtl:"Right to left, in English"},kn=n=>/^(?:ar|he|rtl)\b/.test(n),Tn=n=>n==="rtl"?"en-US":n;var it={grey:["Greyscale",[.2126,.7152,.0722,.2126,.7152,.0722,.2126,.7152,.0722]],protan:["No red cones (protanopia)",[.152286,1.052583,-.204868,.114503,.786281,.099216,-.003882,-.048116,1.051998]],deutan:["No green cones (deuteranopia)",[.367322,.860646,-.227968,.280085,.672501,.047413,-.01182,.04294,.968881]],tritan:["No blue cones (tritanopia)",[1.255528,-.076749,-.178779,-.078411,.930809,.147602,.004733,.691367,.3039]]};var An={"America/Vancouver":"Vancouver, Prince George","America/Edmonton":"Calgary, Edmonton","America/Toronto":"Toronto","America/St_Johns":"St John\u2019s","America/New_York":"New York","America/Sao_Paulo":"S\xE3o Paulo",UTC:"UTC","Europe/London":"London","Europe/Paris":"Paris","Asia/Dubai":"Dubai","Asia/Kolkata":"Mumbai, Delhi","Asia/Kathmandu":"Kathmandu","Asia/Tokyo":"Tokyo","Australia/Sydney":"Sydney","Pacific/Auckland":"Auckland"};var Es=Math.PI/180;var Pi={up:["ArrowUp"],down:["ArrowDown"],left:["ArrowLeft"],right:["ArrowRight"],select:["Enter","NumpadEnter"],menu:["Escape","Backspace"],playPause:["Space","KeyP"],home:["KeyH","Home"]},Nn=Object.fromEntries(Object.entries(Pi).flatMap(([n,e])=>e.map(t=>[t,n]))),Hi={0:"select",1:"menu",3:"playPause",9:"home",12:"up",13:"down",14:"left",15:"right"},Ui=new Set(["up","down","left","right"]),Fi=500;function Cn(n,e=()=>!1){let t=new Map;function o(c){if(!t.has(c)){if(c==="select"){t.set(c,setTimeout(()=>(t.set(c,"long"),n("longSelect")),Fi));return}n(c),t.set(c,Ui.has(c)&&setTimeout(function d(){n(c),t.set(c,setTimeout(d,110))},400))}}function l(c){let d=t.get(c);d!==void 0&&(t.delete(c),clearTimeout(d),c==="select"&&d!=="long"&&n("select"))}function i(c){let d={capture:!0},u=p=>(p.preventDefault(),p.stopImmediatePropagation());c.addEventListener("keydown",p=>{let h=Nn[p.code];if(!(p.metaKey||p.ctrlKey||p.altKey)&&!(p.target?.matches?.("input, textarea, select")||p.target?.closest?.("[popover]"))&&!(h==="menu"&&p.code==="Escape"&&c.document.querySelector(":popover-open"))){if((p.key.length===1||p.key==="Backspace")&&e(p.key))return u(p);h&&(u(p),p.repeat||o(h))}},d),c.addEventListener("keyup",p=>{let h=Nn[p.code];t.has(h)&&(u(p),l(h))},d),c.addEventListener("blur",()=>{for(let p of t.values())clearTimeout(p);t.clear()})}let s=new Set;function r(){if(a){for(let[c,d]of Object.entries(Hi)){let u=navigator.getGamepads().some(p=>p?.buttons[c]?.pressed);u!==s.has(d)&&(u?(s.add(d),o(d)):(s.delete(d),l(d)))}requestAnimationFrame(r)}}let a=!1;return addEventListener("gamepadconnected",()=>a||(a=!0,r())),addEventListener("gamepaddisconnected",()=>a=navigator.getGamepads().some(Boolean)),{down:o,up:l,listen:i}}var In=`// AppPath's own Home Screen for a TV. The page says which apps there are, and opens the one that
// is chosen: \`apppath:open=trails\`. Places and sizes are measured from the Home Screen of tvOS 27.
// The pictures are AppPath's own.
import SwiftUI

struct TVApp: Identifiable {
    let id: String
    let name: String
    let symbol: String
    let top: Color
    let bottom: Color
}

func color(_ hex: Substring) -> Color {
    let all = Int(hex, radix: 16) ?? 0
    return Color(red: Double(all / 65536) / 255, green: Double(all / 256 % 256) / 255, blue: Double(all % 256) / 255)
}

/// What the page said when the Home Screen opened: \`app=trails|Trails|figure.hiking|34c759|147a35\`.
func told(_ name: String) -> [String] {
    let start = name + "="
    return ProcessInfo.processInfo.arguments.filter { $0.hasPrefix(start) }.map { String($0.dropFirst(start.count)) }
}

let apps: [TVApp] = told("app").map { line in
    let part = line.split(separator: "|")
    return TVApp(id: String(part[0]), name: String(part[1]), symbol: String(part[2]), top: color(part[3]), bottom: color(part[4]))
}

/// The picture of an app. It grows when the remote is on it.
struct Icon: View {
    let app: TVApp
    var body: some View {
        Image(systemName: app.symbol)
            .font(.system(size: 84, weight: .medium))
            .foregroundStyle(.white)
            .frame(width: 250, height: 150)
            .background(LinearGradient(colors: [app.top, app.bottom], startPoint: .top, endPoint: .bottom))
            .clipShape(.rect(cornerRadius: 30))
    }
}

struct IconStyle: ButtonStyle {
    let name: String
    @Environment(\\.isFocused) private var isFocused
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 1.1 : isFocused ? 1.224 : 1)
            .shadow(color: .black.opacity(isFocused ? 0.4 : 0.15), radius: isFocused ? 24 : 5, y: isFocused ? 24 : 4)
            .overlay(alignment: .top) {
                if isFocused && !name.isEmpty {
                    Text(name)
                        .font(.system(size: 30, weight: .medium))
                        .foregroundStyle(.white)
                        .shadow(color: .black.opacity(0.5), radius: 5, y: 2)
                        .lineLimit(1)
                        .fixedSize()
                        .offset(y: 183)
                }
            }
    }
}

/// What the dock stands on.
struct Glass: View {
    @Environment(\\.colorScheme) private var scheme
    let radius: CGFloat
    /// Under a top shelf it is dark in both looks.
    let dark: Bool
    var body: some View {
        let isLight = scheme == .light && !dark
        RoundedRectangle(cornerRadius: radius)
            .fill(.white.opacity(isLight ? 0.85 : 0.085))
            .overlay {
                RoundedRectangle(cornerRadius: radius)
                    .strokeBorder(
                        LinearGradient(
                            colors: [.white.opacity(0.2), .white.opacity(0.06)], startPoint: .top, endPoint: .bottom),
                        lineWidth: 2)
            }
    }
}

/// The picture above the dock, of the app in it that has the focus.
struct Shelf: View {
    let app: TVApp
    var body: some View {
        ZStack(alignment: .top) {
            LinearGradient(colors: [Color(white: 0.115), Color(white: 0.06)], startPoint: .top, endPoint: .bottom)
            LinearGradient(colors: [app.bottom.opacity(0.4), app.bottom.opacity(0.06)], startPoint: .top, endPoint: .bottom)
            Image(systemName: app.symbol)
                .font(.system(size: 340, weight: .medium))
                .foregroundStyle(LinearGradient(colors: [.white, app.top], startPoint: .top, endPoint: .bottom))
                .frame(width: 900, height: 500)
                .padding(.top, 140)
        }
        .frame(width: 1920, height: 1080)
    }
}

/// The time and the person, at the top right.
struct Clock: View {
    var body: some View {
        HStack(spacing: 12) {
            Text(Date.now, format: .dateTime.hour().minute())
                .font(.system(size: 25, weight: .medium))
                .foregroundStyle(.white.opacity(0.62))
            Image(systemName: "person.crop.circle.fill")
                .font(.system(size: 46))
                .foregroundStyle(.white, Color(red: 0.6, green: 0.62, blue: 0.68))
                .frame(width: 50, height: 50)
        }
        .padding(.leading, 24)
        .padding(.trailing, 6)
        .frame(height: 60)
        .background { Glass(radius: 30, dark: true) }
    }
}

struct Home: View {
    @Environment(\\.openURL) private var openURL
    @FocusState private var at: String?
    private let dock = Array(apps.prefix(6))
    private let rows = stride(from: 6, to: apps.count, by: 6).map { Array(apps[$0..<min($0 + 6, apps.count)]) }

    /// The app in the dock that shows its picture.
    private var shown: TVApp? { dock.first { $0.id == at } }

    private func button(_ app: TVApp, named: Bool) -> some View {
        Button {
            if let url = URL(string: "apppath:open=" + app.id) { openURL(url) }
        } label: {
            Icon(app: app)
        }
        .buttonStyle(IconStyle(name: named ? app.name : ""))
        .focused($at, equals: app.id)
        .accessibilityLabel(app.name)
    }

    var body: some View {
        ZStack(alignment: .topLeading) {
            Color.clear
            if let shown { Shelf(app: shown) }
            VStack(alignment: .leading, spacing: 110) {
                HStack(spacing: 48) { ForEach(dock) { button($0, named: false) } }
                    .padding(.horizontal, 40)
                    .padding(.vertical, 40)
                    .frame(width: 1820, alignment: .leading)
                    .background { Glass(radius: 68, dark: shown != nil) }
                    .padding(.bottom, shown == nil ? -40 : -70)
                    .focusSection()
                ForEach(rows, id: \\.first!.id) { row in
                    HStack(spacing: 48) { ForEach(row) { button($0, named: true) } }
                        .padding(.leading, 40)
                        .frame(width: 1820, alignment: .leading)
                        .focusSection()
                }
            }
            .padding(.leading, 50)
            .padding(.top, shown == nil ? 60 : 784)
            if shown != nil {
                Clock().padding(.trailing, 50).padding(.top, 50).frame(width: 1920, alignment: .trailing)
            }
        }
        .frame(width: 1920, height: 1080, alignment: .topLeading)
        .ignoresSafeArea()
        .defaultFocus($at, told("from").first ?? dock.first?.id)
        .onExitCommand { at = dock.first?.id }
    }
}

#Preview {
    Home()
}
`;var Ln=`// AppPath's own Settings for a TV. Its rows change the TV that it runs on: each sends its choice
// to the page as a link, \`apppath:bold=1\`, and reads back what the TV says. Laid out after the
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
    @Environment(\\.colorScheme) private var scheme
    @Environment(\\.timeZone) private var zone
    @Environment(\\.openURL) private var openURL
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
            LabeledContent("Resolution", value: "1920 \xD7 1080")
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
    @Environment(\\.legibilityWeight) private var weight
    @Environment(\\.colorSchemeContrast) private var contrast
    @Environment(\\.accessibilityReduceTransparency) private var solid
    @Environment(\\.accessibilityDifferentiateWithoutColor) private var shapes
    @Environment(\\.openURL) private var openURL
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
    @Environment(\\.accessibilityReduceMotion) private var still
    @Environment(\\.openURL) private var openURL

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
    @Environment(\\.dynamicTypeSize) private var size
    @Environment(\\.openURL) private var openURL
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
                .accessibilityValue("\\(index + 1) of 9")
                Text("A").font(.system(size: 72, weight: .medium)).foregroundStyle(.secondary)
            }
            .padding(.top, 60)
        }
    }
}

#Preview {
    SettingsApp()
}
`;var vn={"JarlLyng/WODrounds@df00eeb9c90192b302df2594c3cef9bff4cd11f3":["Shared/WODTimerEngine.swift","WODrounds/Assets.xcassets/AccentColor.colorset/Contents.json","WODrounds/ContentView.swift","WODrounds/DesignTokens.swift","WODrounds/HealthKitWorkout.swift","WODrounds/SharedTimerViews.swift","WODrounds/Telemetry.swift","WODrounds/WODTimerSync.swift","WODrounds/WODroundsApp.swift","WODrounds/WorkoutSoundManager.swift","WODrounds/en.lproj/InfoPlist.strings","WODrounds/en.lproj/Localizable.strings","WODrounds/iOSContentView.swift","WODrounds/macOSContentView.swift","WODrounds/tvOSContentView.swift","WODroundsWatch/Assets.xcassets/AccentColor.colorset/Contents.json","WODroundsWatch/WODTimerSync.swift","WODroundsWatch/WODroundsWatchApp.swift","WODroundsWatch/WatchContentView.swift","WODroundsWatch/WatchDesign.swift","WODroundsWatch/WatchSessionManager.swift","WODroundsWatch/WatchWorkoutSession.swift","WODroundsWatch/en.lproj/Localizable.strings"],"JarlLyng/iamjarl-design@127e1841a7a724f689d53cc7776bf421bab90e49":["Sources/IAMJARLDesignTokens/Adaptive.swift","Sources/IAMJARLDesignTokens/DesignTokens.swift","Sources/IAMJARLDesignTokens/DynamicType.swift"],"CreatureSurvive/TVFocusKit@4d1c8981a215b40cc583ae8707bfe200752c5634":["Example/TVFocusDemo/Showcase.swift","Example/TVFocusDemo/TVFocusDemoApp.swift","Sources/TVFocusKit/FocusDebug.swift","Sources/TVFocusKit/FocusMemory.swift","Sources/TVFocusKit/FocusRequest.swift","Sources/TVFocusKit/FocusShelf.swift","Sources/TVFocusKit/ShelfStack.swift"],"jordansinger/SwiftUI-Kit@1211aa6b1aee07a3860e4f45d5cd5efcfec64509":["Shared/Assets.xcassets/AccentColor.colorset/Contents.json","Shared/Assets.xcassets/StrokeColor.colorset/Contents.json","Shared/Assets.xcassets/Waterfall.imageset/Contents.json","Shared/Assets.xcassets/Waterfall.imageset/Image.jpg","Shared/ContentView.swift","Shared/GroupView.swift","Shared/Groupings/ButtonModifiers.swift","Shared/Groupings/ButtonsGroup.swift","Shared/Groupings/ColorsGroup.swift","Shared/Groupings/ControlsGroup.swift","Shared/Groupings/FontsGroup.swift","Shared/Groupings/GesturesGroup.swift","Shared/Groupings/HapticsGroup.swift","Shared/Groupings/ImagesGroup.swift","Shared/Groupings/IndicatorsGroup.swift","Shared/Groupings/MapGroup.swift","Shared/Groupings/ShapesGroup.swift","Shared/Groupings/TextGroup.swift","Shared/SectionView.swift","Shared/SwiftUI_KitApp.swift"],"widmonstertony/LocalMediaTV@a18b7e1bd7cc02204f506b13d83d98c8c4455895":["App/Catalog.swift","App/CatalogClient.swift","App/DetailView.swift","App/LibraryViews.swift","App/LocalMediaTVApp.swift","App/PlayerView.swift","App/Resources/SampleCatalog.json","App/Stores.swift"],"ZsomborRajki/OpenHikes@1f7881485f537b9f98e8b5b4f56925aa05c40913":["OpenHikesShared/Sources/OpenHikesShared/General/Color+Hex.swift","OpenHikesShared/Sources/OpenHikesShared/General/Comparable+Clamped.swift","OpenHikesShared/Sources/OpenHikesShared/General/HapticMoment.swift","OpenHikesShared/Sources/OpenHikesShared/General/HapticWalkState.swift","OpenHikesShared/Sources/OpenHikesShared/General/RoleButton.swift","OpenHikesShared/Sources/OpenHikesShared/General/SharedPayload.swift","OpenHikesShared/Sources/OpenHikesShared/General/SharedStore.swift","OpenHikesShared/Sources/OpenHikesShared/General/SharedStoreDiagnostics.swift","OpenHikesShared/Sources/OpenHikesShared/General/StableHasher.swift","OpenHikesShared/Sources/OpenHikesShared/Intents/ForegroundContinuation.swift","OpenHikesShared/Sources/OpenHikesShared/Intents/HikeActivityControlIntents.swift","OpenHikesShared/Sources/OpenHikesShared/Intents/HikeEntity.swift","OpenHikesShared/Sources/OpenHikesShared/Intents/ToggleHikeRecordingIntent.swift","OpenHikesShared/Sources/OpenHikesShared/LiveActivity/HikeActivityAttributes+ActivityKit.swift","OpenHikesShared/Sources/OpenHikesShared/LiveActivity/HikeActivityAttributes.swift","OpenHikesShared/Sources/OpenHikesShared/LiveActivity/HikeActivityContent.swift","OpenHikesShared/Sources/OpenHikesShared/Recording/AltitudePolicy.swift","OpenHikesShared/Sources/OpenHikesShared/Recording/AutoPauseEvidence.swift","OpenHikesShared/Sources/OpenHikesShared/Recording/AutoPauseWatch.swift","OpenHikesShared/Sources/OpenHikesShared/Recording/RecordingFixWindow.swift","OpenHikesShared/Sources/OpenHikesShared/Recording/SharedRecordingFix.swift","OpenHikesShared/Sources/OpenHikesShared/Recording/SharedRecordingSnapshot.swift","OpenHikesShared/Sources/OpenHikesShared/Recording/TimestampIndex.swift","OpenHikesShared/Sources/OpenHikesShared/Trails/CircularSpan.swift","OpenHikesShared/Sources/OpenHikesShared/Trails/DecimatedIndices+Keeping.swift","OpenHikesShared/Sources/OpenHikesShared/Trails/Geodesy.swift","OpenHikesShared/Sources/OpenHikesShared/Trails/JunctionAnnouncer.swift","OpenHikesShared/Sources/OpenHikesShared/Trails/Mercator.swift","OpenHikesShared/Sources/OpenHikesShared/Trails/RouteProgress.swift","OpenHikesShared/Sources/OpenHikesShared/Trails/RouteTravelDirection.swift","OpenHikesShared/Sources/OpenHikesShared/Trails/SharedTrailSnapshot+Pauses.swift","OpenHikesShared/Sources/OpenHikesShared/Trails/SharedTrailSnapshot+PositionAge.swift","OpenHikesShared/Sources/OpenHikesShared/Trails/SharedTrailSnapshot.swift","OpenHikesShared/Sources/OpenHikesShared/Trails/TrailBasemap.swift","OpenHikesShared/Sources/OpenHikesShared/Trails/TrailGlyphView.swift","OpenHikesShared/Sources/OpenHikesShared/Trails/TrailJunction.swift","OpenHikesShared/Sources/OpenHikesShared/Trails/TrailLineRoom.swift","OpenHikesShared/Sources/OpenHikesShared/Trails/TrailMapView.swift","OpenHikesShared/Sources/OpenHikesShared/Trails/TrailRuns+KeptPoints.swift","OpenHikesShared/Sources/OpenHikesShared/Trails/TrailRuns.swift","OpenHikesShared/Sources/OpenHikesShared/Trails/TrailWayBehind.swift","OpenHikesShared/Sources/OpenHikesShared/Watch/ElevationAccumulator.swift","OpenHikesShared/Sources/OpenHikesShared/Watch/WatchAutoPause.swift","OpenHikesShared/Sources/OpenHikesShared/Watch/WatchCommandAnswer.swift","OpenHikesShared/Sources/OpenHikesShared/Watch/WatchCommandWait.swift","OpenHikesShared/Sources/OpenHikesShared/Watch/WatchFollowClaim.swift","OpenHikesShared/Sources/OpenHikesShared/Watch/WatchGlance.swift","OpenHikesShared/Sources/OpenHikesShared/Watch/WatchInterruption.swift","OpenHikesShared/Sources/OpenHikesShared/Watch/WatchLink.swift","OpenHikesShared/Sources/OpenHikesShared/Watch/WatchLinkActivation.swift","OpenHikesShared/Sources/OpenHikesShared/Watch/WatchPhoneRecording.swift","OpenHikesShared/Sources/OpenHikesShared/Watch/WatchRecordPanels.swift","OpenHikesShared/Sources/OpenHikesShared/Watch/WatchRecordedWalk.swift","OpenHikesShared/Sources/OpenHikesShared/Watch/WatchRecordingFigures.swift","OpenHikesShared/Sources/OpenHikesShared/Watch/WatchRecordingJournal.swift","OpenHikesShared/Sources/OpenHikesShared/Watch/WatchRecordingJournalFile.swift","OpenHikesShared/Sources/OpenHikesShared/Watch/WatchRecordingPhase.swift","OpenHikesShared/Sources/OpenHikesShared/Watch/WatchRouteTracker.swift","OpenHikesShared/Sources/OpenHikesShared/Watch/WatchSentHikes.swift","OpenHikesShared/Sources/OpenHikesShared/Watch/WatchSentTrailRequest.swift","OpenHikesShared/Sources/OpenHikesShared/Watch/WatchSentTrailShelf.swift","OpenHikesShared/Sources/OpenHikesShared/Watch/WatchSessionActivation.swift","OpenHikesShared/Sources/OpenHikesShared/Watch/WatchTrailPackage+Runs.swift","OpenHikesShared/Sources/OpenHikesShared/Watch/WatchTrailPackage.swift","OpenHikesShared/Sources/OpenHikesShared/Watch/WatchTrailSelection.swift","OpenHikesShared/Sources/OpenHikesShared/Watch/WatchWalkAccumulator.swift","OpenHikesShared/Sources/OpenHikesShared/Watch/WatchWalkDelivery.swift","OpenHikesShared/Sources/OpenHikesShared/Watch/WatchWalkQueue.swift","OpenHikesShared/Sources/OpenHikesShared/Watch/WatchWorkoutCollection.swift","OpenHikesShared/Sources/OpenHikesShared/Watch/WatchWorkoutOwnership.swift","OpenHikesShared/Sources/OpenHikesShared/Widget/HikeRecordingControlKind.swift","OpenHikesShared/Sources/OpenHikesShared/Widget/SharedHikeCatalog.swift","OpenHikesShared/Sources/OpenHikesShared/Widget/SharedWeatherReading.swift","OpenHikesShared/Sources/OpenHikesShared/Widget/TrailStatsFigures.swift","OpenHikesShared/Sources/OpenHikesShared/Widget/TrailWidgetConfiguration.swift","OpenHikesShared/Sources/OpenHikesShared/Widget/TrailWidgetDeepLink.swift","OpenHikesShared/Sources/OpenHikesShared/Widget/TrailWidgetMetric.swift","OpenHikesWatch/App/OpenHikesWatchApp.swift","OpenHikesWatch/App/SeededWatchFixture.swift","OpenHikesWatch/App/SeededWatchRoute.swift","OpenHikesWatch/App/WatchLaunchEnvironment.swift","OpenHikesWatch/App/WatchMainActorDelivery.swift","OpenHikesWatch/App/WatchModel.swift","OpenHikesWatch/Assets.xcassets/AccentColor.colorset/Contents.json","OpenHikesWatch/Connectivity/PhoneLink.swift","OpenHikesWatch/Connectivity/WatchStore.swift","OpenHikesWatch/InfoPlist.xcstrings","OpenHikesWatch/Junctions/JunctionCueBanner.swift","OpenHikesWatch/Junctions/JunctionManeuver+Words.swift","OpenHikesWatch/Junctions/WatchJunctionCue.swift","OpenHikesWatch/Localizable.xcstrings","OpenHikesWatch/Recording/WatchGlancePublisher.swift","OpenHikesWatch/Recording/WatchInterruption+Words.swift","OpenHikesWatch/Recording/WatchRecorder+AutoPause.swift","OpenHikesWatch/Recording/WatchRecorder+Delegates.swift","OpenHikesWatch/Recording/WatchRecorder+Interruption.swift","OpenHikesWatch/Recording/WatchRecorder.swift","OpenHikesWatch/Recording/WatchRecordingHaptics.swift","OpenHikesWatch/Recording/WatchRecordingStats.swift","OpenHikesWatch/Views/InterruptedWalkPanel.swift","OpenHikesWatch/Views/TrailDetailView.swift","OpenHikesWatch/Views/TrailListView.swift","OpenHikesWatch/Views/TrailMapScreen.swift","OpenHikesWatch/Views/WatchFigure.swift","OpenHikesWatch/Views/WatchFollowState.swift","OpenHikesWatch/Views/WatchRecordingFigures+Caption.swift","OpenHikesWatch/Views/WatchRecordingView.swift","OpenHikesWatch/Views/WatchRootView.swift"],"NAOYA-MAEDA-DEV/WatchKit-UI-Sample@7958311737648588c291122edc2d730309754758":["WatchKit-UI-Sample Watch App/ContentView.swift","WatchKit-UI-Sample Watch App/Resource/Assets.xcassets/AccentColor.colorset/Contents.json","WatchKit-UI-Sample Watch App/Resource/Assets.xcassets/Fruit.imageset/Contents.json","WatchKit-UI-Sample Watch App/Resource/Assets.xcassets/Fruit.imageset/Fruit@1x.png","WatchKit-UI-Sample Watch App/Resource/Assets.xcassets/Fruit.imageset/Fruit@2x.png","WatchKit-UI-Sample Watch App/Resource/Assets.xcassets/Fruit.imageset/Fruit@3x.png","WatchKit-UI-Sample Watch App/View/AlertScreen.swift","WatchKit-UI-Sample Watch App/View/ButtonScreen.swift","WatchKit-UI-Sample Watch App/View/ChartScreen.swift","WatchKit-UI-Sample Watch App/View/CustomFontScreen.swift","WatchKit-UI-Sample Watch App/View/DigitalCrownScreen.swift","WatchKit-UI-Sample Watch App/View/GaugeScreen.swift","WatchKit-UI-Sample Watch App/View/HapticFeedbackScreen.swift","WatchKit-UI-Sample Watch App/View/ImageScreen.swift","WatchKit-UI-Sample Watch App/View/LabelScreen.swift","WatchKit-UI-Sample Watch App/View/LabeledContentScreen.swift","WatchKit-UI-Sample Watch App/View/MapScreen.swift","WatchKit-UI-Sample Watch App/View/ModalSheetScreen.swift","WatchKit-UI-Sample Watch App/View/MotionSensorScreen.swift","WatchKit-UI-Sample Watch App/View/NavigationLinkScreen.swift","WatchKit-UI-Sample Watch App/View/NowPlayingViewScreen.swift","WatchKit-UI-Sample Watch App/View/PickerScreen.swift","WatchKit-UI-Sample Watch App/View/PlaySoundScreen.swift","WatchKit-UI-Sample Watch App/View/PlayVideoScreen.swift","WatchKit-UI-Sample Watch App/View/ProgressScreen.swift","WatchKit-UI-Sample Watch App/View/SceneScreen.swift","WatchKit-UI-Sample Watch App/View/SecureFieldScreen.swift","WatchKit-UI-Sample Watch App/View/SliderScreen.swift","WatchKit-UI-Sample Watch App/View/StepperScreen.swift","WatchKit-UI-Sample Watch App/View/TabScreen.swift","WatchKit-UI-Sample Watch App/View/TapLocationScreen.swift","WatchKit-UI-Sample Watch App/View/TextFieldScreen.swift","WatchKit-UI-Sample Watch App/View/TextScreen.swift","WatchKit-UI-Sample Watch App/View/ToggleScreen.swift","WatchKit-UI-Sample Watch App/WatchKit_UI_SampleApp.swift"],"halilozel1903/ComplicationKit@c25ee4b8caca13ffe5f5d7e1934dc7c5353818e8":["Example/ComplicationDemo/ComplicationDemoApp.swift","Example/ComplicationDemo/ContentView.swift","Example/ComplicationDemo/GalleryPages.swift","Example/ComplicationDemo/Screenshots.swift","Example/Shared/Hydrate.swift","Sources/ComplicationKit/Logic/CompactFormat.swift","Sources/ComplicationKit/Logic/ComplicationFamily.swift","Sources/ComplicationKit/Logic/ComplicationInk.swift","Sources/ComplicationKit/Logic/ComplicationRange.swift","Sources/ComplicationKit/Logic/ComplicationTimeline.swift","Sources/ComplicationKit/Logic/CornerLabelLayout.swift","Sources/ComplicationKit/Preview/ComplicationPreviews.swift","Sources/ComplicationKit/Style/ComplicationStyle.swift","Sources/ComplicationKit/Views/CircularComplications.swift","Sources/ComplicationKit/Views/ComplicationFamilyView.swift","Sources/ComplicationKit/Views/CornerComplications.swift","Sources/ComplicationKit/Views/InlineComplication.swift","Sources/ComplicationKit/Views/RectangularComplications.swift","Sources/ComplicationKit/WidgetKit/WidgetKitSupport.swift"]};var Fe={wodrounds:{name:"WODrounds",icon:["timer","ff9f0a","c93400"],about:"A workout timer",repo:"JarlLyng/WODrounds",commit:"df00eeb9c90192b302df2594c3cef9bff4cd11f3",licence:"MIT",tv:{folders:["Shared","WODrounds"],show:"ContentView()"},watch:{folders:["Shared","WODroundsWatch"],show:"WatchContentView()"},packages:[{repo:"JarlLyng/iamjarl-design",commit:"127e1841a7a724f689d53cc7776bf421bab90e49",folders:["Sources"]}],lacks:"sound, Health and the iPhone"},tvfocus:{name:"TVFocusKit",icon:["film.stack","5e9bff","1d3fb5"],about:"Shelves of a media app",repo:"CreatureSurvive/TVFocusKit",commit:"4d1c8981a215b40cc583ae8707bfe200752c5634",licence:"MIT",tv:{folders:["Example/TVFocusDemo","Sources/TVFocusKit"],show:"ShowcaseView()"},lacks:"its own focus code. AppPath moves the focus"},swiftuikit:{name:"SwiftUI-Kit",title:"SwiftUI Kit",icon:["square.grid.2x2.fill","5ac8fa","0a4fa8"],about:"Most controls of SwiftUI in lists",repo:"jordansinger/SwiftUI-Kit",commit:"1211aa6b1aee07a3860e4f45d5cd5efcfec64509",licence:"MIT",tv:{folders:["Shared"],show:"ContentView()"},lacks:"maps"},localmedia:{name:"LocalMediaTV",icon:["play.tv.fill","ff6482","8f1239"],about:"Films from a computer at home, in Chinese",repo:"widmonstertony/LocalMediaTV",commit:"a18b7e1bd7cc02204f506b13d83d98c8c4455895",licence:"MIT",tv:{folders:["App"],show:"AppPathLocal()",code:`struct AppPathLocal: View {
    @StateObject private var catalog = CatalogStore()
    @StateObject private var library = LibraryStore()
    @AppStorage("catalogAddress") private var address = ""
    var body: some View {
        RootView().environmentObject(catalog).environmentObject(library)
            .task(id: address) { await catalog.load(address: address) }
    }
}
`},lacks:"your computer with films. It shows its own examples"},hikes:{name:"OpenHikes",about:"Hikes and a recording, with its own sample data",repo:"ZsomborRajki/OpenHikes",commit:"1f7881485f537b9f98e8b5b4f56925aa05c40913",licence:"MIT",watch:{folders:["OpenHikesWatch","OpenHikesShared/Sources"],show:"AppPathHikes()",code:`struct AppPathHikes: View {
    @State private var model = WatchModel()
    var body: some View {
        WatchRootView(screen: WatchLaunchEnvironment.configuration.screen)
            .environment(model)
            .onAppear { model.applySeededFixture() }
    }
}
`,arguments:["--ui-testing","--ui-test-recording=running"]},lacks:"maps, GPS and the iPhone"},watchkit:{name:"WatchKit UI Sample",about:"Most controls of a watch",repo:"NAOYA-MAEDA-DEV/WatchKit-UI-Sample",commit:"7958311737648588c291122edc2d730309754758",licence:"MIT",watch:{folders:["WatchKit-UI-Sample Watch App"],show:"ContentView()"},lacks:"maps, 3D, media, motion and haptics"},complications:{name:"ComplicationKit",about:"Complications on a watch face",repo:"halilozel1903/ComplicationKit",commit:"c25ee4b8caca13ffe5f5d7e1934dc7c5353818e8",licence:"MIT",watch:{folders:["Example/ComplicationDemo","Example/Shared","Sources/ComplicationKit"],show:"ContentView(scene: nil)"},lacks:"the real watch faces"}},Dn="AppPathSample.swift",Mi="apppath-tv-samples";async function ji(n,e,t){let o=`https://raw.githubusercontent.com/${n}/${e}/${t.split("/").map(encodeURIComponent).join("/")}`,l=await globalThis.caches?.open(Mi).catch(()=>{}),i=await l?.match(o);if(i)return i;let s=await fetch(o,{credentials:"omit",referrerPolicy:"no-referrer"});if(!s.ok)throw Error(`GitHub answered ${s.status} for ${t}`);return await l?.put(o,s.clone()).catch(()=>{}),s}async function Wn(n,e,t=()=>{}){let o=Fe[n],{show:l,code:i="",folders:s,arguments:r=[]}=o[e],a=[{...o,folders:s},...o.packages??[]].flatMap(({repo:h,commit:m,folders:w})=>(vn[`${h}@${m}`]??[]).filter(g=>w.some(k=>g.startsWith(k+"/"))).map(g=>({repo:h,commit:m,path:g}))),c={[Dn]:`import SwiftUI
${i}#Preview {
    ${l}
}
`},d=0,u=0,p=async()=>{for(let h;h=a[d++];t(++u,a.length)){let m=await ji(h.repo,h.commit,h.path),w=/\.(?:swift|json|strings|xcstrings)$/.test(h.path);c[h.path]=w?await m.text():new Uint8Array(await m.arrayBuffer())}};return await Promise.all(Array.from({length:12},p)).catch(h=>{throw Error(`${o.name} could not be read from GitHub. ${h.message}`)}),{files:c,open:Dn,arguments:r}}var Ki={name:"Trails",icon:["figure.hiking","3ddc84","147a35"]},Ee={home:{name:"Home Screen, by AppPath",tv:{}},settings:{name:"Settings, by AppPath",title:"Settings",tv:{},icon:["gearshape.fill","9a9aa0","6e6e75"]}},Ct=Object.entries({settings:Ee.settings,trails:Ki,...Fe}).filter(([n,e])=>e.icon&&(n==="trails"||e.tv));function Pn(n,{settings:e,locale:t="",from:o}){let l=n==="home"?[...Ct.map(([s,{name:r,title:a=r,icon:c}])=>"app="+[s,a,...c].join("|")),...o?["from="+o]:[]]:Object.entries({...e,locale:t}).map(s=>s.join("=")),i=n==="home"?"Home.swift":"Settings.swift";return{files:{[i]:n==="home"?In:Ln},open:i,arguments:l}}var le=(n,e,t,o,l,i=!1)=>({name:n,size:e,corner:t,around:150,scale:2,text:o,case:l,ultra:i}),st={"apple-tv":{name:"Apple TV",size:[1920,1080],corner:0,around:40,scale:1},"watch-46":le("Watch, 46 mm",[208,248],52,"xLarge",[40,46,9.7]),"watch-42":le("Watch, 42 mm",[187,223],47,"large",[37,42,9.7]),"watch-49":le("Watch Ultra 3, 49 mm",[211,257],54,"xLarge",[44,49,12],!0),"watch-ultra-2":le("Watch Ultra 2, 49 mm",[205,251],52,"xLarge",[44,49,14.4],!0),"watch-45":le("Watch Series 9, 45 mm",[198,242],46,"xLarge",[38,45,10.7]),"watch-41":le("Watch Series 9, 41 mm",[176,215],41,"large",[35,41,10.7]),"watch-44":le("Watch SE, 44 mm",[184,224],32,"xLarge",[38,44,10.7]),"watch-40":le("Watch SE, 40 mm",[162,197],28,"large",[34,40,10.7])};function Hn(n,e,t=n.documentElement){let o="ap-colour-filter";if(n.getElementById(o)?.closest("svg").remove(),t.style.filter=e==="none"?"":`url(#${o})`,e==="none")return;let l=it[e][1],i=[0,3,6].map(r=>l.slice(r,r+3).join(" ")+" 0 0").join(" ")+" 0 0 0 1 0",s=n.createElement("div");s.innerHTML=`<svg width="0" height="0" aria-hidden="true" style="position:fixed"><filter id="${o}" x="0" y="0" width="1" height="1"><feColorMatrix values="${i}"/></filter></svg>`,n.documentElement.append(s.firstChild)}var It="packs",zi=()=>new Promise((n,e)=>{let t=indexedDB.open("apppath-packs",1);t.onupgradeneeded=()=>t.result.createObjectStore(It),t.onsuccess=()=>n(t.result),t.onerror=()=>e(t.error)});async function Un(n,e){let t=await zi();try{return await new Promise((o,l)=>{let i=t.transaction(It,n),s=e(i.objectStore(It));i.oncomplete=()=>o(s.result),i.onerror=i.onabort=()=>l(i.error)})}finally{t.close()}}var Lt=()=>Un("readonly",n=>n.get("own")).catch(()=>{}),Fn=n=>Un("readwrite",e=>n?e.put(n,"own"):e.delete("own"));var Vn="../packs/",be="own",Yi=n=>{if(!n.ok)throw Error("The pack could not be read");return n.blob()};async function Gn(n=Vn){let e=await fetch(n+"packs.json").then(o=>o.ok?o.json():{}).catch(()=>({}));for(let[o,{hidden:l}]of Object.entries(e))l&&delete e[o];let t=await Lt();if(t){let{about:o,names:l}=await vt(t).catch(()=>({}));o&&(e[be]={...o,has:Bn(l)})}return e}var Bn=n=>[n.includes("symbols")&&"symbols",n.some(e=>e!=="symbols")&&"fonts"].filter(Boolean);async function vt(n){let e=await new Response(n.stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer().catch(()=>{}),t=e?.byteLength>8&&new DataView(e);if(!t||t.getUint32(0)!==1095782475)throw Error("This file is not a pack. Make one with npm run packs.");let o=8+t.getUint32(4,!0),{parts:l,...i}=JSON.parse(new TextDecoder().decode(new Uint8Array(e,8,o-8))),s=l.map(({name:r})=>r);return{about:i,names:s,part(r){let a=l.find(c=>c.name===r);return a&&new Uint8Array(e,o+a.at,a.length)}}}async function Mn(n){let{about:e,names:t}=await vt(n);return await Fn(n),{...e,has:Bn(t)}}var Ve=new Map;function $i(n){if(!Ve.has(n)){let e=n===be?Lt():/^[a-z0-9-]+$/.test(n)?fetch(`${Vn}${n}.apppack`).then(Yi):void 0;Ve.set(n,Promise.resolve(e).then(t=>t&&vt(t)).catch(t=>(console.error(t),void 0))),n===be&&Ve.get(n).finally(()=>Ve.delete(be))}return Ve.get(n)}function jn({engine:n,watch:e=!1,usual:t,changed:o,waits:l=()=>{}}){let i=new Map,s,r=new Uint8Array(0),a=0,c=u=>l((a+=u)>0);async function d(u){let p=s;i.set(u,p),c(1);let h={system:"compact",rounded:"compact-rounded"}[u],m=e&&p?.part(h)||p?.part(u),w=m??(u==="system"?r:await t(u).catch(()=>r)),g=i.get(u)!==p;g||n.addFont(u,w,!!m&&!!p.about.own),c(-1),g||o()}return{need(u=[]){for(let p of u)i.has(p)||d(p)},async use({symbols:u,fonts:p}){let[h,m]=await Promise.all([u,p].map(k=>k?$i(k):void 0)),w=u&&!h?.names.includes("symbols")||p&&!m;n.setSymbols(h?.part("symbols")??r),s=m;let g=new Set([...i.keys(),"system"]);return i.clear(),await Promise.all([...g].map(d)),!w}}}var Kn={symbols:["Symbols","AppPath\u2019s own"],fonts:["Letters","AppPath\u2019s own"]};function zn({chosen:n,change:e}){let t=document.createElement("div");t.className="packs";let o=document.createElement("small");o.setAttribute("role","status");let l={};for(let[d,[u]]of Object.entries(Kn)){let p=t.appendChild(document.createElement("label"));p.textContent=u;let h=l[d]=p.appendChild(document.createElement("select"));h.name=d,h.addEventListener("change",()=>{s(),e({[d]:h.value})})}let i={},s=d=>{let u=[...new Set(Object.values(l).map(({value:p})=>p))].filter(p=>i[p]);o.textContent=d??u.map(p=>`${i[p].name}: ${i[p].licence||"no licence given"}`).join(". ")};async function r(d=Object.fromEntries(Object.entries(l).map(([u,{value:p}])=>[u,p]))){i=await Gn();for(let[u,p]of Object.entries(l)){let h=Object.entries(i).filter(([,{has:w}])=>w.includes(u));p.replaceChildren(new Option(Kn[u][1],""),...h.map(([w,{name:g}])=>new Option(g,w)));let m=d[u]??"";m&&!i[m]?.has.includes(u)&&p.append(new Option(m+", not here",m)),p.value=m}s()}let a=document.createElement("input");Object.assign(a,{type:"file",accept:".apppack",hidden:!0});let c=document.createElement("button");return Object.assign(c,{type:"button",textContent:"Add a pack\u2026"}),c.addEventListener("click",()=>a.click()),a.addEventListener("change",async()=>{let[d]=a.files;if(a.value="",!!d)try{let{name:u,has:p}=await Mn(d),h=Object.fromEntries(p.map(m=>[m,be]));await r({...Object.fromEntries(Object.entries(l).map(([m,{value:w}])=>[m,w])),...h}),s(u+" was added. It stays in this browser."),e(h)}catch(u){s(u.message)}}),t.append(c,a,o),r(n).catch(d=>s(d.message)),t}function Ji(n){let e=new Intl.DateTimeFormat("en-US",{timeZone:n,timeZoneName:"longOffset"});return t=>{let o=e.formatToParts(t).find(({type:a})=>a==="timeZoneName")?.value||"",[,l,i,s=0,r=0]=o.match(/([+-])(\d{1,2})(?::?(\d{2}))?(?::?(\d{2}))?/)||[];return i?(l==="-"?-1:1)*(i*3600+s*60+Number(r)):0}}var Dt=new Map;function Yn(n){if(Dt.has(n))return Dt.get(n);let e;try{let t=Ji(n),o=20*1440*6e4,l=Date.UTC(1990,0,1),i=t(l);e=[[0,i]];for(let s=Date.UTC(2040,0,1);l<s;l+=o){let r=t(l+o);if(r===i)continue;let[a,c]=[l,l+o];for(;c-a>6e4;){let d=a+Math.floor((c-a)/6e4/2)*6e4;t(d)===i?a=d:c=d}e.push([c/1e3,i=r])}}catch{}return Dt.set(n,e),e}var Xi=/"((?:Africa|America|Antarctica|Arctic|Asia|Atlantic|Australia|Europe|Indian|Pacific)\/[\w+/-]+)"/g,$n=n=>new Set(Object.entries(n).filter(([e,t])=>e.endsWith(".swift")&&typeof t=="string").flatMap(([,e])=>[...e.matchAll(Xi)].map(([,t])=>t)));var qi={xLarge:"XL",xxLarge:"XXL",xxxLarge:"XXXL",accessibility1:"Accessibility 1",accessibility2:"Accessibility 2",accessibility3:"Accessibility 3",accessibility4:"Accessibility 4",accessibility5:"Accessibility 5"},Wt={Text:[["bold","Bold Text","Off",{1:"On"}],["text","Text Size","Usual",qi]],Contrast:[["transparency","Reduce Transparency","Off",{reduce:"On"}],["contrast","Increase Contrast","Off",{more:"On"}]],Display:[["colour","Differentiate Without Colour","Off",{1:"On"}],["filter","Colours","As they are",Object.fromEntries(Object.entries(it).map(([n,[e]])=>[n,e]))]],Motion:[["motion","Reduce Motion","Off",{reduce:"On"}]],"Date and time":[["clock","Time","From 9:41",{real:"Of this computer"}],["zone","Time Zone","UTC",An]]};delete Wt["Date and time"][1][3].UTC;var Jn=Object.values(Wt).flat(),rt=Jn.map(([n])=>n),Pt=n=>Object.fromEntries(Jn.map(([e,,,t])=>[e,Object.hasOwn(t,n.get(e)??"")?n.get(e):""]));function Xn({zone:n,clock:e,...t},o=[]){let l=["bold","transparency","contrast","colour","motion"],i=[...new Set([n,...o])].filter(Boolean).map(s=>[s,Yn(s)]);return{...Object.fromEntries(l.map(s=>[s,!!t[s]])),clock:e?!0:0,zones:Object.fromEntries(i.filter(([,s])=>s)),zone:n||"GMT"}}function qn({chosen:n,change:e,without:t=[]}){let o=document.createElement("div");o.className="rows";for(let[l,i]of Object.entries(Wt)){let s=i.filter(([r])=>!t.includes(r));if(s.length){o.appendChild(document.createElement("h2")).textContent=l;for(let[r,a,c,d]of s){let u=o.appendChild(document.createElement("label"));u.append(a);let p=Object.keys(d);if(c==="Off"&&p.length===1){let m=Object.assign(document.createElement("input"),{type:"checkbox",name:r});m.setAttribute("role","switch"),m.checked=!!n[r],m.addEventListener("change",()=>e(r,m.checked?p[0]:"")),u.append(m);continue}let h=document.createElement("select");h.name=r,h.append(new Option(c,""),...Object.entries(d).map(([m,w])=>new Option(w,m))),h.value=n[r],h.addEventListener("change",()=>e(r,h.value)),u.append(h)}}}return o}var Ge=class n{static read_bytes(e,t){let o=new n;return o.buf=e.getUint32(t,!0),o.buf_len=e.getUint32(t+4,!0),o}static read_bytes_array(e,t,o){let l=[];for(let i=0;i<o;i++)l.push(n.read_bytes(e,t+8*i));return l}},Be=class n{static read_bytes(e,t){let o=new n;return o.buf=e.getUint32(t,!0),o.buf_len=e.getUint32(t+4,!0),o}static read_bytes_array(e,t,o){let l=[];for(let i=0;i<o;i++)l.push(n.read_bytes(e,t+8*i));return l}},Ut=0,Ft=1,at=2;var Vt=2,$=3,xe=4;var ye=class{head_length(){return 24}name_length(){return this.dir_name.byteLength}write_head_bytes(e,t){e.setBigUint64(t,this.d_next,!0),e.setBigUint64(t+8,this.d_ino,!0),e.setUint32(t+16,this.dir_name.length,!0),e.setUint8(t+20,this.d_type)}write_name_bytes(e,t,o){e.set(this.dir_name.slice(0,Math.min(this.dir_name.byteLength,o)),t)}constructor(e,t,o,l){let i=new TextEncoder().encode(o);this.d_next=e,this.d_ino=t,this.d_namlen=i.byteLength,this.d_type=l,this.dir_name=i}};var Gt=1;var ge=class{write_bytes(e,t){e.setUint8(t,this.fs_filetype),e.setUint16(t+2,this.fs_flags,!0),e.setBigUint64(t+8,this.fs_rights_base,!0),e.setBigUint64(t+16,this.fs_rights_inherited,!0)}constructor(e,t){this.fs_rights_base=0n,this.fs_rights_inherited=0n,this.fs_filetype=e,this.fs_flags=t}};var ct=1,ke=2,Bt=4,lt=8,Se=class{write_bytes(e,t){e.setBigUint64(t,this.dev,!0),e.setBigUint64(t+8,this.ino,!0),e.setUint8(t+16,this.filetype),e.setBigUint64(t+24,this.nlink,!0),e.setBigUint64(t+32,this.size,!0),e.setBigUint64(t+38,this.atim,!0),e.setBigUint64(t+46,this.mtim,!0),e.setBigUint64(t+52,this.ctim,!0)}constructor(e,t,o){this.dev=0n,this.nlink=0n,this.atim=0n,this.mtim=0n,this.ctim=0n,this.ino=e,this.filetype=t,this.size=o}};var Zi=0,Ht=class{write_bytes(e,t){e.setUint32(t,this.pr_name.byteLength,!0)}constructor(e){this.pr_name=new TextEncoder().encode(e)}},ot=class n{static dir(e){let t=new n;return t.tag=Zi,t.inner=new Ht(e),t}write_bytes(e,t){e.setUint32(t,this.tag,!0),this.inner.write_bytes(e,t+4)}};var Qi=class{enable(e){this.log=es(e===void 0?!0:e,this.prefix)}get enabled(){return this.isEnabled}constructor(e){this.isEnabled=e,this.prefix="wasi:",this.enable(e)}};function es(n,e){return n?console.log.bind(console,"%c%s","color: #265BA0",e):()=>{}}var G=new Qi(!1);var je=class extends Error{constructor(e){super("exit with exit code "+e),this.code=e}},Mt=class{start(e){this.inst=e;try{return e.exports._start(),0}catch(t){if(t instanceof je)return t.code;throw t}}initialize(e){this.inst=e,e.exports._initialize&&e.exports._initialize()}constructor(e,t,o,l={}){this.args=[],this.env=[],this.fds=[],G.enable(l.debug),this.args=e,this.env=t,this.fds=o;let i=this;this.wasiImport={args_sizes_get(s,r){let a=new DataView(i.inst.exports.memory.buffer);a.setUint32(s,i.args.length,!0);let c=0;for(let d of i.args)c+=d.length+1;return a.setUint32(r,c,!0),G.log(a.getUint32(s,!0),a.getUint32(r,!0)),0},args_get(s,r){let a=new DataView(i.inst.exports.memory.buffer),c=new Uint8Array(i.inst.exports.memory.buffer),d=r;for(let u=0;u<i.args.length;u++){a.setUint32(s,r,!0),s+=4;let p=new TextEncoder().encode(i.args[u]);c.set(p,r),a.setUint8(r+p.length,0),r+=p.length+1}return G.enabled&&G.log(new TextDecoder("utf-8").decode(c.slice(d,r))),0},environ_sizes_get(s,r){let a=new DataView(i.inst.exports.memory.buffer);a.setUint32(s,i.env.length,!0);let c=0;for(let d of i.env)c+=d.length+1;return a.setUint32(r,c,!0),G.log(a.getUint32(s,!0),a.getUint32(r,!0)),0},environ_get(s,r){let a=new DataView(i.inst.exports.memory.buffer),c=new Uint8Array(i.inst.exports.memory.buffer),d=r;for(let u=0;u<i.env.length;u++){a.setUint32(s,r,!0),s+=4;let p=new TextEncoder().encode(i.env[u]);c.set(p,r),a.setUint8(r+p.length,0),r+=p.length+1}return G.enabled&&G.log(new TextDecoder("utf-8").decode(c.slice(d,r))),0},clock_res_get(s,r){let a;switch(s){case 1:{a=5000n;break}case 0:{a=1000000n;break}default:return 52}return new DataView(i.inst.exports.memory.buffer).setBigUint64(r,a,!0),0},clock_time_get(s,r,a){let c=new DataView(i.inst.exports.memory.buffer);if(s===0)c.setBigUint64(a,BigInt(new Date().getTime())*1000000n,!0);else if(s==1){let d;try{d=BigInt(Math.round(performance.now()*1e6))}catch{d=0n}c.setBigUint64(a,d,!0)}else c.setBigUint64(a,0n,!0);return 0},fd_advise(s,r,a,c){return i.fds[s]!=null?0:8},fd_allocate(s,r,a){return i.fds[s]!=null?i.fds[s].fd_allocate(r,a):8},fd_close(s){if(i.fds[s]!=null){let r=i.fds[s].fd_close();return i.fds[s]=void 0,r}else return 8},fd_datasync(s){return i.fds[s]!=null?i.fds[s].fd_sync():8},fd_fdstat_get(s,r){if(i.fds[s]!=null){let{ret:a,fdstat:c}=i.fds[s].fd_fdstat_get();return c?.write_bytes(new DataView(i.inst.exports.memory.buffer),r),a}else return 8},fd_fdstat_set_flags(s,r){return i.fds[s]!=null?i.fds[s].fd_fdstat_set_flags(r):8},fd_fdstat_set_rights(s,r,a){return i.fds[s]!=null?i.fds[s].fd_fdstat_set_rights(r,a):8},fd_filestat_get(s,r){if(i.fds[s]!=null){let{ret:a,filestat:c}=i.fds[s].fd_filestat_get();return c?.write_bytes(new DataView(i.inst.exports.memory.buffer),r),a}else return 8},fd_filestat_set_size(s,r){return i.fds[s]!=null?i.fds[s].fd_filestat_set_size(r):8},fd_filestat_set_times(s,r,a,c){return i.fds[s]!=null?i.fds[s].fd_filestat_set_times(r,a,c):8},fd_pread(s,r,a,c,d){let u=new DataView(i.inst.exports.memory.buffer),p=new Uint8Array(i.inst.exports.memory.buffer);if(i.fds[s]!=null){let h=Ge.read_bytes_array(u,r,a),m=0;for(let w of h){let{ret:g,data:k}=i.fds[s].fd_pread(w.buf_len,c);if(g!=0)return u.setUint32(d,m,!0),g;if(p.set(k,w.buf),m+=k.length,c+=BigInt(k.length),k.length!=w.buf_len)break}return u.setUint32(d,m,!0),0}else return 8},fd_prestat_get(s,r){let a=new DataView(i.inst.exports.memory.buffer);if(i.fds[s]!=null){let{ret:c,prestat:d}=i.fds[s].fd_prestat_get();return d?.write_bytes(a,r),c}else return 8},fd_prestat_dir_name(s,r,a){if(i.fds[s]!=null){let{ret:c,prestat:d}=i.fds[s].fd_prestat_get();if(d==null)return c;let u=d.inner.pr_name;return new Uint8Array(i.inst.exports.memory.buffer).set(u.slice(0,a),r),u.byteLength>a?37:0}else return 8},fd_pwrite(s,r,a,c,d){let u=new DataView(i.inst.exports.memory.buffer),p=new Uint8Array(i.inst.exports.memory.buffer);if(i.fds[s]!=null){let h=Be.read_bytes_array(u,r,a),m=0;for(let w of h){let g=p.slice(w.buf,w.buf+w.buf_len),{ret:k,nwritten:P}=i.fds[s].fd_pwrite(g,c);if(k!=0)return u.setUint32(d,m,!0),k;if(m+=P,c+=BigInt(P),P!=g.byteLength)break}return u.setUint32(d,m,!0),0}else return 8},fd_read(s,r,a,c){let d=new DataView(i.inst.exports.memory.buffer),u=new Uint8Array(i.inst.exports.memory.buffer);if(i.fds[s]!=null){let p=Ge.read_bytes_array(d,r,a),h=0;for(let m of p){let{ret:w,data:g}=i.fds[s].fd_read(m.buf_len);if(w!=0)return d.setUint32(c,h,!0),w;if(u.set(g,m.buf),h+=g.length,g.length!=m.buf_len)break}return d.setUint32(c,h,!0),0}else return 8},fd_readdir(s,r,a,c,d){let u=new DataView(i.inst.exports.memory.buffer),p=new Uint8Array(i.inst.exports.memory.buffer);if(i.fds[s]!=null){let h=0;for(;;){let{ret:m,dirent:w}=i.fds[s].fd_readdir_single(c);if(m!=0)return u.setUint32(d,h,!0),m;if(w==null)break;if(a-h<w.head_length()){h=a;break}let g=new ArrayBuffer(w.head_length());if(w.write_head_bytes(new DataView(g),0),p.set(new Uint8Array(g).slice(0,Math.min(g.byteLength,a-h)),r),r+=w.head_length(),h+=w.head_length(),a-h<w.name_length()){h=a;break}w.write_name_bytes(p,r,a-h),r+=w.name_length(),h+=w.name_length(),c=w.d_next}return u.setUint32(d,h,!0),0}else return 8},fd_renumber(s,r){if(i.fds[s]!=null&&i.fds[r]!=null){let a=i.fds[r].fd_close();return a!=0?a:(i.fds[r]=i.fds[s],i.fds[s]=void 0,0)}else return 8},fd_seek(s,r,a,c){let d=new DataView(i.inst.exports.memory.buffer);if(i.fds[s]!=null){let{ret:u,offset:p}=i.fds[s].fd_seek(r,a);return d.setBigInt64(c,p,!0),u}else return 8},fd_sync(s){return i.fds[s]!=null?i.fds[s].fd_sync():8},fd_tell(s,r){let a=new DataView(i.inst.exports.memory.buffer);if(i.fds[s]!=null){let{ret:c,offset:d}=i.fds[s].fd_tell();return a.setBigUint64(r,d,!0),c}else return 8},fd_write(s,r,a,c){let d=new DataView(i.inst.exports.memory.buffer),u=new Uint8Array(i.inst.exports.memory.buffer);if(i.fds[s]!=null){let p=Be.read_bytes_array(d,r,a),h=0;for(let m of p){let w=u.slice(m.buf,m.buf+m.buf_len),{ret:g,nwritten:k}=i.fds[s].fd_write(w);if(g!=0)return d.setUint32(c,h,!0),g;if(h+=k,k!=w.byteLength)break}return d.setUint32(c,h,!0),0}else return 8},path_create_directory(s,r,a){let c=new Uint8Array(i.inst.exports.memory.buffer);if(i.fds[s]!=null){let d=new TextDecoder("utf-8").decode(c.slice(r,r+a));return i.fds[s].path_create_directory(d)}else return 8},path_filestat_get(s,r,a,c,d){let u=new DataView(i.inst.exports.memory.buffer),p=new Uint8Array(i.inst.exports.memory.buffer);if(i.fds[s]!=null){let h=new TextDecoder("utf-8").decode(p.slice(a,a+c)),{ret:m,filestat:w}=i.fds[s].path_filestat_get(r,h);return w?.write_bytes(u,d),m}else return 8},path_filestat_set_times(s,r,a,c,d,u,p){let h=new Uint8Array(i.inst.exports.memory.buffer);if(i.fds[s]!=null){let m=new TextDecoder("utf-8").decode(h.slice(a,a+c));return i.fds[s].path_filestat_set_times(r,m,d,u,p)}else return 8},path_link(s,r,a,c,d,u,p){let h=new Uint8Array(i.inst.exports.memory.buffer);if(i.fds[s]!=null&&i.fds[d]!=null){let m=new TextDecoder("utf-8").decode(h.slice(a,a+c)),w=new TextDecoder("utf-8").decode(h.slice(u,u+p)),{ret:g,inode_obj:k}=i.fds[s].path_lookup(m,r);return k==null?g:i.fds[d].path_link(w,k,!1)}else return 8},path_open(s,r,a,c,d,u,p,h,m){let w=new DataView(i.inst.exports.memory.buffer),g=new Uint8Array(i.inst.exports.memory.buffer);if(i.fds[s]!=null){let k=new TextDecoder("utf-8").decode(g.slice(a,a+c));G.log(k);let{ret:P,fd_obj:ae}=i.fds[s].path_open(r,k,d,u,p,h);if(P!=0)return P;i.fds.push(ae);let Rt=i.fds.length-1;return w.setUint32(m,Rt,!0),0}else return 8},path_readlink(s,r,a,c,d,u){let p=new DataView(i.inst.exports.memory.buffer),h=new Uint8Array(i.inst.exports.memory.buffer);if(i.fds[s]!=null){let m=new TextDecoder("utf-8").decode(h.slice(r,r+a));G.log(m);let{ret:w,data:g}=i.fds[s].path_readlink(m);if(g!=null){let k=new TextEncoder().encode(g);if(k.length>d)return p.setUint32(u,0,!0),8;h.set(k,c),p.setUint32(u,k.length,!0)}return w}else return 8},path_remove_directory(s,r,a){let c=new Uint8Array(i.inst.exports.memory.buffer);if(i.fds[s]!=null){let d=new TextDecoder("utf-8").decode(c.slice(r,r+a));return i.fds[s].path_remove_directory(d)}else return 8},path_rename(s,r,a,c,d,u){let p=new Uint8Array(i.inst.exports.memory.buffer);if(i.fds[s]!=null&&i.fds[c]!=null){let h=new TextDecoder("utf-8").decode(p.slice(r,r+a)),m=new TextDecoder("utf-8").decode(p.slice(d,d+u)),{ret:w,inode_obj:g}=i.fds[s].path_unlink(h);if(g==null)return w;if(w=i.fds[c].path_link(m,g,!0),w!=0&&i.fds[s].path_link(h,g,!0)!=0)throw"path_link should always return success when relinking an inode back to the original place";return w}else return 8},path_symlink(s,r,a,c,d){let u=new Uint8Array(i.inst.exports.memory.buffer);if(i.fds[a]!=null){let p=new TextDecoder("utf-8").decode(u.slice(s,s+r)),h=new TextDecoder("utf-8").decode(u.slice(c,c+d));return 58}else return 8},path_unlink_file(s,r,a){let c=new Uint8Array(i.inst.exports.memory.buffer);if(i.fds[s]!=null){let d=new TextDecoder("utf-8").decode(c.slice(r,r+a));return i.fds[s].path_unlink_file(d)}else return 8},poll_oneoff(s,r,a){throw"async io not supported"},proc_exit(s){throw new je(s)},proc_raise(s){throw"raised signal "+s},sched_yield(){},random_get(s,r){let a=new Uint8Array(i.inst.exports.memory.buffer).subarray(s,s+r);if("crypto"in globalThis&&(typeof SharedArrayBuffer>"u"||!(i.inst.exports.memory.buffer instanceof SharedArrayBuffer)))for(let c=0;c<r;c+=65536)crypto.getRandomValues(a.subarray(c,c+65536));else for(let c=0;c<r;c++)a[c]=Math.random()*256|0},sock_recv(s,r,a){throw"sockets not supported"},sock_send(s,r,a){throw"sockets not supported"},sock_shutdown(s,r){throw"sockets not supported"},sock_accept(s,r){throw"sockets not supported"}}}};var de=class{fd_allocate(e,t){return 58}fd_close(){return 0}fd_fdstat_get(){return{ret:58,fdstat:null}}fd_fdstat_set_flags(e){return 58}fd_fdstat_set_rights(e,t){return 58}fd_filestat_get(){return{ret:58,filestat:null}}fd_filestat_set_size(e){return 58}fd_filestat_set_times(e,t,o){return 58}fd_pread(e,t){return{ret:58,data:new Uint8Array}}fd_prestat_get(){return{ret:58,prestat:null}}fd_pwrite(e,t){return{ret:58,nwritten:0}}fd_read(e){return{ret:58,data:new Uint8Array}}fd_readdir_single(e){return{ret:58,dirent:null}}fd_seek(e,t){return{ret:58,offset:0n}}fd_sync(){return 0}fd_tell(){return{ret:58,offset:0n}}fd_write(e){return{ret:58,nwritten:0}}path_create_directory(e){return 58}path_filestat_get(e,t){return{ret:58,filestat:null}}path_filestat_set_times(e,t,o,l,i){return 58}path_link(e,t,o){return 58}path_unlink(e){return{ret:58,inode_obj:null}}path_lookup(e,t){return{ret:58,inode_obj:null}}path_open(e,t,o,l,i,s){return{ret:54,fd_obj:null}}path_readlink(e){return{ret:58,data:null}}path_remove_directory(e){return 58}path_rename(e,t,o){return 58}path_unlink_file(e){return 58}},te=class n{static issue_ino(){return n.next_ino++}static root_ino(){return 0n}constructor(){this.ino=n.issue_ino()}};te.next_ino=1n;var Te=class extends de{fd_allocate(e,t){if(!(this.file.size>e+t)){let o=new Uint8Array(Number(e+t));o.set(this.file.data,0),this.file.data=o}return 0}fd_fdstat_get(){return{ret:0,fdstat:new ge(xe,0)}}fd_filestat_set_size(e){if(this.file.size>e)this.file.data=new Uint8Array(this.file.data.buffer.slice(0,Number(e)));else{let t=new Uint8Array(Number(e));t.set(this.file.data,0),this.file.data=t}return 0}fd_read(e){let t=this.file.data.slice(Number(this.file_pos),Number(this.file_pos+BigInt(e)));return this.file_pos+=BigInt(t.length),{ret:0,data:t}}fd_pread(e,t){return{ret:0,data:this.file.data.slice(Number(t),Number(t+BigInt(e)))}}fd_seek(e,t){let o;switch(t){case Ut:o=e;break;case Ft:o=this.file_pos+e;break;case at:o=BigInt(this.file.data.byteLength)+e;break;default:return{ret:28,offset:0n}}return o<0?{ret:28,offset:0n}:(this.file_pos=o,{ret:0,offset:this.file_pos})}fd_tell(){return{ret:0,offset:this.file_pos}}fd_write(e){if(this.file.readonly)return{ret:8,nwritten:0};if(this.file_pos+BigInt(e.byteLength)>this.file.size){let t=this.file.data;this.file.data=new Uint8Array(Number(this.file_pos+BigInt(e.byteLength))),this.file.data.set(t)}return this.file.data.set(e,Number(this.file_pos)),this.file_pos+=BigInt(e.byteLength),{ret:0,nwritten:e.byteLength}}fd_pwrite(e,t){if(this.file.readonly)return{ret:8,nwritten:0};if(t+BigInt(e.byteLength)>this.file.size){let o=this.file.data;this.file.data=new Uint8Array(Number(t+BigInt(e.byteLength))),this.file.data.set(o)}return this.file.data.set(e,Number(t)),{ret:0,nwritten:e.byteLength}}fd_filestat_get(){return{ret:0,filestat:this.file.stat()}}constructor(e){super(),this.file_pos=0n,this.file=e}},ze=class extends de{fd_seek(e,t){return{ret:8,offset:0n}}fd_tell(){return{ret:8,offset:0n}}fd_allocate(e,t){return 8}fd_fdstat_get(){return{ret:0,fdstat:new ge($,0)}}fd_readdir_single(e){if(G.enabled&&(G.log("readdir_single",e),G.log(e,this.dir.contents.keys())),e==0n)return{ret:0,dirent:new ye(1n,this.dir.ino,".",$)};if(e==1n)return{ret:0,dirent:new ye(2n,this.dir.parent_ino(),"..",$)};if(e>=BigInt(this.dir.contents.size)+2n)return{ret:0,dirent:null};let[t,o]=Array.from(this.dir.contents.entries())[Number(e-2n)];return{ret:0,dirent:new ye(e+1n,o.ino,t,o.stat().filetype)}}path_filestat_get(e,t){let{ret:o,path:l}=pe.from(t);if(l==null)return{ret:o,filestat:null};let{ret:i,entry:s}=this.dir.get_entry_for_path(l);return s==null?{ret:i,filestat:null}:{ret:0,filestat:s.stat()}}path_lookup(e,t){let{ret:o,path:l}=pe.from(e);if(l==null)return{ret:o,inode_obj:null};let{ret:i,entry:s}=this.dir.get_entry_for_path(l);return s==null?{ret:i,inode_obj:null}:{ret:0,inode_obj:s}}path_open(e,t,o,l,i,s){let{ret:r,path:a}=pe.from(t);if(a==null)return{ret:r,fd_obj:null};let{ret:c,entry:d}=this.dir.get_entry_for_path(a);if(d==null){if(c!=44)return{ret:c,fd_obj:null};if((o&ct)==ct){let{ret:u,entry:p}=this.dir.create_entry_for_path(t,(o&ke)==ke);if(p==null)return{ret:u,fd_obj:null};d=p}else return{ret:44,fd_obj:null}}else if((o&Bt)==Bt)return{ret:20,fd_obj:null};return(o&ke)==ke&&d.stat().filetype!==$?{ret:54,fd_obj:null}:d.path_open(o,l,s)}path_create_directory(e){return this.path_open(0,e,ct|ke,0n,0n,0).ret}path_link(e,t,o){let{ret:l,path:i}=pe.from(e);if(i==null)return l;if(i.is_dir)return 44;let{ret:s,parent_entry:r,filename:a,entry:c}=this.dir.get_parent_dir_and_entry_for_path(i,!0);if(r==null||a==null)return s;if(c!=null){let d=t.stat().filetype==$,u=c.stat().filetype==$;if(d&&u)if(o&&c instanceof re){if(c.contents.size!=0)return 55}else return 20;else{if(d&&!u)return 54;if(!d&&u)return 31;if(!(t.stat().filetype==xe&&c.stat().filetype==xe))return 20}}return!o&&t.stat().filetype==$?63:(r.contents.set(a,t),0)}path_unlink(e){let{ret:t,path:o}=pe.from(e);if(o==null)return{ret:t,inode_obj:null};let{ret:l,parent_entry:i,filename:s,entry:r}=this.dir.get_parent_dir_and_entry_for_path(o,!0);return i==null||s==null?{ret:l,inode_obj:null}:r==null?{ret:44,inode_obj:null}:(i.contents.delete(s),{ret:0,inode_obj:r})}path_unlink_file(e){let{ret:t,path:o}=pe.from(e);if(o==null)return t;let{ret:l,parent_entry:i,filename:s,entry:r}=this.dir.get_parent_dir_and_entry_for_path(o,!1);return i==null||s==null||r==null?l:r.stat().filetype===$?31:(i.contents.delete(s),0)}path_remove_directory(e){let{ret:t,path:o}=pe.from(e);if(o==null)return t;let{ret:l,parent_entry:i,filename:s,entry:r}=this.dir.get_parent_dir_and_entry_for_path(o,!1);return i==null||s==null||r==null?l:!(r instanceof re)||r.stat().filetype!==$?54:r.contents.size!==0?55:i.contents.delete(s)?0:44}fd_filestat_get(){return{ret:0,filestat:this.dir.stat()}}fd_filestat_set_size(e){return 8}fd_read(e){return{ret:8,data:new Uint8Array}}fd_pread(e,t){return{ret:8,data:new Uint8Array}}fd_write(e){return{ret:8,nwritten:0}}fd_pwrite(e,t){return{ret:8,nwritten:0}}constructor(e){super(),this.dir=e}},Ye=class extends ze{fd_prestat_get(){return{ret:0,prestat:ot.dir(this.prestat_name)}}constructor(e,t){super(new re(t)),this.prestat_name=e}},Re=class extends te{path_open(e,t,o){if(this.readonly&&(t&BigInt(64))==BigInt(64))return{ret:63,fd_obj:null};if((e&lt)==lt){if(this.readonly)return{ret:63,fd_obj:null};this.data=new Uint8Array([])}let l=new Te(this);return o&Gt&&l.fd_seek(0n,at),{ret:0,fd_obj:l}}get size(){return BigInt(this.data.byteLength)}stat(){return new Se(this.ino,xe,this.size)}constructor(e,t){super(),this.data=new Uint8Array(e),this.readonly=!!t?.readonly}},pe=class ii{static from(e){let t=new ii;if(t.is_dir=e.endsWith("/"),e.startsWith("/"))return{ret:76,path:null};if(e.includes("\0"))return{ret:28,path:null};for(let o of e.split("/"))if(!(o===""||o===".")){if(o===".."){if(t.parts.pop()==null)return{ret:76,path:null};continue}t.parts.push(o)}return{ret:0,path:t}}to_path_string(){let e=this.parts.join("/");return this.is_dir&&(e+="/"),e}constructor(){this.parts=[],this.is_dir=!1}},re=class n extends te{parent_ino(){return this.parent==null?te.root_ino():this.parent.ino}path_open(e,t,o){return{ret:0,fd_obj:new ze(this)}}stat(){return new Se(this.ino,$,0n)}get_entry_for_path(e){let t=this;for(let o of e.parts){if(!(t instanceof n))return{ret:54,entry:null};let l=t.contents.get(o);if(l!==void 0)t=l;else return G.log(o),{ret:44,entry:null}}return e.is_dir&&t.stat().filetype!=$?{ret:54,entry:null}:{ret:0,entry:t}}get_parent_dir_and_entry_for_path(e,t){let o=e.parts.pop();if(o===void 0)return{ret:28,parent_entry:null,filename:null,entry:null};let{ret:l,entry:i}=this.get_entry_for_path(e);if(i==null)return{ret:l,parent_entry:null,filename:null,entry:null};if(!(i instanceof n))return{ret:54,parent_entry:null,filename:null,entry:null};let s=i.contents.get(o);return s===void 0?t?{ret:0,parent_entry:i,filename:o,entry:null}:{ret:44,parent_entry:null,filename:null,entry:null}:e.is_dir&&s.stat().filetype!=$?{ret:54,parent_entry:null,filename:null,entry:null}:{ret:0,parent_entry:i,filename:o,entry:s}}create_entry_for_path(e,t){let{ret:o,path:l}=pe.from(e);if(l==null)return{ret:o,entry:null};let{ret:i,parent_entry:s,filename:r,entry:a}=this.get_parent_dir_and_entry_for_path(l,!0);if(s==null||r==null)return{ret:i,entry:null};if(a!=null)return{ret:20,entry:null};G.log("create",l);let c;return t?c=new n(new Map):c=new Re(new ArrayBuffer(0)),s.contents.set(r,c),a=c,{ret:0,entry:a}}constructor(e){super(),this.parent=null,e instanceof Array?this.contents=new Map(e):this.contents=e;for(let t of this.contents.values())t instanceof n&&(t.parent=this)}},$e=class n extends de{fd_filestat_get(){return{ret:0,filestat:new Se(this.ino,Vt,BigInt(0))}}fd_fdstat_get(){let e=new ge(Vt,0);return e.fs_rights_base=BigInt(64),{ret:0,fdstat:e}}fd_write(e){return this.write(e),{ret:0,nwritten:e.byteLength}}static lineBuffered(e){let t=new TextDecoder("utf-8",{fatal:!1}),o="";return new n(l=>{o+=t.decode(l,{stream:!0});let i=o.split(`
`);for(let[s,r]of i.entries())s<i.length-1?e(r):o=r})}constructor(e){super(),this.ino=te.issue_ino(),this.write=e}};var ri=new TextEncoder,is=new TextDecoder,si="data:;base64,",ss=n=>typeof n!="string"?n:n.startsWith(si)?Uint8Array.from(atob(n.slice(si.length)),e=>e.charCodeAt(0)):ri.encode(n);async function oi(n,e={}){let t=[],o=new Ye("/",[["project",new re(new Map)]]),l=o.dir.contents.get("project"),i=$e.lineBuffered(m=>t.push(m)),s=new Mt([],[],[new Te(new Re([])),i,i,o],{debug:!1}),{exports:r}=await WebAssembly.instantiate(n,{wasi_snapshot_preview1:s.wasiImport});s.initialize({exports:r});function a(m,w){let g=m.split("/"),k=g.pop(),P=l;for(let ae of g)P.contents.has(ae)||P.contents.set(ae,new re(new Map)),P=P.contents.get(ae);w===null?P.contents.delete(k):P.contents.set(k,new Re(ss(w)))}for(let[m,w]of Object.entries(e))a(m,w);function c(m,w={}){let g=ri.encode(JSON.stringify({name:m,args:w})),k=r.reserve(g.length);new Uint8Array(r.memory.buffer,k,g.length).set(g);let P=r.call(k,g.length);return JSON.parse(is.decode(new Uint8Array(r.memory.buffer,r.answer(),P)))}let d=["han","korean","mono","rounded","serif","system"],u=m=>{let w=r.reserve(m.length);return new Uint8Array(r.memory.buffer,w,m.length).set(m),[w,m.length]};function p(m,w,g=!1){r.font(d.indexOf(m),...u(w),g?1:0)}return{call:c,write:a,addFont:p,setSymbols:m=>r.symbols(...u(m))===1,log:t,update(m){for(let[w,g]of Object.entries(m))a(w,g);return c("reload",{paths:Object.keys(m).map(w=>"/project/"+w)})},draw(m){let w=r.draw(m);if(!w)return null;let g=r.pixels_len();return new ImageData(new Uint8ClampedArray(r.memory.buffer,r.pixels(),g).slice(),w,g/4/w)}}}var jt=(n,e)=>n[e]+n[e+2]/2,ht=(n,e,t)=>Math.min(n[t]+n[t+2],e[t]+e[t+2])-Math.max(n[t],e[t]),rs=(n,e,t)=>Math.round(Math.max(0,-ht(n,e,t)))*1e4+Math.max(0,-ht(n,e,1-t));function ai(n,e,t){let o=t==="left"||t==="right"?0:1,l=-ht(n,e,o);if((jt(e,o)-jt(n,o))*(t==="left"||t==="up"?-1:1)<=1||l<-Math.min(n[o+2],e[o+2])/2)return 1/0;let s=1-o,r=ht(n,e,s);if(r<=.5)return 1/0;let a=jt(n,s),c=Math.max(0,e[s]-a,a-e[s]-e[s+2]),d=r>e[s+2]-1;return Math.max(0,l)*1e4+c*(d?.5:1)}var ut=(n,e)=>{let t=-1,o=1/0;return n.forEach((l,i)=>{let s=e(l,i);s<o&&([o,t]=[s,i])}),t};function ci(n,e,t,o=[]){let l=o.find(({one:p,has:h})=>p&&h.includes(n)),i=l&&ut(e,(p,h)=>h!==n&&l.has.includes(h)?ai(e[n],p,t):1/0);if(i>=0)return i;let s=l?.box??e[n],r=o.filter(({has:p})=>p.length&&!p.includes(n)),a=r.filter(p=>!r.some(h=>h.has.length>p.has.length&&p.has.every(m=>h.has.includes(m)))),c=[...e.map((p,h)=>({box:p,to:h})).filter(({to:p})=>!a.some(({has:h})=>h.includes(p))),...a],d=c[ut(c,({box:p,to:h})=>h===n||l?.has.includes(h)?1/0:ai(s,p,t))];if(!d)return-1;let u=t==="left"||t==="right"?0:1;return d.to??d.has[ut(d.has,p=>rs(s,e[p],u))]}var li=(n,e=-1)=>e>=0?e:ut(n,([t,o])=>Math.hypot(t,o));function di(){let n=new Map;return{leave:(e,t)=>t&&n.set(e,t),find:(e,t)=>t.indexOf(n.get(e))}}var pi=`// AppPath's own sample for a TV and a watch: one file with a part for each system. The
// trails are made up.
import SwiftUI

struct Trail: Identifiable, Hashable {
    let id: Int
    let name: String
    let kilometres: Double
    let symbol: String
    let color: Color
    let about: String
}

let trails = [
    Trail(id: 1, name: "River Loop", kilometres: 4.2, symbol: "figure.walk", color: .teal, about: "Flat gravel beside the water, with two bridges."),
    Trail(id: 2, name: "Lookout", kilometres: 7.8, symbol: "mountain.2.fill", color: .orange, about: "A steady climb to a view of the whole valley."),
    Trail(id: 3, name: "Cedar Walk", kilometres: 2.5, symbol: "tree.fill", color: .green, about: "Old trees and a boardwalk over the wet ground."),
    Trail(id: 4, name: "Night Ski", kilometres: 5.0, symbol: "snowflake", color: .indigo, about: "Lit until ten in the evening."),
    Trail(id: 5, name: "Lake Path", kilometres: 9.1, symbol: "drop.fill", color: .blue, about: "All the way round, with a beach in the middle."),
    Trail(id: 6, name: "Ridge", kilometres: 12.4, symbol: "wind", color: .purple, about: "Long and open. Take a jacket."),
]

#if os(watchOS)
struct ContentView: View {
    var body: some View {
        NavigationStack {
            List(trails) { trail in
                NavigationLink(value: trail) {
                    HStack {
                        Image(systemName: trail.symbol).foregroundStyle(trail.color)
                        VStack(alignment: .leading) {
                            Text(trail.name).font(.headline)
                            Text("\\(trail.kilometres, specifier: "%.1f") km").font(.footnote).foregroundStyle(.secondary)
                        }
                    }
                }
            }
            .navigationTitle("Trails")
            .navigationDestination(for: Trail.self) { TrailView(trail: $0) }
        }
    }
}

struct TrailView: View {
    let trail: Trail
    @State private var walked = 0.0

    var body: some View {
        ScrollView {
            VStack(spacing: 8) {
                Image(systemName: trail.symbol).font(.title).foregroundStyle(trail.color)
                Text("\\(walked, specifier: "%.1f") of \\(trail.kilometres, specifier: "%.1f") km").font(.headline)
                ProgressView(value: walked, total: trail.kilometres).tint(trail.color)
                Button("Walk 500 m") { walked = min(trail.kilometres, walked + 0.5) }
                Text(trail.about).font(.footnote).foregroundStyle(.secondary)
            }
        }
        .navigationTitle(trail.name)
    }
}
#elseif os(tvOS)
struct ContentView: View {
    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 40) {
                    Text("Trails").font(.title)
                    row("Close to you", trails)
                    row("Longest", trails.sorted { $0.kilometres > $1.kilometres })
                }
                .padding(.vertical, 20)
            }
            .navigationDestination(for: Trail.self) { TrailView(trail: $0) }
        }
    }

    func row(_ title: String, _ trails: [Trail]) -> some View {
        VStack(alignment: .leading, spacing: 24) {
            Text(title).font(.headline).foregroundStyle(.secondary)
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 40) {
                    ForEach(trails) { trail in
                        NavigationLink(value: trail) { TrailCard(trail: trail) }.buttonStyle(.plain)
                    }
                }
                .padding(.vertical, 24)
            }
            // The shadow of a card is larger than the row.
            .scrollClipDisabled()
        }
    }
}

struct TrailCard: View {
    let trail: Trail

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Image(systemName: trail.symbol)
                .font(.system(size: 90))
                .foregroundStyle(.white)
                .frame(width: 410, height: 200)
                .background(trail.color.gradient)
            VStack(alignment: .leading) {
                Text(trail.name).font(.headline)
                Text("\\(trail.kilometres, specifier: "%.1f") km").font(.caption).foregroundStyle(.secondary)
            }
            .padding(.horizontal, 20)
            .padding(.bottom, 20)
        }
        .frame(width: 410)
        .background(.secondary.opacity(0.15))
        .clipShape(RoundedRectangle(cornerRadius: 24))
    }
}

struct TrailView: View {
    let trail: Trail
    @State private var saved = false
    @State private var walks = 0

    var body: some View {
        HStack(spacing: 80) {
            Image(systemName: trail.symbol)
                .font(.system(size: 260))
                .foregroundStyle(.white)
                .frame(width: 700, height: 700)
                .background(trail.color.gradient)
                .clipShape(RoundedRectangle(cornerRadius: 40))
            VStack(alignment: .leading, spacing: 30) {
                Text(trail.name).font(.title)
                Text("\\(trail.kilometres, specifier: "%.1f") km").font(.title3).foregroundStyle(.secondary)
                Text(trail.about)
                HStack(spacing: 30) {
                    Button(walks == 0 ? "Start" : "Walked \\(walks)") { walks += 1 }
                    Button(saved ? "Saved" : "Save") { saved.toggle() }
                }
            }
            .frame(width: 800, alignment: .leading)
        }
        .navigationTitle(trail.name)
    }
}
#else
struct ContentView: View {
    var body: some View {
        List(trails) { Text($0.name) }
    }
}
#endif

#Preview {
    ContentView()
}
`;var as={tv:"tvOS",watch:"watchOS"},cs=new Set(["button","link","tab","toggle","picker","segment","menu","slider","textField"]),Kt="This pack is not here, so AppPath\u2019s own symbols and letters are used.",fi={xSmall:"Extra small text",small:"Small text",large:"Large text",xLarge:"Extra large text",xxLarge:"XXL text",xxxLarge:"XXXL text",accessibility1:"Accessibility 1",accessibility2:"Accessibility 2",accessibility3:"Accessibility 3"},ls=new Set(["alert","dialog","sheet","menu"]),ds="../instant/engine.wasm.gz";async function ps(){let n=await fetch(ds);if(!n.ok)throw Error("The Swift engine is not in this build. See INSTANT.md.");let e=n.body.pipeThrough(new DecompressionStream("gzip"));return WebAssembly.compileStreaming(new Response(e,{headers:{"Content-Type":"application/wasm"}}))}async function fs({address:n,sample:e,on:t,told:o,...l}){if(Object.hasOwn(Ee,e??""))return Pn(e,l);if(e)return Wn(e,t,o);if(!n)return{files:{"Trails.swift":pi},open:"Trails.swift"};let i=await fetch(n);if(!i.ok)throw Error("The Swift files could not be read");let{pictures:s={},...r}=await i.json();for(let[a,c]of Object.entries(s))r.files[a]=Uint8Array.from(atob(c),d=>d.charCodeAt(0));return r}async function ui({placed:n,glass:e,on:t,id:o,device:l,scheme:i,settings:s,locale:r,crown:a,address:c,sample:d,view:u,told:p,follow:h,leave:m,from:w,symbols:g,fonts:k}){let P=e.appendChild(document.createElement("canvas")),ae=e.appendChild(document.createElement("div"));ae.className="controls";let Rt=P.getContext("2d"),[bi,{files:en,open:tn,arguments:yi=[]}]=await Promise.all([ps(),fs({address:c,sample:d,on:t,told:p,settings:s,locale:r,from:w})]),V=await oi(bi,en);if(V.call("system",{name:as[t],arguments:yi}).error)throw Error("The Swift engine is older than this page. Build it again.");let Ot=!!r&&kn(r),nn=V.call("open_preview",{path:"/project/"+tn,root:"/project",...u&&{view:u}});if(nn.error)throw Error(nn.summary);let xi=$n(en);function sn(f){return V.call("settings",Xn(f,xi)),V.call("set_environment",{device:o,appearance:i,dynamic_type:f.text||l.text||"large",...r&&{locale:Tn(r).replace("-","_"),layout_direction:Ot?"rightToLeft":"leftToRight"}})}let rn=sn(s);if(rn.error)throw Error(rn.summary);V.call("reset_state");let Ze=f=>!!X?.open&&!f.side,ve=(f=!0)=>{let S=[({role:x,node:A})=>f&&x==="tab"&&A.selected,({preferred:x})=>x,({node:x})=>x.path?.endsWith("/key/a")].map(x=>E.findIndex(A=>!Ze(A)&&x(A))),y=t==="tv"&&E.some(x=>!x.bar&&!Ze(x));return gn(li(E.map(({box:[x,A,O],bar:L,...H})=>Ze(H)||L&&y||!f&&H.role==="tab"?[1/0,0]:[(Ot?l.size[0]-x-O:x)/(t==="tv"?1:999),A]),S.find(x=>x>=0)))},E=[],on=[],X,De=60,b=-1,ue,an,Et,Qe=[],cn=0,ln=di(),et=()=>E.map(({key:f})=>f),dn=new Map,pn=f=>f?E.findIndex(({node:S})=>S.path===f):-1,bt=jn({engine:V,watch:t==="watch",async usual(f){let S=await fetch(`../instant/fonts/${f}.ttf.gz`);if(!S.ok)throw Error("There is no font "+f);let y=S.body.pipeThrough(new DecompressionStream("gzip"));return new Uint8Array(await new Response(y).arrayBuffer())},changed:()=>Z()});function We(){let{node:f}=E[b]??{};return!f?.path||f.focused?!1:(V.call("input",{kind:"focus",path:f.path}),!0)}function ce(f=!0){let S=[],y=0,{data:x,state:A}=V.call("get_ui_tree",{include:["frames"]});an=A.clock,Et=A.editing,bt.need(A.fonts);let O=[];X=void 0,De=60;let L=(_,C)=>{let B=_.frame;t==="tv"&&ls.has(_.role)&&(S=[],O=[],y++);let K=_.role==="picker"&&_.children?.some(({role:z})=>z==="segment");if(cs.has(_.role)&&_.enabled!==!1&&!K&&B){for(let z of C.sections)z.has.push(S.length);S.push({box:B,role:_.role,label:_.label||_.value||"",node:_,scrolls:C.scrolls,...C.what});return}let D=C;if((_.role==="sidePane"||_.role==="sideClosed")&&(X={path:_.path.replace(/\|(pane|closed)$/,""),open:_.role==="sidePane"},De=120,X.open&&(D={...D,what:{...D.what,side:!0}})),K||["focusSection","tabBar","navigationBar"].includes(_.role)){let z={box:B,has:[],one:K};O.push(z),D={...C,sections:[...C.sections,z]}}(_.role==="scrollView"||_.role==="list")&&(D={...D,scrolls:[...D.scrolls,{box:B,axes:_.axes,list:_.role==="list"}]}),_.role==="tabBar"&&(De=158),_.role==="preferredFocus"&&(D={...D,what:{...D.what,preferred:!0}}),_.role==="navigationBar"&&(D={...D,what:{...D.what,bar:!0}}),_.children?.forEach(z=>L(z,D))};x.elements?.forEach(_=>L(_,{sections:[],scrolls:[],what:{}})),on=O;let H={};for(let _ of S){let C=_.role+" "+_.label;_.key=C+" "+(H[C]=(H[C]??0)+1)}let U=E[b]?.key;x.title&&(De+=X?152:85);let W=S.find(({role:_,bar:C})=>_!=="tab"&&!C)?.node.path??"",Q=(x.title||"")+(W.match(/[/|]screen\d*/g)?.join("")??""),he=E[b]?.node.path;for(ue!==void 0&&Q!==ue&&(ln.leave(ue,U),he&&dn.set(ue,he)),E=S;Qe.length<y;)Qe.push(he);let He=Qe.length>y?Qe.splice(y)[0]:void 0,Ue=He?E.findIndex(({node:_})=>_.path===He):-1,ie=E.findIndex(({node:_})=>_.path&&_.focused);if(ie>=0)b=ie;else if(Ue>=0)b=Ue;else if(y>cn)b=ve();else if(Q!==ue){let _=ln.find(Q,et());_<0&&(_=pn(dn.get(Q))),b=_>=0?_:ve(!U||U.startsWith("tab "))}else{let _=et().indexOf(U);_<0&&(_=pn(he)),b=_>=0?_:Math.min(b,E.length-1),b<0&&(b=ve())}ue=Q,cn=y,t==="tv"&&f&&We()&&ce(!1)}function fn(){let f=V.draw(l.scale*(t==="watch"?Math.min(2,devicePixelRatio||1):1));if(!f)return;P.width!==f.width&&Object.assign(P,{width:f.width,height:f.height}),Rt.putImageData(f,0,0);let S=E.map(({box:[y,x,A,O],label:L,role:H},U)=>{let W=document.createElement("div");return W.setAttribute("role",H==="link"||H==="tab"?H:H==="toggle"?"switch":"button"),W.setAttribute("aria-label",L),Object.assign(W.style,{left:y+"px",top:x+"px",width:A+"px",height:O+"px"}),t==="tv"&&U===b&&(W.dataset.focused=""),W});ae.replaceChildren(...S)}let un,yt,Z=()=>{ce(),t==="tv"&&E[b]&&E[b].node.path!==yt&&mn(),un??=requestAnimationFrame(()=>(un=void 0,fn()))},Pe=([f,S,y,x])=>[f+y/2,S+x/2],Y=(f,[S,y],x)=>hn({kind:f,x:S,y,...x});function hn(f){let S=V.call("input",f);return S.opened?.length&&queueMicrotask(()=>S.opened.forEach(y=>h?.(y))),S}function mn(f){yt=E[b].node.path;let[S,y]=l.size,x=E[b].scrolls.at(-1)?.list,A=()=>{let[C,B,K,q]=E[b].box,D=x?Math.max(66,q+12):q;return[C,B-(D-q)/2,K,D]},O=(C,B,K)=>{let{key:q,node:D}=E[b],z=Pe(A()),[On,En,Li,vi]=K;Y("wheel",[Math.min(On+Li-2,Math.max(On+2,z[0])),Math.min(En+vi-2,Math.max(En+2,z[1]))],{dx:C,dy:B}),ce(!1);let bn=E.findIndex(Di=>Di.node.path===D.path);b=Math.max(0,bn>=0?bn:et().indexOf(q))},L=(C,B,K,q)=>B>q-K?C+B/2-(K+q)/2:C<K?C-K:Math.max(0,C+B-q),{scrolls:H}=E[b],U=H.findLast(({axes:C})=>C),W=H.findLast(({axes:C})=>C!=="horizontal");if(U){let[C,,B]=U.box,K=C<=81?0:C,q=C+B>=S-81?S:C+B,D=E[b].role==="tab"?110:80,z=L(A()[0],A()[2],K+D,q-D);Math.abs(z)>1&&O(z,0,U.box)}if(!W)return;let[,Q,,he]=W.box,He=Q<=De+1?0:Q,Ue=Q+he>=y-61?y:Q+he,ie=L(A()[1],A()[3],He+180,Ue-180);if(Math.abs(ie)<=1)return;let _=A()[1];if(!He&&Ue===y&&(f==="up"&&ie<-115||f==="down"&&ie>115)){if(O(0,ie<0?-1e5:1e5,W.box),A()[1]>=Math.max(60,Q)-1&&A()[1]+A()[3]<=y-59)return;O(0,ie-(_-A()[1]),W.box)}else O(0,ie,W.box)}let xt=(f,S="")=>hn({kind:"command",name:f,side:S}).data.reacted,ki=()=>E.findIndex(({role:f,node:S})=>f==="tab"&&S.selected);function wn(){let{role:f,box:S}=E[b];f!=="tab"||S[1]>40||(Y("wheel",Pe([0,0,...l.size]),{dx:0,dy:-1e5}),ce(!1))}function Ti(){if(Et)return V.call("press_key",{key:"escape"});if(t==="tv"&&xt("exit")||V.call("navigate_back").data.reacted)return;if(X)return X.open||kt(!0);let f=t==="tv"?ki():-1;f>=0&&f!==b?(b=f,We(),wn()):m?.()}let Ai={playPause(){if(t!=="tv"||xt("playPause"))return;let f=E.find(({node:S})=>/\/key\/(123|abc)$/.test(S.path));f&&Y("tap",Pe(f.box))},select(){if(!E[b])return;let f=X?.open&&E[b].side&&["tab","link"].includes(E[b].role);Y("tap",Pe(E[b].box)),f&&kt(!1)},menu:Ti,longSelect(){E[b]&&Y("hold",Pe(E[b].box),{held:.6})}};function gn(f){let{role:S,box:y}=E[f]??{};if(S!=="tab"&&S!=="segment")return f;let x=O=>O.role===S&&Math.abs(O.box[1]-y[1])<9,A=E.findIndex(O=>x(O)&&O.node.selected);return A<0?f:A}function kt(f){V.call("input",{kind:"focus",path:X.path+(f?"|side":"|page")}),ce(!1),b=ve(),We(),ce(!1)}function Ni(f){if(["up","down","left","right"].includes(f)){if(t==="watch")return tt(f==="up"?-40:f==="down"?40:0);xt("move",f)&&ce();let S=X?.open&&E[b]?.side,y=E[b]?ci(b,E.map(x=>S&&Ze(x)?[-1e6,-1e6,0,0]:x.box),f,S?[]:on):ve();if(y<0&&X&&(S?f==="right":f==="left"||f==="up")&&kt(!X.open),y<0)return Z();E[b]?.role!==E[y].role&&(y=gn(y)),b=y,We(),ce(!1),wn(),mn(f),We()}else Ai[f]?.();Z()}function tt(f){f&&(Y("crown",[0,0],{by:f}),a.style.setProperty("--turned",(Sn+=f)+"px"),_n?.(Sn),Z())}let Sn=0,_n;if(t==="watch"){let f,S=({clientX:O,clientY:L})=>{let H=n?.(O,L);if(H)return H;let U=e.getBoundingClientRect(),W=U.width/l.size[0];return[(O-U.left)/W,(L-U.top)/W]};e.addEventListener("pointerdown",O=>{if(!O.isPrimary||O.button)return;e.setPointerCapture(O.pointerId);let L=S(O);f={at:L,last:L,moved:!1,used:!1}}),e.addEventListener("pointermove",O=>{if(!f)return;let L=S(O);!f.moved&&Math.hypot(L[0]-f.at[0],L[1]-f.at[1])<6||(f.moved||Y("begin",f.at,{held:0}),f.moved=!0,f.used=Y("move",L,{fromX:f.last[0],fromY:f.last[1]}).data.reacted||f.used,f.last=L,Z())});let y=O=>{if(f){if(f.moved){Y("end",f.last);let[L,H]=[f.last[0]-f.at[0],f.last[1]-f.at[1]],U=Math.abs(H)>Math.abs(L),W=U?H:L;!f.used&&Math.abs(W)>30&&Y("page",f.at,{vertical:U,forward:Ot&&!U?W>0:W<0})}else O.type==="pointerup"&&Y("tap",f.at);f=void 0,Z()}};e.addEventListener("pointerup",y),e.addEventListener("pointercancel",y);let x=O=>(O.preventDefault(),tt(O.deltaY));e.addEventListener("wheel",x,{passive:!1}),a.addEventListener("wheel",x,{passive:!1});let A;a.addEventListener("pointerdown",O=>(A=O.clientY,a.setPointerCapture(O.pointerId))),a.addEventListener("pointermove",O=>{A!==void 0&&(tt((A-O.clientY)*1.5),A=O.clientY)});for(let O of["pointerup","pointercancel"])a.addEventListener(O,()=>A=void 0)}let Ci=!g&&!k||await bt.use({symbols:g,fonts:k});Z(),fn();let Rn=performance.now();setInterval(()=>{let f=performance.now(),S=Math.min(5e3,f-Rn);Rn=f,!(!an||document.hidden)&&(Y("wait",[0,0],{ms:S}),Z())},1e3);let Tt=V.call("get_diagnostics",{}).data.diagnostics?.find(({severity:f})=>f==="error");function Ii(f){return!Et||t!=="tv"?!1:(f==="Backspace"?V.call("press_key",{key:"backspace"}):Y("text",[0,0],{text:f}),Z(),!0)}return{type:Ii,warning:Ci?Tt&&`${Tt.file?.split("/").at(-1)??tn}: ${Tt.message}`:Kt,press:Ni,turn:tt,async use(f){let S=await bt.use(f);return Z(),S},set(f,S){i=S,sn(f),yt=void 0,Z()},set spin(f){_n=f},state:()=>({title:ue,focus:E[b]?.label,parts:et(),problems:V.call("get_diagnostics",{}).data})}}var T=new URLSearchParams(location.search),_t=(n,e)=>e?T.set(n,e):T.delete(n),v=n=>document.querySelector(n),Je=document.documentElement,mi=n=>{let e=T.has(n)&&URL.parse(T.get(n),location.href);return e&&e.origin===location.origin?e.href:void 0},ee=mi("app"),Ce={...Ee,...Fe},F=T.get("on")==="watch"&&!ee?"watch":"tv",zt=!ee&&!T.has("source")&&T.get("sample"),J=zt&&Object.hasOwn(Ce,zt)?zt:void 0;J&&!Ce[J][F]&&(F=F==="tv"?"watch":"tv");var Yt=T.get("device"),$t=Yt?.startsWith(F==="tv"?"apple-tv":"watch")&&st[Yt]?Yt:F==="tv"?"apple-tv":"watch-46",Xe=st[$t];Je.dataset.on=F;Je.style.setProperty("--corner",Xe.corner+"px");for(let n of document.querySelectorAll("nav a")){n.dataset.on===F&&n.setAttribute("aria-current","page");let e=new URLSearchParams(T);e.set("on",n.dataset.on),e.delete("device"),J&&!Ce[J][n.dataset.on]&&e.delete("sample"),n.search=e}document.querySelector("nav").hidden=!!ee;var Ae=v("#stage"),qe=v("#glass"),[wt,gt]=Xe.size;Object.assign(qe.style,{width:wt+"px",height:gt+"px"});function wi(){let{clientWidth:n,clientHeight:e}=Ae,t=F==="tv"?1:2,o=Math.min(Xe.around,Math.min(n,e)*.25),l=Math.min(t,(n-o)/wt,(e-o)/gt);Ae.style.setProperty("--scale",Math.max(.1,l)),Ae.style.setProperty("--width",wt*l+"px"),Ae.style.setProperty("--height",gt*l+"px")}new ResizeObserver(wi).observe(Ae);wi();var hi=v("#status"),Ne=(n,e)=>{hi.textContent=n,hi.toggleAttribute("data-wrong",!!e)};async function us(){let n=document.createElement("iframe");return n.title="TV app",Object.assign(n,{width:wt,height:gt,src:ee}),qe.append(n),await new Promise(e=>n.addEventListener("load",e,{once:!0})),oe.listen(n.contentWindow),n.addEventListener("load",()=>oe.listen(n.contentWindow)),{press:e=>n.contentWindow.appPathTV?.press(e)}}var j,ne,gi=[],oe=Cn(n=>{gi.push(n),Je.dataset.pressed=n,n==="home"?_i():j?.press(n)},n=>!!j?.type?.(n));window.appPathTV={presses:gi,press:n=>(oe.down(n),oe.up(n)),state:()=>j?.state?.(),view:()=>ne?.view};oe.listen(window);for(let n of document.querySelectorAll("[data-press]")){let e=n.dataset.press;n.addEventListener("pointerdown",t=>{t.preventDefault(),n.setPointerCapture(t.pointerId),oe.down(e)});for(let t of["pointerup","pointercancel"])n.addEventListener(t,()=>oe.up(e));n.addEventListener("click",t=>t.detail===0&&(oe.down(e),oe.up(e)))}var Oe=v("#app");async function hs(){let n=await fetch("./apps.json").then(i=>i.ok?i.json():[],()=>[]),e=(i,s)=>{if(!s.length)return;let r=Oe.appendChild(document.createElement("optgroup"));r.label=i;for(let[a,c]of s)r.append(new Option(a,c))},t=i=>Object.entries(Ce).filter(([,s])=>s[i]).map(([s,{name:r}])=>[r,`?on=${i}&sample=${s}`]),o=n.map(({name:i,address:s})=>[i,"?app="+encodeURIComponent(s)]);e("TV",[["Trails, by AppPath","?on=tv"],...t("tv"),...o]),e("Watch",[["Trails, by AppPath","?on=watch"],...t("watch")]);let l=ee?"?app="+encodeURIComponent(T.get("app")):`?on=${F}${J?"&sample="+J:""}`;(T.has("source")||![...Oe.options].some(({value:i})=>i===l))&&Oe.prepend(new Option("Your app",l)),Oe.value=l,T.has("source")&&(Oe.selectedIndex=0)}Oe.addEventListener("change",()=>Jt(Oe.value));function Jt(n){let e=new URLSearchParams(n);for(let t of["scheme","locale","symbols","fonts",...rt])T.get(t)&&e.set(t,T.get(t));location.search=e}hs();var Si=F==="tv"&&!ee&&!T.has("source");v("[data-press=home]").hidden=!Si;function _i(){if(!Si)return;if(J==="home")return j?.press("menu");Jt("?on=tv&sample=home&from="+(J??"trails"))}var ms=n=>Jt(n==="trails"?"?on=tv":"?on=tv&sample="+n);if(Ce[J]?.repo){let{name:n,about:e,repo:t,commit:o,licence:l,lacks:i}=Ce[J],s=v("#from a");s.textContent=n,s.href=`https://github.com/${t}/tree/${o}`,v("#from span").textContent=`: ${e}. By ${t.split("/")[0]}, licence ${l}. Without ${i}.`,v("#from").hidden=!1}var Ie=v("#device");for(let[n,{name:e}]of Object.entries(st))n.startsWith(F==="tv"?"apple":"watch")&&Ie.append(new Option(e,n));Ie.value=$t;Ie.hidden=Ie.options.length<2;var Xt=(n,e)=>{_t(n,e),location.search=T};function Ri(n,e,t){let o=v("#"+n);return o.append(new Option(e,""),...Object.entries(t).map(([l,i])=>new Option(i,l))),o.value=Object.hasOwn(t,T.get(n)??"")?T.get(n):"",o.hidden=!1,o.addEventListener("change",()=>Xt(n,o.value)),o.value}var ws=F==="watch"?Ri("text","Usual text",fi):"",gs=ee?"":Ri("locale","English (US)",xn);Ie.addEventListener("change",()=>Xt("device",Ie.value));var fe,qt=v("#light");qt.hidden=F==="watch"||!!ee;function Zt(n){fe=n==="light"?"light":"dark",qt.textContent=fe==="dark"?"Light":"Dark",j&&(_t("scheme",fe==="light"&&fe),history.replaceState(null,"","?"+T),j.set?.(Le,fe))}Zt(T.get("scheme"));qt.addEventListener("click",()=>Zt(fe==="dark"?"light":"dark"));var Le={...Pt(T),...F==="watch"&&{text:ws}},Oi=()=>Hn(document,Le.filter||"none",qe);Oi();var Ss=ee?rt.filter(n=>n!=="filter"):F==="watch"?["text"]:[];v("#settings").prepend(qn({chosen:Le,without:Ss,change:Ei}));function Ei(n,e){Le[n]=e,_t(n,e),history.replaceState(null,"","?"+T),n==="filter"?Oi():j?.set?.(Le,fe);let t=v(`#settings .rows [name=${n}]`);t?.type==="checkbox"?t.checked=!!e:t&&(t.value=e)}function _s(n){let[,e,t]=/^apppath:(\w+)=([\w/-]*)$/.exec(n)??[];if(!(!e||!Object.hasOwn(Ee,J??""))){if(e==="open"&&J==="home")return ms(t);e==="locale"?Xt(e,t):e==="scheme"?Zt(t):rt.includes(e)&&Ei(e,Pt(new URLSearchParams({[e]:t}))[e])}}var mt={symbols:T.get("symbols")??"",fonts:T.get("fonts")??""};ee?v("[data-packs]").remove():v("#settings").append(zn({chosen:mt,async change(n){Object.assign(mt,n);for(let[e,t]of Object.entries(mt))_t(e,t);history.replaceState(null,"","?"+T),await j?.use?.(mt)?Ne(""):Ne(Kt,!0)}}));v("#safe").addEventListener("click",({currentTarget:n})=>{let e=n.getAttribute("aria-pressed")!=="true";n.setAttribute("aria-pressed",e),v("#edge").hidden=!e});var St=v("#solid");async function Qt(n,e){if(St.setAttribute("aria-pressed",n),v("#looks").hidden=!n,v("#safe").hidden=n,T[n?"set":"delete"]("look","3d"),history.replaceState(null,"","?"+T),!n){ne?.remove(),ne=void 0;return}try{let{createSolid:t}=await import("./solid.js");if(St.getAttribute("aria-pressed")!=="true"||ne)return;v("#edge").hidden=!0,v("#safe").setAttribute("aria-pressed",!1),ne=t({stage:Ae,glass:qe,device:Xe,reduced:()=>matchMedia("(prefers-reduced-motion: reduce)").matches,turn:o=>j?.turn?.(o)}),j&&"spin"in j&&(j.spin=ne.spin),ne.look("front",!0),ne.look("angle",e),Je.dataset.solid="ready"}catch(t){console.error(t),await Qt(!1),Ne("3D needs WebGL, which this browser does not have",!0)}}St.addEventListener("click",()=>Qt(St.getAttribute("aria-pressed")!=="true"));for(let n of document.querySelectorAll("[data-look]"))n.addEventListener("click",()=>ne?.look(n.dataset.look));T.has("source")&&(new EventSource("/swift/changes").onmessage=()=>location.reload());try{j=await(ee?us():ui({glass:qe,placed:(n,e)=>ne?.place(n,e),on:F,id:$t,device:Xe,scheme:F==="watch"?"dark":fe,settings:Le,locale:gs,crown:v("#crown"),address:mi("source"),sample:J,follow:_s,leave:_i,from:Ct.some(([n])=>n===T.get("from"))?T.get("from"):void 0,told:(n,e)=>Ne(`Reading from GitHub\u2026 ${n} of ${e}`),view:T.get("view"),symbols:T.get("symbols"),fonts:T.get("fonts")})),Ne(j.warning??"",j.warning),T.get("look")==="3d"&&await Qt(!0,!0),Je.dataset.screen="ready"}catch(n){Ne(n.message,!0),console.error(n)}
