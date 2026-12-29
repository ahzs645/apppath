# Exploring the iOS views

For live app destinations on GitHub Pages, use the [public browser](https://projects.ahmadjalil.com/apppath/AppPath-Views.html) and its [catalogue guide](../../../VIEWS.md). The instructions below cover private local comparisons. Their captures and Swift builds stay in the review folder.

Start with **AppPath-Views.html** in the private review folder. The screen browser and **AppPath-Glass.html** use the same two TCGer Swift companion files. Keep all four together. The screen browser can open saved images by itself.

## Walk the screens

1. Choose **PGMaps** or **TCGer**. Use **All views** to narrow the list. Press **Play** in Capture to visit every saved entry in the current list, including views that require a specific gesture or a test fixture.
2. Choose **Browse paths**. A walkthrough follows a recorded session. **Stories** groups chapters by book. **Source review** lists named destinations, including ones without a working route. **Back paths** explores the PGMaps navigation model. **Inputs** lets you try [TCGer search](http://127.0.0.1:4832/AppPath-Views.html#search-inputs) or [PGMaps well filters](http://127.0.0.1:4832/AppPath-Views.html#well-inputs). The caption identifies the recorded example. An area-specific count can change while the phone still shows All areas. The export contains the original sample data only.
3. Use **Recorded actions** to inspect the controls seen on a particular image. A number links to the next image. Choose **Show inputs** to inspect a multi-step sequence. **Aa** lists searches entered in a focused text field. Keyboard actions without touch coordinates are listed beside the phone. The full tour can start another branch when there is no recorded path from the end of the previous one. Those restarts are viewer operations.

   For a single destination, open its capture and choose **Play from Home**. Where the recording allows, the screen browser follows the fewest transitions between captures. Use the arrow keys to inspect each stop and **Exit route** to return to the destination. A link such as [the sample binder overflow](http://127.0.0.1:4832/AppPath-Views.html#route=uikit-preview-counter) opens paused at the start. PGMaps chapter routes begin at chapter 1.

   **Play every action in this build** also checks separate controls that open the same view. After following at least one action, choose **Play remaining** to continue with the unreviewed actions in that build. The viewer remembers an action when its destination image loads. Jumping along the timeline, rewinding and restarting a path leave that count unchanged. History is local to this browser and origin. **Clear viewing history** keeps your bookmarks.
4. Use **Live** to interact with the browser build. Live playback waits for a direct view to finish opening before counting down. It can turn consecutive chapters without closing a PGMaps reader. Touching the app pauses the tour. For **Needs steps**, start the app and follow the steps beside it. A **Capture only** screen is an isolated study.
5. **Unseen captures** and **Unopened live** resume a review on the same browser and origin. Reapply the filter after a run. **Export list** saves the filtered list. Keep the screen IDs when reporting a problem because several views share a title.

Copy the address while a view is open in **Live** to reopen it inside the screen browser. For example, [TCGer card search](http://127.0.0.1:4832/AppPath-Views.html#live=uikit-search-card) opens the UIKitWeb build. [PGMaps Sidecar](http://127.0.0.1:4832/AppPath-Views.html#live=project-example-sidecar-slideshow--chapter-1) opens the first chapter with its story selected. Press **Play** to advance. The link starts a fresh session. It does not preserve edits or launch a saved tour.

For faster loading, serve the files locally with Python 3. From the extracted review folder run

```sh
python3 preview.py --port 4832
```

Open [the screen browser](http://127.0.0.1:4832/AppPath-Views.html), [PGMaps](http://127.0.0.1:4832/AppPath-Glass.html?page=explore&focus=1), [TCGer UIKitWeb](http://127.0.0.1:4832/AppPath-Glass.html?tcger=uikit&focus=1), [iOS 1.0](http://127.0.0.1:4832/AppPath-Glass.html?tcger=release&focus=1) or [Project](http://127.0.0.1:4832/AppPath-Glass.html?tcger=project&focus=1). Stop with Ctrl+C. For a different port, use the address printed by Python. Maps and the online workspaces can still request public data. The browser can display the saved images offline.

## Iterate over the gallery

Use Node.js 22 or later with `coverage.cjs`, `tap-plan.cjs` and the matching `AppPath-Views.html` in one folder. Run these commands in that folder. Each line of `views.jsonl` describes one screen, including its app version, capture link and access type. A `live` link appears only for direct starts. A `steps` entry needs further interaction. A `capture` entry is a read-only study.

```sh
export WALK_FILE=AppPath-Views.html
node coverage.cjs --verify --views > views.jsonl
node coverage.cjs --views --app PGMaps --unique > pgmaps-images.jsonl
node coverage.cjs --views --app TCGer --build project --after project-dashboard
node coverage.cjs --views --live --json > live.json
```

Use `--after` with the last completed ID and the same selection. Each `--unique` row retains the other screen IDs in `aliases`. PGMaps has `current` and `release` builds. TCGer has `uikit`, `release` and `project`. Choose `--app Samples` for the two comparison screens. `--verify` reads one image at a time and checks its byte range, signature, dimensions and SHA-256 against the archive index. It checks file integrity only. Reopen `live` links through the Python server to check the running UI.

## Find action paths

[coverage.cjs](walk/coverage.cjs) works on the gallery itself, without a browser, the app sources or the original traces. From the AppPath repository, set `WALK_FILE` to the finished gallery and run

```sh
export WALK_FILE=dist/AppPath-Views.html
npm run walk:coverage
npm run walk:coverage -- --from uikit-home --to uikit-search
node scripts/apps/research/walk/coverage.cjs --from uikit-home --json > local-tour.json
```

Other starting points include `release-dashboard`, `project-dashboard` and `project-air-quality-bylaws-bc--chapter-1`. A shortest path uses recorded taps, holds and text entry within one app revision. The JSON distinguishes `reachable` from the complete `tour` including disconnected recorded branches. Its `outsideTour` entries have no linked action. They can still have manual instructions or a direct start. The command never drives a device or evaluates the HTML. Keep the JSON private.

The three questions below have different answers.

| Question | Evidence | Limitation |
| --- | --- | --- |
| What can the app display? | PGMaps' catalogue and reducer, Swift syntax visitor, named destinations, presentation sites and compiled Swift bodies | Includes helper views, filtered data, and paths that need a different environment |
| What actually appeared? | Saved PNGs, visible text and icon operations, selected rows, foreground sheet and keyboard, physical gestures and return checks | Identical images can represent separate paths. A map or clock can repaint without a navigation change. |
| Can we get there again? | Launch the candidate in a clean session, validate the landmarks, then approve that specific recipe for the viewer | Restored state, a standalone example, and a tap path give different guarantees |

A complete run has a finite scope. Free text, arbitrary selections, time, map positions, imports, authentication and data from a server can add states indefinitely. Track the starting state, visible control, input type, result and return destination. Compare repeated states after layout settles. Keep distinct selection and back-stack contexts even if their visible titles match.

## How the tests find more screens

- [UIKitWeb search](walk/uikit-search.md) groups inputs by the ordered result list in the pinned fixture. Each representative opens every visible row and checks Back. [The state graph](walk/uikit-graph.js) separately walks a bounded set of controls, including dismissals. Its depth and action limits are explicit.
- [PGMaps](walk/pg-coverage.md) combines the route model with recorded actions. [Touch checks](walk/pg-gestures.js) separately verify holds, pinch, pan, rotation, landscape framing and the bundled fictional trail sample. The trail profile must update its accessible distance, the chart and the position marker. No data is downloaded through the map's Download button.
- [SwiftUI](walk/source-swift.md) parses both app revisions. [Availability](walk/source-availability.md) compares those declarations with staged code, WASI symbols and runtime captures. [Intermediate states](walk/tcger-gaps.js) flags settled gaps between consecutive actions. Verify each before adding a stop.
- [Related work](walk/RELATED.md) and [iOS test research](walk/IOS-COVERAGE.md) explain the search choices and describe further experiments. A paper, a proposed check, or a native scenario is separate from a completed AppPath browser test.

## Reproduce the development checks

The model suite runs without a browser. To include the saved-gallery checks, point `WALK_OUT` at a directory containing the matching `index.json` and capture reports. To include the popup placement and gesture ownership checks, set `TCGER_SWIFTSHOT` to the SwiftShot 0.1.0 installation containing `repo` and `toolchain`. With both inputs and the full local navigation data, the extended run passed 155 tests with no skips. The available test count changes with the supplied fixtures.

Commands below run from the repository root. Use the pinned sources and the Linux prerequisites in [the mobile lab guide](../README.md). Install the root and mobile dependencies with `npm ci` and `npm ci --prefix scripts/apps`. Use Chromium with the matching Playwright Core, Python 3 and the Swift tools listed in the linked scripts. Set `CHROME_PATH` if needed. WebKit checks require a Playwright-compatible WebKit executable. Software rendering can take a long time.

### Local reference and raw app

The [font and glass measurements](appearance.md) compare two supplied sample images and ten separate release examples. [reference.py](reference.py) reads the known font and demo responses by digest from the two supplied ZIP archives. Never copy the original recordings into the build. Keep private inputs, test stores, screenshots and generated HTML outside `dist/pages`.

```sh
export APPPATH_PRIVATE_REFERENCE=1
python3 -B scripts/apps/research/reference.py "$TRACE_A" "$TRACE_B"
python3 -B scripts/apps/research/serve-reference.py --port 4683
```

That loopback server expects the built mobile lab and the field snapshots used in this review. It supplies the reference fonts in memory. The public build uses its own font policy. The two demos are the direct reference images. The PGMaps and TCGer listing comparisons use the separately pinned release data in [compare/store.json](compare/store.json). A passing text-bound check does not establish pixel equality or identical native material compositing.

### Extend an existing local walk

The existing work directory contains the validated route photos, chapter and full-map audits, app sources and the sample collection. These commands are incremental. Run writers for the same evidence directory one at a time. Use a separate output folder for an experimental build.

```sh
export APPPATH_PRIVATE_REFERENCE=1
export PAGES_URL=http://127.0.0.1:4683/
export PREVIEW_URL=http://127.0.0.1:4832/
export WALK_OUT=dist/new/walk
W=scripts/apps/research/walk

npm run test:walk-models
npm run walk:pgmaps -- --model
npm run walk:pgmaps -- --list
npm run walk:pgmaps -- --next
npm run walk:pg-coverage
npm run walk:pgmaps -- --retry
npm run walk:pgmaps -- --report
npm run walk:pgmaps -- --playback
npm run test:pg-gestures -- scale cards flight frame trails
CHAPTER_TAPS=1 RESUME_CHAPTERS=1 CHAPTERS_OUT=dist/new/reference/chapter-links npm run test:chapters

npm run walk:uikit
npm run walk:uikit-graph -- --resume
node "$W/compile-navigation.cjs"
npm run walk:uikit-search
npm run walk:uikit-verify
npm run walk:uikit-picks -- --resume
npm run walk:uikit-picks -- --verify --complete
npm run walk:uikit-transitions

npm run walk:tcger -- --report
npm run walk:tcger -- release project --retry --controls --visit-metrics
node "$W/tcger-check.js" --partial
node "$W/tcger-control-report.js"
node "$W/tcger-control-report.js" --gestures-only
npm run walk:swift-gaps
npm run walk:sources
npm run walk:compile
```

The map checks need the PGMaps checkout and the listing sample uses the release bundle. The Swift checks need the two local HTML builds. The full `tcger-check.js` requires all registered groups. Use `--partial` when investigating remaining groups. Check the results of each command before proceeding.

Use a different `WALK_PG_OUT` or `TCGER_OUT` per worker. Keep the same pinned revisions, fixture and renderer across workers. Merge into a new folder after the runs finish, then run the image and trace checks against the merged copy. Sessions keep their recorded input order. A failed retry cannot replace a completed session. The Swift merge omits unfinished sessions and prefers complete icon sets.

```sh
WALK_PG_OUT="$WALK_OUT/pg-combined" node "$W/pgmaps.js" --merge "$WALK_OUT/pg-1" "$WALK_OUT/pg-2"
node "$W/tcger-merge.js" "$WALK_OUT/swift-combined" "$WALK_OUT/swift-1" "$WALK_OUT/swift-2"
TCGER_OUT="$WALK_OUT/swift-combined" node "$W/tcger-check.js" --partial
```

The Inputs tab uses `uikit-search/cases.json`, `uikit-search/verified.json` and `wells/area-report.json`. Generate the last file with `node "$W/pg-well-matrix.js" /path/to/wells/search.json.gz "$WALK_OUT/wells"`. Only reviewed rows are linked. Run `node "$W/test-inputs.js"` and repeat with `--webkit` after building the gallery.

### Swift build options

The submission and project are different source revisions. Use [store-sources.sh](store-sources.sh) with a clean folder for the submission. The full Swift test uses SwiftAnywhere 0.1.0 with a trusted development plan, matching SDK objects and an isolated home. [store-ios/build.py](store-ios/build.py) describes the release inputs. [swiftanywhere.py](swiftanywhere.py) stages the project, local data and presentation adaptations. [standalone-ios.cjs](standalone-ios.cjs) packages each finished build. The independent UIKitWeb dashboard is rebuilt using the ordinary mobile lab toolchain.

The menu override in [swift_menu.py](swift_menu.py) is specific to that version of SwiftAnywhere. For diagnostic IDs, keep the stock SwiftUI public method layouts. Compile the runtime with `--identifiers`, run [swift_ax_build.py](swift_ax_build.py) against the matching app file and object lists, and give its `apps.rsp` to [swift_relink.py](swift_relink.py). Use a separate directory for each output. Read the scripts' `--help` for the expected paths. Launch the resulting app and check the visible sheet, identifiers and return path again. This instrumentation is local to the test build.

For the separate collection of 96 isolated SwiftUI layouts, [list the launch IDs and run the offline checks](walk/source-availability.md#expanded-offline-samples). The [interaction audit](walk/IOS-COVERAGE.md#latest-checked-sessions) explains which screens appeared during a real navigation sequence.

### Approve a direct path

`WALK_VERIFY_ALL=1` is for a separate test build. Compile the recipes and rebuild the applicable companion and comparison HTML in that private staging folder. Run [preview.py](preview.py) against it and use its address for `PREVIEW_URL`. For example

```sh
export PREVIEW_URL=http://127.0.0.1:4834/
export LAUNCH_OUT=dist/new/walk/check-release
npm run test:walk-links -- --probe --capture --resume release
npm run walk:enable -- check-release
```

Only successful results with a matching recipe token become direct launches. Rebuild the review copy with `WALK_VERIFY_ALL` unset. A failed path should retain its manual steps. For successive Swift launches, `--shared` checks that only the first session fetches the build's large files. Each launch still gets a separate app instance.

```sh
unset WALK_VERIFY_ALL
export APP_FILE=dist/TCGer-SF.html STORE_APP_FILE=dist/TCGer-Store.html
npm run build:comparison -- dist/AppPath-Glass.html
npm run walk:thumbnails
npm run walk:build
npm run test:private-preview -- --folder dist
python3 -B scripts/apps/research/preview.py --folder dist --port 4832
```

Against the final loopback build, use a second terminal with `PREVIEW_URL=http://127.0.0.1:4832/`. Run `npm run test:walk -- --all` for saved images, `npm run test:walk-all-taps` for recorded actions, `npm run test:walk-pages -- --resume` for direct PGMaps pages and `npm run test:walk-reader -- --all --resume` for continuous reading. Different browsers need different output folders. Use a clean folder for a different revision, browser or dataset.
