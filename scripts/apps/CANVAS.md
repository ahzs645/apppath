# Two ways to draw the phone

The view browser has a **Page** and **Canvas** switch above the phone. Both run the same app. A link keeps the choice in `?renderer=skia`, and an app opened on its own takes `?ap-renderer=skia`.

|                    | Page                                                                                | Canvas                                                                          |
| ------------------ | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| What you see       | Page elements, SVG and native backdrop filters, and MapLibre's canvas               | One Skia canvas                                                                 |
| Glass              | [SVG displacement](controls/material.js) in Chromium, blur and highlights elsewhere | A Skia shader over the drawn scene, the same in every browser that can start it |
| Text               | The browser                                                                         | Glyphs drawn by the browser into a mask, tinted and placed by Skia              |
| Map and 3D widgets | Their own canvases                                                                  | The same canvases, copied into the Skia frame                                   |
| Extra download     | None                                                                                | CanvasKit, 7.5 MB, or 3 MB compressed                                           |

## How the canvas works

[CanvasKit](https://www.npmjs.com/package/canvaskit-wasm) is Google's Skia build (BSD-3-Clause). It draws everything inside the screen.

1. [The mirror](skia/mirror.js) reads the app's computed layout after each change, including embedded widgets and dialogs.
2. [The display list decoder](skia/display-list.js) paints the Swift views directly from the commands that UIKitWeb sends. Their own 2D canvases stay empty.
3. [The graphics layer](skia/graphics.js) draws text, pictures, shadows and glass. Nothing is drawn while the screen is still.

The page elements stay in the document, fully transparent. They take taps, scrolling, typing and focus, and screen readers use them. The [effects test](test-effects.js) hides the canvas and checks that nothing else is visible.

If Skia cannot start or fails while drawing, the phone returns to the page renderer.

## Limits

- Mesh gradients in Swift display lists are skipped.
- Every frame copies the map into Skia, so moving a map costs more than in page mode.
- A WebGPU widget needs its canvas copied while its frame is current.
- Slower without a GPU. Scrolling on a computer that rendered in software reached 5 frames a second in canvas mode against 21 in page mode for TCGer, and 10 against 33 for the Maps list. A real GPU has not been measured.
- Compared in desktop Chromium. It has not been run in WebKit or on a phone.

## Compare the two

Serve the [lab](README.md), then:

```sh
export PAGES_URL=http://127.0.0.1:4677/
node scripts/apps/test-effects.js
npm run compare:renderers -- uikit-home mode-explorer maps-filter
npm run compare:renderers -- --dark ski-hills
```

The comparison opens each catalogue view in both renderers, waits for its readiness check and writes both screenshots, a difference image and `scores.json` to `dist/renderers`. Text antialiasing accounts for most of the remaining difference. Two maps can also finish loading at different times.

## Compare with an iPhone

Put screenshots named after the catalogue view, such as `uikit-home.png`, in a folder outside Git and pass it:

```sh
npm run compare:renderers -- --references ~/iphone-shots --minimum 0.9 uikit-home
```

Each renderer is then also scored against the native picture. Take them on a phone 402 points wide, with the same data and appearance. A simulator can take them on a Mac with `xcrun simctl io booted screenshot uikit-home.png`. No native pictures are included here, so only page against canvas has been scored. Fonts differ from an iPhone on devices without Apple's system font.
