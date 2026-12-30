# Phone tools

The **Tools** button above the phone in the [view browser](../../VIEWS.md) opens four panels. On a narrow screen the button is in the view list.

## Device

Change the appearance, text size, orientation and Reduce Motion while the app runs. The choices go into the page's address, so a copied link opens the phone the same way:

`AppPath-Views.html?scheme=dark&text=AXL&motion=reduce&turn=landscape#maps`

- Text sizes are the twelve of iOS, from `XS` to `AXXXXL`. PGMaps scales its text by React Native's figure for each. TCGer's Swift code gets the size itself and chooses its own layout. Titles in navigation bars and tab bars keep their size, as on an iPhone.
- [settings.js](controls/settings.js) answers the app's media queries and rewrites the same conditions in its style sheets. The browser's own preference applies wherever the panel says Automatic.
- A phone opened on its own takes `ap-scheme`, `ap-text`, `ap-motion` and `ap-offline`.

## Side by side

**Compare side by side** opens one view in up to six phones, each with one setting changed: `lab/variants/?view=maps&set=light,dark,XXXL`. What you tap, scroll or type on one phone is repeated on the others. Turn that off to use each alone.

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
```

Set `PLAYWRIGHT_CLI` to the `cli.js` of an installed Playwright to run the exported test as well. The Maestro flow has not been run, because that needs the iPhone app and a Mac.
