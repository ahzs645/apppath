# Credits and licences

AppPath itself has no licence file yet, so nobody else has permission to reuse its own code.

## In the site and the viewer

| Work                                                                                                                                                                                                                           | Licence           | Used for                                                                        |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------- | ------------------------------------------------------------------------------- |
| [PGMaps](https://github.com/ahzs645/PGMaps)                                                                                                                                                                                    | MIT               | The app and its icon. Its data has sources and terms of its own                 |
| [TCGer](https://github.com/ahzs645/TCGer)                                                                                                                                                                                      | No licence file   | Compiled screens and its icon. Its source is read from GitHub and not published |
| [SwiftUIWeb](https://github.com/iamcgn/swiftui-web) with UIKitWeb, [JavaScriptKit](https://github.com/swiftwasm/JavaScriptKit)                                                                                                 | Apache 2.0, MIT   | TCGer's Swift screens and PGMaps' controls                                      |
| [WasmDroid v0.0.1](https://github.com/Aditya1404Sal/wasmdroid/releases/tag/v0.0.1), © 2026 Aditya Salunkhe                                                                                                                     | MIT and others    | [Local Android 17 phone](scripts/apps/ANDROID.md#run-a-full-apk)                |
| [SwiftPeek](https://github.com/Michalogene/swiftpeek)                                                                                                                                                                          | MIT or Apache 2.0 | The engine of the instant preview                                               |
| [Compose Multiplatform](https://github.com/JetBrains/compose-multiplatform), Jetpack Compose, Material                                                                                                                         | Apache 2.0        | TCGer for Android                                                               |
| [React](https://react.dev), [React Native Web](https://github.com/necolas/react-native-web)                                                                                                                                    | MIT               | PGMaps, the React Native previews and the playground                            |
| [MapLibre GL JS](https://github.com/maplibre/maplibre-gl-js)                                                                                                                                                                   | BSD 3-Clause      | Maps                                                                            |
| [Skia](https://skia.org) as CanvasKit                                                                                                                                                                                          | BSD 3-Clause      | Canvas mode                                                                     |
| [Devicer](https://github.com/ahzs645/Devicer)                                                                                                                                                                                  | No licence file   | The bodies of the phones, the TV and the watches in 3D. By the owner of AppPath |
| [three.js](https://threejs.org)                                                                                                                                                                                                | MIT               | The phone, TV and watch in 3D and the ski ride                                  |
| [CodeMirror](https://codemirror.net), [Sucrase](https://github.com/alangpierce/sucrase)                                                                                                                                        | MIT               | The playground                                                                  |
| [Lucide](https://lucide.dev), [Phosphor](https://phosphoricons.com)                                                                                                                                                            | ISC, MIT          | Icons                                                                           |
| [Material Symbols](https://github.com/google/material-design-icons)                                                                                                                                                            | Apache 2.0        | The Material [pack](scripts/apps/PACKS.md)                                      |
| [Inter](https://rsms.me/inter/), Roboto, Noto, Mona Sans, [JetBrains Mono](https://www.jetbrains.com/lp/mono/), [Nunito](https://github.com/googlefonts/nunito), [Source Serif 4](https://github.com/adobe-fonts/source-serif) | SIL OFL 1.1       | Text                                                                            |
| [UI Journey Review](https://github.com/OffloopHQ/ui-journey-review), [OpenPeach](https://github.com/Indosaram/openpeach), [Web Sim](https://github.com/nearbycoder/web-sim)'s samples                                          | MIT               | Saved journeys, and one of the compared renderers                               |

The published site keeps the full texts, with every package inside the apps: [apps](https://projects.ahmadjalil.com/apppath/lab/mobile/NOTICES.txt), [Android](https://projects.ahmadjalil.com/apppath/lab/tcger-android/licenses/NOTICES.txt), and a `LICENSE` or `NOTICES` file beside each other program. The build collects them and stops if a package without a licence file changes version.

The optional local viewer serves the [WasmDroid notice](scripts/apps/licenses/wasmdroid.txt) and the release notices under **Licences**. The kernel, LineageOS and other parts have their own terms.

Map data and tiles have credits of their own. The app shows them, and the [MapLibre guide](scripts/apps/MAPLIBRE.md) lists them.

## Apps that the TV and watch page reads from GitHub

Nothing of them is in this repository or on the site. The [page](scripts/apps/TV.md) reads one version of each and links to it, with its name and licence.

| App                                                                                                                         | Licence |
| --------------------------------------------------------------------------------------------------------------------------- | ------- |
| [WODrounds](https://github.com/JarlLyng/WODrounds) with its [colours and sizes](https://github.com/JarlLyng/iamjarl-design) | MIT     |
| [TVFocusKit](https://github.com/CreatureSurvive/TVFocusKit)                                                                 | MIT     |
| [SwiftUI-Kit](https://github.com/jordansinger/SwiftUI-Kit)                                                                  | MIT     |
| [LocalMediaTV](https://github.com/widmonstertony/LocalMediaTV)                                                              | MIT     |
| [OpenHikes](https://github.com/ZsomborRajki/OpenHikes)                                                                      | MIT     |
| [WatchKit UI Sample](https://github.com/NAOYA-MAEDA-DEV/WatchKit-UI-Sample)                                                 | MIT     |
| [ComplicationKit](https://github.com/halilozel1903/ComplicationKit)                                                         | MIT     |

## Code and design adapted here

| Work                                                                                | Licence      | What was adapted                                                                                                                                                                                                                                                                       |
| ----------------------------------------------------------------------------------- | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [ScreenAtlas](https://github.com/rio-sanjuan/screen-atlas), © 2026 Ryan San Juan    | MIT          | The look of the viewer, and the lines of the [map](scripts/apps/board/arrows.js). [Notice](scripts/apps/licenses/screen-atlas.txt)                                                                                                                                                     |
| [Screenmap](https://github.com/aleqsio/screenmap), © 2026 Aleksander Mikucki        | MIT          | The [picture comparison](scripts/apps/compare/difference.js). [Notice](scripts/apps/licenses/screenmap.txt)                                                                                                                                                                            |
| [Duo](https://github.com/doan-labs/duo), © 2026 Doan Labs                           | MIT          | The times and states of the [phone's buttons](scripts/apps/phone/buttons.js) and the idea of lit halves in [Split View](scripts/apps/phone/split.jsx), written again for AppPath. Its model, icons and wallpaper are Apple's and are not here. [Notice](scripts/apps/licenses/duo.txt) |
| [Atlas Loop](https://github.com/metaforismo/atlas-loop), Francesco Giannicola       | Apache 2.0   | The shape of [runs](scripts/apps/RUNS.md), hiding secrets and the text of an issue. [Notice](scripts/apps/licenses/atlas-loop.txt)                                                                                                                                                     |
| [AppScreenMap](https://github.com/MKS-01/appscreenmap), © 2026 MKS and contributors | MIT          | The crawler's [same-screen test, ways and list rule](scripts/apps/atlas/model.js), and part of its [list of dangerous words](scripts/apps/atlas/never.js). [Notice](scripts/apps/licenses/appscreenmap.txt)                                                                            |
| [Flutter](https://github.com/flutter/flutter), © 2014 The Flutter Authors           | BSD 3-Clause | The numbers for labels, fills, lines and older colours under Increase Contrast, in the [instant preview](scripts/apps/INSTANT.md#the-settings-of-the-phone). [Notice](scripts/apps/licenses/flutter.txt)                                                                               |
| [app-map](https://github.com/qaulv/app-map-skill), © 2026 Paul Schmidt              | MIT          | How the [source is searched](scripts/apps/views/component-index.js) for the views that it opens. [Notice](scripts/apps/licenses/app-map-skill.txt)                                                                                                                                     |

## Ideas only

[Ideas and gaps](IDEAS.md) lists every project that was studied, what came from it and what was left. No code was taken from the proprietary ones (Vibeview, Dessn and Revyl) or from GPL projects such as Darwin Maps.
