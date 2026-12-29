// Host-only extractor for source-swift.py. Read Swift files from stdin. Emit
// positions and identifiers only, never function bodies or user-facing text.
import Foundation
import SwiftParser
import SwiftSyntax

typealias Record = [String: Any]

let surfaces: [String: Set<String>] = [
    "entry": ["WindowGroup", "Window", "onOpenURL", "onContinueUserActivity", "openTab",
              "AppShortcut", "OpenURLIntent"],
    "container": ["NavigationView", "NavigationStack", "NavigationSplitView", "TabView", "Tab"],
    "navigation": ["NavigationLink", "navigationDestination"],
    "modal": ["sheet", "fullScreenCover", "popover"],
    "dialog": ["alert", "confirmationDialog", "actionSheet"],
    "system": ["fileImporter", "fileExporter", "fileMover", "PhotosPicker", "photosPicker",
               "ShareLink", "Link", "openURL", "quickLookPreview", "present", "pushViewController",
               "UIActivityViewController", "UIImagePickerController"],
    "control": ["Menu", "contextMenu", "cardPreviewContextMenu", "swipeActions", "searchable", "Picker", "pickerStyle"],
    "overlay": ["overlay"]
]
let surfaceKind = Dictionary(uniqueKeysWithValues: surfaces.flatMap { kind, names in
    names.map { ($0, kind) }
})
let wrappers: Set<String> = ["NavigationView", "NavigationStack", "NavigationSplitView", "Group", "AnyView"]
let representations: Set<String> = ["View", "UIViewControllerRepresentable", "UIViewRepresentable"]
let routeTypes: Set<String> = ["AppTab", "AppDeepLinkDestination", "AppTabPresentation",
    "AppDeepLinkRequest", "AppDeepLinkConsumer", "AppTabLayout",
    "ActiveSheet", "BinderPickerSheetDestination", "DecksSheet", "DeckDetailSheet",
    "LocalDataImportAlert", "OnlineCodeSheet", "SheetDestination", "SealedActionSheet",
    "PokedexSpeciesRoute", "BinderReviewPresentation", "AssetDiagnosticsPresentation",
    "BinderPagesPresentation", "WishlistPresentation"]

func reference(_ expr: ExprSyntax) -> TokenSyntax? {
    expr.as(DeclReferenceExprSyntax.self)?.baseName
        ?? expr.as(MemberAccessExprSyntax.self)?.declName.baseName
}

// Traverse only the destination builder. Do not count a label, onDismiss,
// nested button action, constructor parameter or row inside a list as a route.
final class Builder: SyntaxVisitor {
    var names: Set<String> = []
    override func visit(_ call: FunctionCallExprSyntax) -> SyntaxVisitorContinueKind {
        if let member = call.calledExpression.as(MemberAccessExprSyntax.self) {
            if let base = member.base { walk(base) }
        } else if let name = reference(call.calledExpression)?.text {
            if wrappers.contains(name) {
                if let body = call.trailingClosure { walk(body.statements) }
                for arg in call.arguments where arg.label == nil { walk(arg.expression) }
            } else { names.insert(name) }
        }
        return .skipChildren
    }
    override func visit(_ member: MemberAccessExprSyntax) -> SyntaxVisitorContinueKind { .skipChildren }
    override func visit(_ reference: DeclReferenceExprSyntax) -> SyntaxVisitorContinueKind {
        names.insert(reference.baseName.text)
        return .skipChildren
    }
}

func destinations(_ node: some SyntaxProtocol) -> [String] {
    let builder = Builder(viewMode: .sourceAccurate)
    builder.walk(node)
    return builder.names.sorted()
}

final class Audit: SyntaxVisitor {
    let path: String
    let locations: SourceLocationConverter
    var declarations: [Record] = []
    var routes: [Record] = []
    var calls: [Record] = []
    var switches: [Record] = []
    var launches: [Record] = []
    var shortcuts: [Record] = []

