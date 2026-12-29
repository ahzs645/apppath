"""Stage TCGer 320fdd093431665e543a8b31ff8a112778ecba46 for offline SwiftAnywhere testing.

The only writes are to a separate scratch tree. Never pass the iOS checkout
as a destination. A fresh WASI instance uses the app's own on-device sample
data option, with USD prices enabled and a Canadian English locale.
"""
from pathlib import Path
import re
import shutil
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from swiftanywhere import (append_preview_factory, body, preview_factories, preview_root,
                           replace, scanner_session, search_drawer)


def isolate_sheets(text):
    # SwiftAnywhere 0.1 identifies sheet presenters by the overload and the
    # view path. Without a unique path it presents three copies of a binder
    # and dispatches later Cancel actions to whichever binding was last.
    def add_id(match):
        space, key = match.group(1), match.group(2) or "selectedCollection"
        return f'{space}.id("presentation.{key}")\n' + match.group(0)

    return re.sub(r'^( +)\.sheet\((?:(?:isPresented|item): \$(\w+)|(?=\n))',
                  add_id, text, flags=re.MULTILINE)


def large_title_search(text):
    text, count = re.subn(
        r'(\.navigationTitle\("[^"]+"\))\n( +)\.searchable\(\n'
        r' +text: \$searchText,\n +placement: \.navigationBarDrawer\(displayMode: \.always\),\n'
        r' +prompt: ("[^"]+")\n +\)',
        r'.storeSearchable(text: $searchText, prompt: \3)\n\2\1', text)
    if count != 1:
        raise ValueError("Unexpected search view")
    return text


def card_search(text):
    # The .search submission handler is never called on this target. Both
    # forms have their own async performSearch. Route a stable text field
    # and an explicit button to that same implementation.
    start = text.index('            .searchable(\n                text: $searchText,')
    bar = text.index('            .safeAreaBar(edge: .top, spacing: 0) {\n', start)
    end = text.index('            }\n            .scrollEdgeEffectStyle(.soft, for: .top)', bar)
    submit = '''            .onSubmit(of: .search) {
                Task { await performSearch() }
            }
'''
    after = text.index(submit, end) + len(submit)
    controls = text[text.index('\n', bar) + 1:end]
    return replace(text[:start] + text[after:], '                // Search Results\n',
                   search_drawer('release') + controls + '                // Search Results\n')


def binder_detail(text):
    # Reserve the filter's true height. safeAreaBar is painted over List on
    # this runtime. Its hit area would otherwise cover the binder heading.
    first = text.index('                        .safeAreaBar(edge: .top, spacing: 0) {\n')
    last = text.index('                        .scrollEdgeEffectStyle(.soft, for: .top)', first)
    bar = text[first:last].splitlines()
    assert bar[-1].strip() == "}"
    # Preserve the system gap between the search drawer and this filter.
    # The title, total and every card share the same seven-point inset.
    bar_view = replace('\n'.join(line[4:] for line in bar[1:-1]),
                       '.padding(.horizontal)', '.padding(.horizontal)\n                            .padding(.top, 7)')
    text = replace(text[:first] + text[last:], '                        List {\n',
                   bar_view + '\n                        List {\n')
    # The name remains the first heading in the sheet. UIKit suppresses the
    # principal title when it cannot fit alongside the edit and add buttons.
    text = replace(text, '''                    ToolbarItem(placement: .principal) {
                        Text(collection.name)
                            .font(.headline)
                    }

''', '')
    text = replace(text, '                            HStack(spacing: 12) {\n                                if isSelectMode {',
                   '                            HStack(spacing: 8) {\n                                if isSelectMode {')
    return replace(text, '                                    .disabled(cards.isEmpty)',
                   '                                    .fixedSize()\n                                    .disabled(cards.isEmpty)')


