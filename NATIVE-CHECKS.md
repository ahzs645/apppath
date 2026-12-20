# TCGer and PGMaps native source checks

The original checks below cover isolated components and full-project compiler probes. The newer [interactive previews](PREVIEWS.md) build on them with separate browser targets and simulated services.

**OpenPeach ran a SwiftUI view from TCGer in Chromium.** I compiled the [dashboard empty state](https://github.com/ahzs645/TCGer/blob/4a67a93699ebf881eafa8128bb114947e2b3d329/mobile-apps/ios/TCGer/TCGer/Views/DashboardView.swift#L264) through OpenPeach's embedded SwiftWasm pipeline. The original view is unchanged. A small Swift app wrapper supplies an entry point and implements one missing `Text.fontWeight` method for the 22-point title. Both labels appeared, but a gray diamond replaced `folder.badge.plus`. There are no buttons in this view. The workbench's iOS Demo header is a default label.

The five-view comparison shows the web clients and React Native previews. The separate native gallery contains four Swiftboard fixtures, the OpenPeach SwiftUI render and seven PGMaps transit layer diagrams. I verified that Chromium could decode all 12 images and switch between Flow and Gallery without fetching external resources. The order of these fixtures does not represent navigation through an iOS app.

## What ran

| Check | Result | What the result covers |
| --- | --- | --- |
| [TCGer SwiftUI](https://github.com/ahzs645/TCGer/tree/4a67a93699ebf881eafa8128bb114947e2b3d329/mobile-apps/ios/TCGer) | 261 Swift files parsed with Swift 6.4.3 | The OpenPeach scanner found the Xcode project, TCGerApp entry point and RootView. Parsing checks syntax. The product requires Xcode 26 and an iOS 26 simulator or device. |
| [PGMaps Field](https://github.com/ahzs645/PGMaps/tree/67383c31c67bc75350f29b0b914348747a4ba44a/apps/mobile) | Eight Swift files parsed, including terrain code. Expo prebuild generated Android and iOS project files. | The app entry point is React Native. Swift code bridges five local modules into the iOS app. The generated AppDelegate imports Expo and React. The eight Swift files alone have no standalone app entry point. Prebuild used a disposable checkout without signing or uploads. |
| Swiftboard | Three isolated previews displayed the expected labels. One failed. | InitialSetupView, the dashboard's EmptyStateView and ErrorView rendered with preview inputs. The dashboard's folder symbol and setup icon became placeholder shapes. EmptyCollectionsView showed a literal `<Function>` and omitted **Create Binder**. Swiftboard's parser rejected the combined TCGer source and the combined PGMaps module source. The compiler syntax checks above help separate interpreter limitations from source syntax errors. |
| OpenPeach SwiftUI browser preview | Passed the two label checks. Icon fidelity failed. | The browser loaded the same 84,118-byte WebAssembly file as the Skia scene test. The 16 exported assets matched their manifest checksums. This exercises a SwiftUI component with an iPhone 17 Pro preset on Linux. |
| OpenPeach embedded Swift | The CLI rejected both full source sets in forced embedded mode. | TCGer uses Codable, JSONDecoder and unsupported imports. PGMaps uses Objective-C interop and ExpoModulesCore. Separate SwiftWasm compiler checks of the original files rejected AVFoundation in CardScannerCamera.swift and MapLibre in ForestLayer.swift when optional terrain was enabled. |
| OpenPeach standard Swift SDK | The SDK built and a control view passed type checking. Neither full app ran. | A Swift compiler scan of 263 staged TCGer files, including two generated files, found active imports of AVFoundation and CoreMedia. Swift's `canImport` checks found neither module in the built SDK. Type checking PGMaps' eight Swift files against that SDK failed on zlib by default and on MapLibre with native terrain enabled. |
| Swift XCTest on Linux | 11 passed | Seven original TCGer tests covered capture rearming and rarity ranking. Four new tests exercised PGMaps' original MapGzip decoder, covering single and concatenated members, band selection across chunk boundaries, invalid selections, truncation and size errors. The portable subset excludes ScannerCameraThrottleTests because it also needs LiveScanConsensus and ScannerSound. |
| OpenPeach Compose | Neither project rendered through the JVM worker. | The worker scanned 142 TCGer Kotlin files but failed to resolve Android and AndroidX dependencies starting at `android.os.Bundle` in MainActivity.kt. The PGMaps modules directory lacks a standalone Compose entry point. |
| [PGMaps transit check](https://github.com/ahzs645/PGMaps/blob/67383c31c67bc75350f29b0b914348747a4ba44a/apps/mobile/scripts/openpeach/README.md) | Passed all three assertion groups and generated seven Skia frames | Field read 597 rows. The test exercised deep links, 17 guide routes, seven exchanges, 24 zoom cases, simulated presses, route 55 selection, visibility, persistence and unmount. The downtown baseline has 52 stops. The filtered frame has 28 at the same zoom of 13.75. This adapter replaces MapLibre host views. The basemap, collision handling and native gestures still require a device. |
| TCGer Android on the JVM | Nine JUnit tests passed locally | The unmodified Kotlin tests cover card title extraction, rearming after capture and preview-analysis throttling. They do not require an emulator. |
| [TCGer Android in GitHub Actions](https://github.com/ahzs645/TCGer/actions/runs/49908947048) | Eight Maestro tests passed on a Pixel 6 profile running Android API 35 | Existing CI built the Android APK and ran the emulator tests. I verified the result XML against the pinned revision and recorded SHA-256 checksum in the run's parity-android artifact. The flows cover dashboard, card search, settings, offline grading, binder browsing and creation, and wishlist browsing and creation. The artifact contains test results and logs. It does not contain an APK or screenshots. |

### Native build boundaries

I stopped the standard TCGer CLI build when SwiftPM began recompiling the SDK. I also stopped the full TCGer type check after confirming missing imports separately. The SwiftUI control and the module checks used the completed first SDK build. The dependency results come from compiler probes, separate from the CLI build. A full iOS app binary was never produced.

The local Linux environment has no Apple SDK, Xcode, iOS Simulator, hardware-accelerated Android virtual device or attached test phone. I stopped both local Gradle builds during configuration. Neither produced an APK. An earlier TCGer Expo export produced JavaScript bytecode for each platform. It provides no evidence about the separate SwiftUI or Compose clients.

For native iOS validation, use the [TCGer project and XCTest scheme](https://github.com/ahzs645/TCGer/blob/4a67a93699ebf881eafa8128bb114947e2b3d329/mobile-apps/ios/README.md) and the [Field simulator walkthrough](https://github.com/ahzs645/PGMaps/blob/67383c31c67bc75350f29b0b914348747a4ba44a/apps/mobile/README.md#simulator-run-11-december-2026). In particular, verify the scanner with a camera, offline map packs, native MapLibre rendering, location and system permissions. These checks were outside the available hardware.

## Reproduce

Start with the AppPath checkout and the versions in [sources.json](sources.json). All commands below run from the AppPath root unless noted. Neither upstream app's tracked files are edited.

```sh
npm ci
npm run setup:mobile
npm run sources -- sync swiftboard
npm run check:openpeach
npm run check:swift-syntax
npm run test:swift
npm run test:kotlin
```

Swift tests need Swift 6.2 or later and zlib headers. The script copies just the selected portable code into a temporary Swift package. Kotlin tests need a JDK, kotlinc and Kotlin on PATH. Use the Gradle 8.9 wrapper distribution's JUnit and Hamcrest jars, or provide both paths in JUNIT4_CLASSPATH separated by a colon. The tested versions were JDK 17, Kotlin 2.2.21 and JUnit 4.13.2.

```sh
npm run check:compose
npm run check:swiftui
```

OpenPeach is pinned to [eae0c3b494](https://github.com/Indosaram/openpeach/tree/eae0c3b4947ded5dae3aaf49963148f10185c07e). Use Bun, Swift 6.4.3 and the matching SwiftWasm SDK with the full and embedded variants. The SwiftUI check saves its wrapper, app binary, scene and image in `dist/empty-binder`. The separate Compose check runs OpenPeach's Kotlin worker and writes its diagnostics under `dist/`. Expect unsupported targets to report failures.

### Run the TCGer SwiftUI component in a browser

The build command also runs the SwiftUI check. The browser test needs Chromium with WebGL. The test loads local files through Playwright and checks the module, workbench state and screen contents. I used software rendering in the cloud environment with `APPPATH_SOFTWARE_GL=1`.

```sh
npm run build:swiftui
npm run test:swiftui:browser
python3 -m http.server 4597 --bind 127.0.0.1 --directory dist/peach-browser
```

Open [the local workbench](http://127.0.0.1:4597/). If using the supplied browser ZIP, extract it and run the last command from inside the extracted directory without the `--directory dist/peach-browser` option. The ZIP already contains the compiled app and runtime.

To check the full TCGer Swift source separately, run the following.

```sh
APP="$PWD/.sources/tcger/mobile-apps/ios/TCGer"
OUT="$PWD/dist/tcger.wasm"
mkdir -p dist
(cd .runtimes/openpeach && bun packages/cli/src/cli.ts build-swiftwasm --project "$APP" --out "$OUT" --embedded off)
```

Use `--embedded force` to check the smaller runtime. To reproduce the PGMaps module check in that profile, set `APP="$PWD/.sources/pgmaps/apps/mobile/modules"` and use a separate output path. This tests the module source against the compiler profile. Launching Field itself requires Expo.

### Browser evidence

The upstream PGMaps transit test imports an older OpenPeach reconciler. The newer AppPath pin does not expose that file. Use a separate checkout at the revision PGMaps specifies. The optional bundler diagnostic also reported a missing `babel-plugin-syntax-hermes-parser`. The isolated `--render` test completed on the PGMaps pin. Run `npm run test:apps -- pgmaps` first to materialize the geography submodule. Its default sparse data selection needs the additional four transit inputs below.

```sh
git -C .sources/pgmaps/vendor/bcdatamapper sparse-checkout add \
  /datascrapers/transit/output/prince_george_gtfs_routes.geojson \
  /datascrapers/transit/source/bc_transit_pg_stops.geojson \
  /datascrapers/citypg/output/transit_bus_stops.geojson \
  /datascrapers/transit/output/prince_george_gtfs_summary.json
export OP="$PWD/.runtimes/pgmaps-openpeach"
git clone --no-checkout https://github.com/Indosaram/openpeach.git "$OP"
git -C "$OP" checkout --detach a157ddf3980dee0220a1f85048b8ed4dafd70c30
(cd "$OP" && bun install --ignore-scripts --frozen-lockfile)
(cd .sources/pgmaps && bun apps/mobile/scripts/openpeach/check.mjs --render)
```

Use the Swiftboard browser engine build listed below, with Chromium configured as in [README](README.md). The script checks the engine checksum before loading it. The source processing and rendering run locally in Chromium with external requests blocked.

```sh
export SWIFTBOARD_WASM="$PWD/.runtimes/swiftboard.wasm"
curl -fL 'https://swiftboard.spiritt.app/_releases/a91aa5f0-ac73-4aee-9df9-0d5e675284ef/swiftboard.wasm?v=1794904751' -o "$SWIFTBOARD_WASM"
npm run check:source-previews
```

The command writes `dist/source-checks.json` and `dist/source-previews.html`. It returns exit code 1 when a label check or parser check fails, preserving the evidence for inspection. The gallery includes the OpenPeach Swift and PGMaps images when their respective renders are present.
