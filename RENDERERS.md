# AppPath renderer lab

The [default pair](scripts/apps/README.md) runs a Swift iOS preview of TCGer and the PGMaps Expo app with UIKitWeb controls. The [support matrix](https://projects.ahmadjalil.com/apppath/lab/support/) lists 28 projects and compares 15 Swift examples across ten targets. Run `npm run check:uikit` to reproduce the Linux probes and layout check for UIKitWeb and Piki with Swift 6.4.4. The Wasm diagnostics are pinned observations.

Run two independent 402 × 874 previews on Linux. Open **SwiftUI** to compare the DOM and Canvas versions, **ARM64** for UIKitWeb and Web Sim, or **Gallery** for the compiled SwiftUI examples and the author's screenshot. The address remembers both selections. Reload either pane or reset both to start over. The same renderer can run on both sides.

## Other tools on the site

- [Canvas mode](scripts/apps/CANVAS.md) draws the phone's screen with Skia. It can also score each renderer against pictures from an iPhone.
- The [playground](scripts/apps/PLAYGROUND.md) edits a React Native app beside a running phone.
- The [app map](scripts/apps/ATLAS.md) shows the screens a crawler reached and opens each one live.

## What the comparison measures

See [fonts and glass](scripts/apps/research/appearance.md) for the measured differences between the public fallback and the supplied SF Pro examples, including the backdrop behind the tab bar.

| Mode | Code running in Chromium | Interpretation |
| --- | --- | --- |
| [Mobile UIKitWeb](https://github.com/iamcgn/swiftui-web/tree/46bd8402fa113ff47eda08cf617eb8f2b33592f1) | Swift UIApplicationDelegate and UIHostingController for TCGer, hosted UIView, UILabel and UIButton trees for RN | Selected iOS views with a local session. RN uses web layout and MapLibre. |
| [WasmAny](https://github.com/felix021/wasmany/tree/4e0d40506dbe38a52ea7e83beb7a044ce7b24a46) | The same Records ARM64 guest as Web Sim, packaged in Records.ipa | A Go WebAssembly worker runs the guest. Browser controls draw the resulting tree and forward taps. Build after the Objective-C sample with Go 1.27.5 and `npm run build:wasmany`. |
| OpenPeach | The [mobile lab](scripts/apps/README.md) runs both Expo bundles. The [legacy previews](PREVIEWS.md) run selected TCGer SwiftUI and PGMaps React Native views. | The mobile PGMaps pane shows snapshots of an offscreen map. The legacy preview draws local shapes. |
| [SwiftUI DOM](https://github.com/Vitorsilveira31/SwiftUIWeb/tree/bd9bd8287b2597637bb01768f12466cdc3634d6c) | Embedded Swift compiled to Wasm with browser DOM rendering | Original ButtonStylesExample plus a sample screen. The prominent button keeps its orange tint. Glass buttons look flat. |
| [SwiftUI Canvas](https://github.com/iamcgn/swiftui-web/tree/2e19cf19e229dbc51057ecb06789b9f3c21bde5f) | SwiftUIWeb Wasm with a Canvas renderer | The original overlay painted but ignored taps in this test. Replacing the overlay with a ZStack made the buttons interactive. The prominent button renders blue and the regular button has low contrast. |
| UIKit Canvas | Swift UIKitWeb and the Regular and Clear surfaces extracted from UIKitIntegrationExample | AppPath supplies a view controller and replaces the SwiftUI representable wrapper. The two surfaces differ visibly in opacity. |
| [Web Sim ARM64](https://github.com/nearbycoder/web-sim/tree/216901bc9a1c1d0868762066f3cd1d8b698ca423) | [Objective-C UIKit program](scripts/lab/Records.m) compiled with Clang and LLD to an ARM64 Mach-O, executed with Web Sim, Oil and Unicorn in the browser | The guest owns layout, state, text and target/action. AppPath annotates the view tree for glass painting. The guest targets iOS 16 using Web Sim declarations. This does not exercise Apple's iOS 26 SDK. |
| Web Sim Paint | Web Sim's canvas glass painter with HTML controls and local JS state | Change the material or radius below either pane. Compare two settings without relaunching an app. |
| [CrossSwift](https://github.com/crossswift/crossswift/tree/8f7c357b076e4d83e3db6aaf041df09d02a039b6) | SwiftUI compiled from a staged Xcode project to browser HTML and Wasm | Standard control baseline. The build omits glass modifiers and unused demo resources. |

The five compiled sample screens and the Paint fixture share two tasks. Add a Charizard ex copy and verify the total changes from $42 to $84. Save stop 180053 at N Nechako Rd at Arend Dr. The PGMaps sample is a Swift or Objective-C recreation of one interaction from the React Native preview. These screens do not load either full production application. The existing AppPath branches, local pane state and Paint controls do not implement Swiftboard source branching or UI Tune code editing.

## Additional local UIKit tests

The [live support matrix](https://projects.ahmadjalil.com/apppath/lab/support/) compares 28 projects. It shows all ten compiler targets on larger screens. Choose **Compare two** to focus on a pair. Select a Swift example to read the code and any diagnostics. The [runtime checks](https://projects.ahmadjalil.com/apppath/lab/support/#runtime) record button callbacks, editing events, navigation and tab support separately. Use **Tested locally** or **Review only** to filter the project list. Tests include single-library checks and adapted sample apps.

Run `npm run test:support` against the assembled site or set `PAGES_URL=https://projects.ahmadjalil.com/apppath/` for the deployed version. The [additional compiler and action results](scripts/lab/support/additional.json) record only the per-example diagnostics and small runtime measurements. [Wasm checks](scripts/apps/research/wasm-probes.py) and [Linux tests](scripts/apps/research/linux/) describe the inputs. The two isim targets count as two configurations of the same project.

Keep UIKitWeb as the default for the paired browser preview. OpenPeach is the next candidate, and the compiler result above is what holds it back. Pick the SwiftAnywhere build for the wider TCGer iOS flows. PGMaps Field starts in Expo and uses native modules, Swift controls and [an interactive MapLibre surface](scripts/apps/research/maplibre-prior-art.md#choosing-a-map-for-pgmaps). TCGer also has a separate SwiftUI project. Their dependencies explain why changing just the UIKit renderer cannot expose every page.

The same [15 Swift snippets](scripts/lab/support/probes.json) cover windows, labels, actions, layout, focus, lists, navigation, presentation, storyboards and glass. The compiler column counts accepted snippets. The last column summarizes distinct runtime observations in this checkout. Compare the [test code](scripts/apps/research/linux/) and [pinned results](scripts/apps/research/review.cjs) before selecting a renderer.

| Implementation | Compiled | What happened at runtime |
| --- | ---: | --- |
| [UIKitWeb](https://github.com/iamcgn/swiftui-web/tree/46bd840) | 15/15 | Two programmatic primary actions produced two callbacks. The PGMaps tab callbacks worked. AppPath supplies map rendering, gesture handling and symbol artwork. |
| [SwiftAnywhere](https://github.com/Lxvi101/SwiftAnywhere/tree/v0.1.0) | 15/15 | The adapted TCGer project opened five tabs and changed the sample collection. The isolated PGMaps tab test used replacement artwork. |
| [isim](https://github.com/kolabs-dev/isim/tree/v0.36.0) | 14/15 on iOS 17, 15/15 on iOS 26 | Glass is gated on iOS 26. Linux tests exercised the Swift dashboard and the adapted TCGer project. The PGMaps tab delegate needed an NSObject coordinator. |
| [OpenUIKit](https://github.com/Vercantez/openuikit/tree/f039b1a) | 15/15 | Touch worked, but the two programmatic primary actions produced zero callbacks. The four PGMaps tabs needed template images. |
| [QuillUI](https://github.com/Lore-Hex/QuillUI/tree/006b072) | 15/15 | Actions, editing, constraints and navigation worked. The app-specific tab check exposed missing UITabBarDelegate and selectedImage APIs. |
| Swiftboard | 7/15 | The compiler results describe the supported subset. |
| [OpenPeach](https://github.com/Indosaram/openpeach/tree/23f4952d5349524ff85c8527b9498e9b14c13f30) | 6/15 | [Rebuilding UIKit at 23f4952](scripts/apps/research/review.cjs#L23), 43 commits after 618c137, gave the same compiler result. `UIAction`, `NSLayoutConstraint`, `UIStackView`, `UICollectionView`, `UIAlertController`, `UIStoryboard` and `UIGlassEffect` are still missing. |
| Piki | 5/15 | The compiler results describe the supported subset. |
| [Rune preview](https://github.com/timsonner/swiftui-rune-preview/tree/0b2fa3a) | 0/15 | The SwiftUI scene ran with a separate HTML presenter. Its UIKit module exposes placeholders. |

The strongest counterexample to relying on compiler counts is the difference between OpenUIKit and QuillUI. Both accepted every snippet. One missed a dispatch event, and the other lacked types used by the app. The same distinction applies to glass. A renderer can accept `UIGlassEffect` while leaving the backdrop opaque or missing the highlights over a moving map.

The [private screen browser](scripts/apps/research/README.md) keeps observations on the two app revisions separate. Its tests check a foreground label, a selection or a map change and the return path where available. Each shortcut needs its own launch evidence. The hosted support table and this local comparison have separate build inputs.

## What the OpenPeach benchmark covers

OpenPeach’s [December 20, 2026 scoreboard](https://github.com/Indosaram/openpeach/blob/618c137d01555dc441cfb3613c354c85234262ec/benchmarks/PREVIEW_SCOREBOARD.md) reports 34 of 35 previews passing across React Native, SwiftUI, Capacitor and Flutter. The [pass criteria](https://github.com/Indosaram/openpeach/blob/618c137d01555dc441cfb3613c354c85234262ec/benchmarks/run-preview-benchmark.ts#L587-L594) require an initial ready frame and no exceptions, console errors or local 404s. They do not check that each tap reaches its intended screen. The sample excludes TCGer and PGMaps.

The [lab host](scripts/apps/host.js#L129-L135) loads both mobile OpenPeach comparisons with the browser runtime from [Pages revision 3c67fab](https://github.com/ahzs645/apppath/blob/3c67fabcec38b09f518bc157faaae066889a3ca4/pgmaps/manifest.json#L11-L19). The separate UIKit compiler checks at 618c137 and 23f4952 did not update that runtime, so its behaviour in the lab is from the older revision. After a runtime change, run [`npm run test:mobile-lab`](scripts/apps/test.js#L60-L102) to check the TCGer demo and Binders, PGMaps results and tab changes in both OpenPeach and RN Web.

## TCGer release build

The [live TCGer dashboard](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#uikit-home) runs the selected SwiftUI views described in the [mobile build notes](scripts/apps/README.md). A separate compiler test checks the unmodified iOS release at `320fdd09`. It uses UIKitWeb at `46bd8402` with [the AppPath patch](scripts/apps/uikit/patches/ios-effects.patch), the framework compatibility modules from the same checkout, and the Swift 6.4.4 WASI SDK.

**21 of 26 imports passed.** [The full results](scripts/lab/support/release-imports.json) include submodules. `CoreImage.CIFilterBuiltins` is new since `987c6bd8`. `CoreML`, `CoreMedia`, `CoreVideo`, `VideoToolbox` and `VisionKit` are still missing. The [public comparison](https://projects.ahmadjalil.com/apppath/lab/support/#tcger) lists both groups.

The unmodified release stops at the first missing import. A second pass adds [stand-ins](scripts/apps/research/release-stubs/) and edits copies of two files. **All 148 sources then typecheck without an error.** The stand-ins show what is left to build:

| Missing in UIKitWeb | Stand-in |
| --- | --- |
| Core ML, live data scanning, and Vision's Core ML and document requests | Throw, return nothing or report that the feature is unavailable. TCGer already handles each case. |
| Perspective correction in Core Image, and the conversion from a video frame to a picture | Return nothing, so scanning keeps the original picture or skips the frame. |
| `CMSampleBuffer` and `CVPixelBuffer` under their own module names, and `CGContext` in Core Graphics | Point to the types that UIKitWeb has in AVFoundation and UIKit. |
| `vDSP.DCT`, `ByteCountFormatter` and one rectangle initializer | Small working versions. The rectangle keeps only the box around its corners. |

The two edits remove an extension that is a duplicate where `CGFloat` is `Double`, and a `#selector`, which needs the Objective-C runtime. Typechecking does not link or run the app, and none of the stand-ins has been run. Card recognition would still not work, and the release signs in to a server that the preview does not contact.

To reproduce, run [the import probe](scripts/apps/research/release-imports.py) with a clean, authorized release checkout and the [Linux UIKitWeb prerequisites](scripts/apps/README.md#rebuild-and-verify-on-linux). It prepares a separate package under `.runtimes/mobile-uikit/Examples/AppPathImports`. Each import is compiled in its own source file. The script then checks the 148 source files together. Only module names, pass or missing results, version pins, error counts and the aggregate build outcome go into the JSON.

```sh
export TCGER_RELEASE=/path/to/tcger-release
python3 -B scripts/apps/research/release-imports.py --check
```

Use `--prepare` to inspect the generated package without compiling it. Use `--scratch <path-to-.build/wasm>` to reuse a build containing the same framework products. A matching snapshot includes the expected failure of the unmodified app and the result with stand-ins.

## Liquid Glass Examples

The [gallery](https://github.com/pchelnikov/Liquid-Glass-Examples/tree/07ef7a2ca5e1d361a41dc14a076f9f8a2b6ec0bc) is pinned to 07ef7a2. The **Gallery** pane runs six source examples through the DOM renderer. Switch among Variants, Containers, Contrast, Light & dark, Icons and Tint. In Tint, click Like to change the Swift state. The DOM renderer draws a translucent panel even for Identity and replaces some symbols with dots. Open the original screenshots in either pane to check the differences. Reference images are static and screen layouts differ. There is no iOS device measurement of refraction, accessibility, animation timing or GPU performance here.

All 42 Swift files parsed. Of the 33 individual example files, 12 passed a separate type check and 21 reported diagnostics. See [the first diagnostic for each example](scripts/lab/results.tsv). The check uses SwiftUIWeb and WebFoundation aliases, includes common helpers and runs before the DOM compiler's lowering step. A missing helper, Embedded Swift restriction or framework gap can all produce diagnostics. The counts are not app compatibility rates. The separate UIKit build illustrates why a missing UIKit import in this check need not rule out a port.

## Reproduce on Linux

Use a case-sensitive checkout, Git, Bash, Python 3, curl, Node 22.14 or newer, npm, Bun, Chromium and Swift.org 6.4.2 with both matching Wasm SDKs. Put the real toolchain bin directory on PATH so Swift can find its host SwiftSyntax modules. Use Clang and Debian LLD 19 for Web Sim. Put /usr/lib/llvm-19/bin ahead of Swift's ld64.lld if the latter rejects iOS targets. Check that swift sdk list includes swift-6.4.2-RELEASE_wasm and swift-6.4.2-RELEASE_wasm-embedded. Building needs network access for pinned sources, SwiftPM, npm and notices. No Apple SDK, signing key, simulator or Mac is used.

```sh
npm ci
git fetch origin gh-pages
for mode in web-sim dom gallery canvas uikit cross; do
  npm run build:lab -- "$mode" || exit 1
done
npm run check:gallery -- --typecheck
npm run assemble:lab
npm run test:lab
python3 -m http.server 4677 --bind 127.0.0.1 --directory dist/pages
```

The Canvas, UIKitWeb and CrossSwift builds remove debug metadata and use gzip with browser-side streaming decompression. Use a recent Chromium browser and GNU gzip on the build host.

Open [the lab](http://127.0.0.1:4677/lab/). Set CHROME_PATH if Chromium is outside the usual locations. Build one mode at a time. The script pins dependencies and prepares temporary SwiftPM manifests under .runtimes, using Swift's installed syntax libraries for host macros and reduced optimization for memory-intensive builds. These are development artifacts and load times should not be used to rank performance.

The assembler reuses the existing static site or extracts the commit in scripts/pages/revision.txt. Run it after building the previews because the Pages build replaces dist/pages. The lab displays locally built modes only. The smoke test expects the full set, exercises both app journeys, verifies separate state, checks mobile layout, and writes captures under dist. A normal AppPath test or build has no dependency on the lab. Publishing uses the existing explicit [Pages procedure](PREVIEWS.md).
