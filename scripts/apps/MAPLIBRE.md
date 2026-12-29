# PGMaps on UIKitWeb

[Open the UNBC floor menu](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#unbc-floor-picker) or [start with Explorer](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#explore). Use **Open app** for a full window, or [compare the renderers](https://projects.ahmadjalil.com/apppath/lab/#pgmaps-uikit/pgmaps-web).

## Try the map

| Start here | What to try |
| --- | --- |
| [Campus outdoors](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#unbc-outdoors) | Pan and zoom over UNBC. Tap a numbered badge or the building name next to it. Use **Fit campus** to restore the overview. |
| [Outdoor paths](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#unbc-paths) · [Northern Sport Centre](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#unbc-sport-centre) | See the path network on the outdoor map or enter building 14 and identify the reception desk, gym facilities and access notice. |
| [Choose a floor](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#unbc-floor-picker) | The checkmark starts on **Campus outdoors**. Choose Basement or a floor in the Main building. Dismiss by tapping outside the popover or pressing Escape. |
| [First floor](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#open-unbc) · [Floor 2](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#unbc-floor-2) · [Plan view](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#unbc-flat) | Switch between 3D and plan. Tap a room, clear the selection and use **Fit floor**. The angle button names the view it will switch to. |
| [Map information](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#unbc-info) · [Campus sources](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#unbc-sources) | Review the current renderer, change display settings, or switch on **Show outdoor paths**. Slope colours use available LidarBC measurements. They do not establish accessibility. |
| [Campus basemap credits](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#unbc-credits) · [Explorer credits](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#map-credits) | Open the attribution sheet for the current sources. Source links open outside the simulated phone. Close with **Cancel** or Escape. |
| [Directions](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#unbc-directions) · [Route](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#unbc-route) · [Steps](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#unbc-steps) · [Follow](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#unbc-follow) | Start with the example trip. Inspect its endpoints and floor changes. The maneuver card takes the place of the upper controls as you step through the route. |
| [Layers](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#layers) | Turn on **3D terrain**. Field waits for decoded elevation, tilts the camera, and adds Mapterhorn to the credits. Turn it off to return to the flat map. The UNBC floor tilt is independent of terrain. |

A direct link starts a fresh session, opens the parent screen and activates the same controls a person would use. A real tap, keypress or scroll during navigation cancels the remaining steps. The guide pictures are reference captures. The live map loads data when you open it.

### Privacy and connectivity

**Centre on me** requests a single position after **Use location** in the foreground campus view. The browser may ask for permission as well. The camera uses the coordinates without creating a PGMaps location record or updating the global Expo location service. Switching away invalidates a pending response. The tile provider can infer which map area you view. Location requires a secure context and a browser that supports geolocation.

The street basemap, visitor data and elevation tiles use network requests. The app bundle includes the UNBC grounds. Satellite maps keep their imagery visible. A missing elevation source retains the flat map. Offline download packs, device tracking, native sharing and live survey collection remain outside the browser preview.

## Where the map comes from

- [Field](https://github.com/ahzs645/PGMaps/tree/b861bd0c742815acb2d022b53928dec94282ca4c/apps/mobile) owns the React Native screens, indoor visitor model, floor geometry, directions, data and navigation. [Setup](setup.sh) checks out that revision and its dependencies. The historical comparison build uses its own source tree.
- [The source installer](pgmaps/field-sources.sh) verifies a small set of separately pinned files. [The campus adapter](pgmaps/campus-loader.js) uses the [newer PGMaps renderer](https://github.com/ahzs645/PGMaps/blob/125fe8ab9d2ff4c1beb94cf38fb18b33f5cfea97/apps/mobile/src/indoor/CampusLayers.tsx) and [label layout](https://github.com/ahzs645/PGMaps/blob/125fe8ab9d2ff4c1beb94cf38fb18b33f5cfea97/src/pages/dev-indoor-maps/campusLabels.ts). This brings over its named building badges, fit algorithm and path control. The adapter checks source anchors at build time. The newer app’s full set of landmarks, sensors and notifications is outside this selection.
- [Ground geometry](https://github.com/ahzs645/PGMaps/blob/125fe8ab9d2ff4c1beb94cf38fb18b33f5cfea97/apps/mobile/src/indoor/grounds.ts) uses that revision’s campus road and site files directly in the bundle. The [label anchor](pgmaps/campus-ground-data.js) reads the active style from GL JS, so a second style request cannot race the camera. [Ground styles](pgmaps/campus-ground.tsx) place grass, trees, parking, roads, markings and extra building outlines under road labels. Zooming in exposes finer parking detail.
- [MapLibre GL JS](maps.jsx) owns the browser canvas. It implements the React Native source, layer, marker, camera, image and compass calls. A style reload waits for the replacement style before reattaching custom sources. [Feature selection](pgmaps/source-hit.js) respects hit areas per source and the draw order of its registered layers. A matching room or path can open the same PGMaps views as a list selection.
- [Terrain](pgmaps/terrain.js) uses the app’s [Mapterhorn](https://mapterhorn.com/attribution) Terrarium raster source. A decoded tile covering the camera centre distinguishes sea level from a pending elevation. Software rendering has a longer first-frame timeout. The browser does not supply the native forest instance renderer.
- [Map credits](controls/attribution.jsx) follow the visible sources and keep the full provider URLs. The gallery can show attribution below the phone. It suppresses the duplicate within the preview only when the outside line is actually available. The information sheet preserves the app’s provider wording. MapLibre Native iOS refers to the mobile origin of the control. The web canvas runs GL JS.
- [Export](pgmaps/lab-export.js) connects the source app’s Lens capture and PDF renderer to an in-browser preview and download. The browser handles files and decides where they go. A missing map, unrendered layer or blocked canvas can prevent export.

### Ski Hills

[Ride The Last Spike](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#ski-last-spike) · [Pause](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#ski-last-spike-paused) · [Ride options](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#ski-last-spike-options) · [Expanded options](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#ski-last-spike-expanded)

[Revelstoke](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#open-ski-hills) has two ways to reach The Last Spike. **Free ride** starts lower down. For the upper start, open **Find runs and lifts**, choose **The Last Spike**, then **Ride this run**. Use the three dots to open Ride options. Tap the grabber to expand the panel and set the weather. The [ride guide](pgmaps/RIDE.md) explains the two starts, mini-map, terrain data, touch controls and settings.

## Compare a phone capture

The reference is a 402 by 874 point portrait screen at 3×, with Campus outdoors selected and the floor menu open. A Floor 1 capture has different ground features and camera position. The expected menu frame is x 28, y 183, width 260 and height 350. The six row centres are at 245, 289, 333, 377, 421 and 465 points. The 100 m scale covers about 54 points. Northern Sport Centre’s badge centres near (222, 586). The camera uses the current viewport and control insets, so smaller screens and landscape have different results.

The map labels and control font sizes use [shared measurement](controls/typography.js). On an Apple platform the system stack can supply San Francisco. Elsewhere the public preview uses the bundled Inter fallback. The private review can load a reference font locally. Neither the phone screenshots nor the private font files are part of the public build. Time, system indicators, text antialiasing, symbol artwork and backdrop filtering can differ across devices.

The browser draws the control layer and map independently. The floor menu uses its anchor’s actual location, a scrolling list, and sampled glass where backdrop filtering is unreliable. UIKitWeb registers a newly displayed button before handling a first tap, even if its dialog had zero size on mount. The [first-press test](test-uikit-button.js) covers this timing case.

## Reproduce the checks

Follow the [build instructions](README.md). With the rebuilt site served on port 4677 and Chromium installed, run

```sh
export PAGES_URL=http://127.0.0.1:4677/
npm test
npm run test:uikit-button
npm run test:maplibre -- outdoors campus terrain
npm run test:attribution
npm run test:credit-hosts
npm run test:pgmaps-returns
PGMAPS_CAPTURE_SCALE=3 PGMAPS_AUDIT=1 npm run test:pgmaps -- unbc-floor-picker
```

Change `PAGES_URL` to check another deployment. Set `CHROME_PATH` if Chromium is outside the default search path. Slow software-rendering hosts can set `PGMAPS_TEST_SCALE` from 1 to 6 for driver timeouts. The map check writes screenshots and a JSON report to `dist/maplibre` or `MAPLIBRE_OUT`. It records the camera, rendered features, credits and response codes. It cancels the location prompt without reading the device position.

[Navigation coverage](research/walk/pgmaps-edges.md) distinguishes possible stack transitions from the subset exercised by touches. [Prior work](research/maplibre-prior-art.md) links the source implementations that informed the bridge.
