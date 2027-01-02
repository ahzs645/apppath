# Changes

## The same 3D devices everywhere

Added on January 2, 2027. Tested in desktop Chromium on Linux, in light and dark. Not compared with real devices.

- [Every iPhone in 3D](scripts/apps/TOOLS.md#in-3d) has its own shape, cameras, buttons and colour. Before, all had one plain body.
- [The watches in 3D](scripts/apps/TV.md#the-buttons) have the case of their size, and an open band.
- The models are in [Devicer](https://github.com/ahzs645/Devicer), a repository that other projects can use as well. [How AppPath uses it](DEVELOPING.md#3d-models).

## A Home Screen on the Apple TV

Added on January 1, 2027. Compared with tvOS 27.3 in the Simulator. Not compared with a real Apple TV.

- [The Home Screen](scripts/apps/TV.md#the-home-screen) opens the apps with the remote. The remote has a Home button, and Back at the first screen of an app goes there too.
- Two more open source apps: SwiftUI-Kit and LocalMediaTV.
- Light is compared with the whole TV in light. Alerts, glass, fields and the focus changed there: an alert was too bright, and a prominent glass button looked like a plain one.
- A symbol in a button without a border gets Apple's clear pane with the focus.

## The settings of an Apple TV

Added on January 1, 2027. Compared with tvOS 27.3 in the Simulator, one setting at a time. Not compared with a real Apple TV.

- [Settings](scripts/apps/TV.md#the-buttons) on the page for a TV and a watch: Bold Text, Text Size, Increase Contrast, Reduce Transparency, colour filters, Reduce Motion, the time and its zone. An app changes while it runs.
- [Settings on the TV itself](scripts/apps/TV.md#settings-on-the-tv), to change them with the remote.
- A TV has the nine text sizes of tvOS 27. Lists, tabs, buttons, alerts and the keyboard grow as Apple's do.
- `npm run compare:tv -- --with=contrast=more` compares a screen with a setting turned on.

## Wallpapers as on an iPhone

Added on January 1, 2027. Compared with iOS 27.2 in the Simulator. Not compared with a real iPhone.

- [Hold the lock screen](scripts/apps/PHONE.md#wallpapers) to see all your wallpapers, add one from photos, emoji, colours and scenes, or delete one.
- The clock has five kinds of letters, a weight, twelve colours, and looks like glass or solid. It is as large as Apple's now.
- The home screen can have the same picture, a colour, a gradient or a photo, and blur it.
- The iPhone Duo opens in 3D again, and each iPhone has its own buttons there.

## Two apps side by side on the iPhone Duo

Added on January 1, 2027. Made after Apple's guidelines and descriptions of the phone. Not compared with Apple's Duo or its simulator.

- [Split View](scripts/apps/PHONE.md#two-apps-side-by-side) gives each of two apps half of the open phone, by a swipe, from a menu or by keyboard.
- The apps change places, stay together as a pair, and come back after the phone was folded.

## Folders and a dock that you can change

Added on January 1, 2027. Compared with iOS 27.2 in the Simulator, but not the movement of an icon into a folder.

- [An icon on another one makes a folder](scripts/apps/PHONE.md#folders-and-the-dock). Folders open, have a name, take badges and go into the dock.
- The dock takes up to four icons or folders, and gives them back.
- Both work by keyboard, from a menu on each icon.

## The phone has buttons

Added on January 1, 2027. Not compared with a real iPhone: Apple's simulator has no volume and no power slider.

- [The side button, volume, Action button and Camera Control](scripts/apps/PHONE.md#the-buttons) are on the edges of the phone, flat and in 3D, for a click, a hold and a slide.
- The phone sleeps and wakes, turns off and starts again. The Always On display is there for the iPhones that have it.
- Two buttons take a screenshot, which is then in Photos.
- Control Centre has brightness, volume and Silent Mode. Alarms make a sound.

## Your own symbols and letters

Added on January 1, 2027. Compared with Apple's tvOS 27.3 simulator. Not compared with a real phone.

- [Packs](scripts/apps/PACKS.md) swap the symbols and letters of a phone, a TV or a watch while an app runs. Material and Lucide are there for everybody.
- On a Mac, `npm run packs -- apple` takes Apple's own from your computer, for you alone. They are never on the site.
- `symbolRenderingMode`, `symbolVariant` and styles with two or three colours work.
- A symbol takes as much room as Apple's, to the pixel.
- React Native apps have the same 1,707 symbols as Swift ones. They had 184, and a circle for the others.

## More real TV apps, side by side

Added on January 1, 2027. Eight open source apps were opened in Apple's tvOS 27.3 simulator and here, and AppPath was changed until they fit. Not compared with a real Apple TV, and animations are still missing.

- [Forms, questions, long tab bars and side lists](scripts/apps/TV.md#compared-with-apples-tv) of a TV work and look like Apple's.
- An app shows in its own language when it has `.strings` or `.xcstrings` files, and dates and lengths of time follow it.
- Korean text has letters. It was boxes before.
- Rounded letters are as thick and wide as Apple's, on the iPhone and the watch too.
- `alignmentGuide` works everywhere.

## The remote of a TV works like Apple's

Added on January 1, 2027. The same keys were pressed in Apple's tvOS 27.3 simulator and here. Not compared with a real Apple TV, and animations are still missing.

- [The focus](scripts/apps/TV.md#compared-with-apples-tv) goes where Apple's goes, and a page scrolls as far. Both were guesses before.
- Tabs in a list at the side, `TabSection` and `NavigationSplitView` open, fold away and choose as on Apple's TV.
- `focusSection` works, and a picker is one thing for the focus.
- Materials and glass have a TV's strength. They were an iPhone's.
- Small and large buttons, and buttons with more lines, have Apple's sizes and corners.
- `npm run tv` shows the pictures of your project.

## A TV that looks like Apple's, and BC Power

Added on January 1, 2027. [Compared with Apple's tvOS 27.3 simulator](scripts/apps/TV.md#compared-with-apples-tv) on a Mac, in dark and light. Not compared with a real Apple TV, and not while something moves.

- [The TV](https://projects.ahmadjalil.com/apppath/lab/tv/) has Apple's sizes and places for titles, tabs, lists, buttons, cards, fields, alerts and sheets. They were estimates before, and many looked like an iPhone's.
- What has the focus gets a white plate or becomes larger, as on an Apple TV. It had a ring before.
- You can type on a TV: in a search with the letters on the screen, and in a field with your keyboard too.
- `@FocusState`, `defaultFocus` and what an app does on a move, Back or the play button work.
- An alert starts on its safe button. When it closes, the focus is again on what opened it.
- [`npm run compare:tv`](scripts/apps/TV.md#compared-with-apples-tv) puts a screen next to Apple's simulator.
- [Match the original](.claude/skills/match-the-original/SKILL.md) is a skill for coding agents, with what comparing the widgets, the watch and the TV taught us.
- [BC Power](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#project-bc-power), a new map of PGMaps, is in the catalogue. PGMaps is at its version of January 1, 2027.

## A watch that looks like Apple's

Added on January 1, 2027. [Compared with Apple's watchOS 27.3 simulator](scripts/apps/TV.md#compared-with-apples-watch) on a Mac, on eight sizes. Not compared with a real Apple Watch, and not while something moves.

- [The watch](https://projects.ahmadjalil.com/apppath/lab/tv/?on=watch) has Apple's places for the time, titles and round buttons, and its sizes for rows, buttons, switches and bars. They were estimates before.
- Sliders, steppers, pickers, alerts, sheets and questions are a watch's. They looked like an iPhone's.
- What scrolls goes under the time and gets dark there, and a row gets smaller at the bottom.
- The crown turns a picker.
- An app that scrolls when it opens now stops at the right place, on the TV too.
- [`npm run compare:watch`](scripts/apps/TV.md#compared-with-apples-watch) puts a screen next to Apple's simulator.

## Settings that work everywhere

Added on January 1, 2027. Tested in desktop Chromium on Linux, in light and dark. How strong solid and tinted glass are is an estimate.

- The [instant preview](scripts/apps/INSTANT.md#the-settings-of-the-phone) follows Reduce Motion, Increase Contrast, Reduce Transparency, tinted glass, the borders, the clock and the time zone. Dates in an app were always in GMT before, and its clock stood still.
- [iOS 26](scripts/apps/INSTANT.md#ios-26-and-ios-27) has its own measures, from SwiftPeek's recordings of iOS 26.2.
- A [watch](scripts/apps/TV.md#the-buttons) has nine text sizes, and a watch and a TV have a language and right to left. The time of a watch was under its title there.
- A setting that the app on the phone does not use is [grey, with the reason](scripts/apps/TOOLS.md#device).

## A TV and a watch

Added on January 1, 2027. Tested in desktop Chromium on Linux, in light and dark, with sample apps and with Campus Hub TV. Not compared with a real Apple TV or Apple Watch, and not tested with a game controller.

- [The TV](https://projects.ahmadjalil.com/apppath/lab/tv/) has a remote, and the focus moves with the arrows. `npm run tv -- <folder>` opens a React Native TV project, live.
- [The watch](scripts/apps/TV.md) has eight sizes and a crown. `npm run tv -- <file.swift> --watch` opens a Swift file on it.
- [Real apps to try on both](scripts/apps/TV.md#apps-to-try): a workout timer, film shelves, hikes, watch controls and complications, read from GitHub.
- [The TV and the watch in 3D](scripts/apps/TV.md#the-buttons), with the live app on them.
- [iOS 27, 26 or 18](scripts/apps/INSTANT.md#another-ios) for the instant preview, with the code that `#available` picks.
- On an iPhone SE, the tab bar of the instant preview was cut off at the bottom with the look of iOS 26 and 27. It floats above the edge now.
- **Edge of the dark tab bar: Bright** and **Selected tab in the dark: Lighter** did nothing in PGMaps. They work now.
- The [instant Swift preview](scripts/apps/INSTANT.md) read every file as if it were for an iPhone. It now also reads the parts for tvOS and watchOS.
- In the instant preview, a swipe up on a row that moves sideways now moves the page.

## Widgets

Added on December 31, 2026. Tested in Chrome on a Mac, in light and dark, on six phone sizes, and in Safari in the iOS 27.2 Simulator. [Compared with the home screen of iOS](scripts/apps/WIDGETS.md#compared-with-ios) there. Not tested in Firefox or on a real phone.

- [Widgets on the phone](scripts/apps/WIDGETS.md): a gallery, four sizes, choices for each widget, a home screen that you can rearrange, and more pages when one is full.
- Holding an icon or a widget has the menu, the sizes and the questions of iOS 27.2, measured in the Simulator next to Apple's own widgets. An icon turns into a widget and back, widgets make stacks, a corner changes the size, and **Customize** makes all of them dark, clear or tinted.
- [`npm run test:widgets`](scripts/apps/WIDGETS.md#test-every-widget) tests every widget in each size and look, and that a tap opens the right screen of its app. A coding agent can do the same with [`list_widgets`, `test_widgets` and `add_widget`](scripts/apps/AGENT.md).
- An agent can read and use an app that is open on the whole phone, and a long press of an agent opens the menu there. Before, it opened the app.
- TCGer's six widgets and its control are drawn from TCGer's own Swift code. A tap opens the screen that the widget's link names.
- What you change in the compiled TCGer shows in its widgets and is still there on your next visit.
- PGMaps and TCGer have their real icons on the phone. Before, they were drawings of AppPath that did not match the apps.
- [The App Library](scripts/apps/WIDGETS.md#the-app-library) is after the last page, with every app by its kind and a list from A to Z.
- **Customize** can tint the icons in the colour of the iPhone's case, which you choose in Settings.
- Smart Rotate learns which app you use at what time, and turns to what is new. It stays in the browser and can be switched off.
- The lock screen and Control Centre take widgets and controls too.
- [An app from a GitHub link](scripts/apps/github/README.md) now lists the widgets of that app. Tried with seven public projects.
- A tap beside the menu of an icon or a widget only closes it. On a phone it also pressed what was under it.
- Sheets of the system, such as photos and sharing, no longer jump past the top of the screen in Safari on an iPhone.

## Expo apps with their iPhone look

Added on December 31, 2026. Tested in desktop Chromium on Linux with a small app and with Bluesky, in light and dark. Not compared with a real iPhone.

- [`npm run expo -- --iphone <folder>`](scripts/apps/EXPO.md#the-iphone-app-in-place-of-the-website) shows a project from its iPhone files instead of its web files. Bluesky's top bar is now below the clock, and its welcome screen is the iPhone's.

## Faster Swift edits, and a keyboard for Expo apps

Added on December 31, 2026. Tested in desktop Chromium on Linux.

- With [`npm run hot -- --swift`](scripts/apps/HOT-RELOAD.md), a saved Swift file is on the screen in about 2.5 seconds instead of 16. Only TCGer's own files are compiled again. The app still starts again and loses its state.
- The phone's keyboard was missing in [your Expo app](scripts/apps/EXPO.md), because its look was never loaded. It is there now, also when the app chooses the field itself. Tried with a small app and with Bluesky.

## A phone that is closer to an iPhone

Added on December 31, 2026, after a comparison with another simulator. Tested in desktop Chromium on Linux, in light and dark, on six phone sizes. Not tested in Safari, Firefox or on a real phone.

| Part         | What changed                                                                                                           |
| ------------ | ---------------------------------------------------------------------------------------------------------------------- |
| Search       | The keyboard comes with it, and stays when you tap the field. Swipe up from the bottom to leave                        |
| World clock  | Each city says the day and the hours, such as **Tomorrow, +16HRS**. Tokyo was wrong before. The chosen tab is orange   |
| Home screen  | Larger icons on wider iPhones, a clear dock, and a blur behind an app that opens                                       |
| Open apps    | The top corners of a dark card are round again                                                                         |
| Notes        | A long title stops before the buttons                                                                                  |
| Controls     | Its title goes into the bar when you scroll, and the page fades under the status bar                                   |
| The keyboard | It comes when the tap ends, also in TCGer and PGMaps, so that the end of a tap can no longer type a letter or close it |

See [the phone](scripts/apps/PHONE.md).

## Icons closer to an iPhone's

Added on December 31, 2026. The phone's own apps have [new icons](scripts/apps/PHONE.md), drawn for AppPath after the look of the ones on an iPhone. The clock's icon shows the time. Tested in desktop Chromium on Linux, in light and dark, on an iPhone Air and an iPhone SE. Not tested in Safari, Firefox or on a real phone.

## Android phones have the settings that iPhones have

- TCGer for Android takes [more settings](scripts/apps/ANDROID.md#settings): eight phones with a foldable and a tablet, Remove animations, Show layout bounds, colour filters, language and region, and time zone.
- [Design checks](scripts/apps/ANDROID.md#design-checks) work on its screens, against Google's guide.
- [Components](scripts/apps/ANDROID.md#components) names the composables on the screen, with their code.
- [Side by side](scripts/apps/TOOLS.md#side-by-side), [Send](scripts/apps/TOOLS.md#send) and the Network tab are there for it too.

## Android Source, Preview and Full APK

- [Read Kotlin directly](scripts/apps/ANDROID.md#try-kotlin-without-a-build) with **Source**. Try the two examples, open local files or watch a folder with `npm run compose`. Use `--compose` with hot reload to see Kotlin and Swift edits without compiling either app.
- Switch between TCGer's Compose screens and a running APK. [Start WasmDroid locally](scripts/apps/ANDROID.md#run-a-full-apk) for an offline Android 17 phone. The site still starts in Preview.
- Choose a light or dark Android phone independently of the browser. The phone keeps that choice while it runs.
- [Try a Kotlin edit](scripts/apps/ANDROID.md#try-an-edit-on-the-counter) with the sample counter. **Run and watch** installs new debug builds on the same phone. Use `--android` with hot reload to rebuild TCGer's Compose preview too.
- With [hot reload](scripts/apps/HOT-RELOAD.md), many phones can be open at once. The sixth used to stop at **Opening…** and hold up every other page. A picture that you save while a phone is starting no longer gives way to its older copy.
- On Linux, Kotlin edits keep arriving when an editor saves by replacing the file, as Android Studio and Vim can do.
- **Show APK** brings back the same Android phone from any preview, including [Swift](scripts/apps/INSTANT.md). A Swift rebuild waits for you to return to Preview before restarting that screen.
- When an Instant Swift sheet overlaps a search box, typing now goes to the field on the sheet. Card pictures that finish loading while a menu is open wait for the selection.

## A calmer map and apps from GitHub

Added on December 31, 2026, after everything below. Tested in desktop Chromium on Linux, also at phone sizes. The arrows and the Swift preview were tested in Chromium on a Mac. Not tested in Safari, Firefox or on a real phone.

| Feature           | What it does                                                                                                                            | Guide                                                                    |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Lines on the map  | The ways on from a screen share one line. Names show when you point at a branch, and numbers open a list.                               | [App tree](scripts/apps/BOARD.md#app-tree)                               |
| Arrows            | One kind of head, joined to its line. Lines and their names stay between the phones, and lines into one screen join.                    | [How the lines are drawn](scripts/apps/BOARD.md#how-the-lines-are-drawn) |
| Swift preview     | Glass, bars, pickers, sliders, UIKit views and Chinese are drawn like iOS 27.2. 240 of 274 public sample screens have no gap, from 134. | [Measured with samples](scripts/apps/research/samples/README.md)         |
| Beside iOS        | Scripts that photograph sample screens in the iOS Simulator and say how much the preview differs.                                       | [Beside iOS](scripts/apps/research/samples/README.md#beside-ios)         |
| Components        | The chosen one is large in the panel, with its code and screens. Arrow keys go through them.                                            | [Components](scripts/apps/BOARD.md#components)                           |
| Wider sides       | Drag the edge of the list or the panel. The browser remembers it.                                                                       | [Components](scripts/apps/BOARD.md#components)                           |
| Toolbar and lists | Buttons stand in holders, and lists to choose from have AppPath's look in Chrome and Edge.                                              | [Design](scripts/apps/DESIGN.md#rules-for-the-viewer)                    |
| Address           | The section is in it, so that a reload and a copied link keep it.                                                                       | [The map](scripts/apps/BOARD.md)                                         |
| Apps from GitHub  | Paste a link to a public SwiftUI project and see its screens, as an estimate.                                                           | [From GitHub](scripts/apps/github/README.md)                             |
| Map credits       | Each map has its own. The viewer no longer repeats them.                                                                                | [Maps](scripts/apps/MAPLIBRE.md)                                         |
| Less work         | Labels far off the screen are not painted, and glass that changes its width reuses its picture.                                         | [Design](scripts/apps/DESIGN.md#what-was-improved-so-far)                |

## A whole phone

Added on December 31, 2026, after everything below. Tested in desktop Chromium on Linux. Nothing was compared with a real iPhone.

| Feature           | What it does                                                                                                                                                                                 | Guide                                                      |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| iPhone            | Home screen, app switcher, search, lock screen, Control Centre, notices and working Settings, with PGMaps and TCGer on it.                                                                   | [The whole phone](scripts/apps/PHONE.md)                   |
| Its own apps      | Camera, Photos, Clock, Notes, Controls and Expo.                                                                                                                                             | [The apps](scripts/apps/PHONE.md#the-apps)                 |
| What an app gets  | Camera, photos, a place that walks or drives, notifications, sharing, Face ID and a permission for each.                                                                                     | [What an app gets](scripts/apps/PHONE.md#what-an-app-gets) |
| Options           | Each new behaviour can be changed in the phone's Settings, the Device panel, the address and by an agent.                                                                                    | [Settings](scripts/apps/PHONE.md#settings)                 |
| `npm run expo`    | Your own Expo project on the phone, from its development server.                                                                                                                             | [Expo](scripts/apps/EXPO.md)                               |
| Choosing an app   | One button with the app's icon and a menu. The tabs did not fit with four apps.                                                                                                              | [Design](scripts/apps/DESIGN.md#what-was-improved-so-far)  |
| Bars and keyboard | The selected tab in the dark is darker than its bar, whose edge is faint. Bar and icon grow under a finger. Back stays in its place in a swipe back. The keyboard is taller on wide iPhones. | [Design](scripts/apps/DESIGN.md#what-was-improved-so-far)  |
| Swift samples     | 15 public projects with 274 screens, measured in both Swift previews.                                                                                                                        | [Results](scripts/apps/research/samples/README.md)         |

## Closer to the iOS Simulator

Added on December 31, 2026, after everything below. PGMaps was compared with its own app in the iOS 27.2 Simulator, on an iPhone 17. The instant preview was compared with three open-source apps there.

| Feature               | What it does                                                                                                                              | Guide                                                        |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Start again           | A phone whose files do not arrive says so and has **Try again**. After 15 quiet seconds it says that it takes long.                       | [Design](scripts/apps/DESIGN.md#what-was-improved-so-far)    |
| `npm run serve`       | Shows the built site here. Python's server lost files when phones asked for many at once.                                                 | [Work on AppPath](DEVELOPING.md)                             |
| Lists                 | Saved, Maps, Explorer, Search, Add and the results table have the sizes of iOS at its usual text size. Choose **XL** for the former look. | [Device](scripts/apps/TOOLS.md#device)                       |
| Search                | The sheet goes to full height, the field takes the place of the bar, and the keyboard starts with a capital and has a search key.         | [Motion](scripts/apps/MOTION.md)                             |
| Dark                  | Black pages with `#1c1c1e` cards, lighter greys on sheets, and a selected tab that is darker than its bar.                                | [Design](scripts/apps/DESIGN.md)                             |
| Bar buttons           | The two buttons at the end of a bar share one capsule.                                                                                    | [Design](scripts/apps/DESIGN.md)                             |
| Instant preview       | The values of TCGer's pickers have the app's colour. Default spacing, faint colours, an app's accent and redacted text follow iOS.        | [Instant preview](scripts/apps/INSTANT.md)                   |
| Pictures in Swift     | The instant preview shows TCGer's card backs and pictures from the web.                                                                   | [Instant preview](scripts/apps/INSTANT.md#pictures)          |
| Lists, bars, symbols  | Lines, bar buttons and combined symbols of the instant preview follow iOS 27.                                                             | [Instant preview](scripts/apps/INSTANT.md#compared-with-ios) |
| React Native          | Buttons, switches, spinners, pulled lists, named colours and cut text are those of iOS. Compared with React Native's own test app.        | [React Native](scripts/apps/REACT-NATIVE.md)                 |
| Movements             | Pages, a button's menu, a tapped tab and the sheet with its keyboard move as in recordings of iOS.                                        | [Motion](scripts/apps/MOTION.md)                             |
| Map information       | A glass bubble beside its button. It has no Cancel: press outside.                                                                        | [Motion](scripts/apps/MOTION.md)                             |
| Projects              | The list of projects, their sheets, the stories and the campus map have the sizes and colours of iOS.                                     | [Design](scripts/apps/DESIGN.md)                             |
| Stories on their side | The panel ends with the screen. It grew without an end, and its text was a narrow column.                                                 | [Design](scripts/apps/DESIGN.md)                             |

Ride options still has its former sizes.

## The board

Added on December 30, 2026, after everything below.

| Feature                 | What it does                                                                                                                                  | Guide                                                             |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| New look                | A list, a toolbar, the map and the details of a screen, in light and dark, after ScreenAtlas.                                                 | [Board](scripts/apps/BOARD.md)                                    |
| One look everywhere     | The home page, App map, Renderer lab, UIKit support, Playground and Side by side have the colours of the viewer, also in the dark.            | [Design](scripts/apps/DESIGN.md)                                  |
| Map                     | Every view as a picture on one sheet that you move and zoom, with the open one live beside it.                                                | [Board](scripts/apps/BOARD.md)                                    |
| Way to a screen         | The shortest steps to any screen, which the live phone can show you.                                                                          | [Details](scripts/apps/BOARD.md#details)                          |
| Workflows               | Arrows between screens and states. The live phone goes along them, and your agent can record new ones.                                        | [Workflows](scripts/apps/BOARD.md#workflows)                      |
| Recording               | A bar with the time, checks, single steps and a video of the phone.                                                                           | [Record](scripts/apps/TOOLS.md#record)                            |
| Buttons below the phone | Picture, record, turn, fold, and Back on Android. The picture can have the phone around it, and the Duo's fold can be kept as a video.        | [Below the phone](scripts/apps/TOOLS.md#below-the-phone)          |
| Watch your agent        | Your phone does what your coding agent does, step by step.                                                                                    | [Agent](scripts/apps/AGENT.md#watch-it)                           |
| Runs                    | Each replay and agent session, step by step, with its screens, requests, console and stored data.                                             | [Runs](scripts/apps/RUNS.md)                                      |
| On your computer        | `apppath open` shows a checkout live. A workspace keeps your work, with its branch and commit.                                                | [Local use](scripts/apps/LOCAL.md)                                |
| Your files, last commit | See what is not committed, and change between your files and the last commit on the same screen.                                              | [Local use](scripts/apps/LOCAL.md#your-files-and-the-last-commit) |
| Export and import       | Your notes, links, workflows and versions as one file, for another browser, computer or person. TCGer and PGMaps have one in this repository. | [Views](VIEWS.md#export-and-import)                               |
| App tree                | The screens of an app from the top down, with a line from each control to what it opens.                                                      | [App tree](scripts/apps/BOARD.md#app-tree)                        |
| Redline                 | What the design checks found on every screen, marked on the pictures.                                                                         | [Redline](scripts/apps/BOARD.md#redline)                          |
| Components              | The parts of both apps, where each is used, and its code.                                                                                     | [Components](scripts/apps/BOARD.md#components)                    |
| Your own links          | Draw a way between two screens, say what leads there, and try it.                                                                             | [Links](scripts/apps/BOARD.md#your-own-links)                     |
| Kept pictures           | Pictures of all views, read once and then kept by the browser. It takes new ones for other settings.                                          | [Pictures](scripts/apps/BOARD.md#pictures)                        |
| Notes                   | Several notes on parts of the app, with pins, copied together for your coding agent.                                                          | [Notes](scripts/apps/BOARD.md#notes)                              |
| Versions of a screen    | Your own agent writes two or three versions of a TCGer screen, and you use them side by side.                                                 | [Versions](scripts/apps/BOARD.md#versions-of-a-screen)            |
| Compare two versions    | Any two versions of TCGer, screen by screen: what changed, marked and in words. Nothing is built.                                             | [Compare](scripts/apps/COMPARE.md)                                |
| Animation frames        | `npm run frames` shows an animation as a row of pictures, with the place of each moving part.                                                 | [Design](scripts/apps/DESIGN.md#see-an-animation)                 |
| History                 | What each screen looked like in earlier versions, what changed since, and the map as it was.                                                  | [History](scripts/apps/BOARD.md#history)                          |
| A strip for the list    | Screens, Redline, Components, Links and History have their own place at the left edge.                                                        | [Views](VIEWS.md)                                                 |
| Settings on one screen  | The phone's settings as single lines in cards, all visible without scrolling.                                                                 | [Device](scripts/apps/TOOLS.md#device)                            |
| One panel               | The open screen and all tools in one panel on the right, with a strip of tabs at the edge.                                                    | [Panel](VIEWS.md#the-panel)                                       |
| Settings and keys       | One window for the look of AppPath, what comes first, what is kept here, your agent and every key.                                            | [Settings](VIEWS.md#settings-and-keys)                            |
| Requests in full        | Filter the app's requests, open one for its times, headers and texts, or copy it as cURL. Keys are hidden.                                    | [Network](scripts/apps/TOOLS.md#network)                          |
| Slow Animations         | iPhone and Android apps move at a tenth of their speed, so that you can see what a movement does.                                             | [Slow Animations](scripts/apps/TOOLS.md#slow-animations)          |
| Agent tab               | A live list of what your agent does. It can ask you something there and gets your answer.                                                     | [Agent](scripts/apps/AGENT.md#watch-it)                           |
| Draw on a screen        | Numbered marks with notes and the code behind them, for your agent or as pins on the map.                                                     | [Draw](scripts/apps/TOOLS.md#draw-on-a-screen)                    |
| Views at once           | Going back, and often going on, takes a few thousandths of a second, because phones wait ready out of sight. Other views open sooner too.     | [Views](VIEWS.md)                                                 |

## PGMaps of late December, drawn as on a phone

Added on December 30, 2026, after everything below.

| Feature       | What it does                                                                                                                     | Guide                                                         |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Newer PGMaps  | Coloured rings on groups of places, paler parks, a legend that unfolds in place, walks to a place, and the full campus map.      | [Map](scripts/apps/MAPLIBRE.md)                               |
| Results table | The sheet floats on the phone with a grey header and round buttons. Its text is one step larger, as on the phone we compared.    | [View list](VIEWS.md)                                         |
| Status bar    | The battery shows its percentage. An arrow stands beside the time while an app uses a simulated place. No white fade over a map. | [Device](scripts/apps/TOOLS.md#device)                        |
| Centre on me  | On the main map too. It asks first and uses the browser's location once.                                                         | [Location](scripts/apps/MAPLIBRE.md#privacy-and-connectivity) |
| Ski hills     | They come from the PGMaps site, as in the app. A ride needs a connection the first time.                                         | [Ride](scripts/apps/pgmaps/RIDE.md)                           |

Compared with two iPhone screenshots in desktop Chromium on Linux. Inter stands in for San Francisco, and the glass bends the map less than on a phone.

## TCGer for Android, a phone in 3D and a location map

Added on December 30, 2026, after everything below. On the public site since the same day.

| Feature              | What it does                                                                                             | Guide                                          |
| -------------------- | -------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| TCGer for Android    | The app's own Android screens in the browser, on an Android phone, with sample cards.                    | [Android](scripts/apps/ANDROID.md)             |
| Phone in 3D          | Any phone as a solid that you turn by dragging, with the live app on it. The Duo folds in it.            | [In 3D](scripts/apps/TOOLS.md#in-3d)           |
| Folding as on iOS 27 | The screens change over in the dark, the moving half is out of focus, and the app then lies on the bend. | [iPhone Duo](scripts/apps/TOOLS.md#iphone-duo) |
| Location map         | Tap a map or drag a pin to move the phone while the app runs.                                            | [Send](scripts/apps/TOOLS.md#send)             |
| TCGer's own source   | The instant preview reads TCGer's latest release from GitHub, else the commit that was tested.           | [Instant](scripts/apps/INSTANT.md)             |
| Copy for your agent  | Pick something on the phone and copy it, with its code and your note, for a coding agent.                | [Code](scripts/apps/TOOLS.md#code)             |

Pressing Open or Closed on a Duo that was opened from a link now moves it. It used to jump. An edit in the instant preview no longer empties the screens. All of this was tested in desktop Chromium on Linux with software rendering.

## iPhone Duo, more iPhones and more settings

Added on December 30, 2026, after everything below. On the public site since the same day.

| Feature                | What it does                                                                                          | Guide                                          |
| ---------------------- | ----------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| iPhone Duo             | Opens and closes on a hinge while the app keeps running, with both screens and a tab bar at the side. | [iPhone Duo](scripts/apps/TOOLS.md#iphone-duo) |
| Nineteen other iPhones | From the iPhone 14 to the 18 Pro Max, with the Air and the SE.                                        | [Device](scripts/apps/TOOLS.md#device)         |
| Accessibility settings | Increase Contrast, Reduce Transparency, colour filters, Liquid Glass with its tint, and borders.      | [Device](scripts/apps/TOOLS.md#device)         |
| 35 locales, time zones | More languages and regions, and the time zone the app sees.                                           | [Device](scripts/apps/TOOLS.md#device)         |
| Send panel             | A simulated location, a link and a push notification.                                                 | [Send](scripts/apps/TOOLS.md#send)             |
| Slow connection        | Each request waits 1.5 seconds more.                                                                  | [Network](scripts/apps/TOOLS.md#network)       |

Tested in desktop Chromium on Linux. The measurements of the Duo come from a recording and Apple's guidelines, not from a phone.

## Instant Swift preview, iPhones and checks

Added on December 30, 2026, after everything below. On the public site since the same day.

| Feature                 | What it does                                                                                                              | Guide                                  |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| Instant Swift preview   | 27 TCGer screens drawn from their Swift source. A saved edit shows in 0.2 seconds and keeps its state. It is an estimate. | [Instant](scripts/apps/INSTANT.md)     |
| Apple's measurements    | Tab bar, safe areas and corners from the iOS 26 Simulator. TCGer's title bar and landscape margins follow them.           | [Device](scripts/apps/TOOLS.md#device) |
| Five iPhones            | SE, 16e, 17 Pro, Air and 17 Pro Max, also side by side.                                                                   | [Device](scripts/apps/TOOLS.md#device) |
| Languages and clock     | Ten locales, right to left layouts and a clock that starts at 9:41.                                                       | [Device](scripts/apps/TOOLS.md#device) |
| Design and VoiceOver    | A Checks panel that marks problems on the phone and lists what a screen reader would say.                                 | [Checks](scripts/apps/TOOLS.md#checks) |
| Tools for coding agents | An MCP server with which an agent opens, uses and checks the phones.                                                      | [Agent](scripts/apps/AGENT.md)         |

Tested in desktop Chromium on Linux with `npm test`, `test:instant`, `test:devices`, `test:agent`, `test:hot` and the older suites. Nothing here was compared with a real iPhone.

## Hot reload and phone tools

Added after the changes below, on December 30, 2026. On the public site since the same day. Hot reload runs on your own computer only.

| Feature             | What it does                                                                                                                                                             | Guide                                              |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------- |
| Hot reload          | `npm run hot` shows a saved TCGer or PGMaps file on the phone in about a second or less and keeps the state. TCGer's Swift app is compiled again, which took 16 seconds. | [Hot reload](scripts/apps/HOT-RELOAD.md)           |
| Device panel        | Light and dark, twelve text sizes, orientation and Reduce Motion, kept in the link.                                                                                      | [Device](scripts/apps/TOOLS.md#device)             |
| Side by side        | One view in up to six phones with different settings. Taps repeat on all of them.                                                                                        | [Side by side](scripts/apps/TOOLS.md#side-by-side) |
| Record and replay   | Taps, scrolling and typing as a link, a Playwright test or a Maestro flow.                                                                                               | [Record](scripts/apps/TOOLS.md#record)             |
| Click to source     | The code behind a control, on GitHub or in your editor.                                                                                                                  | [Code](scripts/apps/TOOLS.md#code)                 |
| Network and offline | The requests an app makes, and a switch that cuts them off.                                                                                                              | [Network](scripts/apps/TOOLS.md#network)           |

Tested in desktop Chromium on Linux with `npm test`, `npm run test:hot` and `npm run test:tools`. An iPhone, Safari and the exported Maestro flow have not been tested. The guides list the limits of each tool.

## December 30, 2026

On the [public site](https://projects.ahmadjalil.com/apppath/) since the same day.

### What is new

| Feature                          | What it does                                                                                                                                                                                                                                                                                                                                                             | Guide                                                    |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------- |
| Page and Canvas modes            | A switch above the phone. Page uses HTML elements. Canvas draws the whole screen with Skia, over fully transparent elements that still take taps, typing and screen readers. If Skia cannot start, the phone returns to Page.                                                                                                                                            | [Canvas](scripts/apps/CANVAS.md)                         |
| Touches and haptics on the phone | A dot follows each touch, and arcs with a name show each haptic. The browser vibrates where it can. The touch button hides both.                                                                                                                                                                                                                                         | [Motion](scripts/apps/MOTION.md#motion)                  |
| TCGer's native effects           | The tab bar shrinks while scrolling down, content blurs behind the bars, and the Swift haptic calls work.                                                                                                                                                                                                                                                                | [Motion](scripts/apps/MOTION.md#motion)                  |
| Edge bounce                      | Lists stretch past their ends in desktop Chromium, including the Swift ones.                                                                                                                                                                                                                                                                                             | [Scrolling](scripts/apps/SCROLLING.md#what-apppath-does) |
| Spring feel                      | Sheets, the tab lens, switches, sliders and dismissed menus use springs written in Apple's three forms.                                                                                                                                                                                                                                                                  | [Motion](scripts/apps/MOTION.md#motion)                  |
| Playground                       | A React Native editor beside a running phone. State survives an edit. Page: `lab/playground/`.                                                                                                                                                                                                                                                                           | [Playground](scripts/apps/PLAYGROUND.md)                 |
| App map                          | The screens of TCGer, its instant preview, its web build, PGMaps and AppPath's own pages, found by a crawler that never presses dangerous controls. Each one opens live. It has the viewer's list, map and panel. **Crawler** shows where it went, and lets you follow or block a control or choose rows of a long list. `--watch` shows it at work. Page: `lab/atlas/`. | [App map](scripts/apps/ATLAS.md)                         |
| Renderer scores                  | Compares Page and Canvas pictures of a view, and either one with a picture from an iPhone.                                                                                                                                                                                                                                                                               | [Canvas](scripts/apps/CANVAS.md#compare-with-an-iphone)  |

### Runtime review

- **UIKitWeb** moved to `46bd8402` and stays the default. It passes 15 of 15 probes.
- **The TCGer release** passes 21 of 26 imports, up from 20. With stand-ins for the missing parts and edits to copies of two files, all 148 sources typecheck. The release has not been linked or run. See the [TCGer release build](RENDERERS.md#tcger-release-build).
- **OpenPeach** at `23f4952` passes 6 of 15 probes, as before. The lab still runs an older OpenPeach build, so the same interactions have not been compared.
- **Not started:** running compiled apps through the current Web Sim or WasmAny, and editing Swift in the browser.

### Limits

- Canvas mode is slower without a GPU. Scrolling TCGer reached 5 frames a second against 21 in Page mode with software rendering.
- These changes were tested in desktop Chromium on Linux. Safari, a real GPU and real phones have not been tested.
- Spring, bounce and size values come from Apple's documentation, [UiUi](https://github.com/ktiays/UiUi) or approximation. No iPhone was measured for them.
- `npm run test:material` failed before this work and still needs a fix.

### Check it

Build and serve the lab with the [Linux instructions](scripts/apps/README.md#rebuild-and-verify-on-linux). The Swift effects also need `npm run build:uikitweb`, because the pinned Pages tree holds the earlier modules. Then run:

```sh
export PAGES_URL=http://127.0.0.1:4677/
npm test
npm run test:effects
npm run test:playground
npm run test:atlas
npm run atlas -- --check
npm run compare:renderers -- uikit-home maps-filter
```
