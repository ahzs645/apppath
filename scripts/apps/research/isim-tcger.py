"""A separate offline TCGer port for the Linux isim 0.36.0 SDK.

Only writes to a fresh copy. The original iOS project and the SwiftAnywhere
port stay independent. Use the local sample account in a temporary device.
"""
import argparse
import importlib.util
import json
import os
from pathlib import Path
import re
import shutil
import subprocess

from swiftanywhere import (body, replace, editable_binder, bundled_cover,
                           local_binder_cards, wishlist_card_target, wishlist_refresh)

BASE = Path(__file__).resolve().parent
FLAGS = ['-default-isolation','MainActor']
for flag in ('NonisolatedNonsendingByDefault', 'InferIsolatedConformances',
             'GlobalActorIsolatedTypesUsability', 'DisableOutwardActorInference',
             'InferSendableFromCaptures'):
    FLAGS.extend(['-enable-upcoming-feature', flag])


def stage(source, target):
    if source.resolve() in target.resolve().parents or target.exists():
        raise ValueError('Use a new directory outside the original project')
    shutil.copytree(source, target)
    app = target / 'TCGer'
    files = {p.stem:p for p in app.rglob('*.swift')}
    changed = set()

    def update(name, fn):
        path = files[name]
        original = path.read_text()
        result = fn(original)
        if original == result:
            raise ValueError('Check the source revision of ' + name)
        path.write_text(result)
        changed.add(str(path.relative_to(app)))

    def sub(name, old, new):
        update(name, lambda text: replace(text, old, new))

    shutil.copyfile(BASE/'linux/IsimExtras.swift',app/'AppPathExtras.swift')
    # Use the app's explicit sample startup. Each launch uses its own clean HOME.
    sub('TCGerApp','        if UserDefaults.standard.string(forKey: "tcgerParityTest") == "true" {',
        '        UserDefaults.standard.set("true", forKey: "tcgerParityTest")\n        if true {')
    sub('TCGerApp','            suite.removePersistentDomain(forName: "TCGerParitySession")\n','')
    # The parity session hides prices. The Linux guest can finish reading
    # the local sample's default (on) after that session first appears.
    # Seed the same preference through the app API before either view loads.
    sub('TCGerApp','            LocalStore.shared.loadSampleData()', '''            LocalStore.shared.loadSampleData()
            _ = LocalStore.shared.updateUserPreferences(
                showCardNumbers: nil, showPricing: false, enabledYugioh: nil, enabledMagic: nil,
                enabledPokemon: nil, enabledOnepiece: nil, enabledLorcana: nil, enabledDragonball: nil,
                defaultGame: nil, focusedSetOrder: nil, setCompletionMode: nil)''')
    sub('TCGerApp','            environment.serverConfiguration = .onDevice',
        '            environment.showPricing = false\n            environment.serverConfiguration = .onDevice')
    sub('ContentView','''Tab(value: tab.rawValue) {
                    destination(for: tab)
                } label: {
                    Label(tab.title, systemImage: tab.systemImage)
                        .accessibilityIdentifier(navigationIdentifier(for: tab))
                }''','''Tab(tab.title, systemImage: tab.systemImage, value: tab.rawValue) {
                    destination(for: tab)
                }''')
    # The SDK returns arrays of VNObservation. Restore the declared types
    # without assuming that a scanner, camera or live model is present.
    for name in ('CardCropper','BinderPageScanner','MagicPerceptualHashScannerStrategy',
                 'CardTitleOCR','CollectorNumberOCR'):
        observation = 'VNRecognizedTextObservation' if name.endswith('OCR') else 'VNRectangleObservation'
        update(name, lambda s: re.sub(r'\b(\w*[Rr]equest)\.results\b',r'(\1.results as? ['+observation+'])',s))
    sub('CardScannerCamera','AVCaptureDevice.maxAvailableTorchLevel','device.maxAvailableTorchLevel')
    sub('CardScannerViewModel','String(kCGImagePropertyOrientation)','"Orientation"')
    sub('CardIndexMetadataStore','data.range(of: $0) != nil','data.contains($0)')
    def encoder(text):
        text=replace(text,'        modelLoader.isAvailable','        false')
        for signature in ['func embedding(for image:', 'func embeddings(for images:']:
            text=body(text, signature,'throw EncoderError.modelUnavailable')
        return text
    update('CardEmbeddingEncoder', encoder)
    update('TCGerAppShortcuts', lambda s:'#if NATIVE_APP_INTENTS\n'+s+'\n#endif\n')
    # The disposable test device has no iPhone data-protection class.
    for name in ('PackSimulationStore','InventoryOperations','BinderPageRecovery'):
        sub(name,'[.atomic, .completeFileProtectionUntilFirstUserAuthentication]', '[.atomic]')
    # Break up large expressions that hit the Swift solver's limit.
    sub('APIService+Portfolio','let games = Dictionary(grouping: allCards, by: { $0.tcg }).map { tcg, cards in',
        'let groups = Dictionary(grouping: allCards, by: { $0.tcg })\n            let games: [CollectionValueBreakdown.GameValue] = groups.map { tcg, cards in')
    sub('CollectionCSVImporter','return [\n            row.binderName?.lowercased()', 'let fields: [String] = [\n            row.binderName?.lowercased()')
    sub('CollectionCSVImporter',r'''].map { "\($0.utf8.count):\($0)" }.joined()''', r''']
        return fields.map { "\($0.utf8.count):\($0)" }.joined()''')
    sub('GamePackageStore','[(search ?? true, "Search"),', 'let flags: [(Bool, String)] = [(search ?? true, "Search"),')
    sub('GamePackageStore','\n                .compactMap { $0.0 ? $0.1 : nil }','\n            return flags.compactMap { $0.0 ? $0.1 : nil }')
    sub('LocalStore','rows.append(\n                        [\n                            card.tcg,','let fields: [String] = [\n                            card.tcg,')
    sub('LocalStore','].map(escape).joined(separator: ",")\n                    )',']\n                    rows.append(fields.map(escape).joined(separator: ","))')
    for name in ('AnalyticsView','PricesView','TradesView'):
        update(name,lambda s:re.sub(r'\\\(([\w.]+), specifier: "([^"]+)"\)',r'\\(String(format: "\2", \1))',s))
    sub('GradingWorkspaceView', 'ForEach($outcomes) { $outcome in\n                    GradingOutcomeEditor(outcome: $outcome, currency: currency, computed: result?.rows.first(where: { $0.id == outcome.id }))',
       r'''ForEach(outcomes.indices, id: \.self) { i in
                    GradingOutcomeEditor(outcome: $outcomes[i], currency: currency, computed: result?.rows.first(where: { $0.id == outcomes[i].id }))''')
    sub('GradingWorkspaceView','value: Binding(get: { outcome.price }, set: { outcome.price = $0; outcome.source = "manual"; outcome.confidence = nil }), format: .number',
        'text: Binding(get: { outcome.price.map { String($0) } ?? "" }, set: { outcome.price = Double($0); outcome.source = "manual"; outcome.confidence = nil })')
    sub('GradingWorkspaceView','value: $outcome.population, format: .number',
        'text: Binding(get: { outcome.population.map { String($0) } ?? "" }, set: { outcome.population = Int($0) })')
    sub('LibraryOperationsView', 'func roundingMode() -> Decimal.RoundingMode', 'func roundingMode() -> NSDecimalNumber.RoundingMode')
    sub('LibraryOperationsView', 'Decimal(string: total).flatMap { amount in','Decimal(string: total).flatMap { amount -> Int? in')
    sub('LibraryOperationsView','return rounded.intValue','return rounded.integerValue')
    sub('PackOpeningWebBridge', 'configuration.preferences.inactiveSchedulingPolicy = .none','configuration.preferences.inactiveSchedulingPolicy = 0')
    sub('PackSelectionSheet', '.contentShape(.rect)', '.contentShape(Rectangle())')
    # Swift 6.2.4 crashes in the optional interactive glare shader's body.
    # Retain the card itself, omitting only the decorative foil overlay.
    update('PokemonFoilLayers', lambda s: '#if NATIVE_FOIL\n'+s+'\n#endif\n')
    update('PokemonFoilOverlay', lambda s:body(s,'var body: some View','EmptyView()'))
    # In this SDK CGFloat is a typealias of Double. Keep a single property.
    sub('PokemonFoilMath','extension CGFloat {\n    var clampedToUnit: CGFloat { clampValue(self, min: 0, max: 1) }\n}\n','')
    sub('SmartFolderEditorSheet','ForEach($rules) { $rule in',r'ForEach(rules.indices, id: \.self) { position in')
    sub('SmartFolderEditorSheet','rule: $rule,','rule: $rules[position],')
    # Bundled covers are names of local assets. Keep the validation rule
    # for every newly entered URL and show saved edits without reopening.
    update('CollectionDetailView', editable_binder)
    update('CollectionCardView', bundled_cover)
    update('AddCardToBinderFromSearchView', local_binder_cards)
    update('CardSearchView', wishlist_card_target)
    update('WishlistDetailView', wishlist_refresh)
    # The medium sheet keeps its form behind the software keyboard.
    sub('WishlistsView','.presentationDetents([.medium, .large])','.presentationDetents([.large])')

    # isim 0.36 corrupts String arguments crossing the unisolated async
    # callback from this SwiftUI sheet. Both the form and its consumers
    # run on the main actor. Preserve that isolation on the closure types
    # so the original repositories and persistence checks stay in use.
    sub('CreateBinderSheet','let onCreate: (','let onCreate: @MainActor (')
    sub('CreateBinderSheet','onCreate: @escaping (','onCreate: @escaping @MainActor (')
    sub('CreateBinderSheet','onCreateWithPresentation: @escaping (',
        'onCreateWithPresentation: @escaping @MainActor (')
    sub('BinderPickerMenu','var onCreate: ((String,','var onCreate: (@MainActor (String,')
    sub('AddCardToBinderSheet','let onAdd: (Card,','let onAdd: @MainActor (Card,')
    sub('AddCardToBinderSheet','onAdd: @escaping (Card,','onAdd: @escaping @MainActor (Card,')

    # The post-write completion only refreshes the current binder. Reload
    # it from the repository after any successful add, avoiding an extra
    # async String argument that crashes isim when comparing binder IDs.
    picker = 'AddCardToBinderFromSearchView'
    sub(picker,'let onCardAdded: (String) async','let onCardAdded: @MainActor () async')
    sub(picker,'onCardAdded: @escaping (String) async -> Void = { _ in }',
        'onCardAdded: @escaping @MainActor () async -> Void = {}')
    sub(picker,'await onCardAdded(binderId)','await onCardAdded()')
    sub(picker,'                    onCardAdded: onCardAdded',
        '                    onCardAdded: { _ in await onCardAdded() }')
    sub('CollectionDetailView','''                    AddCardToBinderFromSearchView(binderId: collection.id) { destinationBinderId in
                        guard destinationBinderId == collection.id else { return }''',
        '                    AddCardToBinderFromSearchView(binderId: collection.id) {')

    # Swift 6.2.4 crashes in the continuation forwarding a large card and
    # all of its copy attributes to the second async overload. The offline
    # test device has pricing off. Use its own card price and the same
    # synchronous, throwing LocalStore operation as that overload.
    sub('APIService+Collections', '        // Paid/private pricing is deliberately resolved only for the card the',
        '''        if config.isOnDevice {
            try localStore.addCardToBinder(
                binderId: binderId, cardId: card.id, quantity: details.quantity,
                condition: details.condition, language: details.language, notes: details.notes,
                price: card.price, acquisitionPrice: nil, variant: details.variant,
                isFoil: details.isFoil, isSigned: details.isSigned, isAltered: details.isAltered,
                gradingCompany: details.gradingCompany, gradingScore: details.gradingScore,
                certNumber: details.certNumber, storageLocation: details.storageLocation,
                tagIds: details.tags, newTags: nil, card: card
            )
            CollectionMutationNotice.post(config: config, token: token)
            return nil
        }

        // Paid/private pricing is deliberately resolved only for the card the''')

    # In isim, returning to a hidden tab does not rerun its .task.
    # Post TCGer's existing change notification after a successful write
    # so Dashboard can refresh the binder count and recent list.
    sub('APIService+Collections', '''            try localStore.requireLatestMutationPersisted()
            return collection
        }

        let body = CreateCollectionRequest(''', '''            try localStore.requireLatestMutationPersisted()
            CollectionMutationNotice.post(config: config, token: token)
            return collection
        }

        let body = CreateCollectionRequest(''')

    # An empty toolbar item draws a stray glass circle next to Back.
    # Make the entire Done item conditional, leaving it in modal views.
    for name in ('CollectionDetailView', 'WishlistDetailView', 'SmartFolderDetailView'):
        update(name, lambda text: re.sub(
            r'^( +)ToolbarItem\(placement: \.cancellationAction\) \{\n\1    if !parentProvidesNavigation \{',
            r'\1if !parentProvidesNavigation {\n\1    ToolbarItem(placement: .cancellationAction) {',
            text, flags=re.MULTILINE))

    # These names logged "drawing a placeholder". Pick supported
    # substitutes from a separate symbol grid, only in the local preview.
    symbols = {
        'camera.aperture': 'camera.circle', 'camera.viewfinder': 'camera.fill',
        'checkmark.seal': 'checkmark.circle', 'circle.hexagongrid': 'hexagon',
        'key.viewfinder': 'key', 'note.text': 'doc.text', 'heart.badge.plus': 'heart',
        'rectangle.and.text.magnifyingglass': 'magnifyingglass',
        'rectangle.portrait': 'rectangle', 'square.stack.3d.up': 'rectangle.stack',
        'square.stack.3d.up.fill': 'rectangle.stack.fill',
        'rectangle.stack.badge.plus': 'plus.rectangle',
        'pencil.line': 'pencil', 'questionmark.folder': 'folder',
    }
    for name, path in files.items():
        if not (name in ['BinderPageScanner','AppTab','TCGModels','SmartFolderModels'] or
                'Views' in path.parts or name=='SettingsView'):
            continue
        text = path.read_text()
        for before,after in symbols.items():
            text=text.replace('"'+before+'"','"'+after+'"')
        if text!=path.read_text():
            update(name, lambda _:text)
    return sorted(changed)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source',type=Path,default=Path('dist/new/mobile-apps/ios/TCGer'))
    parser.add_argument('--output',type=Path,default=Path('dist/new/isim/source'))
    parser.add_argument('--name',default='port')
    parser.add_argument('--typecheck',action='store_true')
    parser.add_argument('target',type=Path)
    options=parser.parse_args()
    project=options.target.resolve()
    output=options.output.resolve()
    output.mkdir(exist_ok=True,parents=True)
    changed=stage(options.source.resolve(),project)
    stem=options.name
    print('Prepared',len(changed),'adaptations and one extension file',flush=True)
    (output/(stem+'-changes.json')).write_text(json.dumps(changed,indent=2)+'\n')
    if options.typecheck:
        files=sorted((project/'TCGer').rglob('*.swift'))
        cmd=['isim','swiftc','-wmo','-typecheck','-module-name','TCGer','-parse-as-library','-swift-version','5','-Onone','-D','DEBUG',
             '-enable-bare-slash-regex',*FLAGS,'-Xfrontend','-solver-expression-time-threshold=4500',*files]
    else:
        # The app reads model resources by name and does not call generated model classes.
        # isim 0.36 generates wrappers without importing CoreVideo.
        cmd=['isim','build','-project','TCGer.xcodeproj','-scheme','TCGer','-skip-script-phases',
             'COREML_CODEGEN_LANGUAGE=none','SWIFT_ENABLE_BARE_SLASH_REGEX=YES','OTHER_SWIFT_FLAGS='+' '.join(FLAGS)]
    log=output/(stem+'.log')
    with log.open('w') as f:
        result=subprocess.run(cmd,cwd=project,env={**os.environ,'ISIM_MIN_IOS':'26.0'},stdout=f,stderr=subprocess.STDOUT)
    spec=importlib.util.spec_from_file_location('project',BASE/'isim-project.py')
    helper=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(helper)
    helper.summarize(log,output/(stem+'.json'),result.returncode)
    return result.returncode


if __name__=='__main__':
    raise SystemExit(main())
