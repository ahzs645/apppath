import SwiftUI

// Matched, local interaction probes using AppPath's public sample records.
// No camera, persistence, live map, or location permission required.
struct ContentView: View {
    @State private var copies = 1
    @State private var saved = false

    var body: some View {
        VStack(spacing: 16) {
            Text("TCGer  /  Favorites Binder").font(.headline)
            Text("Charizard ex  ·  Paldean Fates")
            Text("Copies: \(copies)  ·  $\(42 * copies)")
            HStack {
                Button("Remove") { if copies > 0 { copies -= 1 } }
                #if !PORTABLE
                    .buttonStyle(.glass)
                #endif
                Button("Add copy") { copies += 1 }
                #if !PORTABLE
                    .buttonStyle(.glassProminent)
                #endif
            }
            Divider()
            Text("PGMaps Field  /  Transit").font(.headline)
            Text("N Nechako Rd at Arend Dr")
            Text(saved ? "Stop 180053 saved" : "Stop 180053")
            Button(saved ? "Remove stop" : "Save stop") { saved.toggle() }
            #if !PORTABLE
                .buttonStyle(.glassProminent).tint(.green)
            #endif
            Divider()
            #if !PORTABLE
            ButtonStylesExample()
            #else
            Text("Glass styles unavailable")
            #endif
        }
        .padding()
    }
}
