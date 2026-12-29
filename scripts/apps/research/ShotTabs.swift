import SwiftUI

// Supply the same four tab definitions as MapNavigation.types.ts. The main
// view owns the label so that a changed title requires a complete round trip.
private struct TabBridge: UIViewRepresentable {
    @Binding var selection: String
    func makeCoordinator() -> MapTabsView {
        let result = MapTabsView()
        result.update = { value in selection = value }
        return result
    }
    func makeUIView(context: Context) -> UITabBar {
        let view = context.coordinator
        view.tabs = mapItems
        view.selectedTab = selection
        view.bar.itemPositioning = .fill
        return view.bar
    }
    func updateUIView(_ uiView: UITabBar, context: Context) {
        context.coordinator.selectedTab = selection
    }
}

struct TabTest: View {
    @State private var tab = "explore"
    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            VStack(alignment: .leading, spacing: 16) {
                Text("PGMaps").font(.largeTitle.bold())
                Text("Swift tab test").font(.title2)
                Text("Tap an icon at the bottom. The label updates through the tab bar delegate.").foregroundStyle(.secondary)
                Divider()
                Text("Selected section").font(.caption)
                Text(tab.capitalized).font(.title.bold())
                Divider()
                Text("UIKit checks").font(.headline)
                Text(probeSummary())
            }.padding(24)
            Spacer()
            TabBridge(selection:$tab).frame(height:83)
        }
    }
    @MainActor func probeSummary() -> String {
        let r = actionResults()
        return "Button actions: \(r["buttonCalls"] ?? -1) of 2\nText events: \(r["onEditingEvent"] ?? -1) of 1\nNavigation: \(r["navigation"] ?? -1) of 1"
    }
}
#Preview { TabTest() }
