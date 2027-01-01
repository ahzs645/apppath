# A TV and a watch

See a Swift file or a React Native TV app on a TV with a remote, and a Swift file on a watch with a crown. Open `lab/tv/` of a site that you built. It is not on the public site yet.

**It is an estimate.** Nothing here was compared with a real Apple TV or Apple Watch. Check there before you trust a detail.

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

**Safe area** draws the line that a TV always shows: 60 points from the top and bottom, and 80 from the sides.

## What is right, and what is a guess

| Part                                                                                               | From                                                                                                                                     |
| -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Size of the TV and its safe area, text sizes on both                                               | Apple's [Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/typography)                           |
| Which parts of a file are read                                                                     | `#if os(tvOS)`, `os(watchOS)`, `canImport` and `targetEnvironment`, as in Swift. The list of modules that a system lacks is short        |
| Where the focus goes                                                                               | A guess. First the nearest thing straight ahead, then what is beside it. Going back finds what had it                                    |
| Watch sizes                                                                                        | 46 and 42 mm are from Apple's [specifications](https://www.apple.com/apple-watch-series-11/specs/). The Ultra and the SE are not checked |
| Buttons, lists and bars on both, corners and safe area of a watch, the larger thing with the focus | Estimates                                                                                                                                |

- **Swift:** the engine ignores `@FocusState`, `.focusable`, `onMoveCommand`, `onPlayPauseCommand` and `digitalCrownRotation`. Play or pause does nothing. Pickers, tabs and sheets look like an iPhone's. Pictures of the project are not loaded. There are no animations.
- **React Native:** it is [React Native for Web](https://github.com/necolas/react-native-web) with the TV's events, focus and `Platform.isTV`. `TVFocusGuideView` doesn't guide the focus yet. AppPath has its own stand-in for NetInfo, WebView and TCP sockets. A browser can't be a server, so a phone can't reach one that the app starts. Another package with native code may stop the build, which then shows on the TV.

## Campus Hub TV

[Campus Hub](https://github.com/ahzs645/campus-hub)'s TV app was opened from its own source at `2b276bf`. Its display, toolbar and QR screen work with the remote. It has no licence, so it is not on the site. We saw two things to check on a real TV:

- The clock, the news line and the edges of the cards are outside the safe area.
- The cards under **Upcoming Events** are about 54 points high, which is less than their three lines need, so the text is cut. It is 16 points or smaller. Apple's smallest for a TV is 23.

## Check

```sh
npm run test:tv
npm run test:tv -- watch
TV_PROJECT=../campus-hub/tv-app npm run test:tv -- yours
```

The pictures go to `dist/tv`. The parts are `swiftTv`, `watch`, `reactNative`, `yourSwift` and `yours`.
