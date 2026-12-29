# Finding missed SwiftUI states in TCGer

Use the screen browser to follow a recorded path, then use the event trace to look for a missing stop. The strongest lead in the first review was the state between selecting a print and confirming it. It now has a capture and a check for the selected row.

## Latest checked sessions

The private trace with SHA-256 prefix `868190feffe0` includes the rerun of nine glass and search flows per build. All 86 sessions passed the [capture check](tcger-check.js). Run `node scripts/apps/research/walk/tcger-check.js` with the private capture tree to recompute these counts. The public [view browser](../../../../VIEWS.md) uses a smaller UIKitWeb app.

| SwiftAnywhere build | Sessions | Recorded events | Capture stops | Distinct bodies | Distinct state signatures |
| --- | ---: | ---: | ---: | ---: | ---: |
| Release `320fdd09` | 38 | 390 | 158 | 157 | 154 |
| Project `33e53f52` | 48 | 514 | 192 | 190 | 186 |

A body compares decoded pixels below the first 57 rows, where the clock can change. A state signature uses the runtime trace. A signature can stay the same while the displayed pixels change. The [shared screen checks](tcger-shared.js) keep three repeated bodies with distinct paths.

- The release binder shows Charizard ex and Lightning Bolt together. Expanding copies and swiping a row both start at the same scroll position.
- The project app opens the blank picker from an empty binder and opens it again after adding Black Lotus. The two searches exercise a hit and an empty result.
- The project app opens the same detail view from owned cards and from the catalogue. Done must return to the correct list in each case.

The [unit tests](tcger-shared.test.js) reject unmatched entry and exit gestures. The captures show specific paths through a seeded collection. They cannot establish that every account, permission or network state is reachable.

## What the trace proves

Recompute candidates against the latest walks with `node scripts/apps/research/walk/tcger-gaps.js`.
Use `--json` to include states reached by gestures and unlabeled controls. The check collapses intermediate
paint events, uses the last observed screen before the following input and removes stops captured elsewhere in
the same build. The summary counts distinct signatures, so two captures of the same state count once.
The historical sample below records capture stops instead.

I checked the private `tcger/checks.json` snapshot with SHA-256 prefix `d68c31a2dce3` against the [pinned Swift trees](source-swift.py) and existing screenshots. Using [complete sessions](tcger-inventory.js), follow each user action through consecutive `settle` events. Keep a changed modal state if it was the starting point of the next user action and had no capture stop anywhere in the same build.

| Build | Sessions | Capture stops | Distinct modal states matching this test |
| --- | ---: | ---: | ---: |
| Release `320fdd09` | 25 | 125 | 19 |
| Project `33e53f52` | 33 | 121 | 11 |

These are review candidates. The [display signature](tcger-graph.js) also changes with scrolling, focus and keyboard input. Requiring labeled taps both into and out of the state narrows this sample to six Release candidates and zero Project candidates. This shortcut misses gestures and icon buttons. The counts describe one snapshot while the walk was being extended.