def set_rows(text):
    # Keep NavigationLink at the root of the list cell. In this renderer
    # a padded link is nested in another row: its chevron and hit area are
    # lost and the second row draws a solid background across the screen.
    first = text.index('                                    .padding(.horizontal, 14)\n')
    last = text.index('                                    .swipeActions(', first)
    text = text[:first] + '''                                    .listRowInsets(
                                        EdgeInsets(top: 15, leading: 30, bottom: 15, trailing: 30)
                                    )
                                    .listRowSeparator(.hidden)
                                    .listRowBackground(
                                        RoundedRectangle(cornerRadius: 14, style: .continuous)
                                            .fill(Color(.secondarySystemGroupedBackground))
                                            .padding(.horizontal, 16)
                                            .padding(.vertical, 5)
                                            .background(Color(.systemGroupedBackground))
                                    )
''' + text[last:]
    # A context menu wraps the link on this target, hiding the automatic
    # disclosure glyph. Keep the menu and draw that glyph inside the link.
    text = replace(text, '''            Spacer()
        }
        .padding(.vertical, 4)
    }
}

private struct GameSectionHeader''', '''            Image(systemName: "chevron.right")
                .font(.caption.weight(.semibold))
                .foregroundStyle(.tertiary)
                .accessibilityHidden(true)
        }
        .padding(.vertical, 4)
    }
}

private struct GameSectionHeader''')
    # Reserve the same gutter beside the disclosure accessory as UIKit.
    text = replace(text, '                    .tint(ownedCount >= progressTotal ? .green : gameBrandColor)',
                   '                    .tint(ownedCount >= progressTotal ? .green : gameBrandColor)\n'
                   '                    .padding(.trailing, 15)')
    return replace(text, '                                GameSectionHeader(tcg: tcg)',
                   '''                                GameSectionHeader(tcg: tcg)
                                    .font(.body.weight(.semibold))
                                    .padding(.leading, 4)
                                    .padding(.top, tcg == groupedSets.first?.0 ? 22 : 0)''')


def route_binder(text):
    # Match the control row's lower edge with the one-point taller buttons.
    text = replace(text, '        .padding(.vertical, 8)',
                   '        .padding(.top, 8)\n        .padding(.bottom, 7)')
    return replace(text, '            environmentStore.updateWidgetData(collections: collections)',
                   '''            if StorePreviewRoute.openFavorites,
               let selected = collections.first(where: { $0.id == "sample-binder-1" }) {
                StorePreviewRoute.openFavorites = false
                selectedCollection = selected
            }
            environmentStore.updateWidgetData(collections: collections)''')


def wishlist_insets(text):
    # The grouped list uses 20-point outer margins on a large iPhone. Its
    # accessory is inset independently of the leading game marker.
    text = replace(text, '.listStyle(.insetGrouped)',
                   '.listStyle(.insetGrouped)\n                .padding(.horizontal, 4)')
    text = replace(text, '.navigationTitle("Wishlists")',
                   '.background(Color(.systemGroupedBackground).ignoresSafeArea())\n'
                   '        .navigationTitle("Wishlists")')
    first = text.index("private struct WishlistRow: View")
    row = replace(text[first:], 'HStack(spacing: 12)', 'HStack(spacing: 8)')
    row = replace(row, '                .frame(width: 12, height: 12)',
                  '                .frame(width: 12, height: 12)\n                .padding(.trailing, 4)')
    return text[:first] + replace(row, '        .padding(.vertical, 4)',
                                  '        .padding(.leading, 4)\n        .padding(.trailing, 1)\n'
                                  '        .padding(.vertical, 4)')


