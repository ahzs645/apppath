# A TV and a watch

See a Swift file or a React Native TV app on a TV with a remote, and a Swift file on a watch with a crown. Open [the page](https://projects.ahmadjalil.com/apppath/lab/tv/), or `lab/tv/` of a site that you built.

**It is an estimate.** Nothing here was compared with a real Apple TV or Apple Watch. Check there before you trust a detail.

## Apps to try

Choose one in the list at the top. Each is a real open source app, drawn from its own code. The page reads one fixed version from GitHub, and your browser keeps it.

| App                | On           | What you can do                                                     | What is missing                                   |
| ------------------ | ------------ | ------------------------------------------------------------------- | ------------------------------------------------- |
| Trails             | TV and watch | AppPath's own small sample                                          |                                                   |
| WODrounds          | TV and watch | Set a workout and start it. The timer runs                          | Sound, Health and the iPhone                      |
| TVFocusKit         | TV           | Move through three shelves of films                                 | Its own focus code                                |
| OpenHikes          | Watch        | Its sample hikes, then a recording on the next page                 | Maps, GPS and the iPhone                          |
| WatchKit UI Sample | Watch        | Most controls, one page each. **Digital Crown** turns a number      | Maps, 3D, media, motion, haptics and its own font |
| ComplicationKit    | Watch        | Six pages of complications. Swipe up or turn the crown              | Real watch faces                                  |
| Campus Hub TV      | TV           | See [below](#campus-hub-tv). Only on a page that you build yourself |                                                   |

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

On a watch, tap or swipe the screen. Scroll, drag the crown or press the up and down arrows to turn it.

The crown changes a number with `digitalCrownRotation`, else it scrolls, else it goes to the next page. A swipe goes to the next page too.

**3D** shows the TV or the watch as a solid. Drag it to turn it, or press **Front**, **Angle**, **Side** or **Back**. The app on it is the live one, so you can still tap, swipe and drag the crown. `&look=3d` in the address opens it that way. It needs WebGL.

**Text size**, on a watch, has the nine sizes that Apple lists. The usual one is the size of each case. `&text=accessibility3` in the address does the same. tvOS 27 has a text size too, but Apple gives no numbers for it, so a TV has none here.

**Language and region** changes dates and numbers. Arabic, Hebrew and **Right to left, in English** turn the layout around: the time of a watch goes to the left and the title to the right, and the first thing with the focus on a TV is at the right. In the address it is `&locale=ar` or `&locale=rtl`. The apps keep their own words.

**Safe area** draws the line that a TV always shows: 60 points from the top and bottom, and 80 from the sides.

## What is right, and what is a guess

| Part                                                                                               | From                                                                                                                                                                                                                                                                                                                                                  |
| -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Size of the TV and its safe area, text sizes on both                                               | Apple's [Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/typography)                                                                                                                                                                                                                                        |
| Which parts of a file are read                                                                     | `#if os(tvOS)`, `os(watchOS)`, `canImport` and `targetEnvironment`, as in Swift. The list of modules that a system lacks is short                                                                                                                                                                                                                     |
| Where the focus goes                                                                               | A guess. First the nearest thing straight ahead, then what is beside it. Going back finds what had it                                                                                                                                                                                                                                                 |
| Right to left                                                                                      | Apple's [guide for a TV in Hebrew](https://support.apple.com/he-il/guide/tv/atvbe55a4b4e/tvos) starts its rows at the right. Apple says nothing of the time on a watch. Pictures of a [chat app in Hebrew](https://apps.apple.com/il/app/id310633997?l=he&platform=watch) have it at the left. That a swipe for the next page turns around is a guess |
| Watch sizes                                                                                        | Eight, from Apple's [comparison of watches](https://www.apple.com/watch/compare/): every watch that watchOS 27 runs on. Half of its pixels is its size in points                                                                                                                                                                                      |
| The watch in 3D                                                                                    | The case has Apple's sizes in millimetres. Its shape, strap and crown are adapted from [threejs-iphone-18](https://github.com/zhuba-Ahhh/threejs-iphone-18) (MIT), which builds them in code. No model file of Apple's is in it                                                                                                                       |
| The TV in 3D                                                                                       | AppPath's own shape of a plain TV                                                                                                                                                                                                                                                                                                                     |
| Buttons, lists and bars on both, corners and safe area of a watch, the larger thing with the focus | Estimates                                                                                                                                                                                                                                                                                                                                             |

- **Swift:** the engine ignores `@FocusState`, `.focusable`, `onMoveCommand` and `onPlayPauseCommand`. Play or pause does nothing. Pickers, sliders, steppers and sheets look like an iPhone's, and so do the tabs of a TV. Timers go on once a second. `npm run tv` doesn't load the pictures of a project. There are no animations.
- **React Native:** it is [React Native for Web](https://github.com/necolas/react-native-web) with the TV's events, focus and `Platform.isTV`. `TVFocusGuideView` doesn't guide the focus yet. AppPath has its own stand-in for NetInfo, WebView and TCP sockets. A browser can't be a server, so a phone can't reach one that the app starts. Another package with native code may stop the build, which then shows on the TV.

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

The pictures go to `dist/tv`. The parts are `swiftTv`, `watch`, `sampleApps`, `solid`, `reactNative`, `yourSwift` and `yours`.
