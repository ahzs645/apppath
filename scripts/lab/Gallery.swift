import SwiftUI

struct ContentView: View {
    @State private var selected = 0

    var body: some View {
        VStack(spacing: 16) {
            Text("Liquid Glass").font(.title.bold())
            HStack {
                Button("Variants") { selected = 0 }
                Button("Containers") { selected = 1 }
                Button("Contrast") { selected = 2 }
            }
            HStack {
                Button("Light & dark") { selected = 3 }
                Button("Icons") { selected = 4 }
                Button("Tint") { selected = 5 }
            }
            Divider()
            if selected == 0 { VariantsExample() }
            if selected == 1 { ContainersExample() }
            if selected == 2 { ContrastExample() }
            if selected == 3 { DynamicAdaptationExample() }
            if selected == 4 { TextAndIconsExample() }
            if selected == 5 { TintedInteractiveExample() }
        }
        .padding()
    }
}
