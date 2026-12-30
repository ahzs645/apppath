# Scrolling in a web phone

[Maps](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#maps) · [Explorer](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#results) · [Saved](https://projects.ahmadjalil.com/apppath/AppPath-Views.html#saved)

The iPhone and desktop browser reserve different amounts of space for scroll indicators. On a system with classic scrollbars, a 402-point phone in AppPath could lose 15 points at its outer edge. A second scroll container inside Maps could lose another 15. Explorer also showed an opaque track over the sheet. Chromium's default headless configuration hid the bars in the earlier test captures.

## What the reference shows

The supplied iPhone captures are 1206 × 2622 pixels, or 402 × 874 points at 3×. In the stills, Explorer and Saved use the full width with no permanent track. The expanded Explorer sheet starts 62 points below the screen edge. Its three groups begin around y = 184, 535 and 719. Saved starts its two groups around y = 182 and 480. A plain action occupies about 56 points and a two-line action about 74. The [list styles](controls/pg-lists.css) retain flexible heights for wrapping and leave the floating medium sheet alone.

Two supplied Reference network recordings show another implementation of the same interaction. Both contain a CanvasKit Graphite WebAssembly renderer with JavaScript bindings for scroll-indicator geometry and events. One also exposes a compatibility layer for horizontal and vertical visibility, insets, style and flashing an indicator. The assets support drawing a temporary thumb over content. A recording of resource requests cannot establish the exact duration, spring curve or rendering path of a particular drag.

| Static evidence | First recording | Second recording |
| --- | ---: | ---: |
| Entries labelled `application/wasm` | 138 | 285 |
| Labelled bodies starting with the WebAssembly magic bytes | 72 | 219 |
| Captured modules declaring a producer | 0 | 2, both Clang |

Some responses were empty or encoded. The counts describe recorded requests and available bodies. They do not count apps or independent processes. Separate evidence includes Swift runtime assets, Emscripten and C++ runtime references. No reliable Rust compiler or wasm-bindgen marker was found in the inspected renderers. A lone case-insensitive `rustc` substring spans two adjacent words in a dictionary. A stripped module may omit its compiler information.

Only the observations belong in this repository. The archives can contain private request data. Do not serve or replay them as site assets.

## What AppPath does

Swift compiled to WebAssembly hosts UIKitWeb. PGMaps' Expo interface runs through React Native Web and the geographic layers render with MapLibre GL JS. TCGer's Swift build also uses WebAssembly. The status of each renderer is tracked in the [lab comparison](../../RENDERERS.md).

- [Device styles](controls/device.css) remove the desktop track inside the phone and keep the outer map viewport still. Browser scrollbars remain available in the surrounding catalogue and in forced-colors mode.
- [Scroll indicators](controls/scroll-indicators.js) listen passively for real scroll events. A three-point thumb follows the active list or sheet, leaves room for the tab bar, shortens at WebKit's overscroll limits and fades after the last scroll. The thumb cannot capture a tap. Reduced motion disables the fade animation.
- [The bounce](controls/scroll-bounce.js) stretches a list past its edge in desktop Chromium, which has no overscroll of its own inside a page. Safari keeps its native one. The scroll indicator shortens with the stretch.
- [Scroll views](controls/scroll.jsx) respect explicit requests to hide an axis. Vertical lists retain browser momentum and keyboard navigation. The Expo toolbar's list is focusable in WebKit. The reader's horizontal chapter gesture stays independent.
- These dimensions and fade timings are browser approximations. Apple devices can use their installed system font. Other public clients use Inter. The pinned Saved page searches favourites and downloads and uses that wording in the search hint.

## Reproduce

Serve the assembled Pages output, then run the [scroll test](test-ios-scroll.js). Set `CHROME_PATH` or `WEBKIT_PATH` for a custom browser executable.

```sh
PAGES_URL=http://127.0.0.1:4677/ npm run test:ios-scroll
PAGES_URL=http://127.0.0.1:4677/ npm run test:ios-scroll -- --webkit
```

The test leaves Chrome's scrollbar enabled. It records the content width and the actual scroll position, checks the edge indicator and waits for it to disappear. It uses wheel and keyboard input in both browsers and a touch swipe in Chromium. The JSON and screen captures go under `dist/scroll` by default. A reference screenshot alone cannot prove that the list still scrolls.
