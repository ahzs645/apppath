# PGMaps view and gesture checks

Run these from the project root with the existing PGMaps checkout and walk reports.

```sh
node --test scripts/apps/research/walk/pg-coverage.test.js
node scripts/apps/research/walk/pg-coverage.js
node scripts/apps/research/walk/pg-coverage.js --json
```

The [scanner](pg-coverage.js) reads TSX, the iOS Maestro scenarios, `walk.json` and the scenario links in `native-flows.json`. It prints results to stdout. It can read alternate source and evidence directories via `PGMAPS_SOURCE` and `WALK_PG_OUT`.

Use the JSON to inspect a component's file, line, enclosing sheet or modal, literal titles and controls. A control shared by two views can match both. Dynamic IDs, child components, app extensions, direct mouse input and earlier captures with incomplete event logs need separate review. The scanner excludes failed walks, including any images retained from an earlier attempt. It does not inspect the baseline PNGs or execute app code.

## Refresh a private guide cache

The 159 project definitions are versioned separately from the app code. A cached index can have fewer entries than the checked-in route list. Fetch a candidate, compare its slugs, titles, regions and categories, then check the contents of each revision before replacing the local index. Run the commands in a separate shell from a public build.

```sh
set -eu
export APPPATH_PRIVATE_REFERENCE=1
dir=dist/new/reference
mkdir -p "$dir"
curl -fsS https://pgmaps.ahmadjalil.com/data/projects/index.json -o "$dir/index.next"
python3 scripts/apps/pgmaps/check-catalogue.py "$dir/index.next"
python3 scripts/apps/pgmaps/guide-snapshot.py --index "$dir/index.next"
python3 scripts/apps/pgmaps/guide-snapshot.py --index "$dir/index.next" --check
mv "$dir/index.next" "$dir/current-index.json"
```

The [snapshot tool](../../pgmaps/guide-snapshot.py) verifies the SHA-256 prefix, slug, type and scenes for each JSON file. It leaves external assets on their original hosts. The current pass verified 159 of 159 definitions, including the two new presets for distance from jobs and access to care after snow. The separate IEA dataset is outside this cache.

## What the browser actually visits

Keep three counts separate. The [catalogue check](../../pgmaps/check-catalogue.py) inventories starting pages. The [chapter test](../../test-chapters.js) moves through books and checks the selected paragraph and the return to chapter one. The [flow walker](pgmaps.js) records additional steps such as choosing a floor, filtering a layer and editing a sketch. A capture can belong to the same screen as a catalogue entry.

The original pinned review covered 249 starting pages. The [map changes](../../MAPLIBRE.md) add ten campus and attribution destinations, four ski destinations and the sample trail planner for a total of 264 starting pages and 329 chapters in 62 books. The chapter-by-chapter replay in [the screen browser](sweep.js) is a separate test. Its report records failures even when an independent chapter walk already passed. In particular, a map backdrop can paint well before the requested overlay appears.

The combined portrait walk completed **181 scenarios** with **410 distinct captures** at 402 × 874. The merge reported no failed scenarios. Of the 410 captures, 388 had a candidate action sequence and 22 had manual instructions. Replay in a clean app must succeed before a candidate becomes a direct start. These scenarios overlap with the starting pages. Adding the two counts would overstate coverage.

| Starting point | Check | Evidence required |
| --- | --- | --- |
| Ski Hills | Open Free ride, pause, show and hide Best times, resume, then open Ride options and How to ride | A visible canvas with a nonempty drawing buffer, seven recorded touches and five distinct states, ending at the steering instructions. |
| Sample loops in the listing build | Select Loop 2, pick Aspen Ridge, exclude the section and undo | The staging archive reports 2.74 km, then 2.77 km. The selected segment must match the exclusion. Undo must restore the complete original geometry. |
| Pine Bend | Drag the elevation profile, then press the left arrow | The distance, the position of the map marker and the slider value change together. |
| BCER wells | Cross three orientations, two production choices and three layer settings | All 18 phone states have a corresponding capture. The default point view is the BCER key. The 17 others follow the same filter controls. |
| UNBC | Open the separate floor drawing and switch back | The floor button exists in both renderers. Check the drawing canvas inside IndoorDOM and the reverse action in Map information. |
| ParcelMap | Select a mapped parcel | Wait for the right layer, an idle camera and a feature at the tap position before checking the parcel details. |

The [well data test](pg-well-matrix.js) runs the app’s filtering functions against a local copy of the public well archive. Across 274 area options it checked 1,644 filter results, including 239 empty ones. Those are data checks. The phone images represent **All areas**. Of 39,596 source records, 39,506 have usable positions. The 19,822 producing wells include 11,755 horizontal and 8,067 vertical wells.