For example, [New Transaction](tcger-settings.js#L68-L81) has two pickers initially labeled None. Selecting Local produced `ffc2d938` before the second None opened the game picker. Selecting Pokémon produced `bb408ee3` before Cancel. These are field combinations on one form. Track which picker opened and verify the resulting labels without saving.

## Checks added after the first review

1. **Release print selector.** [The selection and separate long press](tcger-release.js) start from Pikachu in Surging Sparks. The app initially selects Promo. After tapping Surging Sparks, the walk checks the checkmark beside it and records `release-set-print-selected` before Use This Print. In a fresh session, holding the same row opens `release-set-print-menu`. Closing the menu preserves the Promo checkmark. This verifies menu actions and selection, with limited artwork in the offline sample.

2. **Project discard dialog.** [Collection tools](tcger-project.js) adds a Rarity rule and cancels. The [foreground check](tcger-sheet.js) verifies Discard Changes and Keep Editing on the dialog. Keep Editing restores the editor with one rule. The native swipe delegate in `UnsavedChangesGuard.swift` still requires an iOS check.

3. **Rule-specific inputs.** [Smart folders](tcger-binders.js) separates the matching logic from the rule controls. Use a fresh sample for any saved folder. Release renders Set Code as static text. Project provides editable Set Code and Tag fields. A test of Rarity or Foil Only alone says little about the other editors.

4. **Project binder details.** A long press reveals Move Copies and Card Details. [The grid check](tcger-project.js) follows Card Details, verifies Done restores the grid, then tries a regular tap. Record each path even if they reach the same detail sheet.

## What counts as an interaction

[The control audit](tcger-controls.js) classifies taps and long presses separately. [The gesture audit](tcger-gesture-audit.js) checks connected paths, revision, image hashes and dimensions. It groups swipe, dismiss, input, key and scroll results by the starting state, gesture and settled state. Run `node scripts/apps/research/walk/tcger-control-report.js --gestures-only` to produce `gestures.json`. In each build, `paths[row.session].slice(0,row.step)` is the observed prefix with typed values removed. A shortest witnessed prefix may start from a different caller than another path to the same screen.

| Result | What can be checked |
| --- | --- |
| `captured` | Image at the end of this recorded action |
| `previous` | Earlier image of the same state in the session |
| `matching` | Matching image elsewhere in that build |
| `traceOnly` | Display state changed or persisted without an image match |

Keep a parent and its children distinct when grouping controls. [Apple's accessibility session](https://developer.apple.com/videos/play/wwdc2019/238/) discusses custom actions on grouped elements. [Meta's idb commands](https://github.com/meta/idb/blob/main/idb/cli/commands/accessibility.py#L277-L360) expose the accessibility hierarchy. A flat list may miss a child or include an element obscured by a sheet. Run the foreground audit before dismissing transient UI, as in [GTXiLib](https://github.com/google/GTXiLib/blob/master/README.md#L160-L203). [GraphWalker generators](https://graphwalker.github.io/graphwalker-rs/generators) and [stop conditions](https://graphwalker.github.io/graphwalker-rs/stop-conditions) separate the order of exploration from the stopping rule. Here the boundary is the set of declared fixtures, bounded scrolls and unvisited recorded actions per revision.

## Native comparison

- Preserve the [recorded action prefix](tcger-graph.js) and annotate each stop with its owner, item, foreground layer, selected option and return destination. SwiftUI can [replace a sheet when the item changes](https://developer.apple.com/documentation/SwiftUI/View/sheet%28item%3AonDismiss%3Acontent%3A%29). [The control report](tcger-control-report.js) currently groups taps by display signature. Keep separate evidence for holds, drags and field edits.
- On an iOS simulator, match the sample, revision, viewport and text size. Check [hittability](https://developer.apple.com/documentation/xcuiautomation/xcuielement/ishittable), [keyboard focus before typing](https://developer.apple.com/documentation/xcuiautomation/xcuielement/typetext%28_%3A%29) and [toolbar overflow](https://developer.apple.com/documentation/SwiftUI/ToolbarItemPlacement). [Appium’s WebDriverAgent](https://github.com/appium/WebDriverAgent/blob/master/WebDriverAgentLib/Utilities/FBXPath.m) makes expensive hit tests optional. Probe only disputed controls.
- For ambiguous presentations, [SwiftUI Introspect](https://github.com/siteline/swiftui-introspect/tree/main/Sources/ViewTypes) exposes UIKit sheet and navigation controllers on supported versions. [AccessibilitySnapshot](https://github.com/cashapp/AccessibilitySnapshot) can overlay native activation points. Compare foreground actions and return states first, then compare screenshots for fonts and glass. Following [EarlGrey’s synchronization approach](https://github.com/google/EarlGrey/blob/earlgrey2/README.md), wait for transitions to settle before comparing.

A native discrepancy requires matching inputs and a witnessed native result. These runs use browser builds. No iOS simulator or device event was inferred from a browser transition.

## A bounded test for hidden actions

[Project's owned-result test](tcger-project.js) presses Black Lotus in My Collection search. Both branches were observed in the local Swift host on revision `33e53f52`. A normal tap gives a different path. The two long-press destinations come from `CardSearchView.swift` lines 132–137, 225–238 and 758–794.

| From the same Lotus result | Require in the foreground | Require after dismissal |
| --- | --- | --- |
| Hold → Card Details | Black Lotus, Card Number and Done | My Collection with the Lotus query preserved |
| Hold → Open Binder | Filtered binder with Grid, List and Pages | The same owned result |

The walk checks the original query on each return and then goes back to Dashboard. Bound further exploration to one representative row, two overlay levels beyond the search results and the [existing scroll limit](tcger-graph.js). [AppCrawler](https://github.com/seveniruby/AppCrawler) describes depth, repetition and explicit Back controls. [Evinced’s iOS scanner](https://developer.evinced.com/sdks-for-mobile-apps/xcui-sdk/) limits collection items, scrolls and duration.

### What to record

- **Allowed states per caller.** `CardSearchView.swift` lines 7–12 and 327–335 enumerate [`allCases`](https://developer.apple.com/documentation/swift/caseiterable/allcases-swift.type.property) only outside wishlist mode and when cards are owned. With the same Lotus query, expect All Cards and My Collection in Home search. In [wishlist search](tcger-project.js#L145-L154), require the scope picker to be absent. `WishlistDetailView.swift` line 304 passes a wishlist ID. This gives three valid search configurations without trying unavailable controls.
- **Gesture and phase.** [The runner](tcger.js) keeps the press down for 750 ms, then checks the resulting menu after release. A label visible only during the press is a separate observation. [Wu et al.’s iOS crawler](https://jasonwunix.com/assets/pdf/wu2023never.pdf) used two pre-action images to identify background motion and compared frames during and after input. Keep transient feedback separate from [states awaiting another action](tcger-gaps.js).

- **Presentation and return.** [ViewInspector’s sheet tests](https://github.com/nalexn/ViewInspector/blob/master/Tests/ViewInspectorTests/SwiftUI/SheetTests.swift#L28-L84) check absent, populated and dismissed item bindings. Its [dialog tests](https://github.com/nalexn/ViewInspector/blob/master/Tests/ViewInspectorTests/SwiftUI/ConfirmationDialogTests.swift#L74-L95) inspect actions separately. Use those cases in an isolated native test for each presenter. Recheck the visible owner after dismissal with XCUITest. [CVS Health’s example](https://github.com/cvs-health/ios-swiftui-accessibility-techniques/blob/main/iOSswiftUIa11yTechniques/Documentation/XCTestAccessibility.md) repeats accessibility audits after scrolling.
- **System boundary.** [Apple distinguishes expected alerts from unexpected interruptions](https://developer.apple.com/videos/play/wwdc2020/10220/). Explicitly check the Cancel branch of [Reset Tab Bar?](tcger-project-tabs.js#L25-L35) and verify the original five tabs. Stop and record unexpected permission prompts before sending another tap. Browser dialog dismissal provides no evidence about an iOS permission sheet.
