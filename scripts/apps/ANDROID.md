# TCGer for Android

Open **TCGer** in the [view browser](../../VIEWS.md) and press **Android** under its name. Switch between three ways to check a change without reloading the page. Each has its own data. **iOS** returns to the matching Swift screen when one is available.

| Choose | What runs | What happens on save |
| --- | --- | --- |
| **Source** | AppPath reads Kotlin and draws the Compose calls it understands. | With a local source folder, redraws without Gradle and keeps simple local state. |
| **Preview** | TCGer's compiled Compose screens with sample cards. | With `--android`, Gradle rebuilds the WebAssembly preview. |
| **Full APK** | An installed app on Android 17 in WasmDroid. | Keeps running the installed build. With **Run and watch**, installs a new debug build and restarts the app. |

## Try Kotlin without a build

With Node 22.14 or later, run one of these in the AppPath checkout. The first uses the [counter](compose/samples/app/src/main/java/dev/apppath/samples/Collection.kt) and [price switch](compose/samples/app/src/main/java/dev/apppath/samples/Preferences.kt). The second watches your own folder. You can also give it a single `.kt` file.

```sh
npm run compose -- scripts/apps/compose/samples
npm run compose -- path/to/android
```

Use the printed `/lab/compose/?watch=1` link. This page needs no site build, Android SDK, Gradle, APK or guest download. `npm run compose` on its own looks for the local TCGer Android checkout and falls back to the two examples. If the site is already built, the command also prints a link into the view browser.

1. Choose **Collection**, tap **Add a card** twice, then change `"Card counter"` to `"My collection"` in the code. The heading changes and the count stays at two. On a narrow screen, switch between **Code** and **Phone**.
2. Remove a closing quote. AppPath marks the error and keeps the last working screen. Fix the quote or choose **Discard edits**. **Reset state** clears the count for this screen.
3. Choose **Preferences**. Turn off **Show prices**. Try dark mode and 200% text. Alt-click an element to see the line that drew it.
4. To follow a file on disk, save a change in your usual editor. The built-in editor keeps changes in this tab only. If both change, discard the tab edits to see the saved version.

You can also choose **Open…** in Source and select Kotlin files or a folder. This reads a snapshot in your browser. Open it again to see later changes. The local watcher reads Compose files and default string resources under `app/src/main`, `src/main` or the folder you named. Choose up to 8 MiB of UI source. AppPath never sends the files to a hosted service.

Source looks for `@Composable` functions, `@Preview` examples or a simple `setContent` block. It understands rows, columns, cards, labels, some app bars, simple `if` and `when` branches, lists and some `remember` values. It uses sample data. It can miss branches, icons, custom layouts and calls to other parts of the app. Reordering or renaming calls can reset or move state. A successful drawing does not prove that Kotlin compiles. Use Preview for compiled layouts and the APK for app logic, storage and Android behavior.

### Compare with Swift and a signed APK

