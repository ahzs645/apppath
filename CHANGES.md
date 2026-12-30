# Changes

## December 30, 2026

These changes are in the source on `main`. The [public site](https://projects.ahmadjalil.com/apppath/) shows them after its next [publication](VIEWS.md#verify-and-publish).

### What is new

| Feature                          | What it does                                                                                                                                                                                                                  | Guide                                                    |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Page and Canvas modes            | A switch above the phone. Page uses HTML elements. Canvas draws the whole screen with Skia, over fully transparent elements that still take taps, typing and screen readers. If Skia cannot start, the phone returns to Page. | [Canvas](scripts/apps/CANVAS.md)                         |
| Touches and haptics on the phone | A dot follows each touch, and arcs with a name show each haptic. The browser vibrates where it can. The touch button hides both.                                                                                              | [Motion](scripts/apps/MOTION.md#motion)                  |
| TCGer's native effects           | The tab bar shrinks while scrolling down, content blurs behind the bars, and the Swift haptic calls work.                                                                                                                     | [Motion](scripts/apps/MOTION.md#motion)                  |
| Edge bounce                      | Lists stretch past their ends in desktop Chromium, including the Swift ones.                                                                                                                                                  | [Scrolling](scripts/apps/SCROLLING.md#what-apppath-does) |
| Spring feel                      | Sheets, the tab lens, switches, sliders and dismissed menus use springs written in Apple's three forms.                                                                                                                       | [Motion](scripts/apps/MOTION.md#motion)                  |
| Playground                       | A React Native editor beside a running phone. State survives an edit. Page: `lab/playground/`.                                                                                                                                | [Playground](scripts/apps/PLAYGROUND.md)                 |
| App map                          | 7 TCGer and 51 PGMaps screens, found by a crawler. Each one opens live. Page: `lab/atlas/`.                                                                                                                                   | [App map](scripts/apps/ATLAS.md)                         |
| Renderer scores                  | Compares Page and Canvas pictures of a view, and either one with a picture from an iPhone.                                                                                                                                    | [Canvas](scripts/apps/CANVAS.md#compare-with-an-iphone)  |

### Runtime review

- **UIKitWeb** moved to `46bd8402` and stays the default. It passes 15 of 15 probes.
- **The TCGer release** passes 21 of 26 imports, up from 20. With stand-ins for the missing parts and edits to copies of two files, all 148 sources typecheck. The release has not been linked or run. See the [TCGer release build](RENDERERS.md#tcger-release-build).
- **OpenPeach** at `23f4952` passes 6 of 15 probes, as before. The lab still runs an older OpenPeach build, so the same interactions have not been compared.
- **Not started:** running compiled apps through the current Web Sim or WasmAny, and editing Swift in the browser.

### Limits

- Canvas mode is slower without a GPU. Scrolling TCGer reached 5 frames a second against 21 in Page mode with software rendering.
- These changes were tested in desktop Chromium on Linux. Safari, a real GPU and real phones have not been tested.
- Spring, bounce and size values come from Apple's documentation, [UiUi](https://github.com/ktiays/UiUi) or approximation. No iPhone was measured for them.
- `npm run test:material` failed before this work and still needs a fix.

### Check it

Build and serve the lab with the [Linux instructions](scripts/apps/README.md#rebuild-and-verify-on-linux). The Swift effects also need `npm run build:uikitweb`, because the pinned Pages tree holds the earlier modules. Then run:

```sh
export PAGES_URL=http://127.0.0.1:4677/
npm test
npm run test:effects
npm run test:playground
npm run test:atlas
npm run atlas -- --check
npm run compare:renderers -- uikit-home maps-filter
```
