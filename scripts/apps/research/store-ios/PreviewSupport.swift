// This file is appended only to the staged ContentView.swift.
import Foundation

@MainActor
enum StorePreviewRoute {
    private static let requested = ProcessInfo.processInfo.environment["APPPATH_STORE_ROUTE"]

    static var initialTab: AppTab {
        switch requested {
        case "tcger-collections", "tcger-binder": return .collections
        case "tcger-sets": return .sets
        case "tcger-wishlists": return .wishlists
        default: return .home
        }
    }

    // Consume once, after the real on-device repository supplies the binder.
    // Dismissal, refresh and later tab changes must leave this sheet closed.
    static var openFavorites = requested == "tcger-binder"
}

// SwiftAnywhere 0.1.0 forces a compact title when it sees a search drawer.
// Preserve the large title and the app's own search binding with a SwiftUI
// text field in the same position as that drawer.
private struct StoreSearchField: View {
    @Binding var text: String
    let prompt: String
    @FocusState private var focused: Bool

    var body: some View {
        HStack(spacing: 10) {
            HStack(spacing: 8) {
                Image(systemName: "magnifyingglass")
                    .foregroundStyle(.secondary)
                TextField(prompt, text: $text)
                    .textFieldStyle(.plain)
                    .focused($focused)
                    .autocorrectionDisabled()
                    .submitLabel(.search)
                    .onSubmit { focused = false }
                if !text.isEmpty {
                    Button {
                        text = ""
                    } label: {
                        Image(systemName: "xmark.circle.fill")
                            .foregroundStyle(.secondary)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Clear search")
                }
            }
            .font(.body)
            .padding(.horizontal, 12)
            .frame(height: 44)
            .background(Color.primary.opacity(0.07), in: Capsule())
            if focused {
                Button("Cancel") {
                    text = ""
                    focused = false
                }
            }
        }
        .padding(.horizontal, 20)
        .padding(.top, 1)
        .padding(.bottom, 15)
    }
}

extension View {
    func storeSearchable(text: Binding<String>, prompt: String) -> some View {
        VStack(spacing: 0) {
            StoreSearchField(text: text, prompt: prompt)
            self
        }
    }
}
