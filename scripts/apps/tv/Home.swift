// AppPath's own Home Screen for a TV. The page says which apps there are, and opens the one that
// is chosen: `apppath:open=trails`. Places and sizes are measured from the Home Screen of tvOS 27.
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

/// What the page said when the Home Screen opened: `app=trails|Trails|figure.hiking|34c759|147a35`.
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
    @Environment(\.isFocused) private var isFocused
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
    @Environment(\.colorScheme) private var scheme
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
    @Environment(\.openURL) private var openURL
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
                ForEach(rows, id: \.first!.id) { row in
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
