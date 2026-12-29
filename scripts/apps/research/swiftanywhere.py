"""Prepare an isolated, on-device TCGer test for SwiftAnywhere 0.1.0.

The source directory is read-only. The destination must be a new directory.
Keep the preview offline and run only in a sandbox or a disposable user home.
"""
from pathlib import Path
import hashlib
import json
import os
import re
import shutil
import sys


def replace(s, before, after):
    if before not in s:
        raise ValueError(f'Unexpected source revision. Missing {before!r}')
    return s.replace(before, after)


def search_drawer(form):
    """Keep the real search binding, submit handler and empty-query reset.

    On this SwiftAnywhere target the navigation drawer disappears as results
    arrive. Show the field and keyboard submit action in a SwiftUI glass
    capsule, with Search also available as a button for web keyboards.
    """
    if form not in ('release', 'project', 'binder'):
        raise ValueError('Unknown search form')
    model = form == 'binder'
    prompt = 'Cards, sets, or codes' if form == 'project' else 'Search for cards...'
    action = 'performSearch()' if form == 'project' else 'Task { await performSearch() }'
    query = 'searchModel.query' if model else 'searchText'
    empty = 'searchModel.normalizedQuery.isEmpty' if model else 'searchText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty'
    # The project's binder already calls resetIfQueryIsEmpty on change.
    clear = query + ' = ""'
    if not model:
        clear += '\n                                ' + action
    busy = 'searchModel.isSearching' if model else 'isSearching'
    return f'''                HStack(spacing: 8) {{
                    HStack(spacing: 6) {{
                        Image(systemName: "magnifyingglass")
                            .foregroundStyle(.secondary)
                        TextField("{prompt}", text: ${query})
                            .textFieldStyle(.plain)
                            .submitLabel(.search)
                            .onSubmit {{ {action} }}
                            .autocorrectionDisabled()
                        if !{query}.isEmpty {{
                            Button {{
                                {clear}
                            }} label: {{
                                Image(systemName: "xmark.circle.fill")
                                    .foregroundStyle(.secondary)
                            }}
                            .buttonStyle(.plain)
                            .accessibilityLabel("Clear search")
                            .disabled({busy})
                        }}
                    }}
                    .font(.body)
                    .padding(.horizontal, 12)
                    .frame(height: 40)
                    .glassEffect(.regular, in: Capsule())
                    Button("Search") {{ {action} }}
                        .disabled({empty})
                }}
                .padding(.horizontal)
'''


def scanner_session(text):
    # SwiftAnywhere retains the UIViewController across tab switches, but
    # sends viewDidAppear only when it is first created. Reattach the mock
    # AVFoundation surface when the SwiftUI view becomes visible again.
    # The guarded start/stop operations on the session queue are idempotent.
    pattern = r'(?m)^( +)CardScannerCameraPreview\(controller: viewModel.cameraController\)$'
    text, count = re.subn(pattern, r'\g<0>\n\1    .onAppear { viewModel.cameraController.startRunning() }'
                         r'\n\1    .onDisappear { viewModel.cameraController.stopRunning() }', text)
    if count != 1:
        raise ValueError('Review the scanner presentation in this revision')
    return text


def preview_factories(build):
    """Return verified same-file Swift additions only for the separate test host."""
    if not all(os.environ.get('APPPATH_SWIFT_' + k) == '1' for k in ('EXAMPLES', 'ISOLATED', 'EXPANDED')):
        return {}
    root = Path('dist/new/walk/expanded-preview')
    bundle = json.loads((root / 'summary.json').read_text())['builds'][build]
    source = (root / build / 'AppPathExtraPreviews.swift').read_text()
    files = {}
    for path, item in bundle.get('factories', {}).items():
        # The isolated match picker seeds a fresh model through a same-file
        # extension. Its sessionResults setter stays private in both apps.
        allowed = path in {
            'CardScanner/CardScannerViewModel.swift',
            'Views/Components/CatalogInstallRow.swift',
            'Views/Components/ScannerAssetInstallRow.swift',
        } or re.fullmatch(r'Views/[A-Za-z]+\.swift', path)
        if not allowed or item['source'] != f'{build}/factories/{path}.txt':
            raise ValueError('Unexpected isolated source ' + path)
        data = (root / item['source']).read_bytes()
        digest = hashlib.sha256(data).hexdigest()
        if item['sha256'] != digest or f'// {path} {digest}\n' not in source:
            raise ValueError('Regenerate the isolated Swift inputs for ' + path)
        files[path] = data.decode()
    return files


