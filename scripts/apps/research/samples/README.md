# How well AppPath copes with public Swift samples

Measured on December 31, 2026 with 14 public projects and Apple's UIKit Catalog, then fixed and measured again the same day. AppPath has two ways to show Swift:

- **Instant** reads the source and draws it itself ([how it works](../../INSTANT.md)).
- **Compiled** builds the app for the browser with UIKitWeb and SwiftUIWeb, as [the default preview](../../README.md) does. Here the samples were only type-checked. None was linked or run.

## In short

- **Instant reports nothing wrong on 240 of 274 screens.** It was 134. A small difference is left on 18, and a missing part on 16. It was 121. One of the 16 also stops at a fault.
- **All 274 were compared with iOS.** The samples ran in the iOS 27.2 Simulator, in light and dark. Half of the screens differ from it on 0.9% of their area or less.
- **Compiled accepts 523 of 592 files** without Objective-C. It was 482. In the browser, Objective-C is still the largest gap.
- **"Nothing wrong" is the engine's own word.** The comparison with iOS found faults that it does not report. Most are fixed; [the rest are below](#what-is-still-missing).

## Results

| Project                                                                                                                            | Commit      | Licence           | Instant at first: clean, near, gaps | Instant now | Differs from iOS: middle, mean | Files that compile without Objective-C | Screens that compile without it |
| ---------------------------------------------------------------------------------------------------------------------------------- | ----------- | ----------------- | ----------------------------------: | ----------: | -----------------------------: | -------------------------------------: | ------------------------------: |
| [UIKit Catalog, code](https://github.com/kamilgomolka/uikit-catalog-code)                                                          | 0e586c3     | MIT               |                          UIKit only |  UIKit only |                              – |                    126, now 140 of 141 |                               – |
| [ComponentLab](https://github.com/roVeloupe/ComponentLab-iOS27)                                                                    | 1289310     | none given        |                          78, 10, 53 |  123, 11, 7 |                     0.9%, 2.8% |                       26, now 25 of 29 |             133, now 133 of 141 |
| [UIKit Catalog, storyboards](https://github.com/kamilgomolka/uikit-catalog-storyboard)                                             | 1b1a34f     | MIT               |                          UIKit only |  UIKit only |                              – |                    130, now 144 of 144 |                               – |
| [LiquidGlassLab](https://github.com/cagatayegilmez/LiquidGlassLab)                                                                 | 75155b1     | Apache 2.0        |                             3, 0, 7 |     9, 0, 1 |                     1.1%, 1.2% |                       66, now 72 of 81 |                  5, now 5 of 10 |
| [Tab bar accessibility lab](https://github.com/lylc0000/ios-tabbar-a11y-lab)                                                       | fc5a9e4     | none given        |                             2, 0, 2 |     4, 0, 0 |                     1.7%, 4.3% |                          6, now 6 of 6 |                   4, now 4 of 4 |
| [Travel showcase](https://github.com/heyparsadev/liquid-glass-showcase)                                                            | 4d7fe2b     | MIT               |                             2, 0, 5 |     5, 0, 2 |                    8.4%, 29.2% |                       10, now 11 of 13 |                   3, now 4 of 7 |
| [DuoLab](https://github.com/ihormalovanyi/iphone-duo-companion), SwiftUI                                                           | 0cdd885     | MIT               |                           19, 2, 31 |    46, 2, 4 |                     0.2%, 5.4% |                       20, now 19 of 29 |                34, now 34 of 52 |
| DuoLab, UIKit                                                                                                                      | 0cdd885     | MIT               |                          UIKit only |  UIKit only |                              – |                         8, now 9 of 22 |                               – |
| [iPhone Duo sample](https://github.com/marpies/iphone-duo-sample)                                                                  | 9959c72     | MIT               |                          UIKit only |  UIKit only |                              – |                       15, now 15 of 21 |                               – |
| [Control gallery](https://github.com/Breast-dressing/ios27-control-gallery)                                                        | c4a2b94     | none given        |                             1, 5, 2 |     8, 0, 0 |                     1.9%, 2.2% |                       11, now 11 of 12 |                   6, now 6 of 8 |
| [SwiftUI Catalog](https://github.com/georgemaine/SwiftUICatalog)                                                                   | db3e1fc     | Apple's MIT-style |                            22, 1, 3 |    25, 1, 0 |                     0.2%, 2.1% |                          8, now 8 of 9 |                26, now 26 of 26 |
| [iOS 26 showcase](https://github.com/muhittincamdali/SwiftUI-iOS26-Showcase)                                                       | e41ed26     | MIT               |                            5, 1, 11 |    12, 3, 2 |                     2.3%, 9.5% |                       24, now 24 of 25 |                15, now 15 of 17 |
| [What's new in SwiftUI 27](https://github.com/BleepingSwift/whats-new-swiftui-ios27)                                               | 7784615     | MIT               |                             1, 0, 5 |     5, 1, 0 |                    0.9%, 12.3% |                          7, now 8 of 8 |                   4, now 6 of 6 |
| [Scene life cycle](https://github.com/BleepingSwift/uikit-scene-based-life-cycle-ios-27)                                           | 55d0dab     | MIT               |                             1, 0, 1 |     2, 0, 0 |                       8.5%, 8% |                          7, now 6 of 8 |                   0, now 0 of 2 |
| [Title alignment](https://github.com/BleepingSwift/uinavigationitem-title-alignment-ios-27-2)                                      | fdce9ed     | MIT               |                             0, 0, 1 |     1, 0, 0 |                     2.2%, 2.2% |                          4, now 8 of 9 |                   0, now 0 of 1 |
| [Apple's UIKit Catalog](https://developer.apple.com/documentation/uikit/uikit-catalog-creating-and-customizing-views-and-controls) | zip 3698bf0 | Apple's MIT-style |                          UIKit only |  UIKit only |                              – |                       14, now 17 of 35 |                               – |

[results.json](results.json) has the same counts for a later comparison. DuoLab has two apps, and five shared files count in both. Tests, widgets and example hosts of the projects are left out.

**How to read it**

- _Clean_: the engine reports nothing. _Near_: a modifier does nothing, or a symbol or picture is a stand-in. _Gaps_: a grey box, an unknown name or a missing modifier.
- _Differs from iOS_: the picture is cut into squares of 6 points. It is the share of squares whose average colour is visibly another one, in light. _Middle_ is the screen in the middle of the list, _mean_ is the average. The status bar and the home line are left out, as the simulator's differ from the phone's.
- A few screens weigh much in the mean. A map, a web page or a photo that iOS loaded from the web fills the screen there and not here.
- The first counts of compiled files are from Swift 6.4.4 for the browser. The new ones are from Xcode's compiler with the same frameworks as Mac modules. Before the fixes that gave 485 files where the browser's gave 482, so the two are close. **The changed frameworks were not yet built for the browser.**
- A screen compiles if neither it nor any type of the project that it uses has an error. This follows names in the source, so it is close, not exact.
- ComponentLab's eight pages for iOS 27 are behind a flag, which its own guide says to turn on. It is on here.

## What was fixed

Each was measured in the simulator first, then drawn the same way. The patches are [z-ios-27.patch](../../instant/patches/z-ios-27.patch) for Instant and [ios-27-names.patch](../../uikit/patches/ios-27-names.patch) for Compiled.

| Gap                                                                                                               | Where    | Now                                                                                                                           |
| ----------------------------------------------------------------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Glass was flat, and `GlassEffectContainer` a grey box                                                             | Instant  | Glass blurs and bends what is behind it at the edge. Buttons on glass, groups and shapes are drawn                            |
| UIKit inside SwiftUI was all grey boxes                                                                           | Instant  | Labels, buttons, lists, stacks, scroll views, controls and layers are drawn. 15 of ComponentLab's 17 pages have no gap        |
| `ArrangementView`, reserved regions and the hinge                                                                 | Instant  | Drawn                                                                                                                         |
| `safeAreaBar`, `ToolbarContent` types, prominent tabs, the accessory over a tab bar                               | Instant  | Drawn                                                                                                                         |
| The bar at the bottom                                                                                             | Instant  | Buttons share glass, spacers part them, and the search field can stand between them                                           |
| Order in the top bar                                                                                              | Instant  | The menu of what does not fit, then the pinned button, are last                                                               |
| A slider could not be dragged                                                                                     | Instant  | It follows the finger, with its steps                                                                                         |
| Date and colour pickers did not open                                                                              | Instant  | They open. The wheel turns, and the calendar and the colours can be tapped                                                    |
| Chinese was drawn as boxes                                                                                        | Instant  | A font of 3.6 MB loads when a text needs it. It has Japanese too. Three more fonts do the same for code, round and serif text |
| `containerRelativeFrame`, names of system values, text editors with styled text                                   | Instant  | As on iOS                                                                                                                     |
| `Name<Type> { … }` was read as two comparisons                                                                    | Instant  | Read as a call                                                                                                                |
| Newer names, such as `UIBarButtonItem.Style.prominent`, glass buttons, title alignment and `topBarPinnedTrailing` | Compiled | Accepted. Glass buttons are a near copy                                                                                       |

[Liquid Glass for React](https://github.com/bilalgursen/liquid-glass) (MIT) was read for the glass. It draws with the graphics card, which this engine cannot use, so none of its code is here. Bending the rim is the same idea. How much comes from pictures of iOS.

## What is still missing

Seen on December 31, 2026. The last column is a guess: none of it was tried.

### Instant

| Gap                                                                          |   Screens | What you see now                                              | What it would take                                                                         |
| ---------------------------------------------------------------------------- | --------: | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Maps                                                                         |         3 | A grey box                                                    | A map drawn by the page, as in PGMaps, placed where the engine leaves room                 |
| Video                                                                        |         1 | A grey box. Its calls do nothing                              | A player of the page in that place                                                         |
| Real web pages                                                               |         4 | A quiet card with the address. Older web views are a grey box | A frame in the page. Many sites forbid that                                                |
| 3D charts                                                                    |         2 | A grey box                                                    | A drawing of its own. Flat charts are drawn                                                |
| SpriteKit                                                                    |         1 | A grey box in place of the scene                              | A game engine. Too large for one screen                                                    |
| Metal                                                                        |         1 | A grey box                                                    | Metal's own language, translated for the browser. Not planned                              |
| Korean text                                                                  | none here | Empty boxes                                                   | One more font that loads when needed, as Chinese has in [fonts.py](../../instant/fonts.py) |
| Animations                                                                   |       all | Each change jumps to its end                                  | The engine would have to draw the steps between. The compiled preview shows them           |
| `UIGraphicsImageRenderer`, particle layers                                   |         2 | A spinner that never ends, and no particles                   | The first could use the engine's canvas                                                    |
| The camera                                                                   |         2 | The app's own message, as the simulator has no camera either  | The visitor's camera, with their permission                                                |
| `reorderable`, `textRenderer`, `backgroundExtensionEffect`, tips on a button |         7 | The view without the effect                                   | Each is a small job of its own                                                             |
| A long title beside many buttons                                             |         1 | The title lies behind the buttons. iOS moves it to the left   | The bar must know how wide its text is before it places it                                 |
| Some symbols                                                                 |         4 | An open icon that is close                                    | Better matches in the list of symbols                                                      |

### Compiled

| Gap                                                                           | Seen in                                                                | What it would take                                      |
| ----------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------- |
| Objective-C in the browser: `@objc`, `#selector`, outlets                     | Most UIKit files. With it, on a Mac, 517 of 592 files pass as they are | A Swift compiler that has it for the browser. See below |
| `ArrangementView`, the hinge, reordering, tool tips, the font picker and more | 69 files still have an error, some for other reasons                   | Adding them to the frameworks                           |

**Objective-C.** Swift's own compiler for the browser has no Objective-C. UIKitWeb's author publishes [a changed one that does](https://github.com/iamcgn/swift-objc-wasm), and UIKitWeb uses it for apps with `@objc`. It is a large program from one person that would build everything on this site, so it was **not downloaded or tried**. Before it is used, somebody should decide to trust it, pin its version and checksum, and first build only the samples with it, not the site. TCGer uses it in two files: a tap on the scanner and closing the keyboard.

## ComponentLab, page by page

| Section                         | Pages | Without a gap at first | Now | What is missing                                         |
| ------------------------------- | ----: | ---------------------: | --: | ------------------------------------------------------- |
| Controls                        |    14 |                      8 |  14 |                                                         |
| Layout, lists, navigation       |    17 |                     16 |  17 |                                                         |
| Graphics and text               |    10 |                      7 |   9 | One canvas                                              |
| Sheets and menus                |     8 |                      7 |   8 |                                                         |
| Animation and gestures          |    12 |                     12 |  12 | Animations are not checked: the engine jumps to the end |
| Media and charts                |    10 |                      4 |   7 | Map, video, web view                                    |
| Modern SwiftUI                  |    14 |                     10 |  14 |                                                         |
| System, widgets, Dynamic Island |    15 |                     13 |  15 | The widgets are drawings inside the app                 |
| UIKit inside SwiftUI            |    17 |                      0 |  15 | Particle layers, the image renderer                     |
| Liquid Glass                    |     5 |                      1 |   5 |                                                         |
| iOS 26                          |     8 |                      5 |   7 | 3D charts                                               |
| iOS 27                          |    11 |                      5 |  11 |                                                         |

## Interaction

The script uses up to eight controls on each screen until something changes: it taps, or types in a field. A change means that the text or the picture is different afterwards, not that it is right.

| Result                                                 | Screens |
| ------------------------------------------------------ | ------: |
| A control on the page changed it                       |     133 |
| Only a button in a bar did, such as ComponentLab's log |      88 |
| No control changed anything                            |      14 |
| No control to try                                      |      39 |

The 14 are often right to do nothing, such as a Share button of a sample. Sliders, wheels, date pickers and colour pickers have [a test of their own](../../test-instant.js) in the browser.

## Not tested

- Running a compiled sample: how it looks, reacts, scrolls or animates. The changed frameworks passed UIKitWeb's own tests on a Mac.
- Storyboards. Only the Swift files beside them were checked.
- What happens after a tap, and animations, against iOS. VoiceOver's order.
- iPhone Duo's folded and open screens. Its samples were drawn on an iPhone 17 Pro.
- A real iPhone. ComponentLab's `layout.geometry` never settles in the simulator either, so its picture there may be of any moment.
- SnapKit, which the iPhone Duo sample needs, is not supplied. Its calls count as errors.

The list that started this says 21 projects but names 15. These are the 15.

## Run it again

The first command brings the samples at the commits above into `.sources/samples`, which Git ignores. Do not commit their source or pictures of it.

```sh
npm run setup:samples
npm run test:samples
```

That takes about a minute and prints a line for each project. It only reads the samples: no script, plugin or package of theirs runs. It needs the built engine in `dist/pages/lab/instant`. Add `-- SwiftUICatalog ButtonPage` for one screen, `-- --pictures` for light and dark pictures in `dist/samples`, or `-- --save` to keep the counts.

### Beside iOS

```sh
npm run test:samples -- --pictures
npm run simulator:samples
npm run simulator:samples -- --dark
npm run compare:samples -- --sheets
```

The second and third need a Mac with Xcode. **They run the samples' own code**, inside a simulator that the script makes and removes again. They need about 6 GB of free disk and stop below that. `APPPATH_MAC=name` uses another Mac over SSH. `--missing` takes only the pictures that are not there.

The last one says how much of each screen differs. With `--sheets` it puts iOS and the preview side by side in `dist/samples/sheets`, the worst first. Tips are off in the simulator, as they would cover the screens.

To measure something of your own, put Swift files and a `screens.json` like `[{"name": "Bar", "view": "BarTest()"}]` in a folder. Give it to both scripts with `--probe folder`.

### Compiling

```sh
npm run setup:samples -- mac
npm run check:samples -- --mac
```

That needs only Xcode. The first build takes about half a minute. Without `--mac`, and with `frameworks` in place of `mac`, the check uses the browser's own Swift 6.4.4 with its WebAssembly SDK. There the first build takes about ten minutes, and the check about four.

[projects.json](projects.json) lists the projects and screens. To add one, give its commit, source folders and the views to draw.
