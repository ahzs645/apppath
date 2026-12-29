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

## Data and failure modes

- [The host build](../host.js) checks both hill packages against PGMaps' file hashes. GitHub Pages serves the twelve Revelstoke files from the same site's `lab/pgmaps-web/assets/hills/revelstoke/`. Keep the repository prefix. A cold page needs those files reachable. The [private player](../research/player.js) resolves the same files from its embedded archive. Use HTTPS or loopback for browser SHA-256 verification.
- Missing, corrupt or blocked files expose **Try online** and **Back to trail map**. Online retry reads the pinned package from `raw.githubusercontent.com` and requires connectivity and CORS permission. The separate trail map can lose online labels, satellite imagery or relief offline.
- [Hart's renderer](https://github.com/ahzs645/hart-ski-hill/blob/fb8fd136023233b9b58d4a59156f05483c442d8a/src/game/rideView.ts) draws the packaged terrain, runs, lifts and trees. Its rotating mini-map spans 250 m at a device scale capped at 2. [Upstream windowing](https://github.com/ahzs645/hart-ski-hill/blob/197dfe39712c9b68f26ba55bb62df2827a7b55fa/src/game/minimapWindow.ts) retains a whole map up to six million pixels. For Revelstoke it reuses a 1,024 × 1,024 region until the rider approaches its edge. At 2× this reduces the backing image from 247 MiB to 4 MiB of RGBA pixels. The hill, terrain layers and 3D renderer require additional memory.
- Three.js needs WebGL. [Software rendering](software-ride.js) reduces resolution and shadows and limits outstanding frames. Startup and screenshots can be slow under CPU contention. **Loading forest models…** is specific to the optional online renderer.

Run `node --test test/ride-*.test.js` after setup. The browser check `npm run test:ride` exercises Free ride. Use `npm run test:ride -- --last-spike` to select the photographed run from the trail list. This test starts in a fresh browser profile and chooses skis through Ride options if needed.
