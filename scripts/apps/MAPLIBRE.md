# PGMaps on UIKitWeb

[Open the UNBC floor menu](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#unbc-floor-picker) or [start with Explorer](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#explore). Use **Open app** for a full window, or [compare the renderers](https://projects.ahmadjalil.com/apppath/lab/#pgmaps-uikit/pgmaps-web).

## Try the map

| Start here                                                                                                                                                                                                                                                                                                                                    | What to try                                                                                                                                                                                                                                  |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Library Services Desk · 05-136](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#unbc-library-desk)                                                                                                                                                                                                                                | Use **Start here** to begin a route from the desk or **Clear place** to return to Floor 1. To find it again, open [Find a place](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#unbc-search), enter `05-136` and tap the result. |
| [Campus outdoors](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#unbc-outdoors)                                                                                                                                                                                                                                                   | Pan and zoom over UNBC. Tap a numbered badge or the building name next to it. Use **Fit campus** to restore the overview.                                                                                                                    |
| [Outdoor paths](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#unbc-paths) · [Northern Sport Centre](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#unbc-sport-centre)                                                                                                                                                | See the path network on the outdoor map or enter building 14 and identify the reception desk, gym facilities and access notice.                                                                                                              |
| [Choose a floor](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#unbc-floor-picker)                                                                                                                                                                                                                                                | The checkmark starts on **Campus outdoors**. Choose Basement or a floor in the Main building. Dismiss by tapping outside the popover or pressing Escape.                                                                                     |
| [Campus](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#open-unbc) · [Floor 2](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#unbc-floor-2) · [Plan view](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#unbc-flat)                                                                                       | Switch between 3D and plan. Tap a room, clear the selection and use **Fit floor**. The angle button names the view it will switch to.                                                                                                        |
| [Map information](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#unbc-info) · [Campus sources](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#unbc-sources)                                                                                                                                                           | Review the current renderer, change display settings, or switch on **Show outdoor paths**. Slope colours use available LidarBC measurements. They do not establish accessibility.                                                            |
| [Campus basemap credits](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#unbc-credits) · [Explorer credits](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#map-credits)                                                                                                                                                | Open the attribution sheet for the current sources. Source links open outside the simulated phone. Close with **Cancel** or Escape.                                                                                                          |
| [Directions](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#unbc-directions) · [Route](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#unbc-route) · [Steps](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#unbc-steps) · [Follow](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#unbc-follow) | Start with the example trip. Inspect its endpoints and floor changes. The maneuver card takes the place of the upper controls as you step through the route.                                                                                 |
| [Layers](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#layers)                                                                                                                                                                                                                                                                   | Turn on **3D terrain**. Field waits for decoded elevation, tilts the camera, and adds Mapterhorn to the credits. Turn it off to return to the flat map. The UNBC floor tilt is independent of terrain.                                       |

A direct link starts a fresh session, opens the parent screen and activates the same controls a person would use. A real tap, keypress or scroll during navigation cancels the remaining steps. The guide pictures are reference captures. The live map loads data when you open it.

### Touch targeting

For tappable map layers, [the bridge](pgmaps/source-hit.js) follows [MapLibre iOS](https://github.com/maplibre/maplibre-react-native/blob/3b81dc7ea3c7ffd20318e559d6692aa7caec8e8e/package/ios/components/sources/MLRNSource.m#L12) and checks a 44-point square centred on your tap. This reaches 22 CSS pixels on each side at any screen density. PGMaps narrows the search to 5 points per side for UNBC floor plans and 10 for Mini map trails. Building badges and name labels have their own buttons.

When several sources match, [the source with the highest layer](https://github.com/maplibre/maplibre-react-native/blob/3b81dc7ea3c7ffd20318e559d6692aa7caec8e8e/package/ios/components/map-view/MLRNMapView.m#L627-L655) wins. PGMaps receives the matching features and the original tap coordinates. Zoom in to separate nearby places or paths.

On Floor 1, open **Map information** and turn on **Use WebGL for 3D floors**. When the local floor model appears, the outdoor building layer gives up its tap handler so PGMaps can identify the room on the model. Turn the switch off to return to the regular MapLibre floor.

### Trails and wildlife

PGMaps includes [Sample loops](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#sample-loop), a small map of eight fictional trails. Choose a different loop or open the list of trails to see its route. The planner reads the sample archive in memory. The distances and elevation profiles belong to the example.

In [Mini maps](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#mini), tap **Open ZIP** to choose a PGMaps package from the device. A [worker](pgmaps/mini-worker.js) validates the package. The [local reader](pgmaps/mini-local.js) supplies tile ranges and an optional search index to Field. This map is temporary. It can show its own features, trail data, legend and table. Online street tiles, weather and location stay off for the local map. The surrounding app can still load its usual public maps. A shared link prompts you to save the ZIP first. The web preview never fetches the pasted URL.

On a mini map, the legend looks at features currently drawn on screen. The trail profile reader can also request [loaded vector tile geometry](pgmaps/source-ref.js) by layer and feature ID. It needs the individual pieces even when a display filter hides a line. For eligible trails without a packaged profile, PGMaps first checks that the data covers the trail. It can then send points along the line to Open-Meteo for an elevation estimate. A short fragment or an empty tile set cannot supply a complete profile.

In [Wildlife collisions](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#mode-wars), open the map legend and turn on **Ungulate winter range**. This downloads the provincial boundary data. The [browser reader](pgmaps/winter-range-loader.js) feeds PGMaps’ own overlap calculations while it decodes the polygons. Leaving this map releases the temporary file.

### Privacy and connectivity

**Centre on me** requests a single position after **Use location** on the main map or in the foreground campus view. The browser may ask for permission as well. The camera uses the coordinates without creating a PGMaps location record or updating the global Expo location service. Switching away invalidates a pending response. The tile provider can infer which map area you view. Location requires a secure context and a browser that supports geolocation.

The street basemap, visitor data and elevation tiles use network requests. The app bundle includes the UNBC grounds. Satellite maps keep their imagery visible. A missing elevation source retains the flat map. Offline download packs, device tracking, native sharing and live survey collection remain outside the browser preview.

## Where the map comes from

- [Field](https://github.com/ahzs645/PGMaps/tree/3e16038e0cd08efbf9a606e65b53349031cad7f9/apps/mobile) owns the React Native screens, indoor visitor model, floor geometry, directions, data and navigation. [Setup](setup.sh) checks out that revision and its dependencies. The historical comparison build uses its own source tree.
- The campus map is PGMaps’ own, with its [renderer](https://github.com/ahzs645/PGMaps/blob/3e16038e0cd08efbf9a606e65b53349031cad7f9/apps/mobile/src/indoor/CampusLayers.tsx) and [label layout](https://github.com/ahzs645/PGMaps/blob/3e16038e0cd08efbf9a606e65b53349031cad7f9/src/pages/dev-indoor-maps/campusLabels.ts). [The campus adapter](pgmaps/campus-loader.js) changes three things for a browser. It asks before using your location, frames the outdoor map as the phone does, and leaves taps to the 3D floor when that covers the buildings. It checks its source anchors at build time.
- [Ground geometry](https://github.com/ahzs645/PGMaps/blob/3e16038e0cd08efbf9a606e65b53349031cad7f9/apps/mobile/src/indoor/grounds.ts) puts the campus road and site files directly in the bundle. PGMaps’ [label anchor](https://github.com/ahzs645/PGMaps/blob/3e16038e0cd08efbf9a606e65b53349031cad7f9/apps/mobile/src/maps/labelAnchor.ts) finds the first road label in the style. The ground styles place grass, trees, parking, roads, markings and extra building outlines under road labels. Zooming in exposes finer parking detail.
- [MapLibre GL JS](maps.jsx) owns the browser canvas. It implements the React Native source, layer, marker, camera, image and compass calls. A style reload waits for the replacement style before reattaching custom sources. [Feature selection](pgmaps/source-hit.js) respects hit areas per source and the draw order of its registered layers. A matching room or path can open the same PGMaps views as a list selection.
- [Terrain](pgmaps/terrain.js) uses the app’s [Mapterhorn](https://mapterhorn.com/attribution) Terrarium raster source. A decoded tile covering the camera centre distinguishes sea level from a pending elevation. Software rendering has a longer first-frame timeout. The browser does not supply the native forest instance renderer.
- [Map credits](controls/attribution.jsx) follow the visible sources and keep the full provider URLs. In the viewer each map shows its own, as in the app. The page with both apps side by side shows them below the phone, and the preview then leaves its own out. The information sheet preserves the app’s provider wording. MapLibre Native iOS refers to the mobile origin of the control. The web canvas runs GL JS.
- [Export](pgmaps/lab-export.js) connects the source app’s Lens capture and PDF renderer to an in-browser preview and download. The browser handles files and decides where they go. A missing map, unrendered layer or blocked canvas can prevent export.

### Resizing a map

Switching from portrait to landscape can leave the old camera padding taller than the resized map. GL JS 5.15 adds those retained insets to the next bounds calculation. [The adapter](maps.jsx) replaces unusable insets on the affected axis and fits the map in one motion. It preserves the bearing, offset and animation. See the [camera comparison](research/maplibre-prior-art.md#fitting-bounds-after-rotation) for the native behavior and the [regression tests](research/walk/pgmaps-camera.test.js) for the viewport sizes.

### Ski Hills

Open [Revelstoke](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#open-ski-hills) and expand **Map options and credits**. Under terrain analysis, choose **Slope angle (avalanche terrain)**. Switch to **Custom filter**, then lower **Minimum slope** from 35° to 15° to see the highlighted area grow. These overlays describe the terrain and do not predict avalanche conditions.

Field generates a PNG from the hill's elevation grid for each filter. The [image source bridge](pgmaps/image-source.js) snapshots the [temporary cache file](memory-files.js) and gives GL JS a revocable key. The map keeps the existing raster and its position below the boundary while the replacement decodes. A new choice, style change or closed map invalidates a pending decode. No file path enters the map style.

[Ride The Last Spike](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#ski-last-spike) · [Pause](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#ski-last-spike-paused) · [Ride options](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#ski-last-spike-options) · [Expanded options](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#ski-last-spike-expanded)

In [Revelstoke](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#open-ski-hills), **Free ride** starts on Greenhorn, an easy run. To ride The Last Spike from its top, open **Find runs and lifts**, choose **The Last Spike**, then **Ride this run**. Use the three dots to open Ride options. Tap the grabber to expand the panel and set the weather. The [ride guide](pgmaps/RIDE.md) explains the two starts, mini-map, terrain data, touch controls and settings.

## Compare a phone capture

The reference is a 402 by 874 point portrait screen at 3×, with Campus outdoors selected and the floor menu open. A Floor 1 capture has different ground features and camera position. The expected menu frame is x 28, y 183, width 260 and height 350. The six row centres are at 245, 289, 333, 377, 421 and 465 points. The 100 m scale covers about 54 points. Northern Sport Centre’s badge centres near (222, 586). The camera uses the current viewport and control insets, so smaller screens and landscape have different results.

Building badges, names and controls use [shared measurement](controls/typography.js). On an Apple platform the system stack can supply San Francisco. Elsewhere the public preview uses the bundled Inter fallback. The private review can load a reference font locally. MapLibre draws room labels and cluster counts separately with Noto Sans glyphs from the map style. Neither the phone screenshots nor the private font files are part of the public build. Time, system indicators, text antialiasing, symbol artwork and backdrop filtering can differ across devices.

The browser draws the control layer and map independently. The floor menu uses its anchor’s actual location, a scrolling list, and sampled glass where backdrop filtering is unreliable. UIKitWeb registers a newly displayed button before handling a first tap, even if its dialog had zero size on mount. The [first-press test](test-uikit-button.js) covers this timing case.

## Reproduce the checks

The [sample trail check](test-map-trails.js) uses the loaded PMTiles archive. It filters Pine Bend out of the visible map, checks that the same line geometry is still available from the source and confirms that a nonexistent trail ID returns no results. The [winter range check](test-winter-range.js) follows the data download through the map legend and year filters. It checks layer order, overlap counts and reuse of the same indexed polygons after toggling. Totals can change when the source data changes.

The [directions and credits check](test-map-linking.js) intercepts the final browser action. It checks cancellation, a failed open and the Apple Maps, Google Maps, terrain and font destinations without sending coordinates to those sites. In an ordinary session, choosing a directions provider opens a browser tab and shares the destination with that provider.

The [attribution test](test-attribution.js) opens the actual map information buttons, resizes the sheet from a small phone to a tablet and checks the canvas behind the glass. In WebKit the resize can paint without emitting another map-wide idle event. In that case the test requests a fresh frame and checks its size, the stationary camera, the absence of a loading indicator, a quiet interval and both basemap and overlay features. A new style must still finish its first draw. The results file records each of these conditions.

Follow the [build instructions](README.md). With the rebuilt site served on port 4677 and Chromium installed, run

```sh
export PAGES_URL=http://127.0.0.1:4677/
npm test
npm run test:uikit-button
npm run test:maplibre -- outdoors campus terrain
npm run test:map-linking
npm run test:map-trails
npm run test:mini-local
node scripts/apps/test-story-retry.js
npm run test:winter-range
npm run test:ski-overlay
npm run test:attribution
npm run test:credit-hosts
npm run test:pgmaps-returns
npm run test:pgmaps -- unbc-library-desk
PGMAPS_CAPTURE_SCALE=3 PGMAPS_AUDIT=1 npm run test:pgmaps -- unbc-floor-picker
```

The [local file test](test-mini-local.js) checks cancellation, a pasted link, a damaged file and the upstream eight-trail ZIP with network access blocked. The [Prague comparison](test-story-retry.js) interrupts one layer request in a local build. It checks the real Retry button, drags the map divider and returns to Story. The [browser adapter](pgmaps/story-loader.js) keeps the covered article mounted but inert in Full map so it cannot intercept the divider or Retry.

Change `PAGES_URL` to check another deployment. Set `CHROME_PATH` if Chromium is outside the default search path. Slow software-rendering hosts can set `PGMAPS_TEST_SCALE` from 1 to 6 for driver timeouts. The map check writes screenshots and a JSON report to `dist/maplibre` or `MAPLIBRE_OUT`. It records the camera, rendered features, credits and response codes. It cancels the location prompt without reading the device position.

Run `MAPLIBRE_DPR=3 npm run test:maplibre -- outdoors` for the 402 × 874 point comparison. In `results.json`, compare `exposure` for `outdoors-menu` and `outdoors-open`. The [marker check](pgmaps/marker-exposure.js) excludes panel rectangles and measures light and dark paint in square CSS pixels from each PNG. In a 1× Chromium capture the picker left 46% of Weller Library, 52% of McCaffray Hall and 68% of Health Sciences Centre exposed. Those fractions vary with fonts. The test requires both the 14 badge and Northern Sport Centre name to remain fully exposed with contrasting paint. It checks which control would receive a tap at each centre after dismissal because the open picker intercepts taps even outside its visible panel.

The [desk shortcut](research/shortcuts.js) uses the campus search field and chooses the matching directory result. The [guide test](pgmaps/test-library-desk.js) checks that search has closed, the place card shows **05-136** and **Floor 1 · Library Services Desk**, and **Start here** is available. After capturing the selected desk it taps **Clear place** and checks that Floor 1 is still open.

Run `npm run test:maplibre -- mesh` separately to exercise the optional local WebGL floor model. It requires WebGL 2. The check locates the same desk on Floor 1, switches renderers, waits for the new drawing to paint and taps the desk on the map. It then restores the regular 3D floor with that room still selected.

The [ski overlay check](test-ski-overlay.js) taps those three menu choices and saves the decoded images, map frames and measurements under `dist/maplibre/ski-overlay` or `MAPLIBRE_OUT`. It checks that the source and layer stay in place and the wider mask appears in the rendered map at the same camera position. The [pinned data test](../../test/map-file-image.test.js) checks the underlying 358 × 304 Revelstoke grid. The two custom filters highlight 742 and 2,955 cells respectively. Screen pixel counts vary with zoom and resolution.

With Playwright WebKit installed, run `npm run test:webkit-map-image` to check image decoding and object URL cleanup locally. Set `WEBKIT_PATH` to use a custom Playwright WebKit executable. This small test uses a canvas with known pixels and does not start Field.

[Navigation coverage](research/walk/pgmaps-edges.md) distinguishes possible stack transitions from the subset exercised by touches. [Prior work](research/maplibre-prior-art.md) links the source implementations that informed the bridge.
