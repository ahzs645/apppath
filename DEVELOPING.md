# Work on AppPath

For changing AppPath itself. Coding agents start at [AGENTS.md](AGENTS.md), which [CLAUDE.md](CLAUDE.md) passes on to Claude Code. For looks and animations there is [a guide of its own](scripts/apps/DESIGN.md). To use it on your app, start with [local use](scripts/apps/LOCAL.md).

## Set up

Node 22.14 or later, npm, Git, Python 3 and Chromium.

```sh
npm ci
git fetch origin gh-pages
npm run setup:mobile-lab
npm run build:mobile-lab
npm run serve
```

`setup:mobile-lab` fetches TCGer and PGMaps at fixed commits into `.sources/mobile`, and the 3D models into `vendor/devicer`. The compiled Swift, Android and instant preview programs come from the published site, so most work needs no Swift or Kotlin. [The app guide](scripts/apps/README.md#rebuild-and-verify-on-linux) says how to rebuild them.

After a change, build only what it touches:

| Changed                                   | Run                                                       |
| ----------------------------------------- | --------------------------------------------------------- |
| Viewer, map, tools, runs, comparison      | `npm run assemble:lab`                                    |
| App map, playground, page around the apps | `npm run build:host`, then `npm run assemble:lab`         |
| PGMaps, controls, Skia                    | `npm run build:mobile-lab`                                |
| TCGer's SwiftUI host or UIKitWeb          | `npm run build:uikitweb`, then `npm run build:mobile-lab` |
| The TV and the watch                      | `npm run build:tv`                                        |
| The instant preview's engine              | [`npm run build:instant`](scripts/apps/INSTANT.md)        |
| TCGer for Android                         | [`npm run build:android`](scripts/apps/ANDROID.md)        |
| The list of components, or Swift words    | `npm run build:components`, `npm run build:swift-words`   |
| Keep a version of the pictures            | [`npm run history`](scripts/apps/BOARD.md#history)        |
| Pictures on the map                       | [`npm run pictures`](scripts/apps/BOARD.md#pictures)      |

## Where things are

| Folder                                    | Holds                                                                    | Guide                                                                                                |
| ----------------------------------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| `scripts/apps/views`                      | The viewer, its phone tools and the list of files that are published     | [Views](VIEWS.md), [tools](scripts/apps/TOOLS.md)                                                    |
| `scripts/apps/board`                      | The map, pictures, workflows, links, notes, Redline and components       | [Board](scripts/apps/BOARD.md)                                                                       |
| `scripts/apps/run`                        | Runs and their page                                                      | [Runs](scripts/apps/RUNS.md)                                                                         |
| `scripts/apps/compare`                    | Two versions of TCGer side by side                                       | [Compare](scripts/apps/COMPARE.md)                                                                   |
| `scripts/apps/history`                    | Keeps what each screen looked like in each version                       | [History](scripts/apps/BOARD.md#history)                                                             |
| `scripts/apps/workspace`, `hot`           | `apppath open`, the workspace and hot reload                             | [Local use](scripts/apps/LOCAL.md), [hot reload](scripts/apps/HOT-RELOAD.md)                         |
| `scripts/apps/phone`, `system`            | The whole phone, and what every app gets: camera, photos, place, Face ID | [Phone](scripts/apps/PHONE.md)                                                                       |
| `scripts/apps/expo`                       | An Expo project on the phone                                             | [Expo](scripts/apps/EXPO.md)                                                                         |
| `scripts/apps/tv`                         | A TV with a remote and a watch, for Swift and React Native               | [TV and watch](scripts/apps/TV.md)                                                                   |
| `scripts/apps/devices`, `vendor/devicer`  | The 3D bodies of the phones, the TV and the watches                      | [3D models](#3d-models)                                                                              |
| `scripts/apps/packs`                      | Symbols and letters that can be swapped                                  | [Packs](scripts/apps/PACKS.md)                                                                       |
| `workspaces`                              | What was made with AppPath for TCGer and PGMaps                          | [Workspaces](workspaces/README.md)                                                                   |
| `scripts/apps/agent`                      | The tools for coding agents                                              | [Agent](scripts/apps/AGENT.md)                                                                       |
| `scripts/apps/atlas`                      | The crawler and the app map                                              | [App map](scripts/apps/ATLAS.md)                                                                     |
| `scripts/apps/pgmaps`, `controls`, `skia` | PGMaps' maps, its iOS controls and the canvas renderer                   | [Maps](scripts/apps/MAPLIBRE.md), [motion](scripts/apps/MOTION.md), [canvas](scripts/apps/CANVAS.md) |
| `scripts/apps/ios`, `uikit`               | TCGer's Swift host and the changes to UIKitWeb                           | [App guide](scripts/apps/README.md)                                                                  |
| `scripts/apps/github`                     | An app from a link to a public repository                                | [From GitHub](scripts/apps/github/README.md)                                                         |
| `scripts/apps/widgets`                    | Finding, drawing and filling widgets                                     | [Widgets](scripts/apps/WIDGETS.md)                                                                   |
| `scripts/apps/instant`, `variants`        | The instant Swift preview, and versions of a screen                      | [Instant](scripts/apps/INSTANT.md)                                                                   |
| `scripts/apps/wasmdroid`                  | Optional local server for the Android 17 phone                           | [Full APK](scripts/apps/ANDROID.md#run-a-full-apk)                                                   |
| `scripts/apps/compose`                    | Kotlin parser, local file watcher and sample screens                     | [Source](scripts/apps/ANDROID.md#try-kotlin-without-a-build)                                         |
| `scripts/apps/android-ui`                 | TCGer's Compose screens                                                  | [Android](scripts/apps/ANDROID.md)                                                                   |
| `scripts/apps/playground`                 | The React Native editor                                                  | [Playground](scripts/apps/PLAYGROUND.md)                                                             |
| `scripts/lab`, `scripts/pages`            | The renderer lab, and putting the site together and publishing it        | [Renderers](RENDERERS.md), [publish](VIEWS.md#verify-and-publish)                                    |
| `src`, `examples`, `showcase`             | The recorder and viewer of saved journeys                                | [README](README.md#open-the-included-journeys)                                                       |
| `scripts/apps/research`                   | Private local builds and measurements, never published                   | [Research](scripts/apps/research/README.md)                                                          |

The viewer is plain JavaScript modules without a build step. A new file must be added to a list in [views/build.js](scripts/apps/views/build.js), or it is not published. [check-site.js](scripts/apps/views/check-site.js) refuses files that it does not know.

## 3D models

The phones, the TV and the watches in 3D are [Devicer](https://github.com/ahzs645/Devicer), a repository of its own that other projects can use too. It is a Git submodule in `vendor/devicer`, at a fixed commit. If the folder is empty, run `git submodule update --init vendor/devicer`.

- To change a model, its colours or its light, change Devicer. Nothing in `vendor/devicer` is edited here.
- [models.json](scripts/apps/devices/models.json) says which model each phone and watch has. A new one needs a row there.
- To take a newer Devicer:

```sh
git -C vendor/devicer fetch origin
git -C vendor/devicer checkout <commit>
npm run lock:devices
npm test
```

`lock:devices` writes the fingerprint of every model that the site needs to [lock.json](scripts/apps/devices/lock.json). The site is checked against it before it is published, where the submodule is not there. Commit the lock together with the submodule. Then build with `npm run assemble:lab` and run `npm run test:devices -- solid`, `npm run test:phone-bar` and `npm run test:tv -- solid`.

## Check

`npm test` needs no browser. The others need the built site, with `CHROME_PATH` and `PAGES_URL=http://127.0.0.1:4677/`.

| Changed                   | Run                                                                                                                                                                                                                               |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Anything                  | `npm test`, `npm run check:site`                                                                                                                                                                                                  |
| Start of a phone, `serve` | `npm run test:start`, `node --test test/serve.test.js`                                                                                                                                                                            |
| Viewer                    | `npm run test:view-header`, `npm run test:shelf`, `npm run test:views -- uikit-home explore`                                                                                                                                      |
| Phone tools               | `npm run test:tools`, `npm run test:devices`, `npm run test:phone-bar`, `npm run test:panel`                                                                                                                                      |
| Map                       | `npm run test:board`. Add names to run a part, such as `-- links notes`                                                                                                                                                           |
| Runs, agent tools         | `npm run test:runs`, `npm run test:agent`, `npm run test:agent-tab`                                                                                                                                                               |
| Comparison                | `npm run test:compare`                                                                                                                                                                                                            |
| Whole phone, Expo         | `npm run test:phone`, `npm run test:widgets`, `npm run test:expo`                                                                                                                                                                 |
| TV and watch              | `npm run test:tv`, and with Xcode `npm run compare:watch` and `npm run compare:tv`                                                                                                                                                |
| Symbols and letters       | `node --test test/packs.test.js`, `npm run test:tv`, and with Xcode `npm run compare:tv -- Symbols SymbolLooks --pack=apple`                                                                                                      |
| Swift previews            | `npm run test:samples`, `npm run check:samples`, and with Xcode `npm run simulator:samples`, `npm run compare:samples`                                                                                                            |
| Hot reload, workspace     | `npm run test:hot`, `npm run test:hot-swift`, `npm run test:code`, `npm run test:workspace`, `npm run test:export`                                                                                                                |
| PGMaps, controls          | The browser tests in the [motion guide](scripts/apps/MOTION.md#checks), `npm run test:pgmaps`, `npm run test:controls`, [`npm run test:native`](scripts/apps/REACT-NATIVE.md), `npm run test:maplibre`, `npm run test:navigation` |
| TCGer                     | `npm run test:view-programs`, `npm run test:effects`, `npm run test:instant`, `npm run test:android`, `npm run test:wasmdroid`                                                                                                    |

Each guide names the tests of its part. [Before publishing](VIEWS.md#verify-and-publish), run the whole list there. GitHub runs only the check of the finished site, so run the tests yourself.

Run `npm run test:compose` with Chromium to check Kotlin edits, state and file selection without a site build. For the [Android edit and reinstall check](scripts/apps/ANDROID.md#try-an-edit-on-the-counter), run `npm run test:android-hot` with the SDK, JDK, Gradle and desktop Chromium. Use `npm run test:android-hot -- --preview` to compare Kotlin Source, compiled Preview and Instant Swift in temporary copies of the two checkouts.

## Settings

| Variable                          | What it does                                                           |
| --------------------------------- | ---------------------------------------------------------------------- |
| `CHROME_PATH`                     | The browser that tests and agent tools use                             |
| `PAGES_URL`                       | The site that tests open, with a slash at the end                      |
| `SCREENSHOTS`                     | Pictures from the board, app map, playground and Android checks        |
| `MOBILE_SOURCES`                  | Another folder that holds `tcger` and `pgmaps`                         |
| `APPPATH_TCGER`, `APPPATH_PGMAPS` | One checkout, whatever its folder is called                            |
| `APPPATH_HOME`                    | Where workspaces are kept, `~/AppPath` by default                      |
| `APPPATH_RUNS`                    | Where the runs of an agent are kept                                    |
| `APPPATH_URL`, `APPPATH_SHOW`     | [The agent tools'](scripts/apps/AGENT.md) site, and whether to show it |
| `WASMDROID_DATA`                  | Folder for verified WasmDroid files on this computer                   |
| `TCGER_ANDROID`                   | A TCGer checkout for Kotlin source and Android builds                  |
| `ANDROID_JAVA_HOME`               | Optional separate JDK for the debug APK build                          |
| `GRADLE`                          | Path to Gradle for Android Preview and projects without a wrapper      |

## Rules

- **Keep private things out of Git and the site:** network recordings (HAR), other people's screenshots and videos, access tokens, and the research builds. A run or its pictures can hold private data too.
- **TCGer's source is not published here.** It has no licence for reuse. The instant preview and the comparison read it from GitHub.
- **No fonts, images or models from Apple.** Inter stands in for San Francisco.
- **Nothing is written to an app's repository** unless the person asks for it.
- **Code by others needs its licence** in [scripts/apps/licenses](scripts/apps/licenses), its notice in the site, and a row in the [credits](CREDITS.md).
- **Say in the guide what was tested and where the limits are**, and add new features to the [change notes](CHANGES.md). `npm test` checks the links, commands and agent tools in all guides.
