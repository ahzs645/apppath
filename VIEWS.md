# AppPath view browser

[Browse both apps](https://projects.ahmadjalil.com/apppath/AppPath-Views.html) · [TCGer dashboard](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#uikit-home) · [Card search](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#uikit-search-card) · [PGMaps Explore](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#explore) · [Story chapter](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#project-example-sidecar-slideshow--chapter-1)

Choose **Browse views** on the [homepage](https://projects.ahmadjalil.com/apppath/). Select an app, narrow the section or type part of a title. Select a result to start a fresh interactive session. On a phone, use the list button at the top left.

- Use **Play** to step through the filtered list. It waits for the current screen to open. A tap, keypress or scroll in the phone pauses playback. **Check view** means the viewer could not confirm readiness. Inspect the phone and use Reload to retry.
- Use the arrows to step manually. Outside the embedded app, `/` focuses search, Enter opens the first result, and Escape closes the mobile list.
- **Copy link** shares the starting destination. **Open app** opens that route directly. Both start new sessions. Edits and map movements stay in the current session.
- To compare renderers side by side, use the [renderer lab](https://projects.ahmadjalil.com/apppath/lab/). The [PGMaps guide](https://projects.ahmadjalil.com/apppath/lab/pgmaps-pages/) also includes captured starting screens.

## What the catalogue counts

| Public target | Destinations | How they are reached |
| --- | ---: | --- |
| PGMaps app and catalogue | 90 | 60 app destinations including 30 panels opened from a parent, plus 30 map choices |
| PGMaps projects | 159 | 63 stories, 10 research packs, 1 climate map and 85 Index Lab presets |
| PGMaps story modes | 63 | 62 full maps and one flat flight map |
| PGMaps chapters | 329 | Numbered destinations across the 62 chapter readers |
| TCGer iOS preview | 80 | 36 sample screens, 15 navigation paths and 29 additional search cases |
| **Total** | **721** | **641 PGMaps and 80 TCGer** |

A destination is an addressable starting state. Two paths can have the same pixels, and changing a query, the dataset or a map viewport can yield many more states. These counts describe the checked-in catalogue. They do not establish exhaustive coverage of either native app. A passing build checks the catalogue structure. The browser checks below exercise specific views and interactions.

The [IEA Data Centre Map](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#project-iea-data-centres) needs a local PGMaps hub snapshot for its pins. Use **Choose snapshot** with a matching `hubs.json` or `hubs.json.gz`. The reader validates up to 10,000 records and 2 MiB of expanded JSON. It keeps the file in the current reader's memory. The guide image shows the starting prompt. The underlying basemap still uses public map services.

### Iterate programmatically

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

For a local checkout use `catalogue()` from [build.js](scripts/apps/views/build.js). The generator combines the [PGMaps inventory](scripts/apps/pgmaps/inventory.cjs), [chapter titles](scripts/apps/views/story-titles.json) and [TCGer samples](scripts/apps/views/library.json). The app accepts fixed starter actions for known IDs. The address cannot supply arbitrary JavaScript, tap coordinates or an external frame URL.

## Renderer changes and limits

- **TCGer** starts with SwiftUI dashboard and binder code compiled to WebAssembly in a UIKitWeb window. The [Swift host](scripts/apps/ios/App.swift) supplies the local collection, three tabs, editing, sample cards and search. [Staging](scripts/apps/ios/stage.py) adapts a pinned subset of the iOS project. Camera, account access, remote sync and server data are outside this build.
- **PGMaps** runs the pinned Expo app through React Native Web, MapLibre and a Swift UIKitWeb control bridge. [Route selection](scripts/apps/pgmaps/launch.js) and [panel shortcuts](scripts/apps/research/shortcuts.js) use the app's own controls. Public map tiles, project data and online workspaces depend on network access. Permission prompts, GPS, background work and native offline map packs still require device tests.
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
npm run test:views
npm run test:views -- uikit-search-card project-example-sidecar-slideshow--chapter-1
```

`test:views` uses Chromium by default. Add `-- --webkit` for a compatible Playwright WebKit installation. It opens the public HTML, checks the selected frame, verifies the direct link and inspects the narrow layout, filtering and playback controls. Use `PAGES_URL` with a trailing slash to test the deployed build. Use [the page test](scripts/apps/test-pgmaps.js), [reader checks](scripts/apps/test-chapters.js) and [control checks](scripts/apps/test-controls.js) for deeper assertions.

Use a clean public build. Keep `APPPATH_PRIVATE_REFERENCE` unset. The [publication script](scripts/pages/publish.sh) checks the assembled directory, pushes the static site to `gh-pages` and writes [its exact revision](scripts/pages/revision.txt). Commit the revision alongside the source on `main`. The [Pages workflow](.github/workflows/pages.yml) checks out that revision. For a separate staging directory pass it to `npm run check:site -- <directory>`. Review the file diff before pushing. A source push without a changed deployment pin does not publish new assets.

The packaging job checks the pinned tree against the catalogue, comparison data, guide images and font allowlist on `main`. It uploads a separate archive for each attempt and verifies its ID, name and nonzero size before the deploy job receives Pages permissions. If metadata is delayed, the check retries for up to one minute. If deployment still fails, inspect that run's upload and rerun it against the same pin.

After deployment, exercise the canonical links and both phone widths against the public host.

```sh
export PAGES_URL=https://projects.ahmadjalil.com/apppath/
npm run test:support
npm run test:views -- uikit-home uikit-search-card explore project-example-sidecar-slideshow--chapter-1
```

The support check covers the compiler table, runtime rows, project filters and a two-column comparison on phones. The view check opens the Swift dashboard and search, the Expo map and a numbered chapter. The [mobile app tests](scripts/apps/test-uikit.js) also change a binder, check card totals and switch PGMaps tabs. These write to a temporary browser session.

## Private comparisons and deeper coverage

The [research guide](scripts/apps/research/README.md) describes the larger local viewer, recorded actions, shortest paths, isolated SwiftUI samples and build instructions. Its HTML has the same name as the public entry point. Keep generated research builds, raw app sources, captures, archives, reference fonts and trace data outside the Pages tree. The published viewer builds directly from public metadata and openable app routes.

| Question | Evidence and reproduction |
| --- | --- |
| Which controls lead to other screens? | [Exploration research](scripts/apps/research/walk/RELATED.md), [SwiftUI interaction audit](scripts/apps/research/walk/IOS-COVERAGE.md) |
| What has only been found in source or compiled? | [Source inventory](scripts/apps/research/walk/source-swift.md), [view availability](scripts/apps/research/walk/source-availability.md) |
| Which inputs yield different results? | [TCGer search cases](scripts/apps/research/walk/uikit-search.md), [PGMaps gestures and well filters](scripts/apps/research/walk/pg-coverage.md) |

A source declaration, a linked Swift body, an isolated sample, a captured session and a successful live launch are different evidence. The local tools track those distinctions. Use real hardware for final sign-off on native appearance, hardware access and system services.
