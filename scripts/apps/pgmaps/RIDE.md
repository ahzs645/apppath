# Ski ride in the PGMaps preview

## Reach the upper start

Open `lab/pgmaps-uikit/?page=open-ski-hills` relative to the site root. In Revelstoke, select **Find runs and lifts**, **The Last Spike** (`ski-the-last-spike`), then **Ride this run** (`ski-ride`). Keep **Chase camera**. In **Ride options and map credits** choose **Switch to skis** if offered. Lighting varies with the selected weather and time.

The usual default is a snowboard. The adapter supports four named-run destinations that start the first embedded ride on skis when there is no saved choice. These are `ski-last-spike`, `ski-last-spike-paused`, `ski-last-spike-options` and `ski-last-spike-expanded`. The [gear helper](ride-gear.js) checks the ride iframe's parent and reads `hart-ski-gear`. A saved choice wins. If access fails the normal default applies. Only switching equipment in the simulator writes a preference.

[PGMaps chooses the highest mapped segment](https://github.com/ahzs645/PGMaps/blob/b861bd0c742815acb2d022b53928dec94282ca4c/src/pages/dev-ski-hills/joinWinterHill.ts) for a selected run. Both starts can display the same name. At 402 × 874 with a 62-point top inset, the north badge helps distinguish them.

| Start | Segment | Segment elevation | North badge (x, y) |
| --- | --- | ---: | --- |
| Ride this run | `run-373396460` | 2,224 m | (328, 152) |
| Free ride | `run-373396458` | 1,693 m | (342, 156) |

## Tutorial and controls

[Setup](field-sources.sh) checks Field's Hart revision and stages the [tutorial](https://github.com/ahzs645/hart-ski-hill/blob/197dfe39712c9b68f26ba55bb62df2827a7b55fa/src/game/rideSchool.ts), mini-map helper, matching RideView source and license. The [adapter](ride-school-loader.js) verifies each checksum again and takes only the matching methods. The historical build is unchanged.

At the upper start, stand still without braking for 1.5 seconds of simulation time to see **Set off**. Push up, then steer to advance from **Steer** to **Jump**. The simulator chooses touch or keyboard instructions and remembers dismissed tips for the session. [RideControl](ride-controls.tsx) sends the app's tap and hold events. The simulator owns steering, timers and the mini-map.

In the embedded phone, drag the [left stick](ride-stick.js) with the primary mouse button or pen tip. Start inside the circle, drag up to push, left or right to turn, and down to brake. Release to center the stick. Drag elsewhere on the slope to look around. Touch keeps the simulator’s wider left steering area. The keyboard also supports W, A, S, D and the arrow keys.

Tap **Switch** on the snow at low speed to turn around. The phone adapter keeps a brief Switch press until the next simulation step. In the air, the same button becomes **Grab**. Hold **Grab** or **Boost** for as long as needed. Hold **Jump** to charge and release to leap.

## Match a reference capture

The timer and speed live in the embedded ride document. The preview registers the app's font there and points the HUD at the same family. `test:pgmaps` checks both the timer's computed family and the loaded face inside that document.

To compare two captures with **Light · Now**, set the browser clock to a matching UTC timestamp. For example, with the site running on the default local port, use

```sh
PGMAPS_CAPTURE_TIME=2026-01-15T18:00:00Z PGMAPS_CAPTURE_DIR=dist/ride-noon \
  npm run test:pgmaps -- ski-last-spike
```

This only fixes the test browser's date. It leaves animation frames running. Compare the same run, gear, camera, weather and renderer. The live app uses the current time.

[PGMaps documents two skies](https://github.com/ahzs645/PGMaps/blob/125fe8ab9d2ff4c1beb94cf38fb18b33f5cfea97/docs/ski-hills.md#L926-L944) at the same sun angle. Three.js blends pink and gold into its morning sky, while SmartImposter draws a blue dome. [Field on iOS prefers SmartImposter](https://github.com/ahzs645/PGMaps/blob/125fe8ab9d2ff4c1beb94cf38fb18b33f5cfea97/apps/mobile/src/ski/rideEngine.ts#L7-L18) when online with usable WebGPU. The preview starts with Three.js on both hardware and software adapters. Check **Ride options and map credits → Renderer** for the active renderer or a fallback reason.

## Optional WebGPU renderer

To try SmartImposter, use a secure page with WebGPU, module workers and transferable canvases.

- In [The Last Spike](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#ski-last-spike), choose **Prefer SmartImposter** (**GPU** on narrow screens) and confirm **Restart ride**. This starts a fresh phone and resets progress. Reload, playback and shared links start with Three.js.
- On the trail map, open **Map options and credits** and enable **Prefer SmartImposter** before choosing a run. The choice lasts for the current trail map.

The app can keep a standby canvas while SmartImposter loads. The viewer checks the selected canvas and the app’s ready event. The browser test also checks pixels on the slope.

[The loader](ride-engine.js) checks the SHA-256 of PGMaps’ [release manifest](https://pgmaps.ahmadjalil.com/engines/smartimposter/engine-manifest.json) before trusting any file. The [Field overlay](https://github.com/ahzs645/PGMaps/tree/125fe8ab9d2ff4c1beb94cf38fb18b33f5cfea97) pins [SmartImposter f1c4c7e8](https://github.com/ahzs645/SmartImposter-WebGPU/tree/f1c4c7e87987ba19bfae69e112506def66709875). Each local module includes the verified [MIT notice](https://pgmaps.ahmadjalil.com/engines/smartimposter/LICENSE-SMARTIMPOSTER). WebAssembly, the model index and forest packs are also checked before use. The online files are requested from PGMaps without credentials or referrers, including in the private preview. A cold start can read up to 34 MB of graphics files. GPU memory and decoded textures are additional.

The browser gets 1.5 seconds to find an adapter and 15 seconds to fetch the verified modules. Each graphics request has a 30-second limit. PGMaps’ worker has 20 seconds to connect and 60 seconds to draw the first view after receiving the scene. Offline, blocked, changed or missing files and unsupported worker GPUs lead back to Three.js. A different published release requires a source review and a new manifest pin. Use `node --test test/ride-engine.test.js` to check the loader without network access.

On CPU-only machines, keep Three.js selected. A software WebGPU adapter can pass the browser check and still take several seconds per frame or miss the startup deadline. The preview uses the same startup limits on software and hardware. If a running ride is slow, reopen it with Three.js.

## Data and failure modes

- [The host build](../host.js) checks both hill packages against PGMaps' file hashes. GitHub Pages serves the twelve Revelstoke files from the same site's `lab/pgmaps-web/assets/hills/revelstoke/`. Keep the repository prefix. A cold page needs those files reachable. The [private player](../research/player.js) resolves the same files from its embedded archive. Use HTTPS or loopback for browser SHA-256 verification.
- Missing, corrupt or blocked files expose **Try online** and **Back to trail map**. Online retry reads the pinned package from `raw.githubusercontent.com` and requires connectivity and CORS permission. The separate trail map can lose online labels, satellite imagery or relief offline.
- If the worker stops and Three.js cannot initialize, the preview releases the worker and its canvas and shows a graphics error with **Back to trail map**. Downloading the same hill again cannot restore WebGL.
- [Hart's renderer](https://github.com/ahzs645/hart-ski-hill/blob/fb8fd136023233b9b58d4a59156f05483c442d8a/src/game/rideView.ts) draws the packaged terrain, runs, lifts and trees. Its rotating mini-map spans 250 m at a device scale capped at 2. [Upstream windowing](https://github.com/ahzs645/hart-ski-hill/blob/197dfe39712c9b68f26ba55bb62df2827a7b55fa/src/game/minimapWindow.ts) retains a whole map up to six million pixels. For Revelstoke it reuses a 1,024 × 1,024 region until the rider approaches its edge. At 2× this reduces the backing image from 247 MiB to 4 MiB of RGBA pixels. The hill, terrain layers and 3D renderer require additional memory.
- Three.js needs WebGL. [Software rendering](software-ride.js) reduces resolution and shadows and limits outstanding frames. Startup and screenshots can be slow under CPU contention. **Loading forest models…** is specific to the optional online renderer.

Run `node --test test/ride-*.test.js` after setup. The browser check `npm run test:ride` exercises Free ride. Use `npm run test:ride -- --last-spike` to select the photographed run from the trail list. This test starts in a fresh browser profile and chooses skis through Ride options if needed.

For a live WebGPU check, serve the current build at `http://127.0.0.1:4677/` or set `PAGES_URL` to the site root. Run `npm run test:ride -- --last-spike --smartimposter` with a WebGPU-capable Chromium. This opts into online graphics downloads. The check taps the actual renderer switch, rejects early downloads or a fallback, verifies the running worker and visible slope, then exercises the ride controls. Results and screenshots go to `dist/ride-webgpu/`.

For an isolated Linux display on a trusted loopback build, use `xvfb-run -a npm run test:ride -- --last-spike --smartimposter --swiftshader`. This opts into Chromium’s software Vulkan mode and restricts requests to the local site and PGMaps graphics inputs. Set `VK_ICD_FILENAMES` if the SwiftShader ICD is outside `/usr/lib/chromium/vk_swiftshader_icd.json`. The [headless compositor](https://github.com/visgl/luma.gl/issues/2874) needs an X display and a compatible Vulkan backend for visible WebGPU screenshots. A worker can draw an image while the browser still shows a blank canvas. The test checks the screenshot as well as the worker.
