"""Stage the pinned iOS views, swapping the session and image cache for local fixtures."""
from pathlib import Path
import sys

source, out = map(Path, sys.argv[1:])
views = source / 'Views'
components = views / 'Components'


def section(text, start, end=None):
    i = text.index(start)
    return text[i:] if end is None else text[i:text.index(end, i)]


# Keep the dashboard hierarchy, stats, binder rows and selection callbacks.
# The preview has a ready, in-memory collection. No requests or notifications.
dashboard = (views / 'DashboardView.swift').read_text()
search = section(dashboard, '                    ToolbarItem(placement: .primaryAction)',
                 '                }\n            }\n            .refreshable')
search = search.replace('showingSearch.wrappedValue = true', 'environmentStore.searching = true')
search = search.replace('.accessibilityIdentifier(ParityControlID.actionSearch)',
                        '.buttonStyle(GlassTool(icon: true)).accessibilityLabel("Search Cards")')
staged = section(dashboard, 'import SwiftUI', '    @Environment(\\.showingSearch)') + '''
    private var collections: [Collection] { environmentStore.collections }
''' + section(dashboard, '    private var recentCollections:', '        .task {') + '''
    }
''' + section(dashboard, '    private var dashboardContent:', '                    if !hasLoaded') + section(
    dashboard, '                        // Stats Section', '                    }\n                }\n                .padding()'
) + '''
            }
            .padding()
            .padding(.bottom, environmentStore.usesMaterialBar ? 96 : 0)
        }
        .scrollEdgeEffectStyle(.soft, for: .top)
        .navigationTitle("Dashboard")
        .toolbar {
''' + search + '''
        }
    }
}
''' + section(dashboard, '// MARK: - Stats Section')
staged = staged.replace('selectedCollection = collection', 'environmentStore.open(collection)')
staged = staged.replace('collections.sortedForDisplay()', 'collections')
(out / 'DashboardView.swift').write_text(staged)

# The source's own modifiers, repeated in the staged shell.
assert '.scrollEdgeEffectStyle(.soft, for: .top)' in dashboard
assert '.tabBarMinimizeBehavior(.onScrollDown)' in (source / 'ContentView.swift').read_text()

# TCGer's haptics, and the About row which uses two of them.
(out / 'HapticManager.swift').write_text((source / 'Utils/HapticManager.swift').read_text())
settings = (source / 'SettingsView.swift').read_text()
(out / 'VersionRow.swift').write_text('''import SwiftUI

struct VersionRow: View {
    @State private var versionTapCount = 0
    @State private var developerToolsUnlocked = false
''' + section(settings, '    private static let versionTapsToUnlock', '    private static let privacyPolicyURL')
    + section(settings, '    private func registerVersionTap()', '    private func hideDeveloperTools()') + '''
    var body: some View {
        Button(action: registerVersionTap) {
            HStack {
                Text("Version")
                Spacer()
                Text(developerToolsUnlocked ? "Developer tools on" : "1.0.0").foregroundColor(.secondary)
            }.padding().contentShape(Rectangle())
        }.buttonStyle(.plain)
    }
}
''')

stats = (components / 'CollectionStatsCard.swift').read_text()
card = (components / 'CollectionCardView.swift').read_text()
strip = (components / 'CardPreviewStrip.swift').read_text()
# Local binders have no remote covers or update timestamps.
(out / 'Binder.swift').write_text(
    section(card, 'import SwiftUI', '                if let imageUrl')
    + section(card, '                Image(systemName: "chevron.right")', '            if showUpdatedDate')
    + section(card, '        }\n        .padding()\n        .background', '    private func formatRelativeDate')
    + '}\n' + section(stats, 'struct StatItem:', '#Preview')
    + section(strip, 'struct CardPreviewStrip:', 'struct CardPreviewImage:')
    + section(strip, 'struct EmptyPreviewPlaceholder:', '#Preview')
)
tabs = (source / 'Models/AppTab.swift').read_text()
(out / 'AppTab.swift').write_text(section(tabs, 'enum AppTab:', '    var subtitle:') + '}\n')

# Use TCGer's real text fields, color grid and fixed palette. The editor owns
# only its draft and submit action. The app's backend stays outside the preview.
colors = (source / 'Utils/ColorExtensions.swift').read_text()
grid = (components / 'ColorPickerGrid.swift').read_text()
# In UIKitWeb the outer group's label replaces each button's accessible
# name. Keep TCGer's 18 individual labels and the form section header.
grid = grid.replace('        .accessibilityLabel("Color")\n', '')
fields = (components / 'NameDescriptionColorFields.swift').read_text()
palette = section(colors, '    static let binderColors:', '    // Helper function')
assert palette.count('Color(hex:') == 18
(out / 'BinderForm.swift').write_text(
    'import UIKit\n' + section(grid, 'import SwiftUI', '#Preview')
    + section(fields, 'struct NameDescriptionColorSections:')
    + '\nextension Color {\n' + palette + '}\n'
)
