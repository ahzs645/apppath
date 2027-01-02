# Phone tools

The tabs at the right edge of the [view browser](../../VIEWS.md#the-panel) open these tools. On a narrow screen, open the panel first.

## Below the phone

The buttons under the phone are for what your hand would do. On the [map](BOARD.md) they are beside it, in the details.

| Buttons                     | On                | What they do                                                                            |
| --------------------------- | ----------------- | --------------------------------------------------------------------------------------- |
| Back                        | Android           | Presses the screen's back arrow or sends Escape to the app to close a dialog or go back |
| Home                        | All, wide screens | Opens the first view of the app                                                         |
| Take a picture              | All               | Shows the picture, to copy or download                                                  |
| Record                      | All               | Starts and stops a [recording](#record)                                                 |
| Turn the phone              | All               | Portrait or landscape                                                                   |
| Closed, Partly open, Open   | iPhone Duo        | Moves the [hinge](#iphone-duo)                                                          |
| Dark appearance, Show in 3D | All               | The same as in **Device**. 3D is on wide screens only                                   |
| Show a notification         | All               | Drops one over the screen. Write your own in [Send](#send)                              |

The picture is a PNG with three pixels to each point, named after the phone and the time. **Include Device Frame** draws the phone around it, bent if the Duo is partly open. The frame is [AppPath's own drawing](views/shot.js), always from the front.

On the iPhone Duo, **Folding** beside **Picture** plays the phone closing and opening with its blur, shade and waking screen, and downloads that as a video. The live phone goes to both screens for a moment to take their pictures. [fold-picture.js](views/fold-picture.js) draws it with the same figures as the [live phone](views/fold.js), so change the effect there. Safari before version 18 leaves out the blur. On a slow computer the video has fewer frames.

Maps are in the picture where you use a mouse. On a touch screen the map can be empty, because keeping it costs a phone memory.

[phone-bar.js](views/phone-bar.js) presses the control of **Device** or **Record** that does the same, so there is one place for each setting. A button that a phone cannot use isn't shown.

## Device

Change the iPhone and its settings while the app runs. The choices go into the page's address, so a copied link opens the phone the same way:

`AppPath-Views.html?scheme=dark&text=AXL&motion=reduce&turn=landscape#maps`

- Text sizes are the twelve of iOS, from `XS` to `AXXXXL`. PGMaps scales its text by React Native's figure for each. Its lists, map buttons and legend are drawn as iOS draws them at `L`. TCGer's Swift code gets the size itself and chooses its own layout. Titles in navigation bars and tab bars keep their size, as on an iPhone.
- [settings.js](controls/settings.js) answers the app's media queries and rewrites the same conditions in its style sheets. The browser's own preference applies wherever the panel says Automatic.
- The phones run from the iPhone 14 to the 18 Pro Max, with the Air, the SE and the [iPhone Duo](#iphone-duo). Their [sizes, safe areas and corners](views/devices.js) come from Apple's iOS 26 Simulator, as recorded by [SwiftPeek](https://github.com/Michalogene/swiftpeek/tree/b3a1a25cb3a85c612447811d5911afc0b3e45dc2/fixtures/conformance), where it has them. The rest are Apple's published sizes. The 18 Pro and 18 Pro Max use the safe areas of the 17 Pro and 17 Pro Max. TCGer's tab bar follows the same record.
- **Language and region** changes dates, numbers and, for Arabic and Hebrew, the direction of the layout. The apps are written in English, so their words stay. The last choice turns the layout around without another language. The app starts again, as on an iPhone. The compiled TCGer screens and PGMaps' tab bar keep their direction.
- **Time zone** changes what `Date` and `Intl` tell the app, and starts it again. The compiled TCGer screens use sample dates and don't react.
- **Clean status bar** starts each view at 9:41 on June 9, 2026 and runs on from there, so two pictures of one screen match.
- **Show borders** outlines every element, and in TCGer every control.
- The Android app has [its own list](ANDROID.md#settings) of settings.
- A setting that the app on the phone does not use is grey, with the reason. The [instant preview](INSTANT.md#the-settings-of-the-phone) has no camera, Face ID or notifications, so their settings are not in its list. `ignoredBy` in [settings.js](views/settings.js) has the reasons, and `set_phone` tells them to an agent.

These show what the setting is for, but are estimates:

- **Liquid Glass, Tinted** and its opacity. Apple doesn't publish the strength of its tint.
- **Increase Contrast** and **Reduce Transparency** answer the app's media queries and change AppPath's own bars and glass. An iPhone also changes the system colours that TCGer uses. The compiled screens don't.
- **Colour filters** use the published figures of [Machado, Oliveira and Fernandes](https://www.inf.ufrgs.br/~oliveira/pubs_files/CVD_Simulation/CVD_Simulation.html) to show what a person with that colour vision sees. The filters of iOS do the reverse: they shift colours to help that person.

### In an address

These names work in the address of the viewer. A phone opened on its own takes them with `ap-` in front, except the three about how you hold it: `turn`, `hinge` and `look`. An agent sets them with [`set_phone`](AGENT.md), except `look`.

| In the address | What it is                                                                                                                                        | Usual      | It can be                                                                                                                                                                                                                                                                                                                               |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| In the address | What it is                                                                                                                                        | Usual      | It can be                                                                                                                                                                                                                                                                                                                               |
| `scheme`       | Appearance                                                                                                                                        | `auto`     | `light`, `dark`                                                                                                                                                                                                                                                                                                                         |
| `text`         | Text size. L is the usual one                                                                                                                     | `L`        | `XS`, `S`, `M`, `XL`, `XXL`, `XXXL`, `AXM`, `AXL`, `AXXL`, `AXXXL`, `AXXXXL`                                                                                                                                                                                                                                                            |
| `motion`       | Reduce Motion                                                                                                                                     | `auto`     | `reduce`                                                                                                                                                                                                                                                                                                                                |
| `turn`         | How the phone is held                                                                                                                             | `portrait` | `landscape`                                                                                                                                                                                                                                                                                                                             |
| `offline`      | No connection                                                                                                                                     | `0`        | `1`                                                                                                                                                                                                                                                                                                                                     |
| `device`       | Which phone. The Android ones are only for the Android app, and the iPhones for the rest                                                          | `17-pro`   | `14`, `15`, `16`, `17`, `duo`, `18-pro`, `18-pro-max`, `17e`, `17-pro-max`, `air`, `16e`, `16-plus`, `16-pro`, `16-pro-max`, `15-plus`, `15-pro`, `15-pro-max`, `14-pro`, `se`, `android`, `android-small`, `android-tall`, `android-short`, `android-large`, `android-cover`, `android-inner`, `android-tablet`                        |
| `locale`       | Language and region. rtl turns the layout around in English                                                                                       | `auto`     | `en-US`, `en-GB`, `en-CA`, `en-AU`, `ar`, `zh-Hans-CN`, `zh-Hant-TW`, `cs-CZ`, `da-DK`, `nl-NL`, `fi-FI`, `fr-FR`, `fr-CA`, `de-DE`, `el-GR`, `he-IL`, `hi-IN`, `hu-HU`, `id-ID`, `it-IT`, `ja-JP`, `ko-KR`, `nb-NO`, `pl-PL`, `pt-BR`, `pt-PT`, `ro-RO`, `ru-RU`, `es-ES`, `es-MX`, `sv-SE`, `th-TH`, `tr-TR`, `uk-UA`, `vi-VN`, `rtl` |
| `clock`        | test starts at 9:41 each time                                                                                                                     | `real`     | `test`                                                                                                                                                                                                                                                                                                                                  |
| `zone`         | Time zone                                                                                                                                         | `auto`     | `America/Vancouver`, `America/Edmonton`, `America/Toronto`, `America/St_Johns`, `America/New_York`, `America/Sao_Paulo`, `UTC`, `Europe/London`, `Europe/Paris`, `Asia/Dubai`, `Asia/Kolkata`, `Asia/Kathmandu`, `Asia/Tokyo`, `Australia/Sydney`, `Pacific/Auckland`                                                                   |
| `hinge`        | iPhone Duo only. Its angle: 0 is closed, 120 partly open, 180 open                                                                                | `180`      | 0 to 180                                                                                                                                                                                                                                                                                                                                |
| `look`         | How the phone is drawn                                                                                                                            | `flat`     | `3d`                                                                                                                                                                                                                                                                                                                                    |
| `contrast`     | Increase Contrast                                                                                                                                 | `auto`     | `more`                                                                                                                                                                                                                                                                                                                                  |
| `transparency` | Reduce Transparency                                                                                                                               | `auto`     | `reduce`                                                                                                                                                                                                                                                                                                                                |
| `glass`        | The look of Liquid Glass                                                                                                                          | `clear`    | `tinted`                                                                                                                                                                                                                                                                                                                                |
| `tint`         | How much tinted glass covers, in percent                                                                                                          | `92`       | 0 to 100                                                                                                                                                                                                                                                                                                                                |
| `filter`       | Greys, or colours as people with a kind of colour blindness see them                                                                              | `none`     | `grey`, `protan`, `deutan`, `tritan`                                                                                                                                                                                                                                                                                                    |
| `borders`      | Outline each part of the screen                                                                                                                   | `0`        | `1`                                                                                                                                                                                                                                                                                                                                     |
| `slow`         | A slow connection: each request waits 1.5 seconds more                                                                                            | `0`        | `1`                                                                                                                                                                                                                                                                                                                                     |
| `slowmo`       | Slow Animations: the app moves at a tenth of its speed, from the first touch on                                                                   | `0`        | `1`                                                                                                                                                                                                                                                                                                                                     |
| `location`     | Where the phone says it is, by name or as latitude,longitude. off refuses the app, browser leaves it to the browser. walk and drive move          | `browser`  | `off`, `unbc`, `downtown`, `forests`, `vancouver`, `london`, `walk`, `drive`, or a place such as `53.9169,-122.7494`                                                                                                                                                                                                                    |
| `ios`          | The iOS that the instant Swift preview draws and that `#available` is true for. 26 differs from 27 in a few measures. Other apps stay as they are | `27`       | `26`, `18`                                                                                                                                                                                                                                                                                                                              |
| `symbols`      | The pack that SF Symbols are drawn with. apple is there after npm run packs -- apple on a Mac, own is a file that was added in this browser       | `usual`    | `material`, `lucide`, `apple`, `own`                                                                                                                                                                                                                                                                                                    |
| `fonts`        | The pack that text is written with                                                                                                                | `usual`    | `material`, `apple`, `own`                                                                                                                                                                                                                                                                                                              |
| `camera`       | What the camera sees: a drawn scene, the newest photo of the phone, or this computer’s own camera. off refuses the app                            | `sample`   | `photo`, `browser`, `off`                                                                                                                                                                                                                                                                                                               |
| `scene`        | What the drawn scene of the camera shows                                                                                                          | `hills`    | `dusk`, `night`, `lake`, `snow`, `desert`, `autumn`, `coast`                                                                                                                                                                                                                                                                            |
| `face`         | Whether Face ID knows you. off is a phone without Face ID set up                                                                                  | `yes`      | `no`, `off`                                                                                                                                                                                                                                                                                                                             |
| `pick`         | Where the photo picker of an Expo app looks: the photos of the phone, or the files of this computer                                               | `phone`    | `browser`                                                                                                                                                                                                                                                                                                                               |
| `ask`          | What happens when an app asks for the camera, photos, notifications or Face ID                                                                    | `ask`      | `allow`, `refuse`                                                                                                                                                                                                                                                                                                                       |
| `accuracy`     | How exact the chosen place is said to be, in metres                                                                                               | `8`        | 1 to 500                                                                                                                                                                                                                                                                                                                                |
| `pace`         | How fast walk and drive go, in percent of their usual speed                                                                                       | `100`      | 10 to 400                                                                                                                                                                                                                                                                                                                               |
| `island`       | The Dynamic Island and the home bar. auto leaves them out of PGMaps, as in its screenshots                                                        | `auto`     | `show`, `hide`                                                                                                                                                                                                                                                                                                                          |
| `keys`         | Height of the keyboard. auto is taller on wide iPhones                                                                                            | `auto`     | `short`, `tall`                                                                                                                                                                                                                                                                                                                         |
| `swell`        | Whether the tab bar and its icon grow while you slide along it                                                                                    | `on`       | `off`                                                                                                                                                                                                                                                                                                                                   |
| `tabs`         | The selected tab in dark mode, against its bar                                                                                                    | `dark`     | `light`                                                                                                                                                                                                                                                                                                                                 |
| `rim`          | The line round the tab bar in dark mode                                                                                                           | `faint`    | `bright`, `none`                                                                                                                                                                                                                                                                                                                        |
| `back`         | The Back button while you swipe back                                                                                                              | `stay`     | `move`                                                                                                                                                                                                                                                                                                                                  |
| `banner`       | How long a notification stays on the screen, in seconds                                                                                           | `6`        | 2 to 30                                                                                                                                                                                                                                                                                                                                 |

[settings.js](views/settings.js) has the one list that the viewer, the addresses, the agent's tools and this table follow. A test compares the table with it.

### In 3D

**3D** shows any of the phones as a solid. Drag beside it to turn it, or press **Front**, **Angle**, **Side** or **Back**. The Duo folds with the same buttons as in the flat view. The app on it is the live one, so you can tap, scroll and type at any angle.

- Each iPhone has its own model, with its cameras and buttons where they are on the real one. The models come from [Devicer](https://github.com/ahzs645/Devicer) and are measured on Apple's drawings. No 3D model or picture of Apple's is used. Colours and lenses are matched by eye.
- An Android phone has a plain body, because its sizes here are not those of a particular phone.
- [solid.js](views/solid.js) draws the body with [three.js](https://threejs.org) (MIT). The app lies behind an opening in that drawing, on the same plane. The app draws the island or the notch, so **Island and home bar** still hides it.
- The drawing code is a file of 0.7 MB and a model is 0.3 to 0.5 MB. They load when you first choose 3D, and for each other phone when you choose it.

### iPhone Duo

**Hinge** opens and closes the phone. The app keeps running and moves between the cover screen, 466 × 678 points, and the inside screen, 951 × 669. **Play folding** repeats the movement. **Lay it flat** shows a partly open phone from straight ahead with the area of the fold marked.

- The sizes, the camera, the status area and the tab bar at the side are measured from a recording of iOS 27.1 and from [Apple's design guidelines](https://developer.apple.com/design/human-interface-guidelines/). The area kept clear at the top of the inside screen when it is held upright is assumed. The screens change over at 90°. In the recording the inside screen lit up at about 97°.
- TCGer's tab bar is the system's, so it stands at the side. PGMaps builds its own, which stays at the bottom, as Apple describes for custom bars.
- On a real Duo, toolbar buttons move to the side too. Here they stay on top.
- The movement follows a recording of iOS 27.1. The screen in use goes black, and the other wakes dim. The half that moves is out of focus and dark towards its outer edge, while the picture stays flat like a view through a window. At rest it clears from the hinge outward and [lies on the tilted panel](views/bend.js). Touches on that half reach what you see there. Reduce Motion shows only the end of the movement.
- On [the whole phone](PHONE.md#two-apps-side-by-side) two apps can share the inside screen.
- The bent picture needs a browser built on Chromium. Safari and Firefox keep it flat.
- [fold.js](views/fold.js) draws the flat view. The idea of blurring and shading the half that moves is from [iphone-duo](https://github.com/chuspeeism/iphone-duo) (MIT). None of its code is used. It has no phone model of its own: it downloads Apple's.

## Side by side

**Compare side by side** opens one view in up to six phones, each with one setting changed: `lab/variants/?view=maps&set=light,dark,XXXL`. What you tap, scroll or type on one phone is repeated on the others. Turn that off to use each alone. The iPhone Duo is there closed, partly open and open. A screen of the Android app has Android's phones and settings.

## Checks

**Design** marks what Apple's design guide warns about, on the screen as it stands: touch targets under 44 points, low contrast, cut-off text, controls that overlap, and controls under the status bar, in the home bar or past the edge. It looks again when you scroll or tap.

- Contrast is measured only where the background is a plain colour. Text over a map, a picture or glass is counted and left out.
- The compiled TCGer screens are one picture, so their text cannot be measured. Open the same screen under [Instant Swift preview](INSTANT.md), which has these checks from SwiftPeek's engine.
- Some findings are Apple's own style. Grey section headings, for example, fall short of 4.5:1 on many iPhone screens.
- Maps and documents in frames of their own are not checked.
- The Android app is measured against [Google's guide](ANDROID.md#design-checks).

**VoiceOver**, or **TalkBack** for the Android app, lists what a screen reader would say for each part, in the order of the app's elements, and marks controls without a usable name. It is read from the names and roles in the app. A real iPhone can group or order them another way, so finish on a device.

## Record

**Record** opens the view from its start and lists what you do. **Play** opens it again and does the same. A step waits for its control to appear and stops with a message if it does not.

- **See what happened** opens the [run](RUNS.md) of the last Play: each step with the screen before and after it, its requests, console and stored data.
- **Copy link** puts the steps after the `#` of the address, which browsers do not send to a server. Someone who opens the link sees the steps first. Nothing runs until they press Play.
- **Save Playwright test** writes a test for this site. Any number in a name matches any other, because counts and prices change.
- A red bar on the stage shows the time and the number of steps, with **Stop**.
- **Add a check** and then a click on a text of the phone checks for that text at this point. It is a step like the others: a replay stops if the text is missing, and the saved tests look for it.
- ▸ beside a step does only that step, and × removes it.
- **Save a video** plays the steps and records only the phone, with its touches. The browser asks for permission first. It works in Chrome and Edge on a computer.
- **Let your agent name it** copies the steps with a request for a workflow with clear names and checks.
- **Save Maestro flow** writes a flow for the iPhone app. It starts at the app's first screen, so add the steps that lead to the recorded view.
- Text that you type is part of the link and the tests. A password is never recorded.
- With [hot reload](HOT-RELOAD.md) running, you can [watch your agent](AGENT.md#watch-it) use the app here.
- Taps inside a frame of its own, such as the campus floor map and the ski ride, are not recorded.

## Code

**Pick on the phone** shows the code behind what you click, with the elements around it, and links to the exact line on GitHub. While [hot reload](HOT-RELOAD.md) runs, the link opens your editor.

Then write what should change and press **Copy for your agent**. The text holds your note, the thing you picked with its size and place, the lines of code, the phone's settings and a link to the view. Paste it into Claude Code or another coding agent. Nothing is sent from the page. For the compiled TCGer screens the lines are guesses from the words on the screen, and the text says so.

- PGMaps' elements carry the place they come from, added [when the app is built](source-lines.js).
- Swift keeps no such record. For TCGer the panel looks up the words of the control in [an index of the Swift sources](views/swift-index.js) and lists the best matches. Run `npm run build:swift-words` after changing the pinned app.
- The code is loaded from GitHub only when you open a result.

**Keep as a note** saves it in this browser with a pin on the [board](BOARD.md#notes), and **Copy all** gives an agent every note at once. For TCGer's instant screens you can also ask your agent for [two or three versions](BOARD.md#versions-of-a-screen) and see them side by side.

## Send

- **Location** tells the app it is at UNBC, at one of the other places or at a point you choose, or that it may not know. Tap the map or drag the pin, and the running app hears of the new place at once. You can also type the numbers. The map is from [OpenFreeMap](https://openfreemap.org/) with OpenStreetMap data. PGMaps asks for it. TCGer doesn't.
- **Open link** hands the app a link as iOS does. PGMaps opens `pgmaps-field://map/transit` and its other maps. TCGer for iPhone has no code that opens links. TCGer for Android opens its own, such as `tcger://search?q=charizard`.
- **Push notification** draws a banner as iOS or Android would. Tap it to open its link.

## Draw on a screen

The pencil below the phone, or `N`, makes a picture of the screen to draw on. Use **Box**, **Arrow** or **Line**, or press once for a point. Each mark has a number and a note, and AppPath looks up the code behind its place, as **Code** does.

- **Copy for your agent** has the notes, where each mark is, its code and a link to the screen. **Copy picture** has the picture with the marks.
- **Keep as notes** puts each mark as a note with a pin on [the map](BOARD.md#notes).
- **Send to your agent** is there while AppPath runs on your own computer. Your agent hears of it with its next step and reads it with `read_review`.

The picture is made in your browser and goes nowhere unless you send it. [draw.js](views/draw.js) has all of it.

## Slow Animations

The switch is in **Device**, and `slowmo=1` in the address. The app then moves at a tenth of its speed, as in the iOS Simulator. It opens at its usual speed and slows down from your first touch. [slow-motion.js](views/slow-motion.js) slows CSS and Web Animations, the times and frames that scripts get, and waits of up to a second. Times on the screen stay right, and so do requests. The hinge of the iPhone Duo slows down too. An effect that the browser itself runs, such as scrolling, keeps its speed.

An agent can turn it on with `set_phone` to photograph a movement on its way. `npm run frames` is better for exact steps.

## Network

The list has every request the app makes to another server through `fetch`, `XMLHttpRequest`, images and its workers, with the status, time and size where the server gives one. It stays in the page and is not saved. **Offline** cuts those requests off and tells the app it has no connection. AppPath's own files keep working, as an installed app's would. **Slow connection** makes each of them wait 1.5 seconds more.

Type words to filter by address, status or method. A minus leaves a word out, as in `tiles -fonts`. **Errors only** hides the rest. Open a request for its times, its headers and the first 20,000 characters of a text that was sent or answered. **Copy as cURL** gives the same request for a terminal. Values of headers, addresses and texts that look like a password or a key are replaced by `[hidden]` in the phone already, so you have to fill those in. The browser shows only the response headers that the other server allows, and adds a few request headers of its own that are not in the list.

It does not cover frames from other sites, web sockets, video or images named in a style sheet. TCGer's sample asks for nothing.

```sh
export PAGES_URL=http://127.0.0.1:4677/
npm run test:tools
npm run test:devices
npm run test:phone-bar
npm run test:panel
npm run test:agent-tab
```

Set `PLAYWRIGHT_CLI` to the `cli.js` of an installed Playwright to run the exported test as well. The Maestro flow has not been run, because that needs the iPhone app and a Mac.
