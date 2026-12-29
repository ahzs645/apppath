# How to find the next screen

The useful unit of coverage is a **starting state, action and observed result**. A list of Swift types includes reusable controls. A route list misses menus, filters and nested sheets. A gallery can show several states of one screen. Report these counts separately.

## Methods that fit this walk

| Method | How to use it in AppPath |
| --- | --- |
| [Mozilla’s FxScreenGraph](https://github.com/mozilla-mobile/firefox-ios/wiki/FxScreenGraph-and-XCUITest) models iOS navigation as screens connected by actions. | Start with the declared routes. Run [the tab tour](tour.js) to check each directed tab change. For deeper views, retain the actions that actually led to each capture in [the Swift trace](tcger-graph.js). |
| [CydiOS](https://zenodo.org/records/10027306/files/CydiOS_A_Model_based_Testing_Framework_for_iOS_Apps.pdf#page=6) combines a static model with runtime observations and prioritizes actions that can reach further unexplored states. | Cross-check [the Swift source inventory](source-swift.md) against successful sessions. Investigate a missing menu that leads to several destinations before testing another row of an already covered list. This is an adaptation of the search idea. The native research system was not run here. |
| [AppScreenMap](https://github.com/MKS-01/appscreenmap) separates exploration from replay and reports changed paths. Its iOS driver is in beta and needs Xcode and a booted simulator. | Use the local browser walk to collect candidates. Replay each reviewed path from a fresh session with [test-launch.js](test-launch.js) before enabling a shortcut. Keep failed attempts and manual paths separate. |

For TCGer, preserve the **return destination**. In [the release flows](tcger-release.js), both Favorites Binder and the new empty River binder can show *Add Card to Binder*. Cancel should restore the original binder, including its contents or empty state. Reusing a path based on the shared sheet title could restore the wrong binder. SwiftUI supports both direct destinations and data-driven paths, so a path value alone cannot describe every visible presentation. [Apple’s navigation guide](https://developer.apple.com/documentation/swiftui/understanding-the-navigation-stack)

## Search results that change the next tap

[Ape](https://github.com/tianxiaogu/ape) is an Android research tool. Its [authors describe splitting a model state](https://faculty.cc.gatech.edu/~qrzhang/papers/icse19_tianxiao.pdf#page=6) when an action can reach different destinations. [Swift Testing](https://github.com/swiftlang/swift-testing#scalable-coverage-and-execution) shows how to run one check with a table of arguments. We applied these ideas in [the local UIKitWeb search sweep](uikit-search.md) using Node and Playwright.

In TCGer, the same first-row position opens Trade binder for `twi` and First editions for `th`. Even a single space produces a distinct result. The [sample data](../../ios/App.swift#L87-L100) and [search predicate](../../ios/App.swift#L210-L273) let us group 365 inputs into 34 result lists. We opened one representative of each, tapped all 52 row appearances and checked the destination and Back action every time. This added 29 list variants and 16 previously untested row labels to the five original search examples.

Clearing a filter revealed a second trap. After the first row reappeared, its control could follow the second row in the accessibility tree. The sweep preserves that order as evidence and checks the visual order using the controls’ vertical positions.

## Two checks that found gaps in PGMaps

1. **Group controls by where they were seen.** The same `choose-first` test ID appeared in Inspections, Transit, CANUE, Census and Parks. A tap in Transit supplies no evidence about Census. Keep the flow, starting route and original control ID together. Group repeated row numbers for display only. Recheck that a control is visible, enabled and unobstructed after each navigation. [Detox test IDs](https://github.com/wix/Detox/blob/master/docs/guide/test-id.md) and [Playwright actionability checks](https://playwright.dev/docs/actionability)
2. **Confirm what changed.** The expanded Explorer key and the key after hiding Parks showed exactly the same 21 control entries. The Parks switch changed from checked to unchecked. Require that value on the visible switch. For a sorted table, verify the ordering indicator. For Correlation Lab, check the selected axes. For a sketch, check the shape or point count. [React Native accessibility state](https://reactnative.dev/docs/accessibility#accessibilitystate) and [Playwright’s state assertions](https://playwright.dev/docs/aria-snapshots#attributes-and-states)

From the repository root, this read-only check groups candidate shortcuts whose recorded evidence looks identical. Run it after collecting the PGMaps walk. Inspect the resulting pairs before promoting new shortcuts. Some pairs are intentional. Missing observations and changes in live data can hide others.

```sh
node --input-type=commonjs <<'JS'
const root = './dist/new/walk/pgmaps/'
const paths = require(root + 'playback.json')
const runs = require(root + 'walk.json')
const groups = new Map()
for (const run of Object.values(runs)) {
  for (const c of run.captures) {
    const {id, url} = c.screen
    const path = paths[id]
    if (!path || path.manual) continue
    const key = JSON.stringify([url, path.marker, c.sheet, c.visibleWidgets ?? c.widgets,
      c.controls?.slice().sort(), c.active?.slice().sort()])
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(id)
  }
}
for (const ids of groups.values()) if (ids.length > 1) console.log(ids.join('  '))
JS
```

## Separate native visual references

The pinned TCGer app sources contain nine `#Preview` declarations in `320fdd09` and ten in `33e53f52`. Both include `EmptyCollectionsView`, `ColorPickerGrid` and `AddCardToBinderSheet`. The project adds a rarity badge preview. The source audit deliberately skips preview bodies.

To inspect these examples separately, run `python3 -B scripts/apps/research/walk/preview-sources.py` from the repository root. It uses the same local Git objects as [the source audit](source-swift.md). The private output in `dist/new/walk/swift-previews/` includes `summary.json` with file locations, byte ranges, digests and adaptations. The original expression excerpts stay in each build’s `expressions/` directory.

For a SwiftAnywhere test build, add that revision’s generated `AppPathPreviews.swift` to the staged TCGer module. Supply the app’s existing local environment and use `AppPathPreviews()` for the index or `AppPathPreviews(id: "color-picker-grid")` for one component. Keep requests blocked in the disposable frame. The generated views inherit the local sample store, omit remote card image URLs and nest the file-private guide types. The add-card callback has no side effects. A component opened this way counts as a preview, separate from a verified navigation path.

On an Apple test host, [SnapshotPreviews](https://github.com/getsentry/SnapshotPreviews#preview-gallery) can enumerate previews retained in a test build. [DoorDash’s PreviewSnapshots](https://github.com/doordash-oss/swiftui-preview-snapshots) shares named configurations between SwiftUI previews and tests. Compare saved native images to the same content, device size, display scale, text size and appearance in the browser. Use an actual navigation capture for glass over a scrolling background. A standalone preview may omit that background. These are proposed native checks. The local evidence comes from browser sessions.

Stop automatic exploration at unreviewed actions, external writes, account changes, device permissions and hardware requirements. Record the reason and the last reachable screen. A finite run can exhaust its named cases while other records, locations, user inputs and device states remain possible.