def append_preview_factory(path, text, factory):
    """Adapt the preview-only match list in the two isolated WASI builds."""
    if path == 'Views/ScannerSessionReviewView.swift' and 'static func isolatedPicker(' in factory:
        # SwiftAnywhere 0.1 measures an unresolved LazyHStack at height zero
        # inside a vertical scroller. Measure both sample buttons immediately.
        # Keep the horizontal ScrollView, Swift's order, spacing and labels.
        # The dev compiler can wrap the spacing value in a design-value call.
        start = 'private struct ScannerMatchPickerView: View {'
        pattern = (r'(?m)^( +)LazyHStack(?=\(alignment: \.top, spacing: [^\n]+\) \{\n'
                   r'\1    ForEach\(Array\(topCandidates\.enumerated\(\)\), id: \\\.element\.id\))')
        before, owner, picker = text.partition(start)
        picker, count = re.subn(pattern, r'\1HStack', picker)
        if not owner or count != 1:
            raise ValueError('Review the isolated scanner match list in this revision')
        text = before + owner + picker
    return text + factory


def preview_root(text, build):
    """Include only the reviewed examples in an opt-in, isolated test build."""
    if os.environ.get('APPPATH_SWIFT_EXAMPLES') != '1':
        return text
    root = Path('dist/new/walk/swift-previews')
    manifest = json.loads((root / 'summary.json').read_text())['builds'][build]
    source = (root / build / 'AppPathPreviews.swift').read_bytes()
    if hashlib.sha256(source).hexdigest() != manifest['sha256']:
        raise ValueError('Regenerate the Swift examples before building')
    # Use an explicit branch. The regular launch always runs the root view
    # and its bootstrap. Previews inherit the on-device environment.
    text = replace(text, '            RootView()', '            appPathContent')
    text = replace(text, '    var body: some Scene {', '''    @ViewBuilder
    private var appPathContent: some View {
        if let key = AppPathPreviews.requestedID {
            AppPathPreviews(id: key)
        } else {
            RootView()
        }
    }

    var body: some Scene {''')
    if os.environ.get('APPPATH_SWIFT_ISOLATED') == '1':
        expanded = os.environ.get('APPPATH_SWIFT_EXPANDED') == '1'
        extra = Path('dist/new/walk') / ('expanded-preview' if expanded else 'extra-previews')
        examples = json.loads((extra / 'summary.json').read_text())['builds'][build]
        more = (extra / build / 'AppPathExtraPreviews.swift').read_bytes()
        if hashlib.sha256(more).hexdigest() != examples['sha256'] or examples['revision'] != manifest['revision']:
            raise ValueError('Rebuild the isolated examples for the same app revision')
        text = replace(text, '            AppPathPreviews(id: key)', '''            if key.hasPrefix("isolated-") {
                AppPathExtraPreviews(id: key)
            } else {
                AppPathPreviews(id: key)
            }''')
        source += b'\n' + more
    return text + '\n' + source.decode()


def body(text, signature, code):
    start = text.index('{', text.index(signature)) + 1
    end = text.index('\n    }', start)
    return text[:start] + '\n        ' + code + text[end:]


