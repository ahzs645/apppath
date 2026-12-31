# Motion and glass in the web phone

The numbers and where they come from. [How to improve the interface](DESIGN.md) has the steps for changing them.

Open [Explorer](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#results) and click the search field on a desktop. Press Escape once to hide the keyboard, then again to return to the map. In [Search Explorer](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#search), try dragging the grabber slowly, then flicking it toward the top. Drag down to close it.

For the glass controls, open the [UNBC floor menu](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#unbc-floor-picker). Choose **Campus outdoors** and pan the map under the controls. Hold down a tab and scrub across the bar. Try turning on Reduce Motion and compare the same interactions.

## What the two Reference recordings establish

Both supplied network archives contain JavaScript, a CanvasKit rendering bridge and WebAssembly modules. Their public function names distinguish resolving a spring from advancing it, sampling input velocity, dragging a sheet, moving a held selector, animating a slider, processing a navigation gesture and responding to the motion preference. They also distinguish capturing a backdrop, invalidating changed areas, blurring, drawing a glass edge, morphing glass and applying its tint. The material code refers to a rounded rectangle normal, light direction, edge highlights, clear rims and the foreground.

Both have a keyboard configuration with mass 1, stiffness 555.0265, damping 47.118 and duration 383.3 ms. Those values yield a damping ratio very close to 1. This is the profile used for the desktop keyboard here. A recording of network responses cannot tell us which parameters ran for every gesture. There is no timing trace of a finger moving through the iPhone screenshots. The other curves, surface response and fallback effects are our own approximations. No captured renderer, shader, private request or Apple font ships with these changes.

Reference is proprietary. Its [license](https://example.com/legal/license), updated on December 29, 2026, forbids reverse engineering its WebAssembly, runtimes and libraries, and using the software to build a competing product. Treat the recordings as a list of what was requested. Take new behaviour from its public documentation, Apple's documentation, permissively licensed projects or measurements of an iPhone. Do not decompile or copy the recorded modules.

See [scrolling](SCROLLING.md) for the compiler evidence, scrollbar issue and iPhone measurements. The host uses Swift compiled to WebAssembly, browser JavaScript and CSS. The PGMaps map is rendered with MapLibre GL JS. TCGer supplies its own Swift views. The two previews share some controls, including the desktop keyboard and tab materials.

## Motion

[The spring implementation](controls/motion.js) solves the damped oscillator for elapsed time. It samples at intervals of at most 8 ms and supplies a CSS `linear()` easing curve to the browser. The last point lands directly at the target. Browsers without that syntax use cubic Bézier fallbacks. Durations describe the full travel at rest.

| Surface                    |     Time | Damping ratio | Behaviour                                                                                                                                |
| -------------------------- | -------: | ------------: | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Desktop keyboard           | 383.3 ms |            ≈1 | Follows the recorded configuration. Touch phones use the system keyboard.                                                                |
| Map sheets                 |   407 ms |             1 | Follow the handle and settle toward a permitted height. A throw of 1,000 points a second or more uses 0.8 and lands with a small bounce. |
| Tab selector               |   431 ms |          0.85 | Follows the finger directly while scrubbing and rebounds slightly on release.                                                            |
| Navigation                 |   325 ms |          0.94 | A page slides in, and the one below moves 30% aside and darkens.                                                                         |
| Buttons and form thumbs    |   285 ms |          0.68 | A small change in size marks contact and release.                                                                                        |
| Menus and alerts           |   300 ms |          0.76 | The glass of a button becomes its menu. Other menus and alerts expand from the point of attachment.                                      |
| Dismissed menus and alerts |  ≈230 ms |             1 | An inert copy shrinks away. The choice, focus and next alert do not wait for it.                                                         |

These follow the iOS 27.2 Simulator on an iPhone 17, read from the frames of recordings:

| Movement                        | iOS (response, damping) | AppPath       |
| ------------------------------- | ----------------------- | ------------- |
| A sheet opens                   | 0.34 s, 1               | 0.344 s, 1    |
| A sheet closes                  | 0.349 s, 1              | 0.35 s, 1     |
| A sheet goes up by its handle   | 0.314 s, 1.1            | 0.35 s, 1     |
| A sheet goes down by its handle | 0.286 s, 1.14           | 0.35 s, 1     |
| A search field takes the focus  | 0.256 s, 1.02           | 0.344 s, 1    |
| The search ends                 | 0.242 s, 1.04           | 0.349 s, 1    |
| A page slides in                | 0.326 s, 0.94           | 0.326 s, 0.94 |

- [A button's menu](controls/morph.js) follows measured steps: the glass draws together to a drop, swings out and settles. Closing goes the other way.
- [A tapped tab](controls/tabs.jsx) lifts its lens past the edge of the bar for 300 ms while it glides. A sheet at full height stays where it is when the keyboard comes.
- The information button of the map opens a glass bubble beside it, without darkening the map. A press outside closes it.

The way back of a page by its Back button was not recorded on iOS. It uses the same spring.

- [Springs](controls/springs.js) accept the three forms used by Apple's APIs: duration and bounce, response and damping fraction, or mass, stiffness and damping. Use them to copy a value from a Swift source into a profile. The tests check the worked examples in Apple's [Spring reference](https://developer.apple.com/documentation/swiftui/spring).
- Pulling a sheet past its last detent, or a locked sheet below its first, meets increasing resistance. This is the published scroll view formula with a constant of 0.55. The room left above the sheet is the limit.
- The tab lens and slider thumb lengthen by up to 20% with the speed of the finger and recover when it rests. Apple [describes](https://developer.apple.com/videos/play/wwdc2025/284/) UIKit sliders stretching as they move. The amount is our own. A released tab lens keeps the finger's speed.
- [Haptics](controls/haptics.js) from PGMaps' `expo-haptics` and TCGer's Swift code use the browser's vibration motor, where it has one. Safari and desktop browsers have none. [The phone frame](views/feedback.js) shows every one of them as arcs with its name, and a soft dot follows each touch. The touch button above the phone hides both. The pattern lengths are approximations.
- [Lists bounce](controls/scroll-bounce.js) past their edges in desktop Chromium, for a wheel or trackpad. The pull uses the 0.55 formula and a critically damped return. Swift lists do the same inside UIKitWeb. Reduce Motion turns both off.
- TCGer's tab bar shrinks to the selected tab on scrolling down and returns on scrolling up, at the top, or with a tap. Its scroll edges blur and fade the content behind the bars.
- [Sheets](controls/sheet.jsx) measure the current height on pickup. The last pointer samples determine whether a short drag is a flick. Holding still clears the velocity. A locked chapter strip can expand or collapse without being dismissed.
- [Navigation](controls/navigation.jsx) keeps the previous page inert while it is revealed. Reversing a swipe can cancel it. The app receives its Back action once the return commits.
- [The preview keyboard](controls/keyboard.js) uses a real editable field. During presentation the sheet fits the height currently available above the keyboard. During dismissal the outgoing surface stays mounted and inert. Reopening cancels its pending removal. It starts with a capital where the field asks for one, and a search field has a magnifier key that waits for a word. TCGer's Swift fields don't say what they want, so they start small.
- A tap on a sheet's search field raises the sheet to its full height, as on iOS. The field takes the place of the bar, with a cross beside it that brings back the former height.
- [Horizontal scrolling](controls/scroll-momentum.jsx) forwards the end of a real scroll to the app. The gallery can update the current slide and the results table can snap to column groups while keeping the name column fixed. Nested vertical scrolling does not finish the horizontal gesture.

## Glass

[The material filter](controls/material.js) looks through to the live scene. A cached displacement field represents the curved surface. The centre stays frosted and the rim can retain more detail. The held tab selector opens a gap in the underlying bar to avoid sampling a twice-blurred image. [Lighting](controls/glass-optics.js) uses the same field to position two highlights along the curved edge. A raised selector samples red at a slightly different offset. Text and icons stay in front of the filtered backdrop.

Large sheets, the floor menu and small controls need different amounts of blur. WebKit and browsers without SVG backdrop sampling use a mix of [native blur and highlights](controls/glass-optics.css) and [scene sampling](controls/backdrop.js) where available. Stronger contrast and forced colors have separate styles. A browser compositing live map tiles, DOM content and a canvas will still differ from the phone. See [font comparisons](research/appearance.md).

## Compared with other implementations

| Behaviour                    | Reference, from its public documentation                                     | swiftui-web at `46bd840`                                                                                   | AppPath                                                                                       |
| ---------------------------- | --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Spring parameters            | [Three Apple forms](https://example.com/docs/peach/react-native/peach-kit) | SwiftUI forms and the smooth, snappy and bouncy presets. No UIKit property animator or `CASpringAnimation` | Three Apple forms                                                                             |
| Animation clock              | Native drivers on a separate worker                                         | Swift, drawn to a canvas                                                                                   | CSS and Web Animations in the browser                                                         |
| Rendering                    | Skia through CanvasKit, with no DOM inside the screen                       | Canvas                                                                                                     | DOM, SVG filters and MapLibre, or [one Skia canvas](CANVAS.md) over transparent page elements |
| Haptics                      | Vibration, with each tap also shown on the device frame                     | SwiftUI `sensoryFeedback` is accepted without effect. UIKit's feedback generators are empty                | Vibration, and shown on the phone frame, for both apps                                        |
| Scrolling past an edge       | Scroll physics in the shell worker                                          | UIKit's `UIScrollView` bounces under a finger. SwiftUI lists only pull to refresh                          | Native in Safari. Added for desktop Chromium and Swift lists                                  |
| Tab bar minimizing on scroll | Not found in the pages read                                                 | `tabBarMinimizeBehavior` is accepted and ignored                                                           | Added to the Swift build                                                                      |
| Scroll edge effects          | Not found in the pages read                                                 | `scrollEdgeEffectStyle` is accepted and ignored                                                            | Added to the Swift build                                                                      |

[Wave](https://github.com/jtrivedi/Wave) (MIT) is a useful reference for handing a gesture's velocity to a spring, projecting where a flick will land and rubber banding. For glass, [liquid-dom](https://github.com/andrewprifer/liquid-dom) and [liquid-glass-studio](https://github.com/iyinchao/liquid-glass-studio) render with WebGPU or WebGL. Neither has been tested over a live MapLibre map here.

[UiUi](https://github.com/ktiays/UiUi/tree/02fb4205e49ebdb05eb595f1b6b293a667ec7e55) (MIT) rebuilds UIKit in C++ for the browser and phones. It reached the same 0.55 edge resistance and the same 3-point scroll indicator, 3 points from the edge, on its own. AppPath takes these values from it, without its code:

- a list returns from its edge with a response of 0.575 seconds, in the page and in Swift
- the sheet spring has mass 3 and stiffness 1000, which settles within 3 ms of the time used here before
- the tab selector has a response of 0.4 seconds and a damping ratio of 0.85
- a switch is 63 × 28 points, its thumb and the slider's are 37 × 24, and holding one lifts it to 1.55 times that size
- a scroll indicator is at least 36 points long, or 7 when pulled past an edge

They are that author's estimates. No iPhone was measured to confirm them.

The tab bar, edge effects, bounce and haptics of the Swift build are [a patch](uikit/patches/ios-effects.patch) that [the build](build-uikit.sh) applies to the pinned UIKitWeb checkout. It carries its own tests. The curves and distances follow Apple's documentation where it gives any and are approximations elsewhere, because no iPhone was measured for them.

## Checks

To see an animation as a row of pictures, use [`npm run frames`](DESIGN.md#see-an-animation).

Serve the assembled [lab](README.md) and set `PAGES_URL` to its site root. The first command runs without a browser. The gallery and table tests require the pinned mobile checkout. Set `CHROME_PATH` and `WEBKIT_PATH` when using custom browser binaries.

```sh
node --test test/motion.test.js test/springs.test.js test/scroll-band.test.js test/scroll-momentum.test.js
node --test test/scroll-momentum.browser.js test/glass-optics.browser.js test/navigation-motion.browser.js
node --test test/keyboard-motion.browser.js test/keyboard-keys.browser.js test/ios-feel.browser.js
export PAGES_URL=http://127.0.0.1:4677/
npm run test:ios-motion
npm run test:ios-motion -- --webkit
npm run test:ios-scroll
npm run test:material
node scripts/apps/test-effects.js
node scripts/apps/test-controls.js
node scripts/apps/test-navigation.js
```

[The navigation test](../../test/navigation-motion.browser.js) interrupts a push with Back and edge gestures, checks that each action runs once and switches on Reduce Motion in the middle of a transition.

[The feel test](../../test/ios-feel.browser.js) pulls a sheet past both limits, checks that the held tab lens is centred under the finger on every tab, measures its stretch and dismisses an alert with and without Reduce Motion.

[The keyboard test](../../test/keyboard-motion.browser.js) returns focus to the search field partway through dismissal. It checks that the keyboard resumes from the current sheet edge, remains usable and stops moving when Reduce Motion is enabled. [The key test](../../test/keyboard-keys.browser.js) checks the capitals and the search key.

[The motion test](test-ios-motion.js) pauses the browser animations and measures the real element rectangles at six fractions of the timeline. It checks the form edge against the keyboard, types through an on-screen key and observes both dismissals. It reopens the same sheet with Reduce Motion enabled. PNGs and measurements are written under `dist/motion` by default. These checks measure positions and interaction. Measuring frame rate requires a separate real-time run.
