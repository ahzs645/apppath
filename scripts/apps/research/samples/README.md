# How well AppPath copes with public Swift samples

Measured on December 31, 2026 with 14 public projects and Apple's UIKit Catalog. AppPath has two ways to show Swift:

- **Instant** reads the source and draws it itself ([how it works](../../INSTANT.md)). It has SwiftUI only.
- **Compiled** builds the app for the browser with UIKitWeb and SwiftUIWeb, as [the default preview](../../README.md) does. Here the samples were only type-checked with Swift 6.4.4. None was linked or run.

There is no iPhone, Simulator or Xcode here. **Nothing below was compared with real iOS.**

## In short

- **Instant opened all 274 screens** without a crash or an empty one. It reported nothing wrong on 134, a small difference on 19, and a missing part on 121. One of those also stopped at a fault.
- **"Nothing wrong" is the engine's own word.** Looking at the pictures showed [faults that it does not report](#faults-that-the-engine-does-not-report).
- **Compiled accepts 360 of 592 files as they are**, and 219 of the 274 screens. No project passes whole.
- **The largest gap by far is Objective-C.** Without `@objc`, `#selector` and outlets, 482 of 592 files pass.
- ComponentLab is the strongest: 126 of its 141 pages compile as they are, and Instant reports nothing missing on 88.

## Results