def session(root, dashboard):
    app = root / 'TCGerApp.swift'
    text = replace(app.read_text(), '#if DEBUG && targetEnvironment(simulator)', '#if os(WASI)')
    if dashboard:
        text = replace(text, '        #if os(WASI)\n', '''        #if os(WASI)
        UserDefaults.standard.set("true", forKey: "tcgerParityTest")
''')
        view = root / 'Views/RootView.swift'
        view.write_text(replace(view.read_text(), '#if DEBUG && targetEnvironment(simulator)',
                                '#if os(WASI)'))
    else:
        # This control run leaves the first-launch library choice visible.
        text = replace(text, 'if UserDefaults.standard.string(forKey: "tcgerParityTest") == "true" {', 'if true {')
    app.write_text(text.replace('            suite.removePersistentDomain(forName: "TCGerParitySession")\n', '')
                   .replace('            LocalStore.shared.resetLocalData()\n', ''))


def deep_link_observer(text):
    """Let the published request commit before the existing claim checks."""
    return replace(text,
                   '.onReceive(environmentStore.$pendingDeepLinkRequest.dropFirst()) { request in',
                   '.onChange(of: environmentStore.pendingDeepLinkRequest) { _, request in')


def navigation(root):
    """Use equivalent concrete labels and links for this version of the renderer."""
    path = root / 'ContentView.swift'
    text = replace(path.read_text(), '''Tab(value: tab.rawValue) {
                    destination(for: tab)
                } label: {
                    Label(tab.title, systemImage: tab.systemImage)
                        .accessibilityIdentifier(navigationIdentifier(for: tab))
                }''', '''Tab(tab.title, systemImage: tab.systemImage, value: tab.rawValue) {
                    destination(for: tab)
                }''')
    path.write_text(text)
    # Keep the app's row and detail views. Push the destination directly so
    # that SwiftAnywhere need not track the conditional Binding<Bool>.
    path = root / 'Views/DashboardView.swift'
    text = replace(path.read_text(), '''Button {
                    onSelect(collection)
                } label:''', '''NavigationLink {
                    CollectionDetailView(collection: collection, parentProvidesNavigation: true)
                } label:''')
    path.write_text(text)
    path = root / 'Views/CollectionsView.swift'
    text = replace(path.read_text(), '''Button {
            presentCollection(collection, editing: false)
        } label:''', '''NavigationLink {
            CollectionDetailView(collection: collection, parentProvidesNavigation: true)
        } label:''')
    for title, symbol in [('New Binder', 'folder.badge.plus'), ('New Smart Folder', 'wand.and.stars'),
                          ('Import Collection', 'square.and.arrow.down'),
                          ('Collection History', 'clock.arrow.circlepath')]:
        text = replace(text, f'Label("{title}", systemImage: "{symbol}")', f'Text("{title}")')
    path.write_text(text)


def editable_binder(text):
    # Two on-device fixtures store a bundled image name in the URL field.
    # Preserve those unchanged values. Retain validation for every new URL.
    text = replace(text, '        guard let value = editedImageUrl.binderMetadataValue else { return true }',
                   '''        guard let value = editedImageUrl.binderMetadataValue else { return true }
        if value == collection.imageUrl,
           let game = collection.associatedTcg,
           value == LocalStore.cardBack(for: game) { return true }''')
    # The navigation link retains its input value until it is popped. Keep
    # the result from the real repository to display saved edits immediately.
    text = replace(text, '\n    let collection: Collection\n    let parentProvidesNavigation:',
                   '\n    @State private var collection: Collection\n    let parentProvidesNavigation:')
    text = replace(text, '        self.collection = collection\n',
                   '        _collection = State(initialValue: collection)\n')
    text = replace(text, '            cards = updated.cards\n            editedContainerType',
                   '            collection = updated\n            cards = updated.cards\n            editedContainerType')
    return text


def bundled_cover(text):
    text = replace(text, '                if let imageUrl = collection.imageUrl, let url = URL(string: imageUrl) {',
                   '''                if let game = collection.associatedTcg,
                   let cover = LocalStore.cardBack(for: game), cover == collection.imageUrl {
                    Image(cover).resizable().scaledToFill().frame(width: 36, height: 48)
                        .clipShape(RoundedRectangle(cornerRadius: 5))
                        .accessibilityLabel("Binder cover")
                } else if let imageUrl = collection.imageUrl, let url = URL(string: imageUrl) {''')
    return text