    init(_ file: SourceFileSyntax, path: String) {
        self.path = path
        locations = SourceLocationConverter(fileName: path, tree: file)
        super.init(viewMode: .sourceAccurate)
    }
    func position(_ node: some SyntaxProtocol) -> Record {
        let loc = locations.location(for: node.positionAfterSkippingLeadingTrivia)
        return ["file": path, "line": loc.line, "column": loc.column]
    }
    func scope(_ node: some SyntaxProtocol) -> Record {
        var p = node.parent
        var owner: String?
        var member: String?
        while let parent = p {
            if let s = parent.as(StructDeclSyntax.self) { owner = s.name.text; break }
            if let s = parent.as(ClassDeclSyntax.self) { owner = s.name.text; break }
            if let s = parent.as(EnumDeclSyntax.self) { owner = s.name.text; break }
            if let s = parent.as(ExtensionDeclSyntax.self) { owner = s.extendedType.trimmedDescription; break }
            if let f = parent.as(FunctionDeclSyntax.self) { member = f.name.text }
            if let b = parent.as(PatternBindingSyntax.self), b.accessorBlock != nil {
                member = b.pattern.as(IdentifierPatternSyntax.self)?.identifier.text
            }
            p = parent.parent
        }
        var row = position(node)
        row["owner"] = owner
        row["member"] = member
        return row
    }
    override func visit(_ node: MacroExpansionDeclSyntax) -> SyntaxVisitorContinueKind {
        node.macroName.text == "Preview" ? .skipChildren : .visitChildren
    }
    override func visit(_ node: MacroExpansionExprSyntax) -> SyntaxVisitorContinueKind {
        node.macroName.text == "Preview" ? .skipChildren : .visitChildren
    }
    override func visit(_ node: StructDeclSyntax) -> SyntaxVisitorContinueKind {
        let name = node.name.text
        let protocols = node.inheritanceClause?.inheritedTypes.map {
            String($0.type.trimmedDescription.split(separator: ".").last ?? "")
        } ?? []
        if protocols.contains("PreviewProvider") { return .skipChildren }
        var row = position(node.name)
        row["name"] = name
        if let kind = protocols.first(where: { representations.contains($0) || $0 == "App" }) {
            row["kind"] = kind
            if kind == "App" { row["main"] = node.attributes.contains { $0.as(AttributeSyntax.self)?.attributeName.trimmedDescription == "main" } }
            declarations.append(row)
        } else if let kind = protocols.first(where: { ["AppIntent", "AppShortcutsProvider"].contains($0) }) {
            row["kind"] = kind
            shortcuts.append(row)
        } else if routeTypes.contains(name) {
            row["kind"] = "struct"
            routes.append(row)
        }
        return .visitChildren
    }
    override func visit(_ node: EnumDeclSyntax) -> SyntaxVisitorContinueKind {
        guard routeTypes.contains(node.name.text) else { return .visitChildren }
        var row = position(node.name)
        row["kind"] = "enum"
        row["name"] = node.name.text
        row["cases"] = node.memberBlock.members.compactMap { $0.decl.as(EnumCaseDeclSyntax.self) }
            .flatMap { $0.elements.map { $0.name.text } }
        routes.append(row)
        return .visitChildren
    }
    override func visit(_ node: SwitchCaseSyntax) -> SyntaxVisitorContinueKind {
        guard path == "ContentView.swift" || path.hasSuffix("/EnvironmentStore.swift") else { return .visitChildren }
        var row = scope(node)
        guard let member = row["member"] as? String, ["destination", "handleDeepLink", "deepLinkDestination"].contains(member)
            else { return .visitChildren }
        let tokens = node.label.tokens(viewMode: .sourceAccurate).map(\.text)
        let cases = tokens.filter { name in
            name != "case" && name != "default" && !name.isEmpty && name.allSatisfy(\.isLetter)
        }
        if member == "destination" { row["builders"] = destinations(node.statements) }
        row["cases"] = cases
        switches.append(row)
        return .visitChildren
    }
    override func visit(_ node: FunctionCallExprSyntax) -> SyntaxVisitorContinueKind {
        guard let token = reference(node.calledExpression) else { return .visitChildren }
        let name = token.text
        if ["Views/RootView.swift", "Views/MainContentView.swift"].contains(path), name.first?.isUppercase == true {
            var row = scope(token)
            row["target"] = name
            launches.append(row)
        }
        guard let kind = surfaceKind[name] else { return .visitChildren }
        var row = scope(token)
        row["kind"] = kind
        row["api"] = name
        if name == "pickerStyle" || name == "openTab", let first = node.arguments.first {
            let style = reference(first.expression)?.text
            if name == "pickerStyle" && style != "navigationLink" { return .visitChildren }
            row["key"] = style
        }
        if name == "AppShortcut", let intent = node.arguments.first(where: { $0.label?.text == "intent" }),
           let call = intent.expression.as(FunctionCallExprSyntax.self) {
            row["key"] = reference(call.calledExpression)?.text
        }
        for arg in node.arguments {
            guard let label = arg.label?.text, ["isPresented", "item", "for", "value", "selection", "path"].contains(label)
                else { continue }
            row["argument"] = label
            if let member = arg.expression.as(MemberAccessExprSyntax.self), member.declName.baseName.text == "self",
               let base = member.base { row["key"] = reference(base)?.text }
            else if let call = arg.expression.as(FunctionCallExprSyntax.self) { row["key"] = reference(call.calledExpression)?.text }
            else { row["key"] = reference(arg.expression)?.text.trimmingCharacters(in: CharacterSet(charactersIn: "$")) }
            break
        }
        if kind == "modal" || kind == "navigation" || name == "WindowGroup" || name == "Tab" {
            if let explicit = node.arguments.first(where: { $0.label?.text == "destination" || $0.label?.text == "content" }) {
                row["builders"] = destinations(explicit.expression)
            } else if let body = node.trailingClosure, !(name == "NavigationLink" && row["argument"] as? String == "value") {
                row["builders"] = destinations(body.statements)
            }
        }
        calls.append(row)
        return .visitChildren
    }
}

