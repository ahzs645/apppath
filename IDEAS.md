# Ideas and gaps

Reviewed December 30, 2026 from public documentation. Nothing here is built unless the table says so. The claims about other tools are their own and were not tested.

## Hot reload today

| Part                                     | Reloads on edit                                                         | State kept | What it would take                                                                                              |
| ---------------------------------------- | ----------------------------------------------------------------------- | ---------- | --------------------------------------------------------------------------------------------------------------- |
| [Playground](scripts/apps/PLAYGROUND.md) | Yes, a quarter of a second after typing stops                           | Yes        | One file only. Packages would need a module server.                                                             |
| TCGer and PGMaps, React Native           | No. [The bundler](scripts/apps/build.js) makes a production bundle once | No         | A development server that watches the pinned checkouts, builds with development React and applies React Refresh |
| TCGer, Swift                             | No. `npm run build:uikitweb`, then reload the page                      | No         | A local watcher that rebuilds and reloads. Keeping state would need new work in the Swift runtime.              |

## What others have

| Feature                                                   | Seen in                                                                                                                                                                                                   | AppPath                                                                                                             |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Hot reload from an app's own source                       | [Reference](https://example.com/docs/peach/ios/swift-apps) for Swift, which keeps `@State`                                                                                                                | Playground only                                                                                                     |
| Click an element to open its source line                  | [Radon](https://radon.swmansion.com/features)                                                                                                                                                             | No                                                                                                                  |
| Appearance, text size and orientation controls            | [Radon](https://radon.swmansion.com/features), [Xcode](https://developer.apple.com/documentation/xcode/interacting-with-previews-in-the-canvas), [Reference](https://example.com/docs/peach/device-state) | The phone follows the browser's appearance and accepts a scheme in code. The viewer has no control for any of them. |
| Variants side by side, such as light, dark and large text | [Xcode](https://developer.apple.com/documentation/xcode/interacting-with-previews-in-the-canvas)                                                                                                          | The lab compares renderers, not settings                                                                            |
| Simulated location and permissions                        | [Reference](https://example.com/docs/peach/device-state)                                                                                                                                                  | No                                                                                                                  |
| Network request list                                      | [Radon](https://radon.swmansion.com/features), [Reference](https://example.com/docs/peach/device-state)                                                                                                   | No                                                                                                                  |
| Record and replay a session                               | [Radon](https://radon.swmansion.com/features), [Reference](https://example.com/docs/peach/testing)                                                                                                        | Still captures, and the [app map](scripts/apps/ATLAS.md) replays taps                                               |
| Test flows written in Maestro                             | [Reference](https://example.com/docs/peach/testing)                                                                                                                                                       | Own scripts. The app map's paths could be exported as flows.                                                        |
| Notes pinned to an element                                | [Reference](https://example.com/docs/peach/guides/canvas)                                                                                                                                                 | No                                                                                                                  |
| npm packages in a browser editor                          | [RapidNative](https://expo.dev/blog/how-to-build-a-dev-server-in-the-browser), through a module CDN                                                                                                       | A fixed list                                                                                                        |

## Suggested order

1. **Hot reload for TCGer and PGMaps.** It saves time on every later change. The Playground already proves the refresh part.
2. **A device panel** for light and dark, text size, orientation and Reduce Motion, with the choices kept in the link.
3. **A variants view** that shows one screen in several settings at once. It builds on the panel.
4. **Record and replay.** Record taps in the phone, share them as a link and export them as a Maestro flow.
5. **Click to source.** It needs the development build from step 1.
6. **A network list and an offline switch.** PGMaps relies on live public data, so both would help find loading problems.

Reference is proprietary. Use its public documentation for ideas only, as the [motion guide](scripts/apps/MOTION.md#what-the-two-reference-recordings-establish) explains.
