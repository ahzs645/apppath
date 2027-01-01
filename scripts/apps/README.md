# Mobile renderer comparison

See [scrolling in a web phone](SCROLLING.md) for the differences between the Graphite renderer and this project's UIKitWeb lists, the private iPhone reference measurements and a desktop scrollbar regression test.

[Browse the live catalogue](https://projects.ahmadjalil.com/apppath/AppPath-Views.html) or use the [view browser guide](../../VIEWS.md) for filters, direct links, JSON output and deployment. The [public build](views/build.js) opens a fresh app frame for each destination.

The view browser can draw each phone with page elements or with [one Skia canvas](CANVAS.md). It also shows touches and haptics on the phone. See [motion](MOTION.md) for the animation, bounce and tab bar behaviour. The [playground](PLAYGROUND.md) edits a React Native app beside the phone, and the [app map](ATLAS.md) shows every screen a crawler reached and the taps between them. The [phone tools](TOOLS.md) change settings, record taps, find code and list requests. [React Native's controls](REACT-NATIVE.md) are drawn as on iOS. [Hot reload](HOT-RELOAD.md) shows an edit to TCGer or PGMaps on the phone.

The homepage and lab start with **UIKitWeb**. The iOS and RN targets are separate builds.

The [screen browser and test guide](research/README.md) covers the private local builds, chapter navigation, Swift source inventory, isolated component previews and live replay. Keep these files separate from GitHub Pages. The hosted lab has its own build and uses public assets.

- [TCGer iOS](https://projects.ahmadjalil.com/apppath/lab/tcger-ios/) compiles the [Swift dashboard](https://github.com/ahzs645/TCGer/blob/4a67a93699ebf881eafa8128bb114947e2b3d329/mobile-apps/ios/TCGer/TCGer/Views/DashboardView.swift), statistics, binder rows, preview strip and tab metadata. [Staging](ios/stage.py) selects the loaded dashboard branch and replaces notification, network and image-cache dependencies. [The host](ios/App.swift) supplies a UIKit window and UIHostingController, local cards and artwork, a three-tab shell, detail editing and a price toggle. Changing a card count updates the overview. This target covers part of the iOS app and runs on WebAssembly.
- **UIKitWeb · RN**, **RN Web** and **OpenPeach** use each Expo application's `apps/mobile/src/App.tsx` bundle. The UIKitWeb bridge paints UILabel, UIButton and UIView controls and dispatches UIAction. RN Web handles sizing, nested text, scrolling, accessibility and keyboard input. Each frame owns its state.
- [PGMaps pages](https://projects.ahmadjalil.com/apppath/lab/pgmaps-pages/) covers 75 app destinations, 30 catalogue entries and 161 [project readers](https://projects.ahmadjalil.com/apppath/lab/pgmaps-pages/?section=projects). The [MapLibre guide](MAPLIBRE.md) links to campus floors, directions, terrain and attribution. It explains which information comes from PGMaps and how to reproduce the iPhone comparison. The [project list](pgmaps/projects.json) records the slugs, titles and regions from the [PGMaps catalogue](https://pgmaps.ahmadjalil.com/data/projects/index.json) at capture time. A project link matches a real catalogue slug and calls the app’s own result selection handler. The [route adapter](pgmaps/launch.js) calls the source navigation actions once per deep link. It opens the preceding step for actions that require an explicit save or download. The build also translates the native cache header into a browser fetch cache option.

| Target                                                                         | Source                                                                                                                                                          | Start here                                                                                             |
| ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| [TCGer](https://projects.ahmadjalil.com/apppath/lab/#tcger-web/tcger-peach)    | [Mobile root](https://github.com/ahzs645/TCGer/blob/4a67a93699ebf881eafa8128bb114947e2b3d329/apps/mobile/src/App.tsx)                                           | Open local library for an empty session or Try demo for the built-in 12-card collection. Open Binders. |
| [PGMaps](https://projects.ahmadjalil.com/apppath/lab/#pgmaps-web/pgmaps-peach) | [Mobile root](https://github.com/ahzs645/PGMaps/blob/3e16038e0cd08efbf9a606e65b53349031cad7f9/apps/mobile/src/App.tsx)                                          | Wait for Prince George layers. Try Maps, Saved, Field and Explore. Zoom on the web map.                |
| [Glass](https://projects.ahmadjalil.com/apppath/lab/#gallery/glass-variants)   | [Variants](https://github.com/pchelnikov/Liquid-Glass-Examples/blob/07ef7a2ca5e1d361a41dc14a076f9f8a2b6ec0bc/LiquidGlassGallery/Examples/VariantsExample.swift) | Compare the compiled Swift gallery with the supplied static reference.                                 |

## Scope

The PGMaps [IEA reader](pgmaps/hubs.js) accepts a local JSON or gzip hub snapshot in a standard browser file picker. The app validates the records with PGMaps' own adapter. The public build omits the underlying dataset.

The mobile previews run client code in a browser. They do not boot iOS. The PGMaps host selects iOS 26 control branches and provides JS implementations for Expo UI, symbols and glass. RN Web uses DOM elements and MapLibre GL JS. OpenPeach uses its RN renderer and draws throttled snapshots from an offscreen MapLibre canvas. UIKitWeb and RN Web support direct map gestures. Network access is needed for basemaps and public data. Feature counts vary.

On the main map and the UNBC campus map, **Centre on me** asks before using your browser’s location. Choose **Use location** to centre the camera once. If the Device panel gives the phone a place, PGMaps shows its own follow button instead. A secure browser and location permission are required. Map providers can infer the area you view from the requested tiles. The [location control](pgmaps/locate.js) starts no tracking and saves no coordinates. Test its consent and error handling with `node --test test/map-locate.test.js`.

These are disposable comparison sessions. Reloading or changing a pane clears the local session. The five linked online planning and library workspaces run on the PGMaps website in a sandboxed frame with separate browser storage. Localhost can restrict that storage. Open the link below the frame if storage is blocked. External hosts and the OpenPeach comparison use links instead of embedding the workspace. TCGer server access is restricted and account fields are disabled. Use test data only. The service layer provides in-memory storage and a subset of SQLite through sql.js. A data-only download can be reopened in the same session. Camera, authentication, GPS tracking, native basemap packs, background jobs, sharing and device file pickers are unavailable. Some native components, map sources, markers, symbols, sheet actions and animations are partial. The page checks verify rendering and selected interactions. They do not certify every tool, device feature or remote dataset. OpenPeach text metrics and safe areas can differ.

Glass in PGMaps uses component boundaries, CSS backdrop filtering, translucent rims, pointer highlights and a rounded displacement field in compatible browsers. Selected controls sample the map when the compositor cannot blur it through a scaled frame. Reduce Transparency switches to opaque materials. The host distinguishes radio pickers, action menus, custom Expo popovers and movable map sheets. OpenPeach has a simpler translucent treatment. Gallery material overrides are scoped to the three variant cards. Browser effects cannot establish iOS fidelity or performance.

## Rebuild and verify on Linux

Run from the repository root with Node 22.14+, npm, Git, Python 3 and Chromium. Use a clean build directory. Keep the pinned Pages commit accessible so assembly can extract the existing OpenPeach browser host and compiled gallery.

```sh
npm ci
git fetch origin gh-pages
npm run setup:mobile-lab
npm run build:mobile-lab
npm run serve
```

The pinned Pages tree includes compiled modules and screenshots. To rebuild the two mobile Swift modules, install Swift 6.4.4 and its matching WebAssembly SDK, then run `npm run build:uikitweb` followed by `npm run build:mobile-lab`. The optional arguments `-- ios` and `-- bridge` build a single product. The SDK and compiler must match. This also works on a Mac with Apple silicon, with the same Swift from [swift.org](https://www.swift.org/install/) in place of Xcode's.

The Swift build applies [the AppPath patch](uikit/patches/ios-effects.patch) to a disposable UIKitWeb checkout in `.runtimes/mobile-uikit`. It adds the shrinking tab bar, scroll edge effects, edge bounce and haptics. To change them, edit a separate checkout at the pinned revision, export its diff over that file and rebuild. Nothing is sent to the upstream project. Until the Pages tree is published again, `npm run test:effects` needs these rebuilt modules.

Run `npm run test:pgmaps` to check the guide in Chromium and write screenshots under dist/pgmaps-views. Run `node scripts/lab/assemble.js` afterwards to install them. Pass one or more keys, for example `npm run test:pgmaps -- table query`, for a subset. The page test opens each project’s first screen. [The story test](test-stories.js) checks the full maps and return navigation. [The chapter test](test-chapters.js) traverses the chapters and checks the selected map and narrative. For the online workspaces, verify storage using the deployed site. Set PAGES_URL to the site root with a trailing slash to run the browser tests there. `npm run test:uikit` checks the homepage, binder edits, map controls, small-screen layout, guide and compiler matrix.

In another shell, set CHROME_PATH if necessary and run `npm run test:mobile-lab`. The test requires public map services. To check a deployment, set PAGES_URL to the site root with a trailing slash. The optional LAB_PROXY is passed to Playwright. Run `npm run test:lab` separately after stopping the local server for the older renderer and preview tests.

Source pins and sparse paths are in setup.sh. MOBILE_SOURCES can select an alternate parent of the two matching checkouts. The default is .sources/mobile. The dependency graphs in dist/*-web-meta.json are for local inspection. Publish only dist/pages using the repository's pinned Pages workflow.