def binder_layout(root):
    # The port paints safeAreaBar over the List. Put the same SwiftUI
    # filter view in the containing VStack so the list reserves its height.
    path = root / 'Views/CollectionDetailView.swift'
    text = path.read_text()
    first = text.index('                        .safeAreaBar(edge: .top, spacing: 0) {\n')
    last = text.index('                        .scrollEdgeEffectStyle(.soft, for: .top)', first)
    block = text[first:last].splitlines()
    assert block[-1].strip() == '}'
    text = replace(text[:first]+text[last:], '                        List {\n',
                   '\n'.join(line[4:] for line in block[1:-1]) + '\n                        List {\n')
    text = replace(text, '''                                    Button("Select") {
                                        isSelectMode = true
                                        selectedEntryIds.removeAll()
                                    }''', '''                                    Button {
                                        isSelectMode = true
                                        selectedEntryIds.removeAll()
                                    } label: {
                                        Image(systemName: "checkmark.circle")
                                    }
                                    .accessibilityLabel("Select")''')
    text = editable_binder(text)
    path.write_text(text)

    path = root / 'Views/Components/CollectionCardView.swift'
    text = replace(path.read_text(), '    var showUpdatedDate: Bool = false',
                   '    var showUpdatedDate: Bool = false\n    var showsChevron = true')
    text = bundled_cover(text)
    text = replace(text, '''                Image(systemName: "chevron.right")
                    .font(.caption)
                    .foregroundColor(.secondary)''', '''                if showsChevron {
                    Image(systemName: "chevron.right")
                        .font(.caption)
                        .foregroundColor(.secondary)
                }''')
    path.write_text(text)
    path = root / 'Views/CollectionsView.swift'
    path.write_text(replace(path.read_text(), 'showUpdatedDate: sortOption == .lastEdited',
                            'showUpdatedDate: sortOption == .lastEdited, showsChevron: false'))


def interactions(root):
    # Keep the on-device repository in charge of returning the saved value.
    # The nested links do not deliver the notification to hidden tabs here.
    path = root / 'Views/DashboardView.swift'
    text = replace(path.read_text(), '''                                onSelect: { collection in
                                    selectedCollection = collection
                                }''', '''                                onReturn: {
                                    Task { await loadData(force: true) }
                                }''')
    text = replace(text, '    let onSelect: (Collection) -> Void', '    let onReturn: () -> Void')
    text = replace(text, '''                    CollectionDetailView(collection: collection, parentProvidesNavigation: true)
                } label:''', '''                    CollectionDetailView(collection: collection, parentProvidesNavigation: true)
                        .onDisappear(perform: onReturn)
                } label:''')
    path.write_text(text)
    path = root / 'Views/CollectionsView.swift'
    path.write_text(replace(path.read_text(), '''            CollectionDetailView(collection: collection, parentProvidesNavigation: true)
        } label:''', '''            CollectionDetailView(collection: collection, parentProvidesNavigation: true)
                .onDisappear { Task { await loadCollections(force: true) } }
        } label:'''))

    # Four toolbar items share a narrow pill. Avoid clipping the last label.
    path = root / 'Views/CollectionDetailView.swift'
    text = replace(path.read_text(), '''                                        Button(action: { isEditing = true }) {
                                            Text("Edit")
                                        }''', '''                                        Button(action: { isEditing = true }) {
                                            Image(systemName: "pencil")
                                        }
                                        .accessibilityLabel("Edit")''')
    # SwiftAnywhere allocates one icon slot to a ToolbarItem. Hand it the
    # individual buttons so it can allocate and hit-test all four.
    before = '''                    ToolbarItem(placement: .primaryAction) {
                        if environmentStore.isAuthenticated {
                            HStack(spacing: 12) {
'''
    begin = text.index(before)
    stop = text.index('\n                            }\n                        }\n                    }\n\n                    if isSelectMode {', begin)
    body = text[begin+len(before):stop]
    path.write_text(text[:begin]+'''                    ToolbarItemGroup(placement: .primaryAction) {
                        if environmentStore.isAuthenticated {
''' + '\n'.join(line[4:] for line in body.splitlines()) + text[stop+len('\n                            }'):])
    # The port removes the navigation search field when its first result
    # arrives. Keep a stable field above the results and expose an explicit
    # Search button for the web keyboard. Reuse the app's search algorithm.
    path = root / 'Views/CardSearchView.swift'
    text = replace(path.read_text(), '''        NavigationStack {
            Group {
                if isSearching {''', '''        NavigationStack {
            VStack(spacing: 0) {
''' + search_drawer('project') + '''                supplementalSearchControls
                if isSearching {''')
    text = replace(text, '''            .safeAreaBar(edge: .top, spacing: 0) {
                supplementalSearchControls
            }
''', '')
    text = replace(text, '''            .searchable(
                text: $searchText,
                isPresented: $isSearchPresented,
                prompt: "Cards, sets, or codes"
            )
''', '')
    path.write_text(replace(text, '                DefaultToolbarItem(kind: .search, placement: .bottomBar)\n', ''))