// For a local test build, collect the exact UTF-8 ranges of modifier
// names. Trivia, literals and declarations may contain the same spelling.
final class IdentifierCalls: SyntaxVisitor {
    var offsets: [Int] = []
    override func visit(_ node: FunctionCallExprSyntax) -> SyntaxVisitorContinueKind {
        if let member = node.calledExpression.as(MemberAccessExprSyntax.self),
           member.declName.baseName.text == "accessibilityIdentifier",
           let first = node.arguments.first, first.label == nil {
            offsets.append(member.declName.baseName.positionAfterSkippingLeadingTrivia.utf8Offset)
        }
        return .visitChildren
    }
}

let documents = try JSONDecoder().decode([String: String].self, from: FileHandle.standardInput.readDataToEndOfFile())
var result: [Record] = []
for path in documents.keys.sorted() {
    let parsed = Parser.parse(source: documents[path]!)
    if CommandLine.arguments.dropFirst().first == "--identifier-calls" {
        let visitor = IdentifierCalls(viewMode: .sourceAccurate)
        visitor.walk(parsed)
        result.append(["file": path, "errors": parsed.hasError, "offsets": visitor.offsets.sorted()])
        continue
    }
    let audit = Audit(parsed, path: path)
    audit.walk(parsed)
    result.append(["file": path, "errors": parsed.hasError, "declarations": audit.declarations,
        "routes": audit.routes, "sites": audit.calls, "switches": audit.switches, "launches": audit.launches,
        "shortcuts": audit.shortcuts])
}
FileHandle.standardOutput.write(try JSONSerialization.data(withJSONObject: result))