def prepare(project, dest):
    project, dest = project.resolve(), dest.resolve()
    if not (project / "TCGer.xcodeproj").is_dir() or (dest.is_relative_to(project)
                                                       or project.is_relative_to(dest)):
        raise ValueError("Pass the TCGer iOS project and a separate staging directory")
    if dest.exists() and not (dest / ".store-ios").is_file():
        raise ValueError("Refusing to overwrite an unrelated directory")
    shutil.copytree(project, dest, dirs_exist_ok=True)
    (dest / ".store-ios").touch()
    root = dest / "TCGer"

    def patch(path, transform):
        f = root / path
        f.write_text(transform(f.read_text()))

    # The same code path as ServerSetupView.finishOnDeviceSetup(), followed by
    # the unmodified RootView bootstrap. No account or request is required.
    patch("TCGerApp.swift", lambda t: replace(t,
        "@StateObject private var environmentStore = EnvironmentStore()",
        """@StateObject private var environmentStore: EnvironmentStore = {
        let environment = EnvironmentStore()
        environment.serverConfiguration = .onDevice
        environment.showPricing = true
        environment.enableLocalSession(force: true)
        LocalStore.shared.loadSampleData()
        return environment
    }()""").replace("RootView()", 'RootView().environment(\\.locale, Locale(identifier: "en_CA"))'))

    patch("TCGerApp.swift", lambda t: preview_root(t, "release"))
    patch("Views/CardScannerView.swift", scanner_session)
    for path, factory in preview_factories("release").items():
        patch(path, lambda s: append_preview_factory(path, s, factory))
    # Use the available Core Image overload. There is no Apple Core ML runtime
    # in WASI, so propagate the same modelUnavailable state as an unbundled
    # model on the device. No synthetic predictions or camera frames.
    patch("CardScanner/CardCropper.swift", lambda t:
          replace(t, ".oriented(.right)", ".oriented(forExifOrientation: 6)"))
    patch("CardScanner/Embedding/CardEmbeddingEncoder.swift", lambda t:
          body(replace(t, "        modelLoader.isAvailable", "        false"),
               "func embedding(for image:", "throw EncoderError.modelUnavailable"))
    patch("Views/Components/PokemonFoilOverlay.swift", lambda t:
          replace(t, "\n                    .blendMode(.overlay)\n                    .opacity(0.35",
                  "\n                    .compositingGroup().blendMode(.overlay)\n                    .opacity(0.35"))

    # The generated OptionSet.insert is unavailable on WASI. Use the same
    # single accessibility trait without constructing an OptionSet literal.
    patch("Views/Components/GamePicker.swift", lambda t:
          replace(t, "selection == game ? [.isSelected] : []", "selection == game ? .isSelected : []"))
    support = Path(__file__).with_name("PreviewSupport.swift").read_text()
    patch("ContentView.swift", lambda t:
          replace(t, "@State private var selectedTab = AppTab.home.rawValue",
                  "@State private var selectedTab = StorePreviewRoute.initialTab.rawValue")
          + "\n" + support)
    patch("Views/CollectionsView.swift", route_binder)
    patch("Views/CollectionDetailView.swift", binder_detail)
    for name in ["CardSearchView", "AddCardToBinderFromSearchView"]:
        patch("Views/" + name + ".swift", card_search)
    for name in ["CollectionsView", "SetBrowserView", "WishlistsView"]:
        patch("Views/" + name + ".swift", large_title_search)
    patch("Views/SetBrowserView.swift", set_rows)
    patch("Views/WishlistsView.swift", wishlist_insets)
    # Inside List a second measurement pass shrinks even the single-digit
    # value from 20 to 15 points. Use the intrinsic numeric label width.
    patch("Views/Components/CollectionStatsCard.swift", lambda t:
          replace(t, '                .minimumScaleFactor(0.75)',
                  '                .fixedSize(horizontal: true, vertical: false)'))
    for name in ["CollectionsView", "CollectionDetailView", "CardSearchView", "WishlistsView",
                 "WishlistDetailView", "SetDetailView", "AddCardToBinderFromSearchView",
                 "SealedInventoryView"]:
        patch("Views/" + name + ".swift", isolate_sheets)
    return root


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("project", type=Path)
    parser.add_argument("dest", type=Path)
    args = parser.parse_args()
    prepare(args.project, args.dest)
