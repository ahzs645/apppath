# Ideas and gaps

Reviewed December 30, 2026 from public documentation. The claims about other tools are their own and were not tested.

## What others have

| Feature                                        | Seen in                                                                                                                                                                                                              | AppPath                                                                                                                              |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Hot reload from an app's own source            | [Reference](https://example.com/docs/peach/ios/swift-apps) and [SwiftPeek](https://github.com/Michalogene/swiftpeek) for Swift, both of which keep `@State`                                                          | [Yes](scripts/apps/HOT-RELOAD.md), with state. Swift has an [instant estimate](scripts/apps/INSTANT.md) and an exact compiled build. |
| Click an element to open its source line       | [Radon](https://radon.swmansion.com/features)                                                                                                                                                                        | [Yes](scripts/apps/TOOLS.md#code). Exact for PGMaps, a best match by words for Swift                                                 |
| Appearance, text size and orientation controls | [Radon](https://radon.swmansion.com/features), [Xcode](https://developer.apple.com/documentation/xcode/interacting-with-previews-in-the-canvas), [Reference](https://example.com/docs/peach/device-state), SwiftPeek | [Yes](scripts/apps/TOOLS.md#device), with Reduce Motion                                                                              |
| Variants side by side                          | [Xcode](https://developer.apple.com/documentation/xcode/interacting-with-previews-in-the-canvas)                                                                                                                     | [Yes](scripts/apps/TOOLS.md#side-by-side), with taps repeated on every phone                                                         |
| Network request list                           | [Radon](https://radon.swmansion.com/features), [Reference](https://example.com/docs/peach/device-state)                                                                                                              | [Yes](scripts/apps/TOOLS.md#network), with an offline switch                                                                         |
| Record and replay a session                    | [Radon](https://radon.swmansion.com/features), [Reference](https://example.com/docs/peach/testing)                                                                                                                   | [Yes](scripts/apps/TOOLS.md#record), as a link                                                                                       |
| Test flows written in Maestro                  | [Reference](https://example.com/docs/peach/testing)                                                                                                                                                                  | Exported from a recording, along with a Playwright test. The flow has not been run.                                                  |
| Design checks on the screen                    | SwiftPeek                                                                                                                                                                                                            | [Yes](scripts/apps/TOOLS.md#checks)                                                                                                  |
| Tools for a coding agent                       | SwiftPeek, through MCP                                                                                                                                                                                               | [Yes](scripts/apps/AGENT.md), 13 tools                                                                                               |
| Several iPhone sizes                           | SwiftPeek, six models                                                                                                                                                                                                | [Five](scripts/apps/TOOLS.md#device)                                                                                                 |
| Languages and right to left                    | SwiftPeek, thirteen locales                                                                                                                                                                                          | [Ten locales](scripts/apps/TOOLS.md#device), and a fixed clock. The apps' words are not translated.                                  |
| Accessibility inspector                        | SwiftPeek                                                                                                                                                                                                            | [Yes](scripts/apps/TOOLS.md#checks)                                                                                                  |
| Simulated location and permissions             | [Reference](https://example.com/docs/peach/device-state)                                                                                                                                                             | No                                                                                                                                   |
| Notes pinned to an element                     | [Reference](https://example.com/docs/peach/guides/canvas)                                                                                                                                                            | No                                                                                                                                   |
| npm packages in a browser editor               | [RapidNative](https://expo.dev/blog/how-to-build-a-dev-server-in-the-browser), through a module CDN                                                                                                                  | A fixed list                                                                                                                         |

## SwiftPeek

[SwiftPeek](https://github.com/Michalogene/swiftpeek) previews SwiftUI files on Windows. It was reviewed at `b3a1a25` by reading its source, documentation and data. Its engine has since run 27 TCGer screens, of which 24 looked right. It is licensed under MIT or Apache 2.0, so code and data can be reused with their notices.

It does not compile Swift. It reads the source, interprets the part that screens use, and draws its own version of SwiftUI. That makes a reload fast (its own figure is 86 ms) and keeps the state. It also means that a screen can be wrong without a warning: in its test on 417 files from open-source projects, 42% came out clean.

### Brought in

| What                             | Where                                                                                                                                                                           |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Apple's measurements             | Tab bar, safe areas and corners. TCGer's bar went from 64 to 62 points high and now fits its tabs.                                                                              |
| Design checks, VoiceOver list    | The [Checks panel](scripts/apps/TOOLS.md#checks)                                                                                                                                |
| Tools for a coding agent         | [An MCP server](scripts/apps/AGENT.md)                                                                                                                                          |
| Five iPhones, languages, a clock | The [Device panel](scripts/apps/TOOLS.md#device) and side by side                                                                                                               |
| Its engine                       | The [instant Swift preview](scripts/apps/INSTANT.md). The first review left it out as less exact than the compiled app. As a quick estimate beside that app it is worth having. |

Its window and VS Code extension were left out. They are for Windows.

## Still open from before

- Simulated location and permissions, for PGMaps' campus and field screens.
- State kept across an edit in the compiled Swift app. The instant preview keeps it.
- Swift type errors in the instant preview, perhaps with [msf](scripts/apps/INSTANT.md#why-not-a-compiler-in-the-page).
- The compiled TCGer screens and PGMaps' tab bar in a right to left layout.

Reference is proprietary. Use its public documentation for ideas only, as the [motion guide](scripts/apps/MOTION.md#what-the-two-reference-recordings-establish) explains.
