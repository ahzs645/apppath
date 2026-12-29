# TCGer search and card selection in UIKitWeb

The default store has two binders and eight cards. [CardSearch](../../ios/App.swift#L210-L273) matches a lowercase query against each binder name, card name and game. It shows one button per matching binder. The button lists matching cards in their original order, or shows a copy count when only the binder matches. An empty query restores the copy counts.

Changing the text can alter what a row means at the same screen position. For **twi**, the first row opens Trade binder. For **th**, the first row opens First editions and the second opens Trade binder. A single space finds both binder names plus the card North Star. Trimming that space would lose a case.

## A finite set of result lists

[The model](uikit-search-model.js) reads the [default data](../../ios/App.swift#L87-L100) and checks the Swift predicate before generating test cases. Each nonempty match is a substring of one of the 18 fields. The model lowercases and normalizes these fixture strings to NFC, enumerates all 363 distinct nonempty substrings, and adds the empty query and a no-match example. It groups these 365 inputs by ordered result labels, visibility of Clear, and the no-results message. Each group keeps one representative. Five use the original UIKitWeb walk's queries.

| Visible result rows | Lists | Row taps |
| --- | ---: | ---: |
| Two | 19 | 38 |
| One | 14 | 14 |
| None | 1 | 0 |
| **Total** | **34** | **52** |

The 52 rows have 21 distinct full accessibility labels. The sweep separately exercises each occurrence, Clear in all 33 nonempty searches and Cancel in all 34. This gives 119 button checks. Query entry uses [Playwright fill](https://playwright.dev/docs/api/class-locator#locator-fill) after tapping the field. Each button uses [touchscreen.tap](https://playwright.dev/docs/api/class-touchscreen#touchscreen-tap) at the live control's centre, expressed in CSS pixels. A trusted touch event, a stable destination and the correct return path are all required. Selecting a binder must reach its Home-context details and Back must restore Home. Clear must leave the empty field focused with the alphabetic keyboard visible. Cancel must return to Home.

SwiftUI can append a restored result to the end of the accessibility tree when clearing a filter. The walk preserves that tree and checks vertical order using the live positions of both rows. Overlapping centres and missing targets fail the check. [The one-line summary](../../ios/App.swift#L263-L266) can truncate card names visually. The accessibility label and screen note preserve the full list.

The sweep uses one representative per list in a fixed light appearance, at 402 × 874 CSS pixels, with the default quantities and prices visible. It covers search from Home in the local UIKitWeb build. Arbitrary text layout, key-by-key input, modified collections, other starting tabs and native iOS rendering remain separate tests.

## Reproduce

Use the existing local UIKitWeb app at `http://127.0.0.1:4683/lab/tcger-ios/` with a complete matching `dist/new/walk/uikit/checks.json` and PNGs. From the repository root run the following commands in order.

```sh
node --test scripts/apps/research/walk/uikit-search.test.js
node scripts/apps/research/walk/uikit-search.js
node scripts/apps/research/walk/uikit-search-verify.js
```

The browser run uses a single disposable Chromium context and page. It allows credential-free GET and HEAD requests to the loopback origin and inline data. Service workers, WebSockets and other origins are blocked. A failed navigation leaves a checkpoint. After closing the failed run, add `--resume` to the second command to continue with the same source and baseline. The new trace begins at Home. Prior failures remain in `issues`. A page error, a blocked request or changed inputs require a fresh run.

[The keyboard](../../controls/keyboard.js) opens on a timely focus event or a tap on an already focused field. If the keyboard stays closed for five seconds and the empty search page and hit positions are unchanged, the runner can tap the field up to twice more. It records those unsuccessful attempts in `issues`. Only the touch that opens the keyboard qualifies as a transition.

## Evidence for the viewer

All outputs live in `dist/new/walk/uikit-search/`.

- `cases.json` includes the Swift source digest, each representative, the inputs it covers, the expected row labels and their destinations.
- `screens.json` and the 34 PNGs contain the full capture set with instructions. `checks.json` records the accessibility trees, live query values, image hashes, tap positions, touch evidence and transitions. Filling text and tapping are separate events.
- `verified.json` is produced only after reconciling source, baseline, screenshots and event traces. Its `screens` array contains 29 new list variants. `evidence[id]` identifies the comparison image and expected state. `links` contains the witnessed `from`, `to`, `label`, `x` and `y` fields consumed by [tapMap](tap-map.cjs). Keep the original five baseline assets.
- A baseline repeat must preserve the search pixels exactly. At this size Chromium can shade the two rounded keyboard corners slightly differently. The verifier allows up to 16 pixels on rows 546 and 547 within 24 pixels of each outer edge. The RGB channels must change equally by at most eight levels and alpha must be unchanged. `summary.baselineKeyboardRims` counts these pixels. Other mismatches exclude a repeat's outgoing links and appear in `summary.baselineRepeatsExcluded`.
- To reproduce a new list interactively, open Search Cards from Home, tap the search field and enter `evidence[id].query` verbatim. The query for `uikit-search-case-space` is one space. The shared entry URL alone cannot select a result list.

[Apple’s parameterized testing guide](https://developer.apple.com/documentation/testing/parameterizedtesting) describes reusing one collection of inputs across checks. [Gu et al., ICSE 2019, section III](https://faculty.cc.gatech.edu/~qrzhang/papers/icse19_tianxiao.pdf#page=6) describe refining GUI states when a shared action reaches different targets. Here the fixture and Swift search predicate provide the case table in advance. The browser verifies what each row actually opens.

## Card picker

The [selection model](uikit-picks-model.js) reads the eight cards, unit prices and original quantities from [App.swift](../../ios/App.swift). It checks the accessible names in the sample picker against that order. It generates all eight first selections and 64 ordered pairs. Picking the same card twice increases the quantity on its existing row. Picking different cards keeps both rows in selection order. Limiting a walk to two choices makes this set finite.

The [runner](uikit-picks.js) starts a fresh Chromium context for each pair. It checks the starting totals of 2 binders, 8 unique cards, 12 copies and $129. It then creates **Weekend trades**, chooses two cards and opens Home. At each selection it checks the labels, unit prices, quantities, row order and enabled controls. It verifies the four dashboard totals with prices calculated in cents. For example, Twilight then Flame should result in 3 binders, 10 unique cards, 14 copies and $154. Two copies of Twilight should give 3 binders, 9 unique cards, 14 copies and $149.

The completed walk verified 8 first choices, 64 ordered pairs including 8 duplicate choices, and 64 updated dashboards. Its 576 taps and 16 scrolls produced 72 named selection states and 72 incoming action links. The separate [public catalogue tests](../../test-views.js) exercise the generated links, including [Twilight then Flame](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#uikit-pick-1-8).

With the same local server and original UIKitWeb walk as the search checks, run

```sh
node --test scripts/apps/research/walk/uikit-picks.test.js
node scripts/apps/research/walk/uikit-picks.js --resume
node scripts/apps/research/walk/uikit-picks.js --verify --complete
```

Use `--limit 3` with `--resume` for a small batch. The runner keeps its checkpoints, PNGs, transition records and `verified.json` in `dist/new/walk/uikit-picks/`. A partial run can be checked with `--verify`. Adding `--complete` requires all 64 pairs and compares the checked-in public [card routes](../../views/library.json) with the verified states. The public site uses only the fixed selections and titles. It reconstructs each binder by interacting with the live app. No captured user session or font file is needed to open a link.
