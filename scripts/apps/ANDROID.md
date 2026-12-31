# TCGer for Android

TCGer's own Android screens in the browser, on an Android phone. Open **TCGer** in the [view browser](../../VIEWS.md) and press **Android** under its name. **iOS** goes back, to the same screen if both have it.

The app's Kotlin is compiled to WebAssembly with [Compose Multiplatform](https://github.com/JetBrains/compose-multiplatform), so these are its real layouts and texts with sample cards. It is not Android: there is no emulator and no APK. Of TCGer's 63 files for screens and features, 58 are used as they are, 2 have a one-line [patch](android-ui/patches) and 3 are replaced.

## What works

- 14 starting screens, and everything you can reach from them with taps
- Light and dark, text size, three sizes of phone, landscape, 3D and the 9:41 status bar
- [Record](TOOLS.md#record) and play back, the list of what a screen reader finds, and the code behind what you [pick](TOOLS.md#code)
- The same screens through [the agent server](AGENT.md)

## What it does not do

- **The scanner** says that it needs a phone, and **pack opening** is not available. They need a camera and a WebView.
- **Game Store** shows an error, because the page has no network. Decks, trades and activity need a server.
- **Language, location, notifications and the design checks** are for the iPhone apps only.
- **Hot reload** does not cover it. A change in the Kotlin needs a new build.
- It needs a browser with WebAssembly garbage collection. It was tested in desktop Chromium on Linux, not in Firefox, Safari or on a phone.

The first visit downloads about 5.6 MB.

## Build it

You need JDK 21 and Gradle 8.14 or later. The Android SDK is not needed.

```sh
npm run build:android
node scripts/lab/assemble.js
PAGES_URL=http://127.0.0.1:4677/ npm run test:android
```

[build.sh](android-ui/build.sh) fetches the TCGer commit in [revision.txt](android-ui/revision.txt), or uses the checkout in `TCGER_ANDROID`. It takes three to four minutes and up to 4 GB of memory. For another commit, change `revision.txt` and the `android` entry in [sources.json](views/sources.json), then run `npm run build:swift-words`. If a patch no longer fits, the build stops and names it.

| Folder                                  | What is in it                                                                               |
| --------------------------------------- | ------------------------------------------------------------------------------------------- |
| [src/shims](android-ui/src/shims)       | The parts of Java, Android and the network libraries that TCGer uses, under their own names |
| [src/standins](android-ui/src/standins) | Replacements for the scanner, pack opening and the app's setup                              |
| [src/preview](android-ui/src/preview)   | The entry point and the sample cards                                                        |
| [web](android-ui/web)                   | The page, the status bar, the fonts and the [licences](android-ui/web/licenses/NOTICES.txt) |
