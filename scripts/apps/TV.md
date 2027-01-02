# A TV and a watch

See a Swift file or a React Native TV app on a TV with a remote, and a Swift file on a watch with a crown. Open [the page](https://projects.ahmadjalil.com/apppath/lab/tv/), or `lab/tv/` of a site that you built.

**Both are measured in Apple's simulator, not on a real one.** The parts of an app were compared there, on [a watch](#compared-with-apples-watch) and on [a TV](#compared-with-apples-tv). Check on a real device before you trust a detail.

## Apps to try

Choose one in the list at the top. Each is a real open source app, drawn from its own code. The page reads one fixed version from GitHub, and your browser keeps it.

| App                | On           | What you can do                                                        | What is missing                                   |
| ------------------ | ------------ | ---------------------------------------------------------------------- | ------------------------------------------------- |
| Trails             | TV and watch | AppPath's own small sample                                             |                                                   |
| Settings           | TV           | AppPath's own. [Change this TV](#settings-on-the-tv) with the remote   |                                                   |
| Home Screen        | TV           | AppPath's own. [Open the other apps](#the-home-screen) with the remote |                                                   |
| SwiftUI-Kit        | TV           | Lists of most controls, one page each                                  | Maps                                              |
| LocalMediaTV       | TV           | Films from a computer at home, with its own examples. In Chinese       | Your computer with films                          |
| WODrounds          | TV and watch | Set a workout and start it. The timer runs                             | Sound, Health and the iPhone                      |
| TVFocusKit         | TV           | Move through three shelves of films                                    | Its own focus code                                |
| OpenHikes          | Watch        | Its sample hikes, then a recording on the next page                    | Maps, GPS and the iPhone                          |
| WatchKit UI Sample | Watch        | Most controls, one page each. **Digital Crown** turns a number         | Maps, 3D, media, motion, haptics and its own font |
| ComplicationKit    | Watch        | Six pages of complications. Swipe up or turn the crown                 | Real watch faces                                  |
| Campus Hub TV      | TV           | See [below](#campus-hub-tv). Only on a page that you build yourself    |                                                   |

They are in [samples.js](tv/samples.js). After a change there, `npm run tv:samples` lists their files again. Not here: react-watchos needs its own JavaScript engine on the watch, and SimRun, serve-sim and Baguette need a Mac.

## Your own app

```sh
npm run tv -- ../my-tv-app
npm run tv -- ../MyApp/ContentView.swift
npm run tv -- ../MyApp/ContentView.swift --watch
```

Then open the address that it prints. A saved file shows at once, from its first state. Nothing in your project is changed. Without a built site, run `npm run build:tv`. Swift also needs [the engine](INSTANT.md).

- **React Native:** a project with `react-native-tvos`, with its packages installed. It doesn't need Xcode.
- **Swift:** the file's `#Preview`, or its first view. Add `&view=Name` to the address for another view. The other Swift files of the project are read too.

## The buttons

| Remote        | Keyboard                        | Game controller |
| ------------- | ------------------------------- | --------------- |
| Move          | Arrows                          | Arrows          |
| Select        | Enter. Hold it for a long press | A               |
| Back          | Escape or Backspace             | B               |
| Play or pause | Space or P                      | Y               |
| Home          | H                               | Start           |

On a TV, select a text field to type. Use the letters on the screen or your own keyboard, then press **Done** or Back. In a search, type with the letters on the screen. Play or pause changes them to numbers. At the first screen of a tab, Back goes up to the tabs. At the first screen of an app, Back goes to the Home Screen, as on an Apple TV.

On a watch, tap or swipe the screen. Scroll, drag the crown or press the up and down arrows to turn it.

The crown changes a number with `digitalCrownRotation`, else it scrolls, else it goes to the next page. A swipe goes to the next page too.

**3D** shows the TV or the watch as a solid. Drag it to turn it, or press **Front**, **Angle**, **Side** or **Back**. The app on it is the live one, so you can still tap, swipe and drag the crown. `&look=3d` in the address opens it that way. It needs WebGL.

**Settings** has what Apple's Settings has for how an app looks. Each one changes the app while it runs, and stays in the address:

| Setting                      | In the address                                       | What it does                                                                                              |
| ---------------------------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Bold Text                    | `bold=1`                                             | Heavier letters. The app reads it as `legibilityWeight`                                                   |
| Text Size                    | `text=xLarge` to `xxxLarge`, `accessibility1` to `5` | Nine sizes, as tvOS 27 has. Lists, tabs, alerts and the keyboard grow too. A watch has it beside Settings |
| Reduce Transparency          | `transparency=reduce`                                | A plain background, and plates that nothing shines through                                                |
| Increase Contrast            | `contrast=more`                                      | Stronger grey text and plates                                                                             |
| Differentiate Without Colour | `colour=1`                                           | Only tells the app                                                                                        |
| Colours                      | `filter=grey`, `protan`, `deutan` or `tritan`        | Changes the whole screen, and works with a React Native project too                                       |
| Reduce Motion                | `motion=reduce`                                      | Only tells the app                                                                                        |
| Time and Time Zone           | `clock=real`, `zone=Asia/Tokyo`                      | An app starts at 9:41 unless you choose yours                                                             |

Apple's **Focus Style** is not in it. It draws a ring around an icon on Apple's Home Screen. In Apple's simulator it changed none of our test screens, and no picture or card in an app.

**Language and region** changes dates and numbers. Arabic, Hebrew and **Right to left, in English** turn the layout around: the time of a watch goes to the left and the title to the right, and the first thing with the focus on a TV is at the right. In the address it is `&locale=ar` or `&locale=rtl`. The apps keep their own words.

**Safe area** draws the line that a TV always shows: 60 points from the top and bottom, and 80 from the sides.

## Settings on the TV

The same settings are in an app on the TV: choose **Settings** in the list of apps, or `&sample=settings`. Its rows are where Apple's are, and change the TV, the address and the panel at once. It has light and dark and the language too. It is a [Swift file](tv/Settings.swift) of AppPath, with other pictures than Apple's and only the rows that do something here. What it chose stays when you open another app. No other app can change the TV.

## The Home Screen

Press **Home** on the remote or H, or choose **Home Screen** in the list of apps. The first six apps are in the dock. The one with the focus shows a picture above it, and Select opens it. Home and Back come back to the app that you left. What you chose in the settings stays.

Its places and sizes are measured from Apple's Home Screen. It is a [Swift file](tv/Home.swift) of AppPath: the pictures are its own, and an app shows a large symbol where Apple's shows its films. Not here: folders, moving and deleting apps, Control Centre, and the screen with all open apps.

An app gets a place with `icon` in [samples.js](tv/samples.js). Your own project, with `npm run tv`, has no Home Screen.

## What is right, and what is a guess

| Part                                                                    | From                                                                                                                                                                                                                                                                                                                                                  |
| ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Size of the TV and its safe area, text sizes on both                    | Apple's [Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/typography)                                                                                                                                                                                                                                        |
| Which parts of a file are read                                          | `#if os(tvOS)`, `os(watchOS)`, `canImport` and `targetEnvironment`, as in Swift. The list of modules that a system lacks is short                                                                                                                                                                                                                     |
| Where the focus goes                                                    | Measured in Apple's simulator with its remote: what is first, each move, and how far a page scrolls. Right to left is a guess                                                                                                                                                                                                                         |
| Right to left                                                           | Apple's [guide for a TV in Hebrew](https://support.apple.com/he-il/guide/tv/atvbe55a4b4e/tvos) starts its rows at the right. Apple says nothing of the time on a watch. Pictures of a [chat app in Hebrew](https://apps.apple.com/il/app/id310633997?l=he&platform=watch) have it at the left. That a swipe for the next page turns around is a guess |
| Watch sizes                                                             | Eight, from Apple's [comparison of watches](https://www.apple.com/watch/compare/): every watch that watchOS 27 runs on. Half of its pixels is its size in points                                                                                                                                                                                      |
| The watch in 3D                                                         | A model of each case from [Devicer](https://github.com/ahzs645/Devicer), measured on Apple's drawings. The band is Devicer's own shape, and the colours are estimates                                                                                                                                                                                 |
| The TV in 3D                                                            | A plain TV, also from Devicer. It is no particular one                                                                                                                                                                                                                                                                                                |
| Bars, lists, buttons, controls and alerts of a watch, and its safe area | Measured in [Apple's simulator](#compared-with-apples-watch)                                                                                                                                                                                                                                                                                          |
| Corners of a watch                                                      | Estimates. The one of 46 mm fits the simulator's                                                                                                                                                                                                                                                                                                      |
| Buttons, lists, bars, alerts and the focus of a TV                      | Measured in [Apple's simulator](#compared-with-apples-tv)                                                                                                                                                                                                                                                                                             |

- **Swift:** on a TV, `@FocusState`, `defaultFocus`, `.focusable`, `onMoveCommand`, `onExitCommand` and `onPlayPauseCommand` work. `focusSection` takes a move that has nothing straight ahead. Timers go on once a second. `npm run tv` sends the pictures of a project too. There are no animations.
- **React Native:** it is [React Native for Web](https://github.com/necolas/react-native-web) with the TV's events, focus and `Platform.isTV`. `TVFocusGuideView` doesn't guide the focus yet. AppPath has its own stand-in for NetInfo, WebView and TCP sockets. A browser can't be a server, so a phone can't reach one that the app starts. Another package with native code may stop the build, which then shows on the TV.

## Compared with Apple's watch

On January 1, 2027, [24 small screens](tv/Watch.swift) were put next to Apple's watchOS 27.3 simulator, and AppPath's were changed until they fit. The time, titles, rows, buttons and controls are within about two points of Apple's.

All 24 were compared on each size: Series 12 (46 and 42 mm), Ultra 4 (49 mm), SE 3 (44 and 40 mm), Series 9 (45 and 41 mm) and Ultra 2 (49 mm).

What still differs:

- Apple's letters are SF Compact. AppPath may not include them, so its own are a little narrower.
- Symbols are drawn by others. The drop and the star have another shape.
- The ring that turns while something loads has lines. Apple's has dots.
- Apple opens a picker in a list on a screen of its own. Here it is a small menu.
- There are no animations, and nothing was compared while it moves.
- Large text, right to left and the double tap were not compared.

With a Mac, Xcode and `xcodebuild -downloadPlatform watchOS`, do it again:

```sh
npm run compare:watch
npm run compare:watch -- List Form
npm run compare:watch -- watch-42
```

It opens each screen in Apple's simulator, draws the same code here, and puts both on one sheet in `dist/watch`. The sheet has Apple's picture above AppPath's. A watch that is already on is used as it is. For another size it makes one named "AppPath watch" and deletes it at the end. The pictures of Apple's simulator stay on your computer: never commit them.

## Compared with Apple's TV

On January 1, 2027, [42 small screens](tv/Tv.swift) were put next to Apple's tvOS 27.3 simulator, in dark and light, and AppPath's were changed until they fit. Titles, tabs, rows, buttons, cards, fields, alerts, sheets and the search keyboard are within a few points of Apple's, on a screen of 1920 by 1080. What has the focus first is the same on all 42.

Then the same keys were pressed on both, in 40 more layouts: rows, lists, tabs, pickers, split views and long pages. The focus goes where Apple's goes, and a page stops at the same place. Apple's rules, as we measured them:

- What has the focus stays 180 points from the top and bottom of the screen, and 80 from its sides.
- A step of more than about 115 points goes on to the end of the page, if the focus can still be seen there.
- A picker is one thing for the focus. It opens on what is chosen.
- A side list, of tabs or of a split view, opens with Left, Back or Up at the top. Select chooses and folds it away. Moving in it chooses nothing.
- A picker in a form opens a page of its choices. In a list it is a row of segments.
- A link or a picker that has no page to go to is faint, and cannot have the focus.
- An alert and a question look the same. Two choices are beside each other, three are under each other. The first choice that is not red has the focus. A red choice always comes with **Cancel**.
- More tabs than fit scroll in their bar.
- A tap gesture alone cannot have the focus. With `.focusable()`, Select does what the tap does.
- A TV of 1080p takes the `1x` picture of a set, and one made for a TV first.
- A button is at least 66 points high, a small one 50 and a large one 85. Its corners are half of that, also when it is higher.

The settings were compared too: all 42 screens with Bold Text, Increase Contrast and Reduce Transparency, in dark, and the last two in light. For light the whole TV is light, not only the app: alerts and glass follow the TV. Large text was compared on all of them in `accessibility3`, and on 12 in `xxLarge` and `accessibility5`. We looked closely at about 16 of each.

Real open source apps were compared the same way, screen by screen: Jelly-Shark, LocalMediaTV, QuietPlay, SwiftUI Kit, Mbient, HackerTube, Televisor and a tvOS sample guide. Most of what differed was in Swift itself, such as an alignment guide, a word list in another language or a font with its own spacing.

What still differs:

- Symbols are drawn by others.
- For a font that is missing, Apple's TV draws plain Helvetica. Here it is the usual letters, in the weight that was asked for.
- The picture behind an app is AppPath's own, with colours near Apple's.
- A small piece of Apple's glass is clearer over something dark. Here all glass is the same.
- A page that scrolls in steps of its own (`scrollTargetBehavior`) scrolls as any other.
- A long row sometimes goes on to its end on Apple's TV. We don't know when.
- Apple puts a soft light on a card with the focus.
- In light, the thickest materials over a strong colour are up to 15 steps of 255 lighter or darker than Apple's.
- In dark, a button of glass over something bright is darker than Apple's.
- The keyboard for a text field is placed like the one of a search. Apple's was not measured.
- That an arrow also moves the focus when a view listens to it is a guess.
- There are no animations, and nothing was compared while it moves.
- With large text, a question in two lines starts at the left on Apple's TV. Here it stays in the middle.
- With Reduce Transparency in light, Apple's simulator writes the other tabs in white on white. Here they are black.
- Right to left was not compared. Settings were compared one at a time, not together.

With a Mac, Xcode and `xcodebuild -downloadPlatform tvOS`, do it again:

```sh
npm run compare:tv
npm run compare:tv -- List Form
npm run compare:tv -- apple-tv-light
npm run compare:tv -- List Form --with=text=accessibility3,contrast=more
```

`--with` turns on settings of the TV by their names in the table above: `bold`, `text`, `transparency`, `contrast` and `motion`. It turns them off again at the end. Run one of these at a time: two would mix their pictures.

The sheets go to `dist/tv-apple`. Apple's pictures are kept there until a screen's code changes. Never commit them.

## Campus Hub TV

[Campus Hub](https://github.com/ahzs645/campus-hub)'s TV app was opened from its own source at `2b276bf`. Its display, toolbar and QR screen work with the remote. It has no licence, so it is not on the site. To have it in the list of your own page, install its packages and give its folder:

```sh
npm run build:tv -- ../campus-hub/tv-app
```

The next full build takes it out again.

We saw two things to check on a real TV:

- The clock, the news line and the edges of the cards are outside the safe area.
- The cards under **Upcoming Events** are about 54 points high, which is less than their three lines need, so the text is cut. It is 16 points or smaller. Apple's smallest for a TV is 23.

## Check

```sh
npm run test:tv
npm run test:tv -- watch
TV_PROJECT=../campus-hub/tv-app npm run test:tv -- yours
```

The pictures go to `dist/tv`. The parts are `swiftTv`, `watch`, `controls`, `choices`, `settings`, `settingsApp`, `home`, `packs`, `sampleApps`, `solid`, `remote`, `reactNative`, `yourSwift` and `yours`.
