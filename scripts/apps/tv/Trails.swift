// AppPath's own sample for a TV and a watch: one file with a part for each system. The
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
                            Text("\(trail.kilometres, specifier: "%.1f") km").font(.footnote).foregroundStyle(.secondary)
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
                Text("\(walked, specifier: "%.1f") of \(trail.kilometres, specifier: "%.1f") km").font(.headline)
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
                Text("\(trail.kilometres, specifier: "%.1f") km").font(.caption).foregroundStyle(.secondary)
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
                Text("\(trail.kilometres, specifier: "%.1f") km").font(.title3).foregroundStyle(.secondary)
                Text(trail.about)
                HStack(spacing: 30) {
                    Button(walks == 0 ? "Start" : "Walked \(walks)") { walks += 1 }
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