| Project                                                                                                                            | Commit      | Licence           | Files that compile | Without Objective-C | Screens that compile | Instant: clean, near, gaps |
| ---------------------------------------------------------------------------------------------------------------------------------- | ----------- | ----------------- | -----------------: | ------------------: | -------------------: | -------------------------: |
| [UIKit Catalog, code](https://github.com/kamilgomolka/uikit-catalog-code)                                                          | 0e586c3     | MIT               |         104 of 141 |                 126 |                    – |                 UIKit only |
| [ComponentLab](https://github.com/roVeloupe/ComponentLab-iOS27)                                                                    | 1289310     | none given        |           23 of 29 |                  26 |           126 of 141 |                 78, 10, 53 |
| [UIKit Catalog, storyboards](https://github.com/kamilgomolka/uikit-catalog-storyboard)                                             | 1b1a34f     | MIT               |          51 of 144 |                 130 |                    – |                 UIKit only |
| [LiquidGlassLab](https://github.com/cagatayegilmez/LiquidGlassLab)                                                                 | 75155b1     | Apache 2.0        |           65 of 81 |                  66 |              5 of 10 |                    3, 0, 7 |
| [Tab bar accessibility lab](https://github.com/lylc0000/ios-tabbar-a11y-lab)                                                       | fc5a9e4     | none given        |             5 of 6 |                   6 |               0 of 4 |                    2, 0, 2 |
| [Travel showcase](https://github.com/heyparsadev/liquid-glass-showcase)                                                            | 4d7fe2b     | MIT               |           10 of 13 |                  10 |               3 of 7 |                    2, 0, 5 |
| [DuoLab](https://github.com/ihormalovanyi/iphone-duo-companion), SwiftUI                                                           | 0cdd885     | MIT               |           20 of 29 |                  20 |             34 of 52 |                  19, 2, 31 |
| DuoLab, UIKit                                                                                                                      | 0cdd885     | MIT               |            8 of 22 |                   8 |                    – |                 UIKit only |
| [iPhone Duo sample](https://github.com/marpies/iphone-duo-sample)                                                                  | 9959c72     | MIT               |           14 of 21 |                  15 |                    – |                 UIKit only |
| [Control gallery](https://github.com/Breast-dressing/ios27-control-gallery)                                                        | c4a2b94     | none given        |           11 of 12 |                  11 |               6 of 8 |                    1, 5, 2 |
| [SwiftUI Catalog](https://github.com/georgemaine/SwiftUICatalog)                                                                   | db3e1fc     | Apple's MIT-style |             6 of 9 |                   8 |             26 of 26 |                   22, 1, 3 |
| [iOS 26 showcase](https://github.com/muhittincamdali/SwiftUI-iOS26-Showcase)                                                       | e41ed26     | MIT               |           24 of 25 |                  24 |             15 of 17 |                   5, 1, 11 |
| [What's new in SwiftUI 27](https://github.com/BleepingSwift/whats-new-swiftui-ios27)                                               | 7784615     | MIT               |             6 of 8 |                   7 |               4 of 6 |                    1, 0, 5 |
| [Scene life cycle](https://github.com/BleepingSwift/uikit-scene-based-life-cycle-ios-27)                                           | 55d0dab     | MIT               |             6 of 8 |                   7 |               0 of 2 |                    1, 0, 1 |
| [Title alignment](https://github.com/BleepingSwift/uinavigationitem-title-alignment-ios-27-2)                                      | fdce9ed     | MIT               |             3 of 9 |                   4 |               0 of 1 |                    0, 0, 1 |
| [Apple's UIKit Catalog](https://developer.apple.com/documentation/uikit/uikit-catalog-creating-and-customizing-views-and-controls) | zip 3698bf0 | Apple's MIT-style |            4 of 35 |                  14 |                    – |                 UIKit only |

[results.json](results.json) has the same counts for a later comparison. DuoLab has two apps, and five shared files count in both. Tests, widgets and example hosts of the projects are left out.

**How to read it**

- _Clean_: the engine reports nothing. _Near_: a modifier does nothing, or a symbol or picture is a stand-in. _Gaps_: a grey box, an unknown name or a missing modifier. DuoLab's 31 include the screen that stopped.
- A screen compiles if neither it nor any type of the project that it uses has an error. This follows names in the source, so it is close, not exact.
- One error can hide others in the same line, so each count of errors is a minimum.
- ComponentLab's eight pages for iOS 27 are behind a flag, which its own guide says to turn on. It is on here.

## ComponentLab, page by page

| Section                         | Pages | Instant without a gap | What is missing                                                                               |
| ------------------------------- | ----: | --------------------: | --------------------------------------------------------------------------------------------- |
| Controls                        |    14 |                     8 | Newer arguments of Slider, Stepper, Menu and ShareLink, MultiDatePicker, control group styles |
| Layout, lists, navigation       |    17 |                    16 | OutlineGroup                                                                                  |
| Graphics and text               |    10 |                     7 | EllipticalGradient, ImagePaint                                                                |
| Sheets and menus                |     8 |                     7 | Inspector                                                                                     |
| Animation and gestures          |    12 |                    12 | Animations are not checked: the engine jumps to the end                                       |
| Media and charts                |    10 |                     4 | Map, video, web view, speech, chart selection and scrolling                                   |
| Modern SwiftUI                  |    14 |                    10 | Table, tips, text renderer, paste button                                                      |
| System, widgets, Dynamic Island |    15 |                    13 | Live Activities. The widgets are drawings inside the app                                      |
| UIKit inside SwiftUI            |    17 |                     0 | All of it                                                                                     |
| Liquid Glass                    |     5 |                     1 | GlassEffectContainer, the accessory over a tab bar                                            |
| iOS 26                          |     8 |                     5 | 3D charts, ConcentricRectangle, web view                                                      |
| iOS 27                          |    11 |                     5 | Reordering, swipe actions, ArrangementView, toolbar overflow                                  |

Eight pages do not compile even without Objective-C: map, web view, speech, image renderer, reordering, `alert(item:)`, ArrangementView and toolbar priority.

## Interaction

The script uses up to eight controls on each screen until something changes: it taps, or types in a field. A change means that the text or the picture is different afterwards, not that it is right.

| Result                                                 | Screens |
| ------------------------------------------------------ | ------: |
| A control on the page changed it                       |     123 |
| Only a button in a bar did, such as ComponentLab's log |      94 |
| No control changed anything                            |      14 |
| No control to try                                      |      43 |

The 14 are often right to do nothing, such as a Share button of a sample. Date and colour pickers do not open, which is a real gap.

## Faults that the engine does not report

Found by looking at a picture of all 274 screens in light and 30 in dark, most at a small size. The colours of bars, cards, text and controls followed dark mode in those.

- **A slider cannot be dragged.** A tap on its track works. The touches that the page would send for a drag do nothing.
- **Chinese is drawn as empty boxes**, on 153 screens in three projects. The engine reports this one, but it is not in the grades above.
- **Date pickers** in the wheel and graphical styles look like the compact one.
- **`containerRelativeFrame`** gives wrong widths in a scroll view. One layout page is pushed off the screen by it.
- **Names of system values** print with their type, such as `ScenePhase.active` for `active`.
- **A text editor with styled text** shows its internal description.
- **Glass is flat.** It is a light or dark fill, without blur or bending.
- **LiquidGlassLab's start screen** is ignored: a page to open at launch shows the list. A small test of the same idea works, so the cause is not known.

## What is worth fixing

Sorted by use and size. The sizes are guesses: small is under a day, medium a few days, large more. Nothing here is fixed yet.

| Gap                                                                                                            | Where    | Seen in                        | TCGer's source | Size          |
| -------------------------------------------------------------------------------------------------------------- | -------- | ------------------------------ | -------------- | ------------- |
| `GlassEffectContainer` is a grey box. Draw what is inside                                                      | Instant  | 6 screens, 4 projects          | 9 places       | small         |
| `safeAreaBar` is ignored, so the bar is missing                                                                | Instant  | 2 screens, 2 projects          | 10 places      | small         |
| Dragging a slider                                                                                              | Instant  | every slider                   | 1              | small         |
| A toolbar written as its own `ToolbarContent` type                                                             | Instant  | 7 screens, 2 projects          | –              | small         |
| The prominent role of a tab                                                                                    | Instant  | 6 screens, 2 projects          | –              | small         |
| `UIBarButtonItem.Style.prominent`, a default for `primaryAction`, `topBarPinnedTrailing`, and a few more names | Compiled | 30 files pass with eight names | –              | small         |
| A font for Chinese, loaded when needed                                                                         | Instant  | 153 screens, 3 projects        | not checked    | medium        |
| Date and colour pickers that open                                                                              | Instant  | 5 screens, 3 projects          | 5              | medium        |
| Objective-C: `@objc`, `#selector`, outlets                                                                     | Compiled | 377 of 774 errors, 167 files   | 1              | medium to try |
| `ArrangementView`, reserved regions and the hinge                                                              | both     | 9 screens, 2 projects          | –              | large         |
| UIKit inside SwiftUI                                                                                           | Instant  | 22 screens, 4 projects         | 10             | large         |

UIKitWeb's author publishes [a Swift SDK with an Objective-C runtime](https://github.com/iamcgn/swift-objc-wasm). UIKitWeb uses it for apps with `@objc`. It is a changed compiler from one person, so it was not downloaded or tried here.

## Not tested

- Running a compiled sample: how it looks, reacts, scrolls or animates.
- Storyboards. Only the Swift files beside them were checked.
- Layout and animation against iOS. Accessibility: labels were read to find controls, but VoiceOver order was not checked.
- iPhone Duo's folded and open screens. Its samples were drawn on an iPhone 17 Pro.
- Pictures from the web, and anything behind a second tap.
- SnapKit, which the iPhone Duo sample needs, is not supplied. Its calls count as errors.

The list that started this says 21 projects but names 15. These are the 15.

## Run it again

The first command brings the samples at the commits above into `.sources/samples`, which Git ignores. Their code is only read: no script, plugin or package of theirs runs. Do not commit their source or pictures of it.

```sh
npm run setup:samples
npm run test:samples
```

That takes about a minute and prints a line for each project. It needs the built engine in `dist/pages/lab/instant`. Add `-- SwiftUICatalog ButtonPage` for one screen, `-- --pictures` for light and dark pictures in `dist/samples`, or `-- --save` to keep the counts.

The compile check needs Swift 6.4.4 with its WebAssembly SDK on the path. The first build of the frameworks took about ten minutes, and the check takes about four.

```sh
npm run setup:samples -- frameworks
npm run check:samples
```

[projects.json](projects.json) lists the projects and screens. To add one, give its commit, source folders and the views to draw.