def local_binder_cards(text):
    # Match CardSearchView. A local library can contain cards from games
    # without a separately installed catalog.
    return replace(text, '                        onCardTap: { card in',
                   '''                        includeUninstalledGames: environmentStore.serverConfiguration.isOnDevice,
                        onCardTap: { card in''')


def binder_search(root):
    # This runtime only forwards .text submissions from the search field.
    # Leave the field mounted while the catalog model updates its results.
    path = root / 'Views/AddCardToBinderFromSearchView.swift'
    text = replace(path.read_text(), '''            .searchable(
                text: $searchModel.query,
                placement: .navigationBarDrawer(displayMode: .always),
                prompt: "Search for cards..."
            )
''', '')
    text = replace(text, '''            .onSubmit(of: .search) {
                Task { await performSearch() }
            }
''', '')
    text = replace(text, '                // Search Results', search_drawer('binder') + '                // Search Results')
    path.write_text(local_binder_cards(text))


def wishlist_card_target(text):
    # A dedicated wishlist picker can call the existing single-card action
    # directly. This avoids opening the binder editor on a normal tap.
    text = replace(text, '''                        onCardTap: { card in
                            addSheetCard = card
                        },''', '''                        onCardTap: { card in
                            if let wishlistId = addToWishlistId {
                                Task { await addCardToWishlistDirectly(card: card, wishlistId: wishlistId) }
                            } else {
                                addSheetCard = card
                            }
                        },''')
    # In an offline search, Add All must include the same locally available
    # games as the visible results. Keep the user's search filters intact.
    return replace(text, 'enabledGameRawValues.contains($0.tcg.lowercased()) &&',
                   '(session.configuration.isOnDevice || enabledGameRawValues.contains($0.tcg.lowercased())) &&')


def wishlist_refresh(text):
    return replace(text, '''                CardSearchView(addToWishlistId: wishlist.id, onCardAdded: {
                    Task { await refreshWishlist() }
                })''', '''                CardSearchView(addToWishlistId: wishlist.id, onCardAdded: {
                    Task {
                        await refreshWishlist()
                        onUpdate?()
                    }
                })''')


# Presenters sharing the same overload and view path can reset one another
# before the active sheet enters the screen in SwiftAnywhere 0.1.0. Limit
# this adaptation to the known presenter chains in the pinned project.
PRESENTERS = {
    'SealedInventoryView': 'showingCatalog showingBarcodeScanner scannedProduct actionSheet',
    'CardScannerView': ('scannerAssetPrompt scannerGameChoicePrompt viewModel.latestResult '
                        'viewModel.missedPhoto viewModel.cropRescueRequest viewModel.manualMatchRequest cardToAdd'),
    'SetDetailView': 'wishlistSheetCard addSheetCard wishlistTarget',
    'BinderPageReviewView': 'selectedDetection pageSaveReview',
    'SettingsView': 'showingProfile showingDeleteServerAccount showingExportSheet',
    'ScannerDebugView': 'shareArchive assetDiagnosticsPresentation',
}
ALERTS = {'SettingsView': 8, 'CollectionDetailView': 3, 'PricingSourceSettingsView': 2,
          'RecoveryPointsView': 4}
