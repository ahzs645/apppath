# Click through the OpenPeach previews

The current site opens UIKitWeb by default. [Browse live app views](https://projects.ahmadjalil.com/apppath/AppPath-Views.html) or [read the catalogue and release guide](VIEWS.md). This page covers the earlier OpenPeach targets. Building them alone does not assemble the mobile lab.

[TCGer in SwiftUI](https://projects.ahmadjalil.com/apppath/legacy.html#tcger) · [PGMaps Field in React Native](https://projects.ahmadjalil.com/apppath/legacy.html#pgmaps) · [Compare saved captures](https://projects.ahmadjalil.com/apppath/compare.html)

The [default homepage](https://projects.ahmadjalil.com/apppath/) now uses [UIKitWeb](scripts/apps/README.md). The two earlier OpenPeach journeys below remain available at `legacy.html`. Confirm real camera input, GPS accuracy and device performance on hardware.

The browser runs two purpose-built preview targets. Neither is the complete production app. They use an iPhone 17 Pro layout. The same page supports desktop pointers and phone touch input. The comparison viewer has separate desktop, iPhone web, Pixel web and OpenPeach React Native iOS and Android captures. A device preset in OpenPeach cannot validate an operating system.

## What to try

| Preview | Browser check | Source and substitutions |
| --- | --- | --- |
| TCGer | Open Favorites Binder and Charizard ex. Add or remove a copy. Tap Scan, capture Mew ex and add it to Trade Binder. Home should show 5 unique cards and 8 copies if the other quantities are unchanged. Also try creating a binder, toggling a wish or hiding prices. | [The Swift generator](scripts/pages/tcger.js) adapts pieces of TCGer’s iOS dashboard, tab model, stats, collection cards, wish list rows and collection totals. [Preview.swift](scripts/pages/Preview.swift) supplies the root, navigation, simple models, library, sample prices and simulated capture. OpenPeach compiles this target to WebAssembly. |
| PGMaps Field | Tap a point, save the stop and reopen it. Switch from Explorer to Transit to see 597 records. Add or remove a sample note in Field. | [The Field build](scripts/pages/pgmaps.js) keeps the app bootstrap, workspace hooks, transit reader, navigation, favourites and observation logic. A [React Native screen](scripts/pages/Field.jsx) hosts these features. A [canvas](scripts/pages/MapSurface.jsx) draws local shapes in place of native MapLibre. The sample position is fixed. |

Restart or switch apps to clear session state. The previews use sample data and local files. They do not request camera or GPS access. The route diagram uses a snapshot of BC Transit and City of Prince George data from [bcdatamapper](https://github.com/ahzs645/bcdatamapper/tree/d1e173ef1ed5ea39c9d2cae2cc1f21f506fa8d5a/datascrapers). It is unsuitable for trip planning. [Open the renderer workbench](https://projects.ahmadjalil.com/apppath/tcger/) for the underlying OpenPeach export. Device controls can change the frame, while the preview layout is designed for 402 × 874.

### Why a preview target is necessary

TCGer’s [iOS project](https://github.com/ahzs645/TCGer/tree/4a67a93699ebf881eafa8128bb114947e2b3d329/mobile-apps/ios) uses Apple APIs and Swift language features that OpenPeach’s embedded Swift runtime lacks. A camera stub alone cannot supply the complete SwiftUI, Foundation and Apple SDK interfaces. [PGMaps Field](https://github.com/ahzs645/PGMaps/tree/67383c31c67bc75350f29b0b914348747a4ba44a/apps/mobile) is an Expo app with native modules. Its Swift files implement bridges. Its entry point is React Native. See [compiler and source checks](NATIVE-CHECKS.md).

The [frame adapter](scripts/pages/frame.js) is local to TCGer. This pinned Swift writer sends a complete tree with reused layer IDs after each tap. The adapter recognizes a new root in that format and clears the preceding tree before applying the next one. It leaves React Native’s incremental rendering alone.

## Native validation

Use the [TCGer Xcode instructions](https://github.com/ahzs645/TCGer/blob/4a67a93699ebf881eafa8128bb114947e2b3d329/mobile-apps/ios/README.md) and [PGMaps Field setup](https://github.com/ahzs645/PGMaps/blob/67383c31c67bc75350f29b0b914348747a4ba44a/apps/mobile/README.md). The browser checks cover only the controls listed above. The following checks still need native runs.

1. On an iOS 26 simulator, build the TCGer scheme and run XCTest. Repeat the binder and wish list interactions, relaunch and verify persistence. Check permission denial and recovery. Use a physical phone to verify camera recognition and repeated scans.
2. Build Field with its native modules in an iOS simulator and Android emulator. Exercise native map layers, pan and zoom, simulated location, permissions, offline packs and relaunch. Check the same stop against the source data.
3. Test TCGer’s separate Android client on Android. Compare native screenshots and behaviour with the corresponding browser flows. Test authentication, syncing, billing and sensors in their own supported test environments before release.

## Build and test

Use Node.js 22.14 or newer, Git, Bun, Chromium, Swift 6.4.3 and the matching full and embedded SwiftWasm SDKs. The Swift SDK list should include `swift-6.4.3-RELEASE_wasm` and `swift-6.4.3-RELEASE_wasm-embedded`. Set `SWIFT_LICENSE` if your toolchain stores its license outside the normal Swift share directory. The first setup downloads the source checkouts and dependencies. Revisions live in [sources.json](sources.json). The scripts stage adapted files under `dist/` and leave the upstream sources unchanged.

```sh
npm ci
npm run setup:pages
npm run build:pages
python3 -m http.server 4677 --bind 127.0.0.1 --directory dist/pages
```

Open [the local site](http://127.0.0.1:4677/) in a WebGL-capable browser. Run the following in a second terminal. Set `CHROME_PATH` if Chromium is outside the usual Playwright or Linux locations.

```sh
npm run test:pages
PAGES_URL=https://projects.ahmadjalil.com/apppath/ npm run test:pages
```

The [browser checks](scripts/pages/test.js) click and tap the rendered screens, read the OpenPeach accessibility tree and save screenshots under `dist/`. The site includes both exports, a standalone comparison of checked-in journeys and [license notices](https://github.com/ahzs645/apppath/tree/gh-pages/licenses). Local captures stay out of this build.

## Publish

For the combined site, finish with the [mobile build](scripts/apps/README.md#rebuild-and-verify-on-linux) and [public checks](VIEWS.md#verify-and-publish). Confirm the preview, view catalogue and guide images are present before publishing.

After checking the local build, a maintainer runs `bash scripts/pages/publish.sh`. This pushes the static files to the separate `gh-pages` branch. Commit the resulting `scripts/pages/revision.txt` with the source changes on `main`. The Pages workflow deploys that specific tested revision. Rebuild and rerun the tests after updating a source pin or renderer. No server process, source checkout or API key is needed on GitHub Pages.
