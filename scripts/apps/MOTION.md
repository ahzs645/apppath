# Motion and glass in the web phone

Open [Explorer](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#results) and click the search field on a desktop. Press Escape once to hide the keyboard, then again to return to the map. In [Search Explorer](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#search), try dragging the grabber slowly, then flicking it toward the top. Drag down to close it.

For the glass controls, open the [UNBC floor menu](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#unbc-floor-picker). Choose **Campus outdoors** and pan the map under the controls. Hold down a tab and scrub across the bar. Try turning on Reduce Motion and compare the same interactions.

## What the two Reference recordings establish

Both supplied network archives contain JavaScript, a CanvasKit rendering bridge and WebAssembly modules. Their public function names distinguish resolving a spring from advancing it, sampling input velocity, dragging a sheet, moving a held selector, animating a slider, processing a navigation gesture and responding to the motion preference. They also distinguish capturing a backdrop, invalidating changed areas, blurring, drawing a glass edge, morphing glass and applying its tint. The material code refers to a rounded rectangle normal, light direction, edge highlights, clear rims and the foreground.

Both have a keyboard configuration with mass 1, stiffness 555.0265, damping 47.118 and duration 383.3 ms. Those values yield a damping ratio very close to 1. This is the profile used for the desktop keyboard here. A recording of network responses cannot tell us which parameters ran for every gesture. There is no timing trace of a finger moving through the iPhone screenshots. The other curves, surface response and fallback effects are our own approximations. No captured renderer, shader, private request or Apple font ships with these changes.

See [scrolling](SCROLLING.md) for the compiler evidence, scrollbar issue and iPhone measurements. The host uses Swift compiled to WebAssembly, browser JavaScript and CSS. The PGMaps map is rendered with MapLibre GL JS. TCGer supplies its own Swift views. The two previews share some controls, including the desktop keyboard and tab materials.

## Motion

[The spring implementation](controls/motion.js) solves the damped oscillator for elapsed time. It samples at intervals of at most 8 ms and supplies a CSS `linear()` easing curve to the browser. The last point lands directly at the target. Browsers without that syntax use cubic Bézier fallbacks. Durations describe the full travel at rest.

| Surface | Time | Damping ratio | Behaviour |
| --- | ---: | ---: | --- |
| Desktop keyboard | 383.3 ms | ≈1 | Follows the recorded configuration. Touch phones use the system keyboard. |
| Map sheets | 410 ms | 0.96 | Follow the handle and settle toward a permitted height. |
| Tab selector | 380 ms | 0.72 | Follows the finger directly while scrubbing and rebounds slightly on release. |
| Navigation | 365 ms | 1 | Reveals the previous page more slowly than the top page moves. |
| Buttons and form thumbs | 285 ms | 0.68 | A small change in size marks contact and release. |
| Menus and alerts | 300 ms | 0.76 | Menus expand from the point of attachment. |

- [Sheets](controls/sheet.jsx) measure the current height on pickup. The last pointer samples determine whether a short drag is a flick. Holding still clears the velocity. A locked chapter strip can expand or collapse without being dismissed.
- [Navigation](controls/navigation.jsx) keeps the previous page inert while it is revealed. Reversing a swipe can cancel it. The app receives its Back action once the return commits.
- [The preview keyboard](controls/keyboard.js) uses a real editable field. During presentation the sheet fits the height currently available above the keyboard. During dismissal the outgoing surface stays mounted and inert. Reopening cancels its pending removal.
- [Horizontal scrolling](controls/scroll-momentum.jsx) forwards the end of a real scroll to the app. The gallery can update the current slide and the results table can snap to column groups while keeping the name column fixed. Nested vertical scrolling does not finish the horizontal gesture.

## Glass

[The material filter](controls/material.js) looks through to the live scene. A cached displacement field represents the curved surface. The centre stays frosted and the rim can retain more detail. The held tab selector opens a gap in the underlying bar to avoid sampling a twice-blurred image. [Lighting](controls/glass-optics.js) uses the same field to position two highlights along the curved edge. A raised selector samples red at a slightly different offset. Text and icons stay in front of the filtered backdrop.

Large sheets, the floor menu and small controls need different amounts of blur. WebKit and browsers without SVG backdrop sampling use a mix of [native blur and highlights](controls/glass-optics.css) and [scene sampling](controls/backdrop.js) where available. Stronger contrast and forced colors have separate styles. A browser compositing live map tiles, DOM content and a canvas will still differ from the phone. See [font comparisons](research/appearance.md).

## Checks

Serve the assembled [lab](README.md) and set `PAGES_URL` to its site root. The first command runs without a browser. The gallery and table tests require the pinned mobile checkout. Set `CHROME_PATH` and `WEBKIT_PATH` when using custom browser binaries.

```sh
node --test test/motion.test.js test/scroll-momentum.test.js
node --test test/scroll-momentum.browser.js test/glass-optics.browser.js test/navigation-motion.browser.js
node --test test/keyboard-motion.browser.js
export PAGES_URL=http://127.0.0.1:4677/
npm run test:ios-motion
npm run test:ios-motion -- --webkit
npm run test:ios-scroll
npm run test:material
node scripts/apps/test-controls.js
node scripts/apps/test-navigation.js
```

[The navigation test](../../test/navigation-motion.browser.js) interrupts a push with Back and edge gestures, checks that each action runs once and switches on Reduce Motion in the middle of a transition.

[The keyboard test](../../test/keyboard-motion.browser.js) returns focus to the search field partway through dismissal. It checks that the keyboard resumes from the current sheet edge, remains usable and stops moving when Reduce Motion is enabled.

[The motion test](test-ios-motion.js) pauses the browser animations and measures the real element rectangles at six fractions of the timeline. It checks the form edge against the keyboard, types through an on-screen key and observes both dismissals. It reopens the same sheet with Reduce Motion enabled. PNGs and measurements are written under `dist/motion` by default. These checks measure positions and interaction. Measuring frame rate requires a separate real-time run.
