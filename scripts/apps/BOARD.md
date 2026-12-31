# The board

**Map** in the [viewer](../../VIEWS.md) puts every view of the list on one sheet. The views are still pictures. The open one is live: the viewer's own phone stands in the details on the right, or in its place on the sheet when the details are closed. Taps, checks, recordings and the code panel all work on it.

The look follows [ScreenAtlas](https://github.com/rio-sanjuan/screen-atlas) by Ryan San Juan, and the lines began with its way of drawing them. It has a light and a dark side, which your system chooses. [The rules for it](DESIGN.md#rules-for-the-viewer) are in the design guide. Without a view in the address, the viewer opens on the app tree. `board=0` in the address opens the phone.

[Open the board of TCGer's instant screens](https://projects.ahmadjalil.com/apppath/AppPath-Views.html?board=1#instant-home). A link with `board=1` opens it.

## Move and play

| Do                                             | To                                        |
| ---------------------------------------------- | ----------------------------------------- |
| Click a picture                                | Open that screen                          |
| Click the empty board                          | Show every screen at full strength again  |
| Drag, or use the wheel                         | Move the board                            |
| Pinch, or hold Control or Command on the wheel | Zoom, also over the live app              |
| **Fit**, `F` or Escape                         | See the whole board                       |
| `J` and `K`, or the arrow keys                 | Open the next or the previous screen      |
| `+` and `-`                                    | Zoom                                      |
| Hold Shift and click                           | Choose several screens for one agent note |
| Search or choose a section                     | Show only those views                     |

The wheel over the live app scrolls the app. Far out, below 42%, a click on the live phone goes to it and presses nothing in it. A starting app shows its picture until it is ready. The board uses the flat phone, so choosing 3D closes it.

## Details

The panel on the right is about the open screen. The button at the end of the toolbar opens and closes it, as `I` does.

- **How to get here** has the shortest way from the start of the app, or from another screen that you choose. **Show me the way** goes there on the live phone and marks the way on the map.
- **Goes to** and **Comes from** name the screens after and before it, with the control to press.
- **Details** has its findings, components, links and source.

These are the **Screen** tab of [the panel](../../VIEWS.md#the-panel). The other tabs keep the phone above them, a little smaller. On a phone the panel takes the lower part of the page.

## Pictures

Each picture is about 20 kilobytes. The site has one of each view for a usual iPhone 17 Pro or Android phone, some of them also in dark. The browser keeps each one after the first time, under a code for what is in it, so only pictures that changed are read again. Far out the board uses small copies, made and kept in the browser.

For another phone, text size, language or appearance, the old picture is shown pale with **Take new pictures**. The browser then opens those views in hidden phones, two at a time and at most 60 for one press, and keeps the pictures for that setting. It keeps up to 500 of them, until the site has a new build of the apps.

A picture taken in the browser is a copy of the page drawn into an image ([capture.js](board/capture.js)). It matched a browser's own screenshot closely for the instant, compiled and Android TCGer screens and for PGMaps. A picture or map from a server that does not allow copying stays empty in it.

## Workflows

A workflow is a set of screens with an arrow for each step between them. Choose one in the section menu, such as **Workflow: Add a binder**, or in the **Record** tab.

- Press the name on a line, or the next screen. The live phone does that step without starting again.
- Press the control in the app itself, and the board goes along with it.
- Point at a screen to see the ways to and from it. The other screens fade.
- A state is a screen too, such as "No results". Lines can branch and come back.
- A step that no longer works says so in its frame.

### How the lines are drawn

- **In the gaps.** A line leaves beside its control and stays between the phones, with round corners. It never crosses another phone.
- **One head.** Every line ends in the same filled head. It keeps its size on the screen, and stops just before the phone. The last piece is straight and solid, so the head belongs to its line.
- **On and back.** A line on goes in at the top of a screen. A line back is dashed and goes in at the side.
- **Together.** Lines into one screen join before it and have one head. The name then says how many more there are, such as "Collections +2".
- **Names** stand above the head, clear of phones and titles. A long one is cut, and shows all of its words when you point at it. Its line gets thicker too.
- A blue line that crosses another one cuts it, so you can tell them apart. Very far out, the heads and names go away.

Your own links between screens that are not in a workflow run below the names, because those rows stand closer.

[Open "Find a card" on the board](https://projects.ahmadjalil.com/apppath/AppPath-Views.html?board=1#flow-tcger-find-a-card-home).

The site has three workflows that a coding agent recorded by using the apps. **App tree** shows every screen that the [crawler](ATLAS.md) reached. The instant preview of TCGer has one of its own. States, such as a search sheet pulled higher, are left out to keep the map readable. If a screen is only reached through one, its arrow has both taps. A large map always shows the shortest way to each screen, and the other arrows of the screen that is live.

### Get workflows from your agent

1. In the **Record** tab, open **Ask your agent for workflows**. Say what they should cover, or leave it empty.
2. Press **Copy the request** and give it to your agent.
3. Paste the answer and press **Show the workflows**.

The browser then goes through every step and takes the pictures. An agent that has only read the code can be wrong, and this shows where. An agent with the [agent server](AGENT.md) uses the app and calls `mark_screen` at each new screen. With [hot reload](HOT-RELOAD.md) running, the workflow comes on the board while it does that.

**Save as a workflow** in the same place makes one from your own recording. The last 20 workflows stay in your browser.

The answer has this form:

```
=== Flow: Find a card
=== Start: uikit-home
Home -> Search: tap "Search Cards"
Search -> Results: type "Search cards or binders" = "flame"
Search -> No results: type "Search cards or binders" = "zzz"
Search -> Home: tap "Cancel"
```

The steps are `tap "name"`, `hold "name"`, `type "field" = "text"`, `press Enter`, `press Escape`, `tap at 50% 40%`, `scroll down 400` and `see "text"`, which checks that the text is there. Join several with `, then `. Write `#2` after a name for the second control with that name. To put a workflow on the site, save it in the app's [workspace](../../workspaces/README.md) and run `npm run pictures -- --match '^flow-'`.

## App tree

**App tree** shows the screens of an app from the top down, each below the one that leads to it.

- **One line for many.** The ways on from a screen share a line that is thicker where it carries more, and gets thinner after each branch. Each large family of screens has a lane of its own at the edge.
- **Names on demand.** Rest on a branch to see what is pressed there, and press it to go there. Zoomed out, a screen says its name when you point at it.
- **Numbers.** Below the open screen is how many ways lead out and in. Press a number for the list. Pointing at a row draws that one line.
- The controls of the open screen are lit. A dashed line goes back, and a purple one is yours.
- For each line on its own, choose **Settings › General › Lines on the map › Each one**.

## Redline

**Redline**, in the strip beside the list, marks what the [design checks](TOOLS.md#checks) found: small touch targets, low contrast, cut-off text, overlaps, things almost in line and uneven spacing. The numbers on the phone are those of the list.

Below that are the findings of all measured screens, by kind. A finding that is on several screens is listed once with its screens. **Copy for your agent** takes them all as text. The measurements are hints: they are made on the usual phone, and text over a map or glass is not measured.

## Components

**Components** shows the parts that an app is built from, each cut out of a real screen. Choose one to see it large in the panel on the right, with its code, the parts it uses and every screen that has it. The arrow keys, or the arrows in the panel, go through them. On the phone it is marked wherever it is used.

Drag the edge of the list or of the panel to make it wider. The arrow keys work on the edge too, and a double click gives the usual width.

PGMaps names its components itself. TCGer's come from the [instant Swift preview](INSTANT.md), because the compiled app does not say which component drew what. That preview joins a button with what is in it, so a component that is only used inside buttons is missing. The Android app's come from [Compose itself](ANDROID.md#components).

## Your own links

**Links** adds a way between any two screens of an app.

- Drag from the + beside a screen to another one on the board. Or choose both in the list.
- Say what leads there: a control of the first screen, a text to type, or a note such as "After sign-in" if nothing is pressed.
- **Try** does it on the phone and compares the screen it ends on with the one you chose.

An added link is violet, with long dashes if it is a note. The live phone goes along it like any other arrow. Links stay in your browser. **All links as text** shows them in a form that you can edit, share and give to your agent:

```
=== Links
uikit-home -> uikit-settings: tap "Settings"
uikit-home -> uikit-search: tap "Collections", then tap "Search Cards"
explore -> saved: note "After a place is saved"
```

The steps are those of [workflows](#get-workflows-from-your-agent). With the [agent server](AGENT.md), your agent adds one with `add_link`, which only keeps steps that worked. Links in the [workspaces of this repository](../../workspaces/README.md) are on the site for everyone.

## Notes

To mark several places at once, [draw on the screen](TOOLS.md#draw-on-a-screen).

In the **Code** tab, pick something on the phone, write what should change and press **Keep as a note**. The note gets a numbered pin on the board and stays in this browser. **Copy all** gives your coding agent every note with its place in the code. The site has no AI key and sends nothing.

## Versions of a screen

Your own agent can write two or three versions of a TCGer screen, and the board shows them beside the code as it is now.

1. Open a view of the **Instant Swift preview**, then the **Code** tab.
2. Write the idea, choose two or three, and press **Copy the request**. It has the screen, its files and the form of the answer.
3. Give it to your agent, paste its answer and press **Show the versions**.

Each version is live when you play it. **Use them side by side** repeats your taps in all of them. The instant preview is an estimate, and the code is not compiled. A version whose lines do not fit the code says so in its frame. They stay in this browser, the last 12 of them, and change nothing in the repository.

PGMaps, the compiled TCGer app and Android need a build for each version, so they have no versions yet.

The answer has this form. Text around it does not matter.

```
=== Screen: instant-home
=== Version: Larger totals
--- File: mobile-apps/ios/TCGer/TCGer/Views/DashboardView.swift
<<<<<<< SEARCH
            VStack(spacing: 20) {
=======
            VStack(spacing: 32) {
>>>>>>> REPLACE
```

Without `SEARCH` blocks, the text after `--- File:` is the whole new file.

### Without pasting

With [hot reload](HOT-RELOAD.md) running, the copied request asks the agent to save its answer in the `.versions` folder instead, and the board opens by itself. An agent that uses the [agent server](AGENT.md) can call `show_versions`, which also gives it a picture of each version.

## History

**History**, in the strip beside the list, shows what each screen looked like in the versions of the site that are kept.

- The pictures at the top are of the open screen, each different one once, with the date and the commit of the app. Press one to lay it over the phone, and press it again to take it away.
- **Since** chooses the version to compare with. **Changed**, **New** and **Gone** list the screens, with what changed in words. On the map, the changed areas are marked and all other screens are faint.
- **Show the map as it was then** puts the older pictures on the map. They are only to look at: the phone stays the app of now.

A screen that had no picture then is not called new. The phone's own clock and battery do not count as a change. A map that loaded differently can.

A version is kept before each publication:

```sh
npm run history -- --pull              # start from the published versions
npm run pictures -- --match '^uikit-' --again   # the screens of an app that changed
npm run history -- --keep              # compare with the last version and keep this one
```

It keeps the last 12. A picture that looks the same is stored once. `taken.json`, beside the pictures, says which commit of the app each one shows, so a picture that was never taken again is not mistaken for a screen that did not change. [past.js](board/past.js) is the side of the list, [keep.js](history/keep.js) the command.

## Working on it

```sh
npm run pictures                       # take the pictures that are missing
npm run pictures -- --match '^uikit-'  # only these views
npm run pictures -- --again            # after an app changed
npm run pictures -- --pull             # copy the published ones
npm run pictures -- --look --again     # measure again without new pictures
npm run history -- --keep              # keep a version, see History
npm run build:components               # after the source of an app changed
npm run test:board
```

The pictures are in `.sources/pictures`, which is not in the source branch. The site build copies them. A screen of the App map that has none yet shows the smaller picture that the crawler took. The browser never takes pictures of the train ride, because it is a whole game.

| File                                                                                                                     | What it does                                  |
| ------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------- |
| [board.js](board/board.js), [layout.js](board/layout.js)                                                                 | The sheet, its camera and where screens lie   |
| [pictures.js](board/pictures.js)                                                                                         | The kept pictures                             |
| [camera.js](board/camera.js), [capture.js](board/capture.js)                                                             | Pictures taken in the browser                 |
| [versions.js](board/versions.js), [panel.js](board/panel.js)                                                             | An agent's versions and their panel           |
| [flows.js](board/flows.js), [arrows.js](board/arrows.js), [ways.js](board/ways.js), [flow-panel.js](board/flow-panel.js) | Workflows, their arrows and their panel       |
| [inspect.js](board/inspect.js), [measure.js](board/measure.js), [parts.js](views/parts.js)                               | Redline, components and links beside the list |
| [links.js](board/links.js)                                                                                               | Links as text                                 |
| [notes.js](board/notes.js)                                                                                               | Notes and pins                                |
| [shoot.js](board/shoot.js), [pack.js](board/pack.js)                                                                     | The site's own pictures                       |

The ideas come from the public pages of [Dessn](https://dessn.ai) and [PeachSim](https://peachsim.com/docs/peach/guides/canvas). The code is AppPath's own.
