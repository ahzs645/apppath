# Instant Swift preview

TCGer's Swift screens drawn from their source, without compiling them. [Measured with 15 public Swift projects and the iOS Simulator](research/samples/README.md). Open **TCGer › Instant Swift preview** in the [view browser](../../VIEWS.md), or run [hot reload](HOT-RELOAD.md) and edit a Swift file. In the test, a saved change reached the phone in 0.2 seconds. Compiling the same app takes about 16 seconds.

**It is an estimate.** Use it to try a layout, then look at the compiled screens under the other TCGer sections before you trust a detail.

To try the same task in both Swift previews, Android Preview and a running APK, see [the binder comparison](ANDROID-CHECKS.md#compare-full-apk-with-swift). A local Android phone can stay open while you edit Swift.

## What draws it

[SwiftPeek](https://github.com/Michalogene/swiftpeek)'s engine (MIT or Apache 2.0) reads the Swift source, interprets the part that screens use and draws its own version of SwiftUI. AppPath compiles that engine to WebAssembly, puts [a page](instant/page/phone.js) around it and gives it TCGer's real files. An edit can keep your tab, scroll position and search text. Sample data may start again.

[TCGer.swift](instant/previews/TCGer.swift) has the 27 sample screens. Each is a normal `#Preview` that loads TCGer's own sample data. Add one there and it appears in the list after the next build. A page can also open any view of any file: `lab/instant/?file=Views/SettingsView.swift`.

Thirteen [patches](instant/patches) go on top of SwiftPeek, in the order of their names. They let it run in a page, show pictures, add the iPhone Duo and let a screen load its data again if an edit lost it. Another fixes a price that showed as "(Function)", a five-tab bar that was wider than the phone, and the value of a picker, which was grey and now has the app's colour. A sample screen gets that colour from [TCGer.swift](instant/previews/TCGer.swift), as it opens without the app around it. Four make spacing, lists, bars, glass, pickers and symbols [more like iOS](#compared-with-ios). One adds [a TV and a watch](TV.md): it reads the `#if os(tvOS)` and `#if os(watchOS)` parts of a file, which SwiftPeek always skipped. The last three make [the watch](TV.md#compared-with-apples-watch) and [the TV](TV.md#compared-with-apples-tv) look like Apple's.

## Where the Swift comes from

The page [reads TCGer's files](instant/page/source.js) from [its own repository](https://github.com/ahzs645/TCGer) on GitHub. This site has only the list of files and AppPath's sample screens.

1. It asks for TCGer's latest release. Publish one on GitHub, and the preview shows it within about ten minutes, without a new build of this site. A draft or a pre-release doesn't count.
2. If there is no release, the release can't be read, or it lacks something that the screen needs, the page uses the commit in `source.json`. That is the one this site was built and tested with. A file without `import SwiftUI` draws nothing, so an error there doesn't count.

TCGer has no release yet, so today it is always the tested commit. The first visit reads 229 files, which took about 5 seconds here. The browser keeps them for the next visit. Without a connection on the first visit, the page says that it could not load the source. Hot reload uses the files on your computer and doesn't ask GitHub.

## Pictures

The engine cannot load anything. It names each picture that it lacks, and [the page](instant/page/pictures.js) brings it and draws the screen again. The page waits for an open menu to close before applying pictures, so you can finish choosing an item.

- **The app's own pictures**, such as TCGer's card backs, come from the same commit as the source, or from your computer with hot reload. All of them together are 12 MB, so the page reads only those that a screen shows.
- **Pictures from the web**, with `AsyncImage` or a view of the app that works like it, come from the address in the app. The page asks that server without cookies and without the address of this site. Only `https` addresses load.
- **A server can say no.** Pokémon cards from `images.pokemontcg.io` and `assets.tcgdex.net` load. `images.ygoprodeck.com` lets no other site read its pictures, so the app's placeholder stays.
- [Comparing two versions](COMPARE.md) shows placeholders on both sides, so that a slow connection is not a difference.

## What it does not do

- **No animations.** Each change jumps to its final state. The compiled screens show them.
- **Grey boxes** stand in for maps and video. A web view is a quiet card with its address. Also missing are 3D charts. [The whole list](research/samples/README.md#what-is-still-missing) says what each would take. The app's own UIKit views are drawn, but not SpriteKit, Metal or the camera. Pack opening is mostly empty.
- **Wishlists shows an empty list.** The interpreter cannot follow that screen's data.
- **Binders.** In New Binder we saw check marks on every color. Check the selection in compiled Swift. A new binder survived switching to Full APK and back. Editing the Swift title or loading a late card picture can reset sample data, including a new binder. Let the card backs load before trying the binder check.
- **Text and symbols are close, not equal.** Apple's fonts and SF Symbols cannot be shipped, so it uses [open ones](#fonts). [On your own Mac](PACKS.md) it can use Apple's. A symbol that the engine does not know is a plain square.
- It covers TCGer only. PGMaps is a React Native app, whose hot reload is exact already.
- A Swift error that only the compiler can find is not reported. Syntax errors are, with the line, and the last good screen stays.

## Another iOS

The preview draws iOS 27. **Device**, then **iOS of the instant preview**, has iOS 26 and 18 as well, or write `&ios=18` in the address. The app starts again.

| Choice | Look                                                                     | `#available` and `UIDevice` say |
| ------ | ------------------------------------------------------------------------ | ------------------------------- |
| iOS 27 | Glass bars, rounder lists                                                | 27.2                            |
| iOS 26 | As iOS 27, with [a few other measures](#ios-26-and-ios-27)               | 26.5                            |
| iOS 18 | A flat tab bar, plain buttons in the bars, headings of lists in capitals | 18.7                            |

`@available` in front of a type or a function is not checked. Only iOS 27.2 was compared with a Simulator here. On an iPhone SE, the bar's place follows [a measurement by a developer](https://developer.apple.com/forums/thread/796986), not ours.

### iOS 26 and iOS 27

SwiftPeek recorded 383 views on each of three phones in the iOS 26.2 Simulator, and we measured iOS 27.2. Where they differ, iOS 26 has its own value:

| What                                        | iOS 26                       | iOS 27                       | From                                                                                                                                          |
| ------------------------------------------- | ---------------------------- | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| What is in a card of a list, on a 17 Pro    | 16 points inside it          | 20 points                    | Both recordings                                                                                                                               |
| A search field under a small title          | 60 points of room            | 52 points                    | Both recordings                                                                                                                               |
| The search field                            | A grey fill                  | Glass with an edge           | Both recordings                                                                                                                               |
| The edge of glass, and a switch that is off | A faint edge, a lighter grey | A darker edge, a darker grey | SwiftPeek's pictures of 26.2, ours of 27.2. Apple says that iOS 27 [darkened the edge](https://developer.apple.com/videos/play/wwdc2026/102/) |
| The battery                                 | Full inside an outline       | One solid shape              | Pictures of both                                                                                                                              |

[A test](instant/patches/z-platforms.patch) checks that every view of iOS 26 is where the recording has it. Apple also changed how bars blur what scrolls under them, and the iOS 27 glass spreads more. Nobody published numbers for these, so both are drawn as in iOS 27.

## The settings of the phone

The settings under **Device** reach the app and the drawing:

| Setting              | What the app reads                                                      | What is drawn                                                                                                                                                                                  |
| -------------------- | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reduce Motion        | `accessibilityReduceMotion`, `UIAccessibility.isReduceMotionEnabled`    | Nothing. The preview has no animations                                                                                                                                                         |
| Increase Contrast    | `colorSchemeContrast`, `accessibilityContrast`                          | Apple's [colours for it](https://developer.apple.com/design/human-interface-guidelines/color). Labels, fills and lines are Flutter's numbers for older iOS. The border of glass is an estimate |
| Reduce Transparency  | `accessibilityReduceTransparency`                                       | Glass and materials are one solid colour. Apple says so without naming it, so it is an estimate                                                                                                |
| Liquid Glass, Tinted | Nothing. Apple has no way to ask                                        | More cover, by the percentage. An estimate                                                                                                                                                     |
| Time zone            | `TimeZone.current`, `Calendar`, `DateFormatter` and the other formats   | The time in the status bar                                                                                                                                                                     |
| Clean status bar     | `Date()` stands still at 9:41 on June 9, 2026. Else it is the real time | The same                                                                                                                                                                                       |
| Show borders         | Nothing                                                                 | A line round each part that the engine knows                                                                                                                                                   |

Where a setting says Automatic, the browser's own choice counts. The time zones, with their summer time, are the browser's, from 1990 to 2040.

## Compared with iOS

On December 31, 2026 three open-source apps ran in the iOS 27.2 Simulator and in this preview, with the same sample data: [Landscapes](https://github.com/matteom/Landscapes) and [Podcast](https://github.com/matteom/Podcast) (both MIT), and [Tesla Clone](https://github.com/RathaKrishna/Tesla_Clone_Swiftui) (MIT). Nothing of them is in AppPath. Two of SwiftPeek's own screens checked the result.

[A patch](instant/patches/spacing.patch) now follows what iOS showed:

- A stack without a `spacing` leaves 2 points between texts, also with side padding, a width or a symbol around them. It leaves 0.61 of the text's size under it, and a little less above it. The engine always left 8.
- `.secondary` to `.quinary` of a colour are 50, 25, 18 and 18%.
- `.redacted(reason: .placeholder)` draws bars. It drew the words, without a warning.
- `AccentColor` from the app's asset catalog is its accent.

In a calendar that was not used to find these numbers, three rows ended 11 points too low before and end within a point now. Of TCGer's 27 sample screens, only the "+2" tile of a binder changed.

Later that day a small app with 18 test screens was measured in light and dark, and [two](instant/patches/theme-27.patch) [more](instant/patches/symbols.patch) patches follow it:

- **Lists.** The lines have the place, width and colour of iOS 27, also with `alignmentGuide`, `listRowSeparatorTint` and hidden lines. A plain list has its first and last line. Rows in a card start 20 points inside it.
- **Bars.** Buttons on one side share a glass capsule, and `ToolbarSpacer` parts them. The button that confirms is a filled circle. Symbols are larger.
- **Symbols.** Names with a badge, a slash or a viewfinder are put together from open icons. Four names that TCGer uses do not exist in iOS 27.2, where nothing shows. Nothing shows here either: `heart.badge.plus`, `photo.badge.minus`, `rectangle.stack.badge.questionmark` and `coloncurrencysign.arrow.trianglehead.2.clockwise.rotate.90`.
- **Pictures.** `scaledToFit` keeps the shape of a picture. It made every one square.

The [public samples](research/samples/README.md) were compared after that: 274 screens, in light and dark. [One more patch](instant/patches/z-ios-27.patch) follows what differed:

- **Glass** blurs what is behind it and bends it at the edge.
- **The bar at the bottom.** Buttons side by side share glass, and spacers part them. `DefaultToolbarItem` puts the search field between them, as in TCGer's Search.
- **Controls.** Sliders follow the finger. Wheels turn. Date and colour pickers open.
- **UIKit views** of the app are drawn.

Still different from iOS: a long title beside many buttons, and a large title while you search. [What is still missing](research/samples/README.md#what-is-still-missing) has the rest.

## Fonts

Inter stands in for San Francisco and is part of the engine. Five more load only when a text needs them, from this site: Noto Sans SC for Chinese and Japanese (3.6 MB), Noto Sans KR for Korean (0.35 MB), JetBrains Mono for code (47 KB), Nunito for round text (78 KB) and Source Serif 4 for serif text (282 KB). [fonts.py](instant/fonts.py) makes them smaller and checks each file first. A text shows boxes until its font is there.

## Why not a compiler in the page

[msf](https://github.com/toprakdeviren/msf) (MIT) was reviewed at `56f93ec` for this. It is the first half of a Swift compiler in C: it reads and type-checks Swift but, in its own words, has "no code generation backend" and "no runtime". It has no SwiftUI, so it cannot draw a preview. It could later add real type errors to this one. That needs Apple's interface files for the types in the SDK, which AppPath cannot ship. It was read, not run.

## Build and test

`build.sh` needs Rust with the `wasm32-wasip1` target and the Swift toolchain with its WebAssembly SDK. It takes about a minute, and the engine is a 3.7 MB download. The first build also gets the fonts and the tool that makes them smaller.

```sh
npm run build:instant
node scripts/lab/assemble.js
export PAGES_URL=http://127.0.0.1:4677/
npm run test:instant
```

Without the engine, the build leaves these screens out of the list.

Run `npm run test:instant -- binder` to check the New Binder sheet. Typing the name should leave the search field behind it empty.