In a [built lab](../../DEVELOPING.md#set-up) with a TCGer Android checkout, use the first command for Instant Swift and Kotlin Source together. The second works with your own Compose folder and an existing APK. Choose one command.

```sh
npm run hot -- --app tcger --compose --wasmdroid
npm run compose -- path/to/android --apk path/to/app-debug.apk
```

Use the view browser link. Compare **Source** with **Preview**, switch to **Full APK** to run a signed build, then return to **Preview** and open TCGer's **Instant Swift preview**. Switching back keeps the phone running. Both commands leave the installed code unchanged on save. To run new Kotlin logic in Android, [build and install the change](#rebuild-tcger-on-save).

Run `npm run test:compose` with desktop Chromium for the no-build check. Use `npm run test:compose -- path/to/project` to also check your screens in light mode at 390 px and dark mode at 320 px with double-size text. It reports text, warnings and overflow without editing the checkout. See [Android checks](ANDROID-CHECKS.md#compare-source-with-android) for timings, scope and other approaches.

## Run a full APK

From a [built AppPath checkout](../../DEVELOPING.md#set-up), run this in place of the static server.

```sh
npm run wasmdroid
```

1. Open the printed address in a regular desktop Chromium window with a mouse or trackpad. WasmDroid can decline a non-Android browser that reports touch as its main input. For the default port this is [Android on this computer](http://127.0.0.1:4688/AppPath-Views.html#android-home).
2. Select **Full APK**. Set **Android theme** to **Match browser**, **Light** or **Dark**. Choose or drop one signed APK you trust. A debug signature is fine. Use a standalone build with a launcher activity and ARM64 support if it contains native code.
3. Wait for Android to start, then for the app to open. Use the mouse or a touch screen, type with the keyboard and use **Back**, **Home** or **All apps** below the phone.
4. Choose **Preview** to return to your screen. **Show APK** brings back the same running phone, even while comparing it with a Swift screen. **Install APK** adds another build to that phone. For automatic rebuilds see [Follow an Android project](#follow-an-android-project).
5. Choose **Stop** and confirm to finish. A reload or closing the tab also ends the session. Keep any data you need elsewhere.

The first run uses `curl` to download 1.3 GB from [WasmDroid v0.0.1](https://github.com/Aditya1404Sal/wasmdroid/releases/tag/v0.0.1). AppPath checks the sizes and SHA-256 hashes before use. The files stay in `.runtimes/wasmdroid/local-data` or the folder named by `WASMDROID_DATA`. Chromium also caches the Android image. Allow several GB of disk space and memory. Private windows can run out of browser storage during an install. Use a browser with WebAssembly JSPI, WebGL 2 and cross-origin isolation. Use the local server for the required headers.

The guest is offline. AppPath provides no internet relay, camera, microphone or connection to your own phone. WasmDroid grants runtime permissions inside the guest when it installs a single APK. Use test data. **Match browser** reads the theme once, at startup. Later browser theme changes leave Android alone so it can keep the current screen. To change the phone's appearance while an app is open, use Settings inside Android.

If TCGer's welcome text is hard to read, choose **Light** before running the APK. AppPath can stay dark. See the [welcome screen check](ANDROID-CHECKS.md#check-the-welcome-screen).

The picker passes the file directly to the local guest. An optional shortcut, `npm run wasmdroid -- --apk path/to/app-debug.apk`, makes one build available to the viewer on this computer. Restart the command after replacing that file. Use `--port 4700` for another port.

The public site has the preview and setup help. Neither the Android system nor an APK is part of the site, a saved run or a shared link. Preview tools such as Record, code lookup and device settings apply only to the preview. **Licences** links to the local distribution's notices.

### Run the same two examples on Android

With a built AppPath site and the Android tools below, run `npm run wasmdroid -- --project scripts/apps/compose/samples`. This explicitly enables Gradle. Use **Source** for the immediate result and **Full APK → Run and watch** to verify the same files in Android. In the app, use **Collection** and **Preferences** to switch. A new APK starts the counter again. The separate counter below shows what happens when the app saves its count.

### Try an edit on the counter

The [Kotlin sample](android-sample/app/src/main/java/dev/apppath/counter/MainActivity.kt) shows two counts so you can see what survives an edit. For the sample install the Android SDK with platform 35 and build tools 34.0.0, set `ANDROID_HOME` and use JDK 17 or 21 and Gradle 8.14.4. Run the sample from your built AppPath checkout.

```sh
npm run wasmdroid -- --project scripts/apps/android-sample
```

1. Open the printed link. Choose **Full APK**. Wait for the first debug build and choose **Run and watch**.
2. Press **Add a card** twice. Both counts should be 2.
3. Change `"Card counter"` in `MainActivity.kt` to `"My collection"` and save. You can switch to Preview while Gradle runs. Use **Show APK** to see the new title.
4. Check the two counts. Android reinstalls the app on the same phone and starts a new process. The saved total should still be 2. **Since launch** should be 0.

For an automatic check use `npm run test:android-hot`. It edits a temporary copy, breaks the build and fixes it again. A failed build should leave the working app alone.

### Follow an Android project

Replace `scripts/apps/android-sample` with a trusted Android project folder. AppPath runs the project's `gradlew`, or `GRADLE` or `gradle` if there is no wrapper. Gradle executes project code on your computer. It must support `:app:assembleDebug` and produce `app/build/outputs/apk/debug/app-debug.apk`. For another layout, use **Choose APK** with your own build.

AppPath watches `app/src/main` and `app/src/debug`. Restart the server after changing Gradle settings or dependencies. Several saves during a build become one more build. A failed build leaves the running phone alone. Check the terminal for the error, correct the file and save again. Only a changed APK triggers an install. Choosing another file stops automatic installs.

This is a build and restart. Android decides whether an update is compatible with the installed package and signature. Save any data the app needs before editing. Stopping the phone clears its data.

### Rebuild TCGer on save

For the Compose preview, use the JDK and Gradle from [Build the preview](#build-the-preview). For the full app, also install the Android SDK. Use a trusted checkout that includes Android and its assets. The preview patches target [this TCGer commit](android-ui/revision.txt).

```sh
export TCGER_ANDROID=/path/to/TCGer
npm run hot -- --app tcger --android --wasmdroid
```

Open the Android link. **Preview** rebuilds the Kotlin screens. **Full APK** offers **Run and watch** when the app is built. Save an edit to the title in `mobile-apps/android/app/src/main/java/com/ahmadjalil/tcger/ui/screens/DashboardScreen.kt`. Compare both home screens after setup. Each uses its own data. The APK can stay in front while the preview compiles.

`--android` also makes **Source** follow the same files while Preview compiles. Omit `--wasmdroid` to skip the Android phone and the APK build. Replace `--android` with `--compose` to skip both Gradle builds. Without `TCGER_ANDROID`, AppPath looks for Android in the TCGer checkout, then in `.sources/tcger-android`. Set `ANDROID_JAVA_HOME` if the Android app needs a different JDK. See [Hot reload](HOT-RELOAD.md) to compare this with Swift.

### Check the switch

On a second terminal, point `PAGES_URL` to the local server. The first test also works on a static build. The second starts a real phone in a fresh Chromium profile, installs the file and checks the Android version and foreground activity. For an arbitrary build, leave out `--package` or give its application ID.

```sh
export PAGES_URL=http://127.0.0.1:4688/
npm run test:wasmdroid
npm run test:wasmdroid -- --apk path/to/app-debug.apk --package com.ahmadjalil.tcger
```

Use `--configured` in place of `--apk path/to/app-debug.apk` to test the one-click build. Add `--swift` to create a binder and add a sample card in compiled Swift while Android runs. The test visits the APK again and checks that Swift kept the new card count. Set `SCREENSHOTS` to an ignored folder to keep pictures. For more on the comparison with Swift and other runtimes, see [Android checks](ANDROID-CHECKS.md).

## How Preview works

The app's Kotlin is compiled to WebAssembly with [Compose Multiplatform](https://github.com/JetBrains/compose-multiplatform). This gives the preview its real layouts and texts without installing Android. Of TCGer's 63 files for screens and features, 58 are used as they are, 2 have a one-line [patch](android-ui/patches) and 3 are replaced.

### What works

- 14 starting screens, and everything you can reach from them with taps
- The [settings of an Android phone](#settings)
- [Design checks](#design-checks) and [components](#components) from what Compose itself draws
- [Compare side by side](TOOLS.md#side-by-side), with a foldable, a tablet and other phones
- [Open link](TOOLS.md#send) with TCGer's own links, such as `tcger://search?q=charizard`, and a notification as Android draws it
- [Record](TOOLS.md#record) and play back, the list of what a screen reader finds, and the code behind what you [pick](TOOLS.md#code)
- The same screens through [the agent server](AGENT.md)

### Settings

The **Device** panel shows what an Android phone has.

| Setting | What it does here |
| --- | --- |
| Phone | Four sizes of phone, a short one, a foldable closed and open, and a tablet. They stand for common sizes and not for one model. Their corners and bars are estimates. |
| Light and dark, text size, landscape, 3D, 9:41 | As on the iPhones. Android's text goes up to 200%. |
| Remove animations | Compose goes straight to the end of each movement. Scrolling still glides. |
| Show layout bounds | Compose's own outlines, as under Developer options on a phone. |
| Colour filter | Greys, or colours as people with a kind of colour blindness see them. |
| Language and region | Numbers and prices, and the direction of the layout. TCGer's words are in English, and a few of its prices are always written the American way. The app starts again. |
| Time zone | The clock in the status bar. TCGer shows no local times of its own. |

An iPhone has more, which would do nothing here. TCGer for Android asks for no location, the preview has no camera and no network to turn off, and Android has no Liquid Glass, Face ID or Dynamic Island.

**Network** lists what the app asks for. Each request ends with "no network", because the preview has no server.

### Design checks

**Checks → Design** measures against Google's guide: 48 × 48 dp for a finger, contrast, cut-off text, controls that overlap, and controls under the bars or past the edge. Compose gives a small button more room than it shows, so a button is only marked when a neighbour takes that room.

Compose says where each text is, how large and in which colour. The colour behind it is the one that most of its box has in the picture. Text over a picture is counted and left out. [compose-checks.js](views/compose-checks.js) has the checks, and [Inspect.kt](android-ui/src/preview/Inspect.kt) reads the screen.

### Components

[Components](BOARD.md#components) lists TCGer's own composables on the screen, with the line of each. Compose keeps the name and the file of what it draws. Material's parts are left out. After changing the pinned app, run `npm run build:components` and [measure its screens again](BOARD.md#working-on-it) for the map: `npm run pictures -- --look --again --match android`.

### Preview limits

- **The scanner** says that it needs a phone, and **pack opening** is not available. They need a camera and a WebView.
- **Game Store** shows an error, because the page has no network. Decks, trades and activity need a server.
- **Hot reload** with [`--android`](#rebuild-tcger-on-save) rebuilds Kotlin and restarts the preview. On the public site it stays at the published build.
- It needs a browser with WebAssembly garbage collection. It was tested in desktop Chromium on Linux, not in Firefox, Safari or on a phone.

The first visit downloads about 5.6 MB.

## Test the preview

Start the [built site](../../DEVELOPING.md), then run these in another terminal. Set `CHROME_PATH` to your Chromium executable.

```sh
export PAGES_URL=http://127.0.0.1:4677/
npm run test:android
SCREENSHOTS=.test-android/screens npm run test:android -- matrix
```

The usual checks cover starting screens, phone settings, recording and playback, code lookup and the switch back to an iPhone. They also switch search filters, use Back on a screen and a dialog, check the clock when the app and phone use different themes, and add a card to a new binder. Reloading starts with the original sample cards again. The offline check opens the scanner, packs and Game Store, checks the explanation for each unavailable feature and goes back to Home.

To run one check, use `npm run test:android -- collection` or replace `collection` with `filters`, `navigation`, `offline`, `appearance`, `motion`, `language`, `send`, `network`, `checks`, `components` or `side`.

The optional matrix opens all 14 starting screens on every Android size, in both themes and both orientations. It checks the route, heading, phone size and theme, and requires 14 different pictures for each combination. On each phone it also creates and opens a binder, uses Back and changes the search filter. Add the start of a name to run a part, such as `matrix android-inner`. With `SCREENSHOTS` it keeps the 448 pictures in 32 folders. These checks catch a missing or wrong screen. Look at the pictures to check spacing and clipping.

See [the APK comparison](ANDROID-CHECKS.md) for the same app on Android and in other runtimes.

## Build the preview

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
