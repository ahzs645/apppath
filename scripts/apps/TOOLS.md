# Phone tools

The **Tools** button above the phone in the [view browser](../../VIEWS.md) opens five panels. On a narrow screen the button is in the view list.

## Device

Change the iPhone, appearance, text size, orientation, language and Reduce Motion while the app runs. The choices go into the page's address, so a copied link opens the phone the same way:

`AppPath-Views.html?scheme=dark&text=AXL&motion=reduce&turn=landscape#maps`

- Text sizes are the twelve of iOS, from `XS` to `AXXXXL`. PGMaps scales its text by React Native's figure for each. TCGer's Swift code gets the size itself and chooses its own layout. Titles in navigation bars and tab bars keep their size, as on an iPhone.
- [settings.js](controls/settings.js) answers the app's media queries and rewrites the same conditions in its style sheets. The browser's own preference applies wherever the panel says Automatic.
- The phones are the iPhone SE, 16e, 17 Pro, Air and 17 Pro Max. Their [sizes, safe areas and corners](views/devices.js) are the ones that Apple's iOS 26 Simulator reports, as recorded by [SwiftPeek](https://github.com/Michalogene/swiftpeek/tree/b3a1a25cb3a85c612447811d5911afc0b3e45dc2/fixtures/conformance). TCGer's tab bar follows the same record.
- **Language and region** changes dates, numbers and, for Arabic and Hebrew, the direction of the layout. The apps are written in English, so their words stay. The last choice turns the layout around without another language. The app starts again, as on an iPhone. The compiled TCGer screens and PGMaps' tab bar keep their direction.
- **Fixed clock** starts each view at 9:41 on June 9, 2026 and runs on from there, so two pictures of one screen match.
- A phone opened on its own takes `ap-device`, `ap-scheme`, `ap-text`, `ap-motion`, `ap-locale`, `ap-clock` and `ap-offline`.

## Side by side

**Compare side by side** opens one view in up to six phones, each with one setting changed: `lab/variants/?view=maps&set=light,dark,XXXL`. What you tap, scroll or type on one phone is repeated on the others. Turn that off to use each alone.

## Checks

**Design** marks what Apple's design guide warns about, on the screen as it stands: touch targets under 44 points, low contrast, cut-off text, controls that overlap, and controls under the status bar, in the home bar or past the edge. It looks again when you scroll or tap.

- Contrast is measured only where the background is a plain colour. Text over a map, a picture or glass is counted and left out.
- The compiled TCGer screens are one picture, so their text cannot be measured. Open the same screen under [Instant Swift preview](INSTANT.md), which has these checks from SwiftPeek's engine.
- Some findings are Apple's own style. Grey section headings, for example, fall short of 4.5:1 on many iPhone screens.
- Maps and documents in frames of their own are not checked.

**VoiceOver** lists what a screen reader would say for each part, in the order of the app's elements, and marks controls without a usable name. It is read from the names and roles in the app. A real iPhone can group or order them another way, so finish on a device.

## Record

**Record** opens the view from its start and lists what you do. **Play** opens it again and does the same. A step waits for its control to appear and stops with a message if it does not.

- **Copy link** puts the steps after the `#` of the address, which browsers do not send to a server. Someone who opens the link sees the steps first. Nothing runs until they press Play.
- **Save Playwright test** writes a test for this site. Any number in a name matches any other, because counts and prices change.
- **Save Maestro flow** writes a flow for the iPhone app. It starts at the app's first screen, so add the steps that lead to the recorded view.
- Text that you type is part of the link and the tests. A password is never recorded.
- Taps inside a frame of its own, such as the campus floor map and the ski ride, are not recorded.

## Code

**Pick on the phone** shows the code behind what you click, with the elements around it, and links to the exact line on GitHub. While [hot reload](HOT-RELOAD.md) runs, the link opens your editor.

- PGMaps' elements carry the place they come from, added [when the app is built](source-lines.js).
- Swift keeps no such record. For TCGer the panel looks up the words of the control in [an index of the Swift sources](views/swift-index.js) and lists the best matches. Run `npm run build:swift-words` after changing the pinned app.
- The code is loaded from GitHub only when you open a result.

## Network

The list has every request the app makes to another server through `fetch`, `XMLHttpRequest`, images and its workers, with the status, time and size where the server gives one. It stays in the page and is not saved. **Offline** cuts those requests off and tells the app it has no connection. AppPath's own files keep working, as an installed app's would.

It does not cover frames from other sites, web sockets, video or images named in a style sheet. TCGer's sample asks for nothing.

```sh
export PAGES_URL=http://127.0.0.1:4677/
npm run test:tools
npm run test:devices
```

Set `PLAYWRIGHT_CLI` to the `cli.js` of an installed Playwright to run the exported test as well. The Maestro flow has not been run, because that needs the iPhone app and a Mac.