```sh
node scripts/apps/research/walk/pg-well-matrix.js dist/new/walk/wells/search.json.gz
npm run walk:pgmaps -- wells-all wells-all-producing wells-horizontal wells-horizontal-producing wells-vertical wells-vertical-producing
npm run test:pg-gestures -- trails
npm run test:walk-inputs
```

Use the local preview environment described in the [review instructions](../README.md). The trail walk uses an in-memory archive of eight fictional trails, disables downloads and never changes device data. The [touch observer](pg-trail-map.js) queries the displayed features without modifying the route. See the [upstream route test](https://github.com/ahzs645/PGMaps/blob/b861bd0c742815acb2d022b53928dec94282ca4c/src/components/map/useLoopPlanner.test.tsx#L65-L92) and [MapLibre’s rendered feature example](https://maplibre.org/maplibre-gl-js/docs/examples/get-features-under-the-mouse-pointer/).

### Verify the 3D ride

In the [local reference environment](../README.md#local-reference-and-raw-app), run the [ride scenario](pgmaps-places.js) in its own output directory. It checks the canvas inside the widget and the controls outside it. The runner sends one touch to each control and waits for the result. Repeating a slow Pause tap could accidentally resume the ride.

```sh
export APPPATH_PRIVATE_REFERENCE=1
export PAGES_URL=http://127.0.0.1:4683/
WALK_PG_OUT=dist/new/walk/ride-check npm run walk:pgmaps -- ski-ride
node --test test/ride.test.js
```

The [software renderer path](../../pgmaps/software-ride.js) coalesces pending frames while the GPU fence is busy. The [widget loader](../../pgmaps/widget-loader.js) reduces drawing resolution and disables shadow maps for known software rasterizers. These changes keep the original physics, camera and ride controls. The five-state pass under heavy load took about 19 minutes with SwiftShader. This run checks function. It gives no assurance of smooth frame rates on a phone.

## How the source suggested the tests

The checkout contains 33 `Sheet`, 9 `Modal`, 4 `FullScreen` and 2 `BottomSheet` call sites. A single site can host different states. For example, Cloudburst presents Gallery and Map settings from the same sheet inside a modal. The 36 iOS scenarios declare 44 swipes, 6 long presses, 1 double tap and 7 switches to landscape. Each command is counted once, including commands inside loops.

| Starting point | Next interaction and observable result |
| --- | --- |
| `?page=store-loop` | The [listing test](../../test-store-pg.js) already opens the bundled fictional sample, changes loops, expands three trails and checks eight results. Extend that path to Map table, a selected trail and Mini map information. The regular [guide inventory](../../pgmaps/inventory.cjs) lists `mini`, the import view. The listing preset is separate. |
| Sample loops or Ski Hills | In `iframe[data-widget=TrailProfileDOM]`, find the slider named “Trail profile by distance”. Drag from one quarter to three quarters. Verify that `aria-valuenow`, the distance text and the map cursor change together. Repeat with arrow keys. See `miniapps/TrailSheet.tsx`, `ski/SkiDetails.tsx` and `src/components/map/TrailProfile.tsx`. |
| Flight paths | In `projects/FlightGlobe.tsx`, drag to rotate the globe, then pinch and release one finger at a time. During the pinch the zoom value should change without extra rotation. Repeat in Flat map, where drag changes longitude only. Check adjustable increment and decrement separately. |
| Explorer and download preview | Compare `ios-scale-options.yaml` long press with the walk's map-scale tap. Compare `ios-download-frame.yaml` double tap and rotation with the portrait pan. Check the data estimate, Cancel and the returning sheet. Stop before Download. |
| Story and nested sheets | Reuse [the reader test](../../test-reader.js) for chapter swipes and divider drags and [the controls test](../../test-controls.js) for tab and sheet gestures. Verify the topmost sheet receives the press. Dismissing it must restore the underlying view. Check both sheet heights and the compact project bar. |

## How to extend the walk

1. Start from the [existing PGMaps reducer model](pgmaps-routes.js). Add the active overlay chain, sheet height, selected values and return destination to the state key. Keep sample data fixed. Use shortest paths to reach each state, then exercise each remaining action, including dismissals that lead to an already visited state. [Stately's model-based testing guide](https://stately.ai/docs/xstate/v6/model-based-testing) illustrates how shortest paths alone can skip return actions.
2. For projects using Expo Router, the [sitemap](https://docs.expo.dev/router/reference/sitemap/) and [in-memory route tests](https://docs.expo.dev/router/reference/testing/) give route starting points. PGMaps uses its own navigation reducer. Component modals and nested sheets have their own lifecycle. Observe show, requested close, dismissal and sheet selection. [React Native Modal](https://reactnative.dev/docs/modal) and [Expo UI BottomSheet](https://docs.expo.dev/versions/latest/sdk/ui/swift-ui/bottomsheet/) describe those callbacks.
3. On web, check the [target receives events](https://playwright.dev/docs/actionability) and compare [accessible states](https://playwright.dev/docs/aria-snapshots) alongside images. For multi-touch in Chromium use [browser touch input](https://chromedevtools.github.io/devtools-protocol/tot/Input/#method-dispatchTouchEvent) with active points. A dispatched JavaScript touch event [has different trust semantics](https://playwright.dev/docs/touch-events).
4. On native, run the [Expo Maestro scenarios](https://docs.expo.dev/eas/workflows/examples/e2e-tests/) using [React Native test IDs](https://docs.maestro.dev/get-started/supported-platform/react-native). Test [gesture termination](https://reactnative.dev/docs/gesture-responder-system) as well as release. For precise two-finger gestures [Detox supports pinch on iOS](https://wix.github.io/Detox/docs/api/actions/). Keep native results separate from browser captures.

## Practical experiments for automatic discovery

The linked implementations illustrate ways to extend discovery to new projects and data. Some of these techniques are already used in the walks above.

1. **Separate previews from reachable paths.** [Callstack App Flow](https://incubator.callstack.com/mobile-dev/docs/app-flow.html) supports Expo Router and React Navigation. Its [UI state explorer](https://github.com/callstackincubator/mobile-dev/blob/main/packages/core/src/app-flow-tools.ts#L150-L164) can open overlays directly through component setters. For PGMaps, attach Gallery and Map settings to Cloudburst as candidate children. Count each path as reachable only after replaying the initiating control and checking the resulting sheet. Record a deep link, a direct preview and a replay as separate evidence.
2. **Queue actions per state.** Android’s [DroidBot exploration policy](https://github.com/honeynet/droidbot/blob/master/droidbot/input_policy.py#L393-L418) tries unvisited actions and then follows [recorded transitions](https://github.com/honeynet/droidbot/blob/master/droidbot/utg.py#L219-L264) to another state with outstanding actions. Apply this to the [choice queue](pgmaps-source.js). For each approved menu, track open, selection and dismissal separately. Leave a timed-out map pending. Count a no-change result only once the map and sheet settle.
3. **Discover offscreen rows.** Scroll the active sheet by overlapping windows and collect newly visible row keys. Use [React Native view tokens](https://reactnative.dev/docs/viewtoken) where available. PGMaps Results uses positional IDs, so pair each ID with the record title and sort order. In a dataset with over 20 records, tap Show more, open `result-20`, return to Results and check that the same record is reachable. For a known target use [Maestro’s visibility threshold and timeout](https://docs.maestro.dev/reference/commands-available/scrolluntilvisible). If two settled scrolls reveal no new keys, report a stalled scan unless the end is confirmed.
4. **Probe map features directly.** Extend the test-only [map observer](../../pgmaps/map-ready.js) to query `candidates-fill` on ParcelMap after idle. [MapLibre’s rendered feature query](https://maplibre.org/maplibre-gl-js/docs/API/classes/Map/#queryrenderedfeatures) can return duplicate tile fragments and transparent layers. Group by source, source layer and stable parcel ID. Find an unobscured interior point, re-query that point, tap it and verify the parcel ID in the detail sheet. ParcelMap reads the first hit. Use Explorer for the separate case where several records share a point and the app opens a list of matches.
5. **Test hidden menus and their exits.** [AppCrawler](https://github.com/seveniruby/AppCrawler/blob/master/README.md#L278-L332) supports explicit back controls and bounded retries after scrolling. Use [Appium’s iOS touch-and-hold](https://appium.github.io/appium-xcuitest-driver/latest/reference/execute-methods/#mobile-touchandhold) on a Maps card. Record the menu, dismiss without choosing an action and verify the same card and scroll position. For nested menus, dismiss one layer at a time and check the expected parent before continuing.
6. **Compare parts of a view independently.** [FragGen](https://arxiv.org/abs/2110.14043) compares page fragments. [Crawljax has a working example](https://github.com/crawljax/crawljax/blob/master/examples/src/main/java/com/crawljax/examples/FragCrawlExample.java). Compare map, sheet and menu separately so a tile repaint cannot multiply menu states. Preserve changed checked rows, sort directions and map selections even when the surrounding controls match.
