# Ideas and gaps

Reviewed December 30, 2026 from public documentation. The claims about other tools are their own and were not tested.

## What others have

| Feature                                        | Seen in                                                                                                                                                                                                              | AppPath                                                                                            |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Hot reload from an app's own source            | [Reference](https://example.com/docs/peach/ios/swift-apps) and [SwiftPeek](https://github.com/Michalogene/swiftpeek) for Swift, both of which keep `@State`                                                          | [Yes](scripts/apps/HOT-RELOAD.md). React Native keeps state. Swift is compiled again and loses it. |
| Click an element to open its source line       | [Radon](https://radon.swmansion.com/features)                                                                                                                                                                        | [Yes](scripts/apps/TOOLS.md#code). Exact for PGMaps, a best match by words for Swift               |
| Appearance, text size and orientation controls | [Radon](https://radon.swmansion.com/features), [Xcode](https://developer.apple.com/documentation/xcode/interacting-with-previews-in-the-canvas), [Reference](https://example.com/docs/peach/device-state), SwiftPeek | [Yes](scripts/apps/TOOLS.md#device), with Reduce Motion                                            |
| Variants side by side                          | [Xcode](https://developer.apple.com/documentation/xcode/interacting-with-previews-in-the-canvas)                                                                                                                     | [Yes](scripts/apps/TOOLS.md#side-by-side), with taps repeated on every phone                       |
| Network request list                           | [Radon](https://radon.swmansion.com/features), [Reference](https://example.com/docs/peach/device-state)                                                                                                              | [Yes](scripts/apps/TOOLS.md#network), with an offline switch                                       |
| Record and replay a session                    | [Radon](https://radon.swmansion.com/features), [Reference](https://example.com/docs/peach/testing)                                                                                                                   | [Yes](scripts/apps/TOOLS.md#record), as a link                                                     |
| Test flows written in Maestro                  | [Reference](https://example.com/docs/peach/testing)                                                                                                                                                                  | Exported from a recording, along with a Playwright test. The flow has not been run.                |
| Design checks on the screen                    | SwiftPeek                                                                                                                                                                                                            | No                                                                                                 |
| Tools for a coding agent                       | SwiftPeek, through MCP                                                                                                                                                                                               | No                                                                                                 |
| Several iPhone sizes                           | SwiftPeek, six models                                                                                                                                                                                                | One, 402 × 874                                                                                     |
| Languages and right to left                    | SwiftPeek, thirteen locales                                                                                                                                                                                          | No                                                                                                 |
| Accessibility inspector                        | SwiftPeek                                                                                                                                                                                                            | No                                                                                                 |
| Simulated location and permissions             | [Reference](https://example.com/docs/peach/device-state)                                                                                                                                                             | No                                                                                                 |
| Notes pinned to an element                     | [Reference](https://example.com/docs/peach/guides/canvas)                                                                                                                                                            | No                                                                                                 |
| npm packages in a browser editor               | [RapidNative](https://expo.dev/blog/how-to-build-a-dev-server-in-the-browser), through a module CDN                                                                                                                  | A fixed list                                                                                       |

## SwiftPeek

[SwiftPeek](https://github.com/Michalogene/swiftpeek) previews SwiftUI files on Windows. It was reviewed at `b3a1a25` by reading its source, documentation and data. It was not run on TCGer. It is licensed under MIT or Apache 2.0, so code and data can be reused with their notices.

It does not compile Swift. It reads the source, interprets the part that screens use, and draws its own version of SwiftUI. That makes a reload fast (its own figure is 86 ms) and keeps the state. It also means that a screen can be wrong without a warning: in its test on 417 files from open-source projects, 42% came out clean.

### Bring in, in this order

1. **Apple's measurements.** Its [conformance files](https://github.com/Michalogene/swiftpeek/tree/b3a1a25cb3a85c612447811d5911afc0b3e45dc2/fixtures/conformance) hold numbers recorded in the iOS 26.2 Simulator: the bars, safe areas, text at every size, controls and symbols. AppPath's own values were estimates. A first comparison with TCGer:

   | iPhone 17 Pro       |         Simulator |             AppPath |
   | ------------------- | ----------------: | ------------------: |
   | Tab bar height      |                62 |                  64 |
   | Tab bar top         |               791 |                 790 |
   | Selected tab height |                54 |                  56 |
   | Tab bar width       | 188 with two tabs | 370 with three tabs |

   The width suggests that a real bar fits its tabs instead of filling the screen. The Simulator file has no bar with three tabs, so check that before changing it.

2. **Design checks.** A fifth panel that marks problems on the phone: touch targets under 44 points, low contrast, text that is cut off, overlaps, and content under the Dynamic Island or off the screen. Its [rules for what to leave out](https://github.com/Michalogene/swiftpeek/blob/b3a1a25cb3a85c612447811d5911afc0b3e45dc2/docs/adr/0015-hig-checks-and-visible-frames.md) cut false alarms and are worth following. Side by side would show what breaks at a large text size.
3. **Tools for a coding agent.** A small MCP server over the hot reload phone: open a view, take a picture, read the controls, tap, type, change a setting and run the checks. The recorder already finds controls by name.
4. **More iPhones.** The SE, 16e, Air and 17 Pro Max, with their safe areas, in the Device panel and side by side.
5. **Languages, right to left and a fixed clock.** The fixed clock would also steady the picture tests.
6. **An accessibility inspector** that lists what VoiceOver would read, in order.

### Leave out

- **Its engine.** AppPath runs TCGer's compiled Swift, which is closer to the real app. `Map` and UIKit views are grey boxes in SwiftPeek, and 18 of TCGer's 160 Swift files import UIKit. A second SwiftUI would also need its own upkeep.
- **Its window and VS Code extension.** They are for Windows and for its own engine.

SwiftPeek could still be used beside AppPath on a Windows PC for a quick look at one SwiftUI file.

## Still open from before

- Simulated location and permissions, for PGMaps' campus and field screens.
- Swift state kept across an edit. That needs new work in the Swift runtime.

Reference is proprietary. Use its public documentation for ideas only, as the [motion guide](scripts/apps/MOTION.md#what-the-two-reference-recordings-establish) explains.
