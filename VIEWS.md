# AppPath view browser

[Browse both apps](https://projects.ahmadjalil.com/apppath/AppPath-Views.html) · [TCGer dashboard](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#uikit-home) · [Card search](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#uikit-search-card) · [PGMaps Explore](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#explore) · [Story chapter](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#project-example-sidecar-slideshow--chapter-1)

Choose **Browse views** on the [homepage](https://projects.ahmadjalil.com/apppath/). Select an app, narrow the section or type part of a title. Select a result to start a fresh interactive session. On a phone, use the list button at the top left.

- Use **Play** to step through the filtered list. It waits for the current screen to open. A tap, keypress or scroll in the phone pauses playback. **Check view** means the viewer could not confirm readiness. Inspect the phone and use Reload to retry.
- Use the arrows to step manually. Outside the embedded app, `/` focuses search, Enter opens the first result, and Escape closes the mobile list. There are [more keys](#settings-and-keys).
- **Copy link** shares the starting destination. **Open app** opens that route directly. Both start new sessions. Edits and map movements stay in the current session.
- The strip at the left edge changes what the list shows: the **Screens**, what the design checks found ([Redline](scripts/apps/BOARD.md#redline)), the [components](scripts/apps/BOARD.md#components), your own [links](scripts/apps/BOARD.md#your-own-links), or the [history](scripts/apps/BOARD.md#history) of each screen.
- **Map** shows [all views of the list on one sheet](scripts/apps/BOARD.md), with the live phone and the details of its screen beside it. **Phone** shows only the phone. Without a view in the address, the map comes first.
- **Android** opens TCGer's compiled Compose preview. Choose **Source** to [try Kotlin edits without a build](scripts/apps/ANDROID.md#try-kotlin-without-a-build) or **Full APK** to [run a signed app in WasmDroid](scripts/apps/ANDROID.md#run-a-full-apk). **Show APK** returns to the running phone from any preview.
- On your own computer, [`apppath open`](scripts/apps/LOCAL.md) shows the app of your checkout here.
- The strip at the right edge has the tabs of [the panel](#the-panel).
- **Settings**, at the bottom left, has [what belongs to AppPath itself](#settings-and-keys).
- **Runs** keep each replay and everything that your agent does. [See below](#runs).
- To compare renderers side by side, use the [renderer lab](https://projects.ahmadjalil.com/apppath/lab/). The [PGMaps guide](https://projects.ahmadjalil.com/apppath/lab/pgmaps-pages/) also includes captured starting screens.

## The panel

One panel stands on the right. The strip at the edge chooses what it shows, and a second press on the open tab closes it. On a phone the strip is a row below the panel.

| Tab                                      | What it has                                                               |
| ---------------------------------------- | ------------------------------------------------------------------------- |
| [Screen](scripts/apps/BOARD.md#details)  | The open screen: how to get there, where it leads, its findings and code  |
| [Device](scripts/apps/TOOLS.md#device)   | The phone and its settings. They stay in the address and in a copied link |
| [Checks](scripts/apps/TOOLS.md#checks)   | Design and VoiceOver                                                      |
| [Record](scripts/apps/TOOLS.md#record)   | Record and play what you do, and the workflows                            |
| [Send](scripts/apps/TOOLS.md#send)       | Location, links and notifications. iPhone only                            |
| [Code](scripts/apps/TOOLS.md#code)       | Pick something to see its code, notes, and versions of a screen           |
| [Network](scripts/apps/TOOLS.md#network) | What the app asks other servers for. iPhone only                          |
| [Agent](scripts/apps/AGENT.md#watch-it)  | What your coding agent does, and what it asks you                         |

## Settings and keys

**Settings** has what belongs to AppPath and not to one phone: light or dark, what comes first, taps and haptics, the notes and other things that are kept in this browser, and your agent. They stay in this browser.

| Key       | What it does                                       |
| --------- | -------------------------------------------------- |
| `J` `→`   | Next view                                          |
| `K` `←`   | Previous view                                      |
| `/`       | Search                                             |
| `L`       | Reload the view                                    |
| `M`       | Map or phone                                       |
| `F` `Esc` | Show the whole map                                 |
| `+` `=`   | Zoom in                                            |
| `-`       | Zoom out                                           |
| `P`       | Take a picture                                     |
| `N`       | Draw on the screen                                 |
| `R`       | Record, or stop                                    |
| `T`       | Turn the phone                                     |
| `C`       | Your files or the last commit, with `apppath open` |
| `D`       | Dark appearance                                    |
| `H`       | First screen of the app                            |
| `I`       | Show or hide the panel                             |
| `1–8`     | A tab of the panel                                 |
| `,`       | Settings                                           |
| `?`       | These keys                                         |

[keys.js](scripts/apps/views/keys.js) has the one list that the page, the buttons' names, Settings and this table follow. The keys rest while you type or have a window open.

### Export and import

**Settings › Kept here** puts what you made for TCGer or PGMaps in one file: notes, links, workflows and versions of screens. **Export** saves it, and **Import…** reads one from another browser, computer or person.

- You see what a file adds before you press **Add**.
- It only adds. What is the same is left out, and a workflow whose name is taken gets a number.
- Nothing is sent. A note can quote what was on the screen, so read yours before you share the file.
- On a computer, `apppath import` makes [a workspace](scripts/apps/LOCAL.md#the-workspace) of the same file.
- TCGer and PGMaps have [workspaces in this repository](workspaces/README.md). Their workflows and links are on the site.

## What the catalogue counts

| Public target            | Destinations | How they are reached                                                             |
| ------------------------ | -----------: | -------------------------------------------------------------------------------- |
| PGMaps app and catalogue |          105 | 75 app destinations including 44 views opened from a parent, plus 30 map choices |
| PGMaps projects          |          161 | 63 stories, 10 research packs, 1 climate map and 87 Index Lab presets            |
| PGMaps story modes       |           63 | 62 full maps and one flat flight map                                             |
| PGMaps chapters          |          329 | Numbered destinations across the 62 chapter readers                              |
| TCGer iOS preview        |           80 | 36 sample screens, 15 navigation paths and 29 additional search cases            |
| TCGer card picker        |           72 | 8 first choices and 64 ordered pairs, including 8 repeated choices               |
| TCGer instant preview    |           27 | [Sample screens](scripts/apps/INSTANT.md) drawn from the Swift source            |
| TCGer for Android        |           14 | [Its own Compose screens](scripts/apps/ANDROID.md) with sample cards             |
| Whole iPhone             |           36 | [Its home screen, widgets, apps and Settings](scripts/apps/PHONE.md)             |
| **Total**                |      **887** | **658 PGMaps, 179 TCGer, 14 TCGer for Android and 36 of the phone**              |

The viewer shows a higher number, because it also lists each step of the [workflows](scripts/apps/BOARD.md#workflows). A destination is an addressable starting state. Two paths can have the same pixels, and changing a query, the dataset or a map viewport can yield many more states. These counts describe the checked-in catalogue. They do not establish exhaustive coverage of either native app. A passing build checks the catalogue structure. The browser checks below exercise specific views and interactions.

### Explore the UNBC campus

The [Library Services Desk](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#unbc-library-desk) opens on **Floor 1** with **05-136** selected. Choose **Start here** to use the desk as your departure point. To repeat the lookup, tap **Clear place**, choose **Find a place** and enter `05-136` with the hyphen.

The [open floor menu](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#unbc-floor-picker) starts with **Campus outdoors** checked. Pick **Floor 2**, then switch between the floor plan and 3D. Select the floor again to return outdoors. Tap a building name or number to go inside.

The [campus information panel](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#unbc-info) controls outdoor paths and slopes. Scroll down for campus data providers or open [the basemap credits](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#unbc-credits). The [MapLibre guide](scripts/apps/MAPLIBRE.md) covers all map shortcuts, source revisions, location privacy and browser checks.

Follow the [outdoor paths](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#unbc-paths) or enter [Northern Sport Centre](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#unbc-sport-centre) directly. The centre opens on **Main** with the building’s access notice. Return to **Campus outdoors** with the floor picker.

### Try the Revelstoke ride

[The Last Spike](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#ski-last-spike) opens the upper start. Use [Pause](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#ski-last-spike-paused) to see run information, or compare [Ride options](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#ski-last-spike-options) with the [expanded panel](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#ski-last-spike-expanded). Each link starts a new session. A saved equipment preference takes priority over the initial choice of skis. The scene uses the simulator’s actual terrain, clock and weather. Computers without GPU acceleration can take longer to draw the first frame. [Ride details and checks](scripts/apps/pgmaps/RIDE.md).

On supported browsers, **Prefer SmartImposter** appears above The Last Spike. On a narrow screen the button reads **GPU**. Confirm **Restart ride** to try WebGPU for this run. This resets the ride and may download up to 34 MB of graphics files from PGMaps. Open **Ride options** and scroll to **Renderer** to check which engine is drawing the hill. Reloading or sharing the link starts the default Three.js ride again.

### Try a card combination

Select **TCGer** and **Card picker**, or open [Twilight then Flame](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#uikit-pick-1-8). The app creates a temporary **Weekend trades** binder. Compare it with [Flame then Twilight](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#uikit-pick-8-1). Both show the same two cards in the order you chose. [Two copies of Twilight](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#uikit-pick-1-1) shows one row with quantity 2. Try the plus or minus buttons, then open Home to see the totals change. [How the picker is tested](scripts/apps/research/walk/uikit-search.md#card-picker).

### Check a project before playback advances

Open [Deprived and far from jobs](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#project-score-preset-deprived-far-from-jobs) to try an Index Lab preset. PGMaps presents its project sheet outside the main map element. The viewer checks the phone document for the selected title and reader controls. It waits for the guide and map to load, including when the sheet says **Still loading…**. A failed source pauses playback at **Check view** so you can retry in the app or reload the destination.

### Open the IEA dataset

The [IEA Data Centre Map](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#project-iea-data-centres) needs a local PGMaps hub snapshot for its pins. Use **Choose snapshot** with a matching `hubs.json` or `hubs.json.gz`. The reader validates up to 10,000 records and 2 MiB of expanded JSON. It keeps the file in the current reader's memory. The guide image shows the starting prompt. The underlying basemap still uses public map services.

### Iterate programmatically

When you switch views, the gallery starts a fresh Swift instance. Browsers that can clone WebAssembly modules reuse the compiled program for each app while this tab stays open. That saves a download and compilation on subsequent visits. Each instance gets its own memory, navigation and sample edits. Site preferences such as equipment can persist across rides. A direct app link can start without the gallery.

### Views that are ready before you ask

Starting an app takes from half a second to several seconds, so the gallery keeps a few phones ready out of sight. The [shelf](scripts/apps/views/shelf.js) holds two kinds:

- **Phones that you looked at and did not touch.** Going back to one is instant. A phone that got a press, a key, a scroll or a step of a recording is thrown away, and the view starts again.
- **The view that probably comes next.** It starts when the pointer rests on it in the list, and for TCGer also the next one in the list. PGMaps takes more time and memory, so its next view only starts while you go through the list or play it. The steps of a workflow screen are done in advance too.

New settings, **Reload** and new code empty the shelf or start the view again. All waiting phones together take at most 500 MB on a computer that reports 8 GB of memory or more, half of that with 4 GB, and 80 MB on a phone with 8 GB. Other phones and Safari, which cannot move a running page yet, start each view when you open it. After a minute in the background the shelf is emptied.

The gallery does not wait a fixed time either. It asks [whether the screen is at rest](scripts/apps/views/still.js): no change to the page, no new picture, no animation and no open request.

An app's own state is not written to disk. Its memory refers to page elements, functions and timers that a browser cannot store, and Compose keeps its objects where no script can read them.

[Download the public JSON](https://projects.ahmadjalil.com/apppath/lab/views/catalogue.json). Each entry has an `id`, `app`, `group`, `title` and a `url` relative to the **site root**. Chapter numbers start at 1. Use `parent` to group the chapter and map entries for one story.

```sh
node --input-type=module <<'JS'
const base = new URL('https://projects.ahmadjalil.com/apppath/');
const response = await fetch(new URL('lab/views/catalogue.json', base));
if (!response.ok) throw Error(response.statusText);
const rows = await response.json();
for (const { id, title, url } of rows) {
  console.log(title, new URL('AppPath-Views.html#' + id, base).href, new URL(url, base).href);
}
JS
```

For a local checkout use `catalogue()` from [build.js](scripts/apps/views/build.js). The generator combines the [PGMaps inventory](scripts/apps/pgmaps/inventory.cjs), [chapter titles](scripts/apps/views/story-titles.json) and [TCGer samples](scripts/apps/views/library.json). The app accepts fixed starter actions for known IDs. The address cannot supply arbitrary JavaScript or an external frame URL. A [recording link](scripts/apps/TOOLS.md#record) can hold taps and text, which run only after the person presses Play.

### Check a section in batches

The [browser test](scripts/apps/test-views.js) can run an exact section, one app, individual IDs or `--all`. With `--list` it prints one JSON object per view without launching a browser. The `view` link opens the catalogue and the `direct` link opens the app. From a checkout with the dependencies installed, try

```sh
export PAGES_URL=https://projects.ahmadjalil.com/apppath/
npm run --silent test:views -- --list --all > views.jsonl
npm run --silent test:views -- --list --app PGMaps --section "Map stories"
export VIEW_TEST_OUT=dist/view-tests/chromium-picker
npm run test:views -- --app TCGer --section "Card picker" --limit 8 --resume
```

Repeat the last command to continue. Each run checks up to eight more starts. The test stops at the first failed check and retries the unfinished view next time. It saves screenshots and `progress.json` locally. A batch also checks the controls at two phone widths. If interrupted during the controls check, it reopens a view to finish. A completed batch does not establish that the rest of the section passed.

The [checkpoint reader](scripts/apps/views/batch.js) verifies the saved image hashes, site URL, browser engine, catalogue, test source and Pages pin. Use a separate output directory for each run. Omit `--resume` to start over after local app or data changes, a browser update or an unpinned deployment. The list is generated from the current checkout. Use [the live verifier](scripts/pages/verify-live.py) to confirm that the published site matches the pin.

### Check the story readers

The [reader test](scripts/apps/test-public-reader.js) can start each book once, use its chapter controls and keep the evidence for each chapter. It records fresh launches separately from transitions inside a running app.

```sh
npm run test:public-reader -- --all --links-only
npm run test:public-reader -- --pair project-air-quality-bylaws-bc
npm run test:public-reader -- --all --resume
```

`--links-only` checks the published catalogue and phone document responses without rendering the chapters. `--pair` also opens the final chapter by its direct link. Use `--fresh` when each chapter needs a separate launch. The [phone scrolling test](scripts/apps/SCROLLING.md) covers Maps, the expanded Explorer sheet and Saved with desktop scrollbars enabled.

## Runs

Press **Play** in the **Record** tab, and then **See what happened**. The [page for runs](https://projects.ahmadjalil.com/apppath/lab/run/) shows each step with the screen before and after it, the place that was pressed, and the requests, console messages and stored data that belong to it. It opens at the first step that did not work. You can save a run as one file, copy it for your coding agent or turn it into the text of a GitHub issue. Nothing is sent by itself. Passwords and keys that are known as such are hidden, but the pictures are as they were, so look through a run before you share it.

The runs of a replay stay in your browser. Those of the [agent tools](scripts/apps/AGENT.md#runs) are in a folder on your computer. [Runs](scripts/apps/RUNS.md) has the details and the form of the files.

## Renderer changes and limits

- **TCGer** starts with SwiftUI dashboard and binder code compiled to WebAssembly in a UIKitWeb window. The [Swift host](scripts/apps/ios/App.swift) supplies the local collection, three tabs, editing, sample cards and search. [Staging](scripts/apps/ios/stage.py) adapts a pinned subset of the iOS project. Camera, account access, remote sync and server data are outside this build.
- **PGMaps** runs the pinned Expo app through React Native Web, MapLibre and a Swift UIKitWeb control bridge. [Route selection](scripts/apps/pgmaps/launch.js) and [panel shortcuts](scripts/apps/research/shortcuts.js) use the app's own controls. Public map tiles, project data and online workspaces depend on network access. Permission prompts, GPS, background work and native offline map packs still require device tests.
- **3D ski view** opens from [Ski Hills](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#ski-hills) with **Free ride**. On known software renderers such as SwiftShader, [frame pacing](scripts/apps/pgmaps/software-ride.js) waits for the previous draw to finish before submitting another. The app reduces texture and drawing resolution and skips shadows and antialiasing on that path. A CPU renderer can still take several seconds to display a frame. The normal hardware path keeps the app's rendering settings.
- **Text and glass** use [shared text measurement](scripts/apps/controls/typography.js) for the canvas and browser labels, text-size tracking, tabular digits, [translucent surfaces and pressed states](scripts/apps/controls/material.js), and accessible transparency settings. Apple platforms can use their installed system face. Other browsers use bundled Inter or system fallback. The private font measurements apply only to the local reference build. Browser compositing and operating-system text rendering can differ from iOS.
- [Renderer comparison](RENDERERS.md) separates API compilation, observed actions and visual evidence. [Mobile build notes](scripts/apps/README.md) list source pins, setup and supported controls.

## Verify and publish

Follow the [mobile build](scripts/apps/README.md#rebuild-and-verify-on-linux) first. From the repository root, with the assembled site served on port 4677, run

```sh
npm test
npm run test:walk-models
npm run check:pgmaps-catalogue
npm run check:site
npm run test:support
npm run test:device-fonts
npm run test:views
npm run test:view-programs
npm run test:shelf
npm run test:view-header
npm run test:view-ride
npm run test:effects
npm run test:playground
npm run test:atlas
npm run test:crawl-plan
npm run test:runs
npm run test:views -- uikit-search-card project-example-sidecar-slideshow--chapter-1
npm run test:views -- uikit-pick-1 uikit-pick-1-1 uikit-pick-1-8 uikit-pick-8-1
npm run test:views -- project-score-preset-deprived-far-from-jobs project-score-preset-far-from-care-after-snow project-iea-data-centres
```

`test:view-programs` checks fresh Swift state and counts module downloads across five visits. `test:shelf` checks that untouched views come back at once and that used ones start again. `test:view-header` tests the narrow header and confirmation dialog with empty phone frames. `test:view-ride` uses a simulated GPU adapter and blocks the graphics manifest to exercise the real Three.js fallback. Use the [separate online check](scripts/apps/pgmaps/RIDE.md) to test a real WebGPU frame.

`test:effects` covers both renderers, the tab bar, edge bounce and haptics. `test:playground` edits the sample code and checks that state survives. `test:atlas` opens mapped screens live. `test:crawl-plan` plans a crawl of TCGer, watches it and blocks a screen while it runs. They need a site built with the current Swift modules.

`test:views` uses Chromium by default. Add `-- --webkit` for a compatible Playwright WebKit installation. It opens the public HTML, checks the selected frame, verifies the direct link and inspects the narrow layout, filtering and playback controls. Use `PAGES_URL` with a trailing slash to test the deployed build. Use [the page test](scripts/apps/test-pgmaps.js), [reader checks](scripts/apps/test-chapters.js) and [control checks](scripts/apps/test-controls.js) for deeper assertions.

Before you build the site, [keep a version](scripts/apps/BOARD.md#history) of its pictures.

Use a clean public build. Keep `APPPATH_PRIVATE_REFERENCE` unset. The [publication script](scripts/pages/publish.sh) checks the assembled directory, pushes the static site to `gh-pages` and writes [its exact revision](scripts/pages/revision.txt). Commit the revision alongside the source on `main`. The [Pages workflow](.github/workflows/pages.yml) checks out that revision. For a separate staging directory pass it to `npm run check:site -- <directory>`. Review the file diff before pushing. A source push without a changed deployment pin does not publish new assets.

The packaging job checks the pinned tree against the catalogue, comparison data, guide images and font allowlist on `main`. It uploads a separate archive for each attempt and verifies its ID, name and nonzero size before the deploy job receives Pages permissions. If metadata is delayed, the check retries for up to one minute. If deployment still fails, inspect that run's upload and rerun it against the same pin.

After deployment, exercise the canonical links and both phone widths against the public host.

```sh
export PAGES_URL=https://projects.ahmadjalil.com/apppath/
npm run check:live
npm run test:support
npm run test:views -- uikit-home uikit-search-card explore project-example-sidecar-slideshow--chapter-1
```

The support check covers the compiler table, runtime rows, project filters and a two-column comparison on phones. The view check opens the Swift dashboard and search, the Expo map and a numbered chapter. It checks that the phone and its content fit together at 390 × 844, 320 × 640 and 640 × 320, then returns to desktop. It checks the material controls on both starting screens, the public font and the exact search text, including the single-space case. These checks cannot establish visual equality with iOS. The [mobile app tests](scripts/apps/test-uikit.js) also change a binder, check card totals and switch PGMaps tabs. These write to a temporary browser session.

The [device font check](scripts/apps/test-device-fonts.js) uses the same entry point that requests and registers the public typeface. Linux WebKit can identify itself as Macintosh in the browser string. The app now makes both decisions from the platform and Apple system font support. Test with `npm run test:device-fonts -- --webkit` as well as Chromium. The fixtures check the decision and verify that Inter actually loads. They cannot verify rendering on an Apple screen.

The [live verifier](scripts/pages/verify-live.py) compares public responses with the Git objects in the pinned Pages revision, even if the working tree already contains newer changes. Fetch `gh-pages` first in a shallow or single-branch clone. Use `npm run check:live -- --all` to include every deployed guide image, lab asset and notice. The full check skips hidden files, which the Pages upload action excludes.

## Private comparisons and deeper coverage

The [research guide](scripts/apps/research/README.md) describes the larger local viewer, recorded actions, shortest paths, isolated SwiftUI samples and build instructions. Its HTML has the same name as the public entry point. Keep generated research builds, raw app sources, captures, archives, reference fonts and trace data outside the Pages tree. The published viewer builds directly from public metadata and openable app routes.

| Question                                        | Evidence and reproduction                                                                                                                       |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Where do fonts and glass still differ?          | [Label bounds, frame colours and release comparisons](scripts/apps/research/appearance.md)                                                      |
| Which controls lead to other screens?           | [Exploration research](scripts/apps/research/walk/RELATED.md), [SwiftUI interaction audit](scripts/apps/research/walk/IOS-COVERAGE.md)          |
| What has only been found in source or compiled? | [Source inventory](scripts/apps/research/walk/source-swift.md), [view availability](scripts/apps/research/walk/source-availability.md)          |
| Which inputs yield different results?           | [TCGer search cases](scripts/apps/research/walk/uikit-search.md), [PGMaps gestures and well filters](scripts/apps/research/walk/pg-coverage.md) |

A source declaration, a linked Swift body, an isolated sample, a captured session and a successful live launch are different evidence. The local tools track those distinctions. Use real hardware for final sign-off on native appearance, hardware access and system services.
