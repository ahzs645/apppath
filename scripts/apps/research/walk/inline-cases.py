"""Extract the four remaining Project inline destinations for a private offline build.

Read the original Swift in memory. Verify every presentation site against
the syntax inventory. Do not count the container view as a separate visit.
"""
from textwrap import dedent, indent
import re

# This catalog changed between the submission and the later project.
# The IDs stayed the same. The project names the 2022 printing explicitly.
PRINTS = (("sample-magic-lightning-bolt-m10", "Magic 2010"),
          ("sample-magic-lightning-bolt-2xm", "Double Masters 2022"))


def check_prints(catalog, require):
    for identifier, edition in PRINTS:
        block = re.search(r'\bid:\s*"' + re.escape(identifier) + r'",(.*?)^\s*\)\s*$', catalog, re.S | re.M)
        require(block and 'name: "Lightning Bolt"' in block[1] and
                f'setName: "{edition}"' in block[1], "Check the project sample printing " + identifier)


# Source owner, compiled study body, display title, required visible markers.
INLINE = {
    "inline-asset-details": ("ScannerAssetInstallRow", "AssetInformation", "Scanner model details",
                             ["On-device recognition", "Model information is unavailable while offline."]),
    "inline-catalog-details": ("CatalogInstallRow", "CatalogInformation", "Catalog details",
                               ["Pokémon", "Not available in this build"]),
    "inline-deck-card-selection": ("DeckCardPicker", "DeckSelection", "Choose quantity and zone",
                                   ["Add to Deck", "Lightning Bolt", "Quantity: 1", "Zone"]),
    "inline-scanner-printing": ("ScannerPrintingPicker", "PrintingChoices", "Choose a printing",
                                ["Choose Printing", *(edition for _, edition in PRINTS)]),
}


def rows(build):
    return [(name.removeprefix("inline-"), title, name, wrapper, markers)
            for name, (_, wrapper, title, markers) in INLINE.items()] if build == "project" else []


def build(name, original, require):
    owner, wrapper, *_ = INLINE[name]
    setup, guards, changes, requirements = [], [], [], []
    extension, fields, methods, parameters = "", "", "", ""
    if name in ("inline-asset-details", "inline-catalog-details"):
        prop = "details" if name == "inline-asset-details" else "catalogDetails"
        pattern = r"^    private var " + prop + r": some View \{\n(.*?)^    \}"
        section = re.search(pattern, original, re.M | re.S)
        require(section and ".popover(isPresented: $showingDetails) {\n            " + prop in original, name)
        start, end = section.span(1)
        # Use the original computed property without mounting its parent row,
        # which owns the asynchronous installation controls.
        extension = "extension " + owner + " {\n    var isolatedInformation: some View { " + prop + " }\n}\n"
        changes.append("Show the original popover content directly, without installing a package or mounting its controls.")
        if prop == "details":
            fields = "    let offline: ScannerAssetStore\n"
            setup.append("let offline = ScannerAssetStore(baseURL: nil, packageSources: { [] }, refreshOnInit: false)")
            guards += ["offline.installedVersions.isEmpty", "offline.manifests.isEmpty"]
            parameters = "offline: offline"
            # The read-only game list also has a nested, simpler row with
            # this name. Refer to the real asset row via a file-scope alias.
            extension += "typealias AppPathScannerRow = ScannerAssetInstallRow\n"
            expr = "AppPathScannerRow(game: .pokemon, store: offline).isolatedInformation"
            requirements.append("A disposable scanner store with no packages, mirrors or downloads.")
        else:
            expr = "CatalogInstallRow(game: .pokemon, catalogStore: CatalogStore.shared).isolatedInformation"
            requirements.append("Read only the sample app's existing offline catalog information.")
    else:
        setup.append(f'let prints = LocalStore.shared.getCardPrints(tcg: "magic", cardId: "{PRINTS[0][0]}")')
        guards.append(f"prints.count == {len(PRINTS)}")
        for index, (identifier, edition) in enumerate(PRINTS):
            guards += [f'prints[{index}].id == "{identifier}"', f'prints[{index}].name == "Lightning Bolt"',
                       f'prints[{index}].setName == "{edition}"']
        requirements.append("Two specific Lightning Bolt printings in the app's sample catalog.")
        if name == "inline-deck-card-selection":
            opening = ".sheet(item: $selectedCard) { card in\n"
            require(original.count(opening) == 1, name)
            start = original.index(opening) + len(opening)
            end = original.index("\n            }\n", start)
            expr = dedent(original[start:end])
            # Keep the branch the app uses when no format is present.
            first = expr.index("if let format = deck.rules?")
            last = expr.index("\n", first)
            fallback = expr.index("} else { ", last) + len("} else { ")
            tail = expr.index(" }\n", fallback)
            expr = expr[:first] + expr[fallback:tail] + expr[tail+2:]
            expr = expr.replace("card.name", "sampleName").replace("selectedCard = nil", "")
            expr = expr.replace("Task { await add(card) }", "")
            require("deck." not in expr and "selectedCard" not in expr and 'Text("Side")' in expr, name)
            fields = ('    let sampleName: String\n    @State private var quantity = 1\n'
                      '    @State private var zone = "main"\n')
            parameters = "sampleName: prints[0].name"
            changes.append("Keep the default zones and one copy. Use the first sample card. Remove both submit and cancel handlers.")
        else:
            opening = ".sheet(isPresented: $showingChoices) {\n"
            require(original.count(opening) == 1, name)
            start = original.index(opening) + len(opening)
            end = original.index("\n            }\n", start)
            expr = dedent(original[start:end])
            fields = ("    let choices: [CardScanCandidate]\n"
                      "    let selection: CardScanCandidate? = nil\n"
                      '    @State private var query = ""\n')
            methods = original[original.index("    private func printingRow("):original.rindex("\n}")]
            expr = expr.replace("showingChoices = false", "")
            methods = methods.replace("onChoose(candidate)", "").replace("showingChoices = false", "")
            require("List(matches)" in expr and "printingRow(candidate" in expr and
                    "onChoose(" not in methods and "result." not in expr, name)
            parameters = "choices: prints.map { print in " \
                "CardScanCandidate(details: .init(identity: .init(id: print.id, name: print.name, " \
                "game: .magic, setCode: print.setCode, setName: print.setName), " \
                "rarity: nil, imageURL: nil, price: nil), confidence: .init(score: 1, reason: nil), " \
                "originatingStrategy: .manual) }"
            changes.append("Supply the two local catalog printings directly and disable callbacks. No image recognition is involved.")
    nested = ("private struct " + wrapper + ": View {\n" + fields +
              "    var body: some View {\n" + indent(expr, "        ") + "\n    }\n" + methods + "\n}")
    return dict(body=nested, arguments=parameters, start=start, end=end, guards=guards,
                setup=setup, changes=changes, requirements=requirements, extension=extension)