EXTRA_PRESENTERS = tuple(dict.fromkeys(['SealedInventoryView', 'ScannerSessionControls',
                                       'CollectionsView', *PRESENTERS, *ALERTS]))


def project_presenters(text, name):
    if name == 'ScannerSessionControls':
        # The iPhone popover proposes an unconstrained height to its child.
        # An ideal height leaves the Form painting below the glass and over
        # the shutter. Constrain the scroll viewport to the app's own size.
        pattern = r'(?m)^( +)\.frame\(idealWidth: (.+), idealHeight: (.+)\)$'
        text, count = re.subn(pattern, r'\1.frame(width: \2, height: \3)'
                             r'\n\1.clipShape(RoundedRectangle(cornerRadius: 24, style: .continuous))', text)
        if count != 1:
            raise ValueError('Check the scanner popover frame')
        return text
    if name == 'SealedInventoryView':
        # The offline review uses LocalStore.bundledSealedProducts(). No
        # game catalogue is installed in the disposable WASI instance. Keep
        # its five bundled products visible under All, including in Search.
        text = replace(text, '                environmentStore.enabledGames.contains {',
                       '                (environmentStore.serverConfiguration.isOnDevice && '
                       'environmentStore.enabledGames.isEmpty) || environmentStore.enabledGames.contains {')
    if name == 'CollectionsView':
        for key in ('selectedCollectionIsPresented', 'selectedSmartFolderIsPresented'):
            code = '            .navigationDestination(isPresented: ' + key + ')'
            text = replace(text, code, '            .id("navigation.' + key + '")\n' + code)
    if name in ALERTS:
        # A few bindings have inline builders. Stable source order within
        # this revision also distinguishes those with the same binding name.
        ids = iter(range(1, ALERTS[name] + 1))
        def unique(match):
            return match[1] + f'.id("alert.{name}.{next(ids)}")\n' + match[0]
        text, count = re.subn(r'^( +)\.alert\(', unique, text, count=ALERTS[name], flags=re.MULTILINE)
        if count != ALERTS[name]:
            raise ValueError('Check the alerts in ' + name)
    for key in PRESENTERS.get(name, '').split():
        pattern = r'^( +)\.sheet\((?:isPresented|item): \$' + re.escape(key) + r'\b'
        text, count = re.subn(pattern, lambda m: m[1] + '.id("presentation.' + key + '")\n' + m[0],
                              text, flags=re.MULTILINE)
        if count != 1:
            raise ValueError('Check the sheet binding ' + name + '.' + key)
    return text


def card_sheets(root):
    # SwiftAnywhere 0.1 keys sheets by the presenter's path and the sheet
    # overload. Chained sheets otherwise draw duplicates and route Cancel
    # to a different binding. Give each presenter a stable path.
    for name in ['CollectionsView', 'CollectionDetailView', 'CardSearchView', 'WishlistDetailView']:
        path = root / ('Views/' + name + '.swift')
        text = path.read_text()
        text, count = re.subn(r'^( +)(\.sheet\((?:isPresented|item): \$(\w+))',
                              r'\1.id("presentation.\3")\n\1\2', text, flags=re.MULTILINE)
        if count < 2:
            raise ValueError('Check sheet presenters in ' + name)
        path.write_text(text)

    path = root / 'Views/CardSearchView.swift'
    path.write_text(wishlist_card_target(path.read_text()))
    path = root / 'Views/WishlistDetailView.swift'
    path.write_text(wishlist_refresh(path.read_text()))
    for name in EXTRA_PRESENTERS:
        path, = root.rglob(name + '.swift')
        path.write_text(project_presenters(path.read_text(), name))


