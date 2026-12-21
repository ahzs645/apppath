# Mobile renderer comparison

Each app is bundled once from the component registered by Expo in `apps/mobile/index.ts`. Both renderers consume that same bundle at `lab/<app>-web/bundle.js` and get a separate React tree and in-memory services per iframe. This avoids maintaining copies of the app screens. The earlier SwiftUI, UIKit and Objective-C fixtures remain available for testing their own rendering paths.

| Target | Source | Start here |
| --- | --- | --- |
| [TCGer](https://projects.ahmadjalil.com/apppath/lab/#tcger-web/tcger-peach) | [Mobile root](https://github.com/ahzs645/TCGer/blob/4a67a93699ebf881eafa8128bb114947e2b3d329/apps/mobile/src/App.tsx) | Open local library for an empty session or Try demo for the built-in 12-card collection. Open Binders. |
| [PGMaps](https://projects.ahmadjalil.com/apppath/lab/#pgmaps-web/pgmaps-peach) | [Mobile root](https://github.com/ahzs645/PGMaps/blob/b861bd0c742815acb2d022b53928dec94282ca4c/apps/mobile/src/App.tsx) | Wait for Prince George layers. Switch between Maps, Saved and Explore. Zoom on the web map. |
| [Glass](https://projects.ahmadjalil.com/apppath/lab/#gallery/glass-variants) | [Variants](https://github.com/pchelnikov/Liquid-Glass-Examples/blob/07ef7a2ca5e1d361a41dc14a076f9f8a2b6ec0bc/LiquidGlassGallery/Examples/VariantsExample.swift) | Compare the compiled Swift gallery with the supplied static reference. |

## Scope

This runs React Native client code in a browser. It does not boot iOS or load an IPA. The PGMaps host selects iOS 26 control branches and provides JS implementations for Expo UI, symbols and glass. RN Web uses DOM elements and MapLibre GL JS. OpenPeach uses its RN renderer and draws throttled snapshots from an offscreen MapLibre canvas. Use RN Web for direct map gestures. Network access is needed for basemaps and public data. Feature counts vary.

These are disposable comparison sessions. Reloading or changing a pane clears it. TCGer server access is restricted and account fields are disabled. Use test data only. The service layer provides in-memory storage and a subset of SQLite through sql.js. Camera, authentication, GPS, offline downloads, background jobs, sharing and native file pickers are unavailable. Some native components, map sources, markers, symbols, sheet actions and animations are partial. Hardware features and every subpage have not been validated. OpenPeach text metrics and safe areas can differ.

Glass in PGMaps uses native component boundaries, CSS backdrop filtering, translucent rims, pointer highlights and a rounded displacement field in compatible browsers. OpenPeach has a simpler translucent treatment. Gallery material overrides are scoped to the three variant cards. Browser effects cannot establish iOS fidelity or performance.

## Rebuild and verify on Linux

Run from the repository root with Node 22.14+, npm, Git, Python 3 and Chromium. Use a clean build directory. Keep the pinned Pages commit accessible so assembly can extract the existing OpenPeach browser host and compiled gallery.

```sh
npm ci
git fetch origin gh-pages
npm run setup:mobile-lab
npm run build:mobile-lab
python3 -m http.server 4677 -b 127.0.0.1 -d dist/pages
```

In another shell, set CHROME_PATH if necessary and run `npm run test:mobile-lab`. The test requires public map services. To check a deployment, set PAGES_URL to the site root with a trailing slash. The optional LAB_PROXY is passed to Playwright. Run `npm run test:lab` separately after stopping the local server for the older renderer and preview tests.

Source pins and sparse paths are in setup.sh. MOBILE_SOURCES can select an alternate parent of the two matching checkouts. The default is .sources/mobile. The dependency graphs in dist/*-web-meta.json are for local inspection. Publish only dist/pages using the repository's pinned Pages workflow.
