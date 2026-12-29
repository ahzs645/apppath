# Finding SwiftUI destinations the walk may have missed

Run from the AppPath root after collecting the local TCGer sessions.

```sh
python3 scripts/apps/research/walk/source-swift.py
python3 scripts/apps/research/walk/source-swift.py --refresh
```

The first command reads the pinned Git objects, compiles a small visitor against the host toolchain and compares the results with the walk. The second only refreshes the runtime comparison. Set `TCGER_RELEASE` and `TCGER_PROJECT` to local Git repositories and `SWIFTC` to the Swift 6 compiler if the default locations differ. Each repository needs its pinned commit and the app’s Swift blobs. The script disables Git transport and never checks out files. The parser receives source in memory.

The private output lives under `dist/new/walk/static/` or `$WALK_OUT/static/`. Start with `README.md`. Use `swift.json` for source locations and `comparison.json` for capture IDs, outstanding candidates and excluded sessions. The input is `tcger/checks.json` and its sibling PNGs, overridable with `TCGER_OUT`. Keep these files local.

## How the audit works

1. Parse the Swift app tree with [SwiftParser](https://github.com/swiftlang/swift-syntax/blob/main/Sources/SwiftParser/SwiftParser.docc/SwiftParser.md). Walk its [SwiftSyntax nodes](https://github.com/swiftlang/swift-syntax/blob/main/Sources/SwiftSyntax/generated/SyntaxVisitor.swift) and keep API names, file positions, bindings and target identifiers. Skip preview macros, tests and widget targets. The visitor checks both sides of conditional compilation. It does no type checking or macro expansion.
2. Follow the main app window, startup branches, [tab selection](https://developer.apple.com/documentation/swiftui/tabview) and URL dispatch. The project’s scanner and search shortcuts use [OpenURLIntent](https://developer.apple.com/documentation/appintents/openurlintent), which relies on universal links. Test them separately. Within a navigation stack, distinguish direct links, links backed by a value, and destinations controlled by a binding. A value link needs its matching destination registration. [Apple’s navigation guide](https://developer.apple.com/documentation/swiftui/understanding-the-navigation-stack) explains the distinction.
3. Examine the content supplied to each [modal presentation](https://developer.apple.com/documentation/swiftui/modal-presentations). Count call sites separately from the app views they present. For these two pins, the script names a small set of inline builders and route types by hand. It tracks alerts, pickers, menus, overlays, file operations and UIKit adapters separately. A new revision requires reviewing those mappings and any custom modifiers.
4. Compare each candidate against reviewed capture IDs. The script verifies the session result, PNG digest, expected markers and recorded action stop when present. It does not re-read the pixels or infer a visit from matching titles. An unmatched target may be gated, lack a mapping, or have a failed trace. A successful visit to one item in a list leaves other items, paths, errors and data states untested.

## Useful next tests

For each unresolved candidate, inspect its `origins` and the triggering control or binding. Start a fresh sample session, confirm the foreground control, open it, assert a distinctive destination marker, and check that dismissing it returns to the parent. Record hardware, server, authentication and catalog requirements separately. On native iOS, [XCUIElement.exists](https://developer.apple.com/documentation/xcuiautomation/xcuielement/exists) can succeed for a covered or offscreen element. Check [isHittable](https://developer.apple.com/documentation/xcuiautomation/xcuielement/ishittable) before interacting.

The project pin already lists `TCGerTests/DeepLinkRoutingTests.swift` under the iOS project and shared flows under `mobile-parity/maestro/flows/`. They are starting points for native tests. This audit does not run those suites. [ViewInspector](https://github.com/nalexn/ViewInspector) is another option for targeted SwiftUI unit tests when native test builds are available. The browser walk here uses the existing SwiftAnywhere renderer and its display-list checks.