def prepare(src, out, dashboard=True, adapt_navigation=True):
    if not (src / 'TCGer.xcodeproj').is_dir():
        raise ValueError('Pass mobile-apps/ios/TCGer from the pinned checkout')
    if src.resolve() in out.resolve().parents:
        raise ValueError('Keep the staged project outside the source directory')
    shutil.copytree(src, out)
    root = out / 'TCGer'

    def patch(name, transform):
        target = root / name
        target.write_text(transform(target.read_text()))

    # Use EXIF orientation values for right and down. The Core Image overlay
    # overload accepting CGImagePropertyOrientation is absent on this target.
    for name in ['CardScanner/BinderPageScanner.swift', 'CardScanner/CardCropper.swift']:
        patch(name, lambda s: replace(s, '.oriented(.right)', '.oriented(forExifOrientation: 6)')
              .replace('.oriented(.down)', '.oriented(forExifOrientation: 3)'))

    # No camera hardware or Apple ML runtime. Report unavailable rather than
    # generating a synthetic embedding, calibration, camera, or prediction.
    def encoder(s):
        s = replace(s, '        modelLoader.isAvailable', '        false')
        s = body(s, 'func embedding(for image:', 'throw EncoderError.modelUnavailable')
        return body(s, 'func embeddings(for images:', 'throw EncoderError.modelUnavailable')

    patch('CardScanner/Embedding/CardEmbeddingEncoder.swift', encoder)
    patch('CardScanner/CardScannerCamera.swift', lambda s:
          replace(body(s, 'private func configurePhotoDimensions(', 'return'),
                  'videoDevice?.activeFormat.supportedMaxPhotoDimensions ?? []', '[]'))
    patch('CardScanner/CardScannerViewModel.swift', lambda s:
          body(s, 'nonisolated private static func cameraIntrinsics(', 'return nil'))

    # Protocol annotations, modifier overloads and Swift-only delegation.
    patch('Views/Components/UnsavedChangesGuard.swift', lambda s:
          s.replace('Dismiss?(presentationController)', 'Dismiss(presentationController)'))
    patch('Views/CollectionGuidesView.swift', lambda s:
          replace(s, '                    prompt: prompt\n', '                    prompt: LocalizedStringKey(prompt)\n'))
    patch('Views/Components/PokemonFoilOverlay.swift', lambda s:
          replace(s, '\n                    .blendMode(.overlay)\n                    .opacity(0.35',
                  '\n                    .compositingGroup().blendMode(.overlay)\n                    .opacity(0.35'))
    patch('Views/PackOpeningWebBridge.swift', lambda s: s + """
extension PackOpeningFetchBridge {
    func userContentController(_ controller: WKUserContentController,
                               didReceive message: WKScriptMessage) async -> (Any?, String?) {
        await withCheckedContinuation { continuation in
            self.userContentController(controller, didReceive: message) { value, error in
                continuation.resume(returning: (value, error))
            }
        }
    }
}
""")
    # App Shortcuts require Siri and real hand-off to iOS.
    patch('Intents/TCGerAppShortcuts.swift', lambda s:
          '#if HAS_NATIVE_APP_INTENTS\n' + s + '\n#endif\n')
    # Select the app's own local test session, never a remote or signed-in
    # account. The root, repositories and all downstream pages stay in Swift.
    session(root, dashboard)
    patch('TCGerApp.swift', lambda s: preview_root(s, 'project'))
    patch('Views/CardScannerView.swift', scanner_session)
    for path, factory in preview_factories('project').items():
        patch(path, lambda s: append_preview_factory(path, s, factory))
    if adapt_navigation:
        navigation(root)
        # OpenCombine publishes the new request before updating the stored ID.
        # Only the project revision checks that ID in claimDeepLinkRequest.
        for observer in ('ContentView.swift', 'Views/CollectionsView.swift', 'Views/WishlistsView.swift'):
            patch(observer, deep_link_observer)
        binder_layout(root)
        interactions(root)
        binder_search(root)
        card_sheets(root)


if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('src', type=Path)
    parser.add_argument('out', type=Path)
    parser.add_argument('--library', action='store_true',
                        help="Leave the initial game library chooser visible")
    parser.add_argument('--original-navigation', action='store_true',
                        help="Use unmodified tab labels, menu labels and binder links")
    options = parser.parse_args()
    prepare(options.src, options.out, dashboard=not options.library,
            adapt_navigation=not options.original_navigation)
