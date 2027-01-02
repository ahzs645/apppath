# AppPath

**[Browse live views](https://projects.ahmadjalil.com/apppath/AppPath-Views.html)** · [TCGer card search](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#uikit-search-card) · [PGMaps story](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#project-example-sidecar-slideshow--chapter-1) · [View catalogue and coverage](VIEWS.md)

Use **Browse views** to filter the two apps by section, play through destinations or copy a link to one starting state. Try [adding two cards](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#uikit-pick-1-8) or [opening the map](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#explore). The [machine-readable catalogue](https://projects.ahmadjalil.com/apppath/lab/views/catalogue.json) lists routes for both apps. See [the testing guide](VIEWS.md#verify-and-publish) to run them locally and [the research notes](scripts/apps/research/README.md) for recorded actions and isolated SwiftUI examples.

**[Open the interactive previews](https://projects.ahmadjalil.com/apppath/)** · [TCGer SwiftUI](https://projects.ahmadjalil.com/apppath/#tcger) · [PGMaps Field](https://projects.ahmadjalil.com/apppath/#pgmaps) · [Compare captures](https://projects.ahmadjalil.com/apppath/compare.html)

[Browse PGMaps pages](https://projects.ahmadjalil.com/apppath/lab/pgmaps-pages/) · [Compare TCGer iOS and React Native](https://projects.ahmadjalil.com/apppath/lab/#tcger-ios/tcger-uikit) · [UIKit support](https://projects.ahmadjalil.com/apppath/lab/support/) · [Build and limits](scripts/apps/README.md)

The homepage defaults to **UIKitWeb**. TCGer hosts its SwiftUI dashboard and binder views in a Swift UIKit window, using sample cards and local edits. PGMaps loads its Expo app with the iOS layout, UIKitWeb controls and a live MapLibre map. Both run as web previews. Closing a pane discards its session.

The [renderer lab](https://projects.ahmadjalil.com/apppath/lab/) also compares RN Web, OpenPeach, SwiftUI, Web Sim, WasmAny and Liquid Glass examples. See the [Linux build instructions](RENDERERS.md) and [original OpenPeach journeys](PREVIEWS.md). Hardware, system services and native fidelity require device testing.

Try [motion and glass](scripts/apps/MOTION.md) in Explorer, the keyboard and the UNBC floor picker. The [scrolling notes](scripts/apps/SCROLLING.md) cover scroll indicators, iPhone measurements and the two web recordings.

## Two renderers, a playground and an app map

- **Page or Canvas:** switch how the phone is drawn in the view browser. [Canvas mode](scripts/apps/CANVAS.md) draws the whole screen with Skia.
- **Touches and haptics:** the phone shows each one, and vibrates where the browser allows it.
- **[Playground](scripts/apps/PLAYGROUND.md):** edit a React Native app beside a running phone.
- **[App map](scripts/apps/ATLAS.md):** see the screens of both apps and the taps between them, and open any screen live. The crawler behind it can map your own web app too.

## Work on the apps

- **[On your own computer](scripts/apps/LOCAL.md):** `apppath open` shows the app of your checkout, live. Your work stays in a workspace with its branch and commit, outside the repository, and can be exported and imported.
- **[Hot reload](scripts/apps/HOT-RELOAD.md):** run `npm run hot`, save a TCGer or PGMaps file and see it on the phone.
- **[An app from a GitHub link](scripts/apps/github/README.md):** paste a public repository and see its SwiftUI app on the phone, as an estimate.
- **[Instant Swift preview](scripts/apps/INSTANT.md):** see an edit to TCGer's Swift source in a fraction of a second, as an estimate.
- **[Android](scripts/apps/ANDROID.md)** lets you [preview Kotlin without a build](scripts/apps/ANDROID.md#try-kotlin-without-a-build), check TCGer's compiled Compose screens or [run a signed APK](scripts/apps/ANDROID.md#run-a-full-apk) in a local WasmDroid phone. Try `npm run compose -- scripts/apps/compose/samples` for the counter and price switch.
- **[A whole iPhone](scripts/apps/PHONE.md):** home screen, app switcher, search, Settings, a camera and photos, with both apps on it.
- **[Symbols and letters](scripts/apps/PACKS.md):** swap them for Material, Lucide, Apple's from your own Mac or your own.
- **[A TV and a watch](scripts/apps/TV.md):** run `npm run tv` with a React Native TV project or a Swift file, and use a remote or the crown.
- **[Your Expo app](scripts/apps/EXPO.md):** run `npm run expo` and use your own project on that phone.
- **[Tools for coding agents](scripts/apps/AGENT.md):** let Claude Code open, use and check the phones.
- **[Board](scripts/apps/BOARD.md):** see every screen as a picture on one sheet, play one in its place, keep notes, and compare versions of a screen that your own agent wrote.
- **[Runs](scripts/apps/RUNS.md):** go through a replay or your agent's work step by step, with the screens, requests and console of each step.
- **[Compare two versions](scripts/apps/COMPARE.md):** see what changed on each TCGer screen between two branches, tags or commits.
- **[Phone tools](scripts/apps/TOOLS.md):** change the iPhone, appearance, text size, language and orientation, check the design and VoiceOver names, compare settings side by side, record and replay taps, find the code behind a control, and list or cut off network requests.

[The change notes](CHANGES.md) say what is new.

## All guides

| Guide                                                                                                                                                                                                                                                               | For                                                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| [Views](VIEWS.md)                                                                                                                                                                                                                                                   | Using the viewer, what it counts, and checking and publishing the site             |
| [Local use](scripts/apps/LOCAL.md), [hot reload](scripts/apps/HOT-RELOAD.md), [instant preview](scripts/apps/INSTANT.md)                                                                                                                                            | Working on TCGer or PGMaps                                                         |
| [Whole phone](scripts/apps/PHONE.md), [Expo](scripts/apps/EXPO.md), [TV and watch](scripts/apps/TV.md)                                                                                                                                                              | A home screen with both apps, camera and Settings, and your own Expo project on it |
| [Agent tools](scripts/apps/AGENT.md), [runs](scripts/apps/RUNS.md)                                                                                                                                                                                                  | Letting a coding agent use the phone, and seeing what it did                       |
| [Board](scripts/apps/BOARD.md), [app map](scripts/apps/ATLAS.md), [compare](scripts/apps/COMPARE.md), [phone tools](scripts/apps/TOOLS.md)                                                                                                                          | Going through an app                                                               |
| [Motion](scripts/apps/MOTION.md), [scrolling](scripts/apps/SCROLLING.md), [canvas](scripts/apps/CANVAS.md), [maps](scripts/apps/MAPLIBRE.md), [ski ride](scripts/apps/pgmaps/RIDE.md), [Android](scripts/apps/ANDROID.md), [playground](scripts/apps/PLAYGROUND.md) | How each part works, and its limits                                                |
| [How to improve the interface and animations](scripts/apps/DESIGN.md), [Working on AppPath](DEVELOPING.md), [app guide](scripts/apps/README.md)                                                                                                                     | Building, testing and changing AppPath                                             |
| [Renderers](RENDERERS.md), [OpenPeach journeys](PREVIEWS.md), [native checks](NATIVE-CHECKS.md)                                                                                                                                                                     | The older comparisons                                                              |
| [Change notes](CHANGES.md), [ideas and gaps](IDEAS.md), [alternatives](RESEARCH.md)                                                                                                                                                                                 | What is new, what others do and what is next                                       |
| [Credits and licences](CREDITS.md)                                                                                                                                                                                                                                  | Work by others                                                                     |

## Explore PGMaps

[Plan a walking loop](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#sample-loop) on the eight fictional trails included with PGMaps. Try **Loop 2** or tap the trail count to see the route. In [Wildlife collisions](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#mode-wars), open the legend and enable **Ungulate winter range** to compare reports with provincial boundaries.

[Find the UNBC Library Services Desk](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#unbc-library-desk) on Floor 1. The map opens with room **05-136** selected. Choose **Directions** to set a starting point or **Clear place** to explore the floor.

[Open the UNBC floor menu](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#unbc-floor-picker) over the campus map. Choose a level, tap a room, or follow [an example route](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#unbc-follow). [Map information](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#unbc-info) contains display settings and source information.

Follow the [outdoor paths](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#unbc-paths) or open [Northern Sport Centre](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#unbc-sport-centre) on its main floor. The [MapLibre guide](scripts/apps/MAPLIBRE.md) lists supported gestures, map credits, terrain data and checks against the iPhone app.

In Ski Hills, [start The Last Spike](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#ski-last-spike) at Revelstoke or open [Ride options](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#ski-last-spike-options) to change equipment, camera and light. The [ride guide](scripts/apps/pgmaps/RIDE.md) explains the 3D renderer and controls.

## Compare recorded journeys

Compare one journey across desktop web, iPhone web, Pixel web, iOS and Android. **Compare** matches screens by ID. **AppPath** shows flows, branches and a gallery. **[UI Journey Review](https://github.com/OffloopHQ/ui-journey-review)** renders the same saved graph with Offloop's viewer. Switch the renderer in the sidebar without rerunning the app.

See [native source checks](NATIVE-CHECKS.md) for the separate SwiftUI, SwiftWasm, Kotlin and transit-layer results. The five profiles below cover browser and React Native previews.

## Open the included journeys

Use Node.js 22.14 or later and npm. The saved reviews need no device or app checkout.

```sh
npm ci
npm start
```

Open [127.0.0.1:3000](http://127.0.0.1:3000) on the server host. Use `npm start -- --port 4310` for another loopback port. Restart after changing code, checkouts or environment variables. The portable HTML also works offline. It includes the captured images, controls for comparing views and exports. Live sessions need the local server.

Choose **PGMaps** or **TCGer**, then **All**, **Web** or **React Native**. Select any screenshot to enlarge it. Arrow keys change steps. The header's viewport menu opens one profile. The sidebar lists all web steps, including steps with no mobile app equivalent. Those steps are marked **Web only**.

| App                                         | Web journey                                                                                       | OpenPeach React Native journey                                                                                                                |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| [TCGer](https://github.com/ahzs645/TCGer)   | Enter the public demo, open the dashboard and select Collection workspace.                        | Open the mobile app's collection screen and press Try demo. Its temporary library contains 12 cards. The public website's sample contains 66. |
| [PGMaps](https://github.com/ahzs645/PGMaps) | Find Flight paths in Projects, view details, enter the project and switch from globe to flat map. | PGMaps Field's Flight paths screen renders its own route geometry and the repository's nine airports. Press Flat map to change projection.    |

[Research and alternatives](RESEARCH.md) covers Viewport Lab, Responsively, Playwright, Maestro, Percy and the runtimes from the original notes.

## Record all five profiles

Chromium records each web view in a fresh top-level page. Set `CHROME_PATH` to the browser executable or use `npx playwright-core install chromium`. The adapter also detects `/usr/bin/chromium`. The phone profiles emulate touch and mobile user agents at 393 × 852 and 412 × 915. Desktop uses 1440 × 900. All three use Chromium. Testing Safari requires a separate browser target.

OpenPeach app captures also need Git, Bun, pnpm and the app dependencies. This setup was exercised on Linux with Node 24, Bun 1.5 and pnpm 12.29. The upstream installs can use several GB. Run the setup once and restart AppPath.

```sh
npm run setup:mobile
npm start
```

Use **Connections → Run all 5** on an app. **Run 3 sizes** only launches the web journey. A fresh run records one profile at a time. Each successful profile is saved even if another fails. For manual recording, choose **Start session** below a captured profile, then press **Start session** in the recorder. Or choose **+ → OpenPeach · React Native** and select the app and platform. Tap visible buttons and add the states you want to review. The mobile preview handles button presses. Text entry, scrolling, biometrics, persistent storage and platform hardware are outside its tested scope.

The same flows run from the command line.

```sh
npm run capture:all
npm run capture:all -- pgmaps
npm run capture:native -- tcger ios android
npm run capture:web -- all iphone-web pixel-web desktop-web
```

An invocation gives the profiles a shared run ID. To add a missing profile to an existing run, use the original `APPPATH_RUN=web-...` value from the capture's app.json. Existing captures are preserved. The scripts wait for expected text, reject duplicate frames, and validate every image and graph. Refresh AppPath after a CLI run.

### What the React Native preview runs

- [TCGer](examples/tcger-native.json) bundles the checkout's `apps/mobile/src/App.tsx`, shared workspace UI, and demo library. The preview supplies temporary key-value storage, a loading indicator and a width adjustment for the wordmark. Native file operations, image manipulation and authentication are unavailable. Use **Try demo**.
- [PGMaps Field](examples/pgmaps-native.json) mounts the checkout's `GlobeView` from `ProjectViewer.tsx` with `FlightGlobe`, the app's D3 geometry, native SVG components, and the pinned Flight paths project JSON. The wrapper provides a header and React Native controls in place of Expo UI. Tapping a menu cycles its choices. The complete Field shell depends on MapLibre, native modules and Metro asset loaders. GPS, offline packs and the full map workspace require a native build.
- [The worker](scripts/native/worker.js) uses OpenPeach's own React Native bundler, Fabric reconciler, device presets, layout and Skia renderer. It presses the app's callbacks and captures the laid-out scene directly to retain SVG content. Each session has a separate Bun process and temporary build directory. Choose iOS for an iPhone 17 Pro preset or Android for a Pixel 9 preset. The renderer produces 2× screenshots with reduced motion. These are simulator previews. No signed native app or physical device is required. Set `BUN_PATH` if Bun is outside the server's PATH.

### Keep the repositories connected

[sources.json](sources.json) contains the upstream URLs and exact Git revisions. **Connections** shows each pin and links to that commit. **Linked** indicates that the local checkout has the expected origin and commit at server startup. Offline exports show the pins. Public demo revisions are recorded as unknown since the sites do not expose reliable build IDs.

```sh
npm run sources -- status
npm run sources -- check
npm run sources -- sync tcger pgmaps openpeach
npm run test:apps
```

The optional **check** command reads remote HEADs. To adopt an update, review the upstream changes, update the revision in sources.json, sync that ID, reinstall affected dependencies and rerun the tests. **sync** without IDs fetches all eleven repositories. It uses detached checkouts, checks the remote, and stops on local edits. Apps go under `.sources/` and tools under `.runtimes/`. PGMaps uses a sparse checkout. The npm dependency on UI Journey Review remains locked separately in package-lock.json. Source-only links for Isomer, UI Tune, a16n Web Sim and Peach for Claude are listed under related repositories.

`npm run test:apps` runs TCGer's client runtime and web operations tests and PGMaps Field's navigation, activity and map tests. The latter also downloads the pinned B.C. geography fixtures. Append `-- tcger` or `-- pgmaps` to select one app. The opt-in live-data test is skipped by default.

For local web development run `npm run tcger` after mobile setup. In a separate terminal start `TCGER_URL=http://127.0.0.1:4394/demo/ npm start`. Set `PGMAPS_URL` to a running PGMaps Projects page to use another web build. `APPPATH_WEB_URL` adds a custom site to the manual Chromium recorder. Keep URLs on the server and only use trusted test apps. Hosts are never supplied by the browser.

Other included journeys use actual [Web Sim sample builds](https://github.com/nearbycoder/web-sim/releases/tag/v0.1.0) with fixture data. **Daylight** includes a Celsius branch on an iPhone 16 Pro profile. **Focus Dial** covers a timer on a Pixel 9 profile. The OpenPeach counter and Swiftboard conversation demonstrate two additional runtime adapters.

## Record your app

Click **+** next to **Journeys** in the local server. Select the platform and capture source.

| Source                   | Use it for                                                                      | What you need                                                                     |
| ------------------------ | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Screenshots              | Existing captures from any framework                                            | PNG, JPEG or WebP files                                                           |
| Web Sim                  | Supported iOS and Android binaries                                              | The optional runtime below and a recent Chromium or Chrome                        |
| Chromium                 | Mobile and desktop websites                                                     | A browser executable                                                              |
| OpenPeach · React Native | TCGer and PGMaps Field screen previews                                          | Mobile setup above                                                                |
| OpenPeach                | Canvas from the OpenPeach simulator service                                     | Bun and Chromium                                                                  |
| Swiftboard               | SwiftUI demo or local preview                                                   | Chromium and a running Swiftboard URL                                             |
| Browser preview          | Other interactive surfaces                                                      | A reachable URL, a selector for one screen and Chromium                           |
| Zoes Device              | An app running on an iOS simulator, Android emulator or connected Android phone | A running [Zoes Device](https://github.com/usezoes/zoes-device) server and device |

For an interactive source, press **Start session**, then **Add screen** for the entry point. Tap, drag or type into the focused field. The recorder refreshes after each input. Use **Refresh screen** after animations or asynchronous changes. Select **Add screen** for each state you want to keep. This is a sequence of still captures. Time-based changes require a refresh.

Give screens names and label the actions that lead to them. Reorder or remove steps before saving. To include an alternate path, capture the main route first, manually return to the branching point, then add the alternate screens at the end. Under **Alternate path**, select its first screen and the main screen it branches from. Choose **Create journey**. The form supports one alternate path. Scripts can define several.

### Web Sim

The installer requires Git and curl. It fetches the pinned [Web Sim source](https://github.com/nearbycoder/web-sim/tree/d07545541f57fd9e6977ab0b869c83e16c3e3805), installs its locked dependencies, builds the runtime, and verifies the v0.1.0 example archive checksum. The optional runtime stays in the ignored `.runtimes/` folder.

```sh
npm run setup:web-sim
npm run web-sim
```

Leave the simulator running. In a second terminal run `npm start` or refresh an existing AppPath tab. Pick **Web Sim** and upload a trusted build. Leave the file empty to try the sample for the selected platform.

- **iOS** requires a compatible unencrypted ARM64 development IPA, up to 128 MiB. Encrypted App Store packages cannot run here.
- **Android** requires a standalone APK with a launcher activity, up to 512 MiB. Split APKs, JNI and unsupported framework calls may fail.
- Web Sim implements a subset of mobile frameworks in Chromium. Check OS integrations and hardware behavior on native devices. Web Sim captures are capped at 720 px wide. AppPath adds a decorative device frame in the flow view. The original pixels are available through **Present**.
- Set `WEB_SIM_CHROME` on the simulator process if Chrome is not discovered. For a separately built source checkout, start its server there and set `WEB_SIM_DIR` to its absolute path on AppPath. Keep Web Sim's `PORT` consistent in both terminals. AppPath connects through the checkout's private control socket.

### Browser preview and other simulators

The Swiftboard adapter uses the public SwiftUI chat demo. Set `SWIFTBOARD_URL` to change it. For generic previews set `PREVIEW_URL`, `PREVIEW_SELECTOR` (default `canvas`) and optionally `PREVIEW_WAIT_MS`. A fresh Chromium session crops screenshots and input coordinates to that element.

```sh
npm run capture -- examples/swiftboard.json
npm run setup:openpeach
npm run openpeach
```

The last command serves the OpenPeach React Native sample on localhost port 4393. In another terminal run `npm run capture -- examples/openpeach.json`. Set `OPENPEACH_URL` to use another simulator. The adapter checks for visible canvas content after the rendering worker starts. The service may retain state between sessions, so branch replay is disabled. The app-specific OpenPeach worker above runs independently. AppPath uses [Indosaram/openpeach](https://github.com/Indosaram/openpeach) directly.

### Native fallback

Run `zoes-device serve` on the device host. Open the target app on the device. Set `ZOES_URL` to the full private URL printed by the server, including its token path. If multiple matching devices are booted, set `ZOES_DEVICE` to the intended device ID. Then start AppPath. The adapter uses the devices, input and screenshot HTTP endpoints and sends real inputs to the selected device. Its HTTP contract has a mock test. Physical devices and the iOS simulator were not available in the development environment.

## Repeat a capture

With Web Sim running, use the two example scripts.

```sh
npm run capture -- examples/daylight.json
npm run capture -- examples/focus.json
```

Copy one of the JSON files and change the app, title, platform, build and steps. The build path is relative to the JSON file. Command-line overrides `--runtime web-sim`, `--build ./MyApp.apk` and `--device pixel-9` are also supported. A command-line build path is relative to your terminal. You can replace `build` with `appId` for a previously installed Web Sim app.

```json
{
  "app": "My app",
  "title": "Open settings",
  "platform": "android",
  "runtime": "web-sim",
  "build": "./MyApp.apk",
  "steps": [
    { "id": "home", "title": "Home" },
    {
      "id": "settings",
      "title": "Settings",
      "via": "Tap gear",
      "action": { "type": "tap", "x": 0.92, "y": 0.09 },
      "wait": 600
    }
  ]
}
```

Steps capture after an optional action and a wait in milliseconds (350 by default). Coordinates are fractions of the screen from the top left. Use `tap` with `x, y`, `swipe` with `x, y, toX, toY, duration`, or `text` with `text`. Chromium accepts selector-based `click` and `fill`, `back` and `enter`. The React Native worker accepts `press` with a button `label`. Use an `actions` array for multiple inputs before a screenshot. Web Sim additionally supports `expect` to wait for visible accessibility text. The `via` label is included in the review. Set `sourceRevision`, `locale` and `fixture` when known.

A branch has a `from` main step ID, a `title`, and its own `steps` with unique IDs. See [daylight.json](examples/daylight.json). Web Sim and browser previews replay the prefix through `from` in a fresh session. External side effects may repeat. Use test accounts and resettable data. Zoes leaves device state intact, so scripted branch replay is disabled for that adapter.

## Save and share

- Bundled comparison examples live under `showcase/`. New captures live under `captures/<id>/`. Each contains `app.json`, Offloop Journey v2 `journey.json` and `assets/`. Refresh the server page to see new CLI captures. Imported files use last-modified dates for capture times. Both viewer themes display the same screenshot. No second device theme is fabricated.
- **Export → Offline HTML** downloads the selected journey with all three renderers, matching profiles and embedded images. Open it in a modern browser. **Export → Journey JSON + images** downloads the current profile as a ZIP. Unpack it into its own subdirectory of `captures/` to reopen it.
- `npm run build` creates a self-contained `dist/index.html` with **all** examples and local captures, plus Offloop sites in `dist/offloop/<id>/`. To build a single review, use `npm run build -- captures/<id>`. Older Offloop folders can remain in `dist/`. Share only the intended file or folder. Static HTML supports reviewing and exporting. Recording requires the local server.
- AppPath listens on loopback. Uploads go to the local runtime. Web Sim maintains its own installed library and guest apps can make network requests. Use trusted builds. Avoid secrets in labels, screenshots and scripts. Review data omits executable actions, local build paths and typed input, but the pixels may show private data. The UI accepts up to 96 MiB of encoded review data per save.

## Extend and test

- **Capture adapter** — register an object in [src/runtimes/index.js](src/runtimes/index.js) with `title`, `available()` and async `open(spec)`. Return `device`, `perform(action)`, `frame(expect)` yielding a PNG buffer and `close()`. Opt in to `canReplay` and `supportsExpect` only when supported. The recorder lists registered sources. Add any special input fields in [recorder.jsx](src/web/recorder.jsx).
- **Review renderer** — add `{ id, name, icon, View }` to [renderers.jsx](src/web/renderers.jsx). Views receive `review.doc` and `review.images` keyed by local asset path. The AppPath and Offloop views both use the same checked graph. [reviews.js](src/reviews.js) handles image dimensions, checksums, layout and provenance.
- Run `npm test` for document and adapter tests and `npm run test:browser` with Chromium for end-to-end review, recording, export and mobile layout checks. To check only the included five-profile comparisons and all three renderers with external requests blocked, run `node --test test/comparison.browser.js`. Browser tests use `CHROME_PATH`, system Chromium on Linux, or Playwright's installed Chromium. Use `npm run format` to apply Prettier.

AppPath is a capture and review tool. It does not convert source code, edit your application or fork codebases. The sample captures are from MIT-licensed Web Sim examples, with the [notice](examples/LICENSE) included. UI Journey Review is MIT-licensed. The viewer's look and the lines of its map are adapted from [ScreenAtlas](https://github.com/rio-sanjuan/screen-atlas) (MIT, © 2026 Ryan San Juan), with its [notice](scripts/apps/board/arrows.js) in the code. [Credits and licences](CREDITS.md) lists the rest. [Mona Sans](scripts/MONA-LICENSE.txt) is distributed under SIL OFL 1.1. The portable viewer includes third-party notices. The instant Swift preview holds [SwiftPeek](https://github.com/Michalogene/swiftpeek)'s engine (MIT or Apache 2.0) and is published with its licences. The comparison of two versions uses code made after [Screenmap](https://github.com/aleqsio/screenmap) (MIT).
