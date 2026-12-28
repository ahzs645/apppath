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
staged = section(dashboard, 'import SwiftUI', '    @Environment(\\.showingSearch)') + '''
    private var collections: [Collection] { environmentStore.collections }
''' + section(dashboard, '    private var recentCollections:', '        .task {') + '''
    }
''' + section(dashboard, '    private var dashboardContent:', '                    if !hasLoaded') + section(
    dashboard, '                        // Stats Section', '                    }\n                }\n                .padding()'
) + '''
            }
            .padding()
        }
        .navigationTitle("Dashboard")
    }
}
''' + section(dashboard, '// MARK: - Stats Section')
staged = staged.replace('selectedCollection = collection', 'environmentStore.open(collection)')
staged = staged.replace('collections.sortedForDisplay()', 'collections')
(out / 'DashboardView.swift').write_text(staged)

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
