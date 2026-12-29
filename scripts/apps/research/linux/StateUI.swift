import StateUI

/// Port of scripts/lab/ContentView.swift using StateUI's own Web controls.
struct MainPage: View {
    @State private var copies = 1
    @State private var saved = false

    private let ink = Color(light: Color(hex: 0x1B2D36), dark: Color(hex: 0xF4F9FF))
    private let muted = Color(light: Color(hex: 0x4A646D), dark: Color(hex: 0xB7C6CB))
    private let tile = Color(light: Color(hex: 0xF1F5F7), dark: Color(hex: 0x1B2934))
    private let green = Color(hex: 0x086755)

    var body: some View {
        VStack {
            VStack {
                Text("AppPath").fontSize(34).fontWeight(.bold).textColor(ink)
                Text("StateUI for the web").fontSize(16).textColor(muted)
            }.spacing(4)

            VStack {
                Text("TCGer  /  Favorites Binder").fontSize(18).fontWeight(.bold).textColor(ink)
                Text("Charizard ex  ·  Paldean Fates").fontSize(16).textColor(muted)
                Text("Copies: \(copies)  ·  $\(42 * copies)")
                    .fontSize(24).fontWeight(.semibold).textColor(ink)
                HStack {
                    Button("Remove")
                        .accessibilityIdentifier("cards.remove")
                        .isEnabled(copies > 0)
                        .onClicked { if copies > 0 { copies -= 1 } }
                        .background(Color(light: Color(hex: 0xDBE7EF), dark: Color(hex: 0x364659)))
                        .textColor(ink).height(46)
                    Button("Add copy")
                        .accessibilityIdentifier("cards.add")
                        .onClicked { copies += 1 }
                        .background(Color(hex: 0x175FAD)).height(46)
                }.spacing(12)
            }.spacing(18).padding(20).background(tile).shape(.roundedRectangle(20))

            VStack {
                Text("PGMaps Field  /  Transit").fontSize(18).fontWeight(.bold).textColor(ink)
                Text("N Nechako Rd at Arend Dr").fontSize(16).textColor(muted)
                Text(saved ? "Stop 180053 saved" : "Stop 180053")
                    .fontSize(22).fontWeight(.semibold).textColor(ink)
                Button(saved ? "Remove stop" : "Save stop")
                    .accessibilityIdentifier("transit.toggle")
                    .onClicked { saved.toggle() }
                    .background(green).height(46)
            }.spacing(18).padding(20).background(tile).shape(.roundedRectangle(20))
        }
        .spacing(22)
        .verticalAlignment(.center)
        .padding(19)
        .pageTitle("Renderer test")
    }
}
