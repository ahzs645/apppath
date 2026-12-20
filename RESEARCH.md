# Browser previews and journey review

## Recommendation

Use the AppPath comparison for reviewing TCGer and PGMaps together across screen sizes. Keep Playwright for repeatable browser journeys. Run [Maestro](https://github.com/mobile-dev-inc/maestro) on a device host for checks that depend on native controls, camera input, permissions, GPS or native map rendering. Feed screenshots from those checks into the same viewer.

For a live responsive design review of a URL, start with [Viewport Lab](https://github.com/Samanway-Koley/viewportlab). For mirrored clicks and scrolling, try [Responsively](https://github.com/responsively-org/responsively-app). TCGer's demo needed access to browser storage. During testing its embedded frame hit a storage denial. The recorder therefore opens each app as a top-level page in a clean Chromium session. This also lets the same journey use different controls on desktop and mobile.

## What already exists

| Tool and source | What it handles | How it fits |
| --- | --- | --- |
| [Viewport Lab](https://github.com/Samanway-Koley/viewportlab) · [live site](https://samanway-koley.github.io/viewportlab/) | Browser-based simultaneous viewport previews and custom sizes. Can run as a local static app. | Fast visual check of sites that allow framing. Embedding and browser storage policies still apply. |
| [Responsively App](https://github.com/responsively-org/responsively-app) | Open-source desktop browser with device layouts, mirrored interactions and screenshots. | Best fit for manually driving multiple live web sizes together. Requires a desktop installation. |
| [Playwright emulation](https://playwright.dev/docs/emulation) and [Trace Viewer](https://playwright.dev/docs/trace-viewer-intro) | Local tests can set viewport, touch, user agent and device scale. Traces retain actions and DOM snapshots. | Best fit for repeating multi-step web flows and debugging a failure. AppPath captures the selected states for visual review. |
| [Maestro](https://github.com/mobile-dev-inc/maestro) | Open-source Android, iOS and web automation using YAML flows, with a visual Studio editor. | The closest match for a shared cross-platform test framework. Native tests need a device, emulator, simulator or cloud runner. |
| [Percy for Playwright](https://github.com/percy/percy-playwright) | Takes named visual snapshots from Playwright tests and uploads them to a Percy build. | Useful for hosted visual regression review. Requires a service and approval to send captures. No uploads were made here. |
| [Storybook Viewport](https://storybook.js.org/docs/essentials/viewport) | Resizes component stories to preset and custom viewports in the browser. | Useful for component reviews with prepared data. End-to-end login and navigation still need a flow runner. |
| [Offloop UI Journey Review](https://github.com/OffloopHQ/ui-journey-review) | Validates and lays out a graph of captured screens and branches, with an embeddable viewer. | The underlying document format, second renderer and standalone export used by AppPath. |

These are documentation comparisons. The tests here used Chromium for web journeys, OpenPeach's React Native renderer for the phone previews, AppPath, the Offloop viewer, the other adapters described below and the apps' own test suites.

## Which mobile tools fit the browser

| Project | Browser path and verification |
| --- | --- |
| [Web Sim](https://github.com/nearbycoder/web-sim) | Ran the sample Daylight IPA and Focus Dial APK. Emulation covers a subset of the operating system APIs. Binary compatibility is app-specific. |
| [Swiftboard](https://github.com/tamir-spiritt/swiftboard) | Captured a conversation from the SwiftUI demo after selecting the first chat. Applicable to supported SwiftUI source. |
| [OpenPeach](https://github.com/Indosaram/openpeach) | Ran the React Native demo on the iPhone and Pixel presets from a local Bun host. Checked a real counter change. The separate app adapter runs React Native sources through OpenPeach's Fabric and Skia implementation. It keeps SVG vector data and press callbacks available for PGMaps. Its shared server can retain state between browser visits. |
| [Zoes Device](https://github.com/usezoes/zoes-device) | A browser can control a device through a host. The adapter contract was tested with a mock. A real attached device or simulator is required for live native testing. |
| [a16n Web Sim](https://github.com/a16n-dev/web-sim) | Uses React Native Web and React DOM. Its compatibility checker flagged MapLibre and Expo Dev Client for PGMaps. TCGer had no unresolved modules in the check, which alone does not verify runtime behavior. This is a separate project from the IPA and APK runner. |
| [Isomer](https://github.com/AttilaTheFun/isomer) | Experimental SwiftUI implementation with a web build path. Requires bringing compatible Swift code to its runtime. |
| [UI Tune](https://github.com/tsnAnh/ui-tune) | A tuning tool that can connect to a coding agent for source edits. Kept as a source reference to keep this review workflow read-only with respect to app code. |
| [Peach for Claude](https://github.com/sootbean/peach-claude-plugin) | A bridge to an installed Peach CLI. The plugin alone does not provide a browser engine. |

## Web results

- [TCGer demo](https://tcger.ahmadjalil.com/demo/) opens the sample account, displays the dashboard and enters the shared collection workspace. The mobile workspace has bottom navigation, while desktop exposes a left navigation rail. The public web collection displayed 66 cards. No personal credentials or collection writes were used.
- [PGMaps projects](https://pgmaps.ahmadjalil.com/dev/projects/) searches for Flight paths, inspects resources, opens the route globe, then changes to the flat map. The phone view expands a Details section and puts map controls in a bottom sheet. Desktop already shows the selected project's detail pane and has persistent side panels.
- Both flows used 393 × 852, 412 × 915 and 1440 × 900 Chromium viewports. The iPhone and Pixel profiles set touch input and mobile user agents. A device name in these web captures identifies an emulation profile. Testing Safari, native MapLibre, the camera and device permissions requires additional targets.

The GitHub pins in [sources.json](sources.json) identify the local source checkouts. The live public sites did not expose build revisions to this test. The captured provenance preserves that distinction.


## OpenPeach results

In the saved comparison, **All** matches desktop, iPhone web, Pixel web, iOS and Android by step. **React Native** isolates the two OpenPeach phone profiles. Each app has two corresponding steps on all five profiles. Extra web pages stay accessible as web-only steps.

| App and source | Verified on both the iPhone 17 Pro and Pixel 9 presets | Scope |
| --- | --- | --- |
| [TCGer mobile at 4a67a93699](https://github.com/ahzs645/TCGer/tree/4a67a93699ebf881eafa8128bb114947e2b3d329/apps/mobile) | Loaded the mobile entry point in `src/App.tsx`, pressed **Try demo** and opened the collection workspace. | The mobile demo supplies 12 cards. The [device adapter](scripts/native/device.js) keeps temporary storage in memory. The preview adapts the wordmark and loading indicator. Login, hardware and file operations need separate device testing. |
| [PGMaps Field at 67383c31c6](https://github.com/ahzs645/PGMaps/tree/67383c31c67bc75350f29b0b914348747a4ba44a/apps/mobile) | Rendered the Flight paths globe with nine airports and switched to **Flat map**. The capture checks that vector geometry was drawn. | The [screen host](scripts/native/pgmaps.jsx) loads the app's `GlobeView`, `FlightGlobe`, D3 geometry and Flight paths data. It adapts the header, Expo controls and SVG sizing. The full shell requires additional native modules and Metro loaders. GPS and native MapLibre are unverified. |

The OpenPeach worker runs locally under Bun. It renders one scene per request and dispatches button presses to the app. The browser displays the resulting frames. Saved HTML works offline for inspection. A live session requires the local server and installed dependencies. Neither preset establishes native device compatibility.

## Checks performed

- Captured 24 web frames and 8 OpenPeach app frames across the two projects. Replayed the button actions on both presets. Manual browser taps opened TCGer's iOS demo and changed PGMaps' Android projection.
- Switched among **Compare**, **AppPath** and **UI Journey Review** on six saved journeys in Chromium with external networking blocked. Also checked narrow layout, screen inspection, recording, export, import and branch navigation.
- Exported TCGer's Expo release bundles for both platforms with `pnpm --filter @tcg/mobile run bundle` from the TCGer root. Hermes produced 7.2 MB of iOS bytecode and 7.3 MB of Android bytecode. This verifies JavaScript bundling only. App signing, installation and device tests are separate steps.
- Passed 107 TCGer client runtime tests, 8 TCGer web operations tests and 120 PGMaps Field tests across seven suites. The opt-in PGMaps live-data test was skipped.

See [setup and replay](README.md) for the reproducible commands and [pinned sources](sources.json) for revisions. Updating an upstream checkout is an explicit operation. No app repository changes are required.
