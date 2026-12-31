# Comparing TCGer on Android

Use [AppPath](ANDROID.md) to review the Compose screens, edit sample cards and replay taps. Use a full Android system to check first launch, the keyboard, permissions and saved data. Four of the seven environments we tried ran the TCGer APK. The Android SDK emulator ran it on Android 15 and 16. [WasmDroid](https://github.com/Aditya1404Sal/wasmdroid) ran it on Android 17 in a browser. On a Linux desktop, apksim also ran the app.

## What ran

The [TCGer revision](android-ui/revision.txt) was the same for the preview and the APK. The preview builds the screens for WebAssembly with sample data. For the other checks we built the Android debug APK once and used that file unchanged. It is a 192 MiB build with 17 DEX files. A second, much smaller app, the [Focus Dial timer](../../examples/focus.json), checks drawing and taps.

| Runtime                                                                                                          | Focus Dial                                                   | TCGer                                                                                                                                                          |
| ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AppPath, Chromium on Linux                                                                                       | The preview loads TCGer's screens directly                   | All 14 starting screens opened in each of the 12 phone settings. Created a binder and a wishlist, added a card and checked Back. Reload reset the sample data. |
| [WasmDroid](https://github.com/Aditya1404Sal/wasmdroid/releases/tag/v0.0.1), local Android 17                    | Drew the dial and passed all five actions                    | Finished setup and reached the pack chooser. A binder, card, wishlist and theme survived a force stop and relaunch.                                            |
| Android SDK emulator 37.3.10, Android 15                                                                         | Drew the dial and passed all five actions                    | Setup and Back worked. The binder, card, wishlist and theme survived a restart. Pack Opening timed out. The app closed after a retry.                          |
| Android SDK emulator 37.3.10, Android 16                                                                         | Drew the dial and passed all five actions                    | Setup and Back worked. The binder, card, wishlist and theme survived the pack viewer crash. A further restart kept the card count and theme.                   |
| [apksim](https://github.com/aglose/apksim/releases/tag/v0.111.0), Linux x64                                      | Drew the dial and passed all five actions                    | The APK kept the binder, card, wishlist and theme after a restart. Pack Opening showed an error. apksim reported that it could not load the WebView.           |
| [Web Sim](https://github.com/nearbycoder/web-sim/tree/d07545541f57fd9e6977ab0b869c83e16c3e3805), Pixel 9         | Drew the dial and passed all five actions                    | Installed, then stopped at `X509TrustManager.getAcceptedIssuers` during startup.                                                                               |
| [WasmAny](https://github.com/felix021/wasmany/tree/4e0d40506dbe38a52ea7e83beb7a044ce7b24a46), browser            | The buttons changed, but the dial and countdown were missing | No visible app. Compose hit a `ClassCastException` while setting up `ParcelableSnapshotMutableState`.                                                          |
| [DexVM](https://github.com/omuraisu22/dexvm/tree/7b57fae40cfbb46c02b42494b222aeeae508021a), Android 17 framework | Drew the dial and passed all five actions                    | The app stopped in Compose with `NoSuchMethodError` for `Number.floatValue()` with threads on and off.                                                         |

The [Android SDK emulator](https://developer.android.com/studio/run/emulator) used AOSP x86-64 images for Android 15 (API 35) and Android 16 (API 36), both revision 2. Each phone had a 412 × 915 display at 160 dpi and three-button navigation. We also tried the timer at the original WasmDroid size, then set its Android 17 display to 824 × 1830 at 320 dpi for TCGer. That gave the app the same 412 × 915 layout size.

These results apply to the builds tested on one Linux host. The host used software rendering and had no KVM. The SDK emulator used a virtual clock and a longer watchdog timeout. System UI stopped responding during startup on both images, then recovered. Use the results to compare behaviour. Timings would not give a fair speed comparison. There was no physical phone, camera capture, signed-in account or server sync.

## Check the welcome screen

On a fresh Android phone, start TCGer in **Light**, then repeat with **Dark**. In WasmDroid select **Android theme** before each start. Use **Stop** between runs. Changing the browser theme alone keeps the running phone as it was.

On the Android 16 SDK emulator and in WasmDroid on Android 17, the heading stayed black as the background changed from near white (`#fafafa`) to dark gray (`#303030`). We measured about 20.1 to 1 in light mode and 1.6 to 1 in dark mode from the screenshot colors. Choosing **Light** made setup readable while AppPath stayed dark.

For a check in TCGer, look at the [welcome screen](https://github.com/ahzs645/TCGer/blob/33e53f52b67bf8fec9c873a4473b85427585f510/mobile-apps/android/app/src/main/java/com/ahmadjalil/tcger/ui/screens/GettingStartedScreen.kt#L23-L24). It opens before the main scaffold. Try a Material surface around the content so the background and text colors change together. Repeat the check on the game picker too.

## Compare Full APK with Swift

In a separate check we ran the same Android revision through [Full APK in AppPath](ANDROID.md#run-a-full-apk) at WasmDroid's default 1080 × 1920 size. Android reported API 37 and `com.ahmadjalil.tcger/.MainActivity` in front. The [Swift previews](INSTANT.md) used [TCGer at 4a67a93](https://github.com/ahzs645/TCGer/tree/4a67a93699ebf881eafa8128bb114947e2b3d329/mobile-apps/ios). The Android and Swift apps use different revisions and sample data.

Make a binder called **parity** and add one **Flame** card. Compare the steps and the change in the number of cards. Starting totals differ.

| Phone           | Starting point                    | Result                                                                                                                                                                                 |
| --------------- | --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Android Preview | Two sample binders                | Created the binder and added a $15 sample card. The edit was still there after switching to Full APK and back.                                                                         |
| Full APK        | First launch and an empty library | Chose **Start on this device**, created the binder and added **flame** manually for $0 offline. The binder and card survived closing and restarting the app on the same Android phone. |
| Instant Swift   | Two sample binders                | Created the binder from Collections. Searching for **flame** in Add Your First Card returned no match or manual entry in this flow.                                                    |
| Compiled Swift  | Two sample binders                | Opened Collections, created the binder and added the $15 sample card.                                                                                                                  |

To compare with Swift, leave Android running and choose **Preview**. Select **iOS** under **TCGer** and open the Dashboard or **Instant Swift preview**. **Show APK** brings back Android. **Preview** takes you back to the same Swift screen. No edits move between phones. Stopping the Android phone clears its session, even though restarting an app within the phone keeps its data.

We rebuilt the Swift preview with Swift 6.4.4 and checked it in Chromium and WebKit on Linux. The WebAssembly program matched the one in the built site byte for byte. Both browsers agreed with Android Preview on the sample totals. Adding **Flame** raised the count from 12 to 13 copies and the value from $129 to $144. These are browser checks. They do not test an iOS installation.

We also ran [hot reload](HOT-RELOAD.md) with `--wasmdroid`. In Instant Swift, change the title of Collections while the APK is showing. Return to Preview and look for the new title. Create **parity**, switch to the APK and back, then search for the binder. It was still there. When we restored the Swift file, the tab and query stayed but the binder was gone. The same thing happened with Android closed.

With both `--swift` and `--wasmdroid`, we created **My trades** in compiled Swift and added **Twilight**. We switched to the timer APK and changed the Swift dashboard heading from **Recent Binders** to **My shelves**. Android stayed in front through the build. On returning to Preview, the new Swift program started at 12 copies. AppPath replayed the steps, bringing the total back to 13 copies and $139. A replay depends on the new screen accepting the same steps.

The Instant Swift check caught typing going to the search box behind the New Binder sheet. `npm run test:instant -- binder` now checks the name, the search box and the saved binder. Use Instant for rapid edits and compiled Swift to check the SwiftUI screen with the sample data. Both run in the browser. Checking a real iOS install, storage and hardware still needs an iOS Simulator or a device.

## Compare Source with Android

The [Kotlin Source examples](ANDROID.md#try-kotlin-without-a-build) and the signed Android test app used the same two Kotlin screen files. We ran both in AppPath, and also tried the files in [Fast Compose's Compose Script](https://github.com/fast-compose/compose-script) 0.4.1 in Chromium. All three drew the counter and price switch. Tapping **Add a card** changed **0 cards** to **1 card**. Turning off **Show prices** changed **8 copies · $90.00** to **8 copies**.

With a 360 × 564 dp content area, the two cards, add button and price switch had the same size and position to the nearest dp in Source and Android. The Android host used Material's purple accent and Source used blue. Text rendering also differed. The comparison used a test host without tabs. The sample project adds tabs for switching screens.

We saved 12 title changes in a row and measured until the new text appeared in Chromium and two more animation frames had passed. The counter took about a tenth of a second on this Linux host. The medians in three runs were 104, 101 and 96 ms. The last of 20 rapid saves appeared with both cards still there. A Gradle wrapper that would have failed if called was never started.

We then ran [the same two examples in Android](ANDROID.md#run-the-same-two-examples-on-android), with both **Source** and **Run and watch** following one file. We set both counters to 2 and saved the title **My collection**. Source changed in 153 ms and kept its count. Gradle took 21 seconds. We saw the new title in Android 91.7 seconds from the save. The app process changed and the count went back to 0. A missing quote on line 21 kept the last drawing and Android process intact. After we restored the file, Source updated in 133 ms and Android in 53 seconds.

With the [TCGer checkout](android-ui/revision.txt), Source found 190 functions in 42 Kotlin files. In a separate run, 12 title edits on the dashboard took a median of 304 ms. We also added a label and changed the spacing. The dashboard showed two sample binders, eight unique cards, 12 copies and $129.

To keep an existing build for comparison, run `npm run compose -- path/to/android --apk path/to/app-debug.apk`. Open the first link and start the APK. Return to **Source** and save a dashboard edit on disk. In our test, **Local cards** appeared in 284 ms. Android reported one install and the same process and activity before and after the save. We returned to the same compiled Preview too. Restoring the Kotlin file while the APK was in front updated Source in the background.

We exercised the 45 functions with names ending in `Screen` at 390 px in light mode and 320 px in dark mode with double-size text. After adding support for simple enum labels and passing content between layouts, all 45 showed some text. Four produced no warnings. No exception or horizontal overflow occurred in this check. A loading message counts as text. The guide detail still needs app data, and even a screen without warnings can miss content and actions.

### Other approaches

We ran Compose Script locally. TCGer's dashboard needed sample state, empty callbacks and shared helpers. Replacing the preview document picked up changed text but reset the counter in this test. AppPath kept the count. AppPath uses its own parser and renderer. No external interpreter or hosted playground is needed.

We also checked the documentation for these alternatives.

- [Anything Preview](https://github.com/elcosilol8/anything-preview) interprets layouts on the JVM and Android. [Prevue](https://github.com/kakao/prevue) sets up a Gradle project and compiles previews. It can skip compilation for some edits.
- [Android Studio Live Edit](https://developer.android.com/develop/ui/compose/tooling/iterative-development#limitations) and [JetBrains Compose Hot Reload](https://github.com/JetBrains/compose-hot-reload#hot-reload-on-android) compile changes for a running device. The latter's experimental Android option needs a newer Kotlin toolchain than the 2.0.21 in this TCGer checkout.

## Compare a Kotlin save with a Swift save

First run the [counter check](ANDROID.md#try-an-edit-on-the-counter). We added two cards, broke the Kotlin title, then fixed it. The failed build left the original process and both counts alone. After the fix, the title changed to **My collection** and the process changed. **Saved in this collection** stayed at 2. **Since launch** returned to 0. We checked both the display and the saved preferences. On this Linux computer the fix took 41 seconds from save to the updated screen.

For [TCGer](ANDROID.md#rebuild-tcger-on-save) we used copies of the two checkouts on one hot reload server. We changed the dashboard title to **Local cards** in each language.

1. In **Instant Swift → Home**, edit `DashboardView.swift`. We saw the new title 849 ms after saving, including 320 ms in the interpreter. The APK continued installing in the background.
2. In **Full APK**, finish setup on the device and make an empty binder. We called it **library**. Return to the dashboard. Use **Preview** to compare the two sample binders with the one on the device.
3. On a test copy of `DashboardScreen.kt`, replace the first argument of `ScreenTitle` with an undefined name. Both builds reported the error. The preview kept its previous screen and the APK kept its process and binder. Android still showed a single install.
4. Replace the undefined name with `"Local cards"` and save. In **Full APK**, watch the build status. The APK stayed in front as Compose compiled. Switching back to Preview opened the new title with 12 sample copies. Check the same title in the updated APK, then open Binders to check the saved name.

In that run, Preview took 112 seconds. The debug APK then took another 185 seconds to build. The file length stayed the same but its content hash changed. AppPath installed it automatically. We saw the title in Android 389 seconds after the save. The app process changed and the saved binder survived. Restoring the original title also worked. These times include different amounts of work and vary with caches and machine load.

For a repeatable check without installing an APK, run `npm run test:android-hot -- --preview`. The test changes the same title in Kotlin Source, compiled Android Preview and Instant Swift, using temporary copies. On a shared server, Source showed the change in 298 ms, Instant Swift in 976 ms and compiled Preview in 166 seconds. Both source previews kept their documents. Preview restarted.

## What to watch for

- **Scan to Home.** From Home, tap the Scan shortcut near the top of the page. Skip the model download if asked. In AppPath and on Android 15, 16 and 17, tapping the Home tab twice left Scan open. Back returned to Home in all four. On all three Android versions, Home worked when we opened Scan from the bottom tab instead.
- **Small landscape screens.** After creating a binder, the list can keep the previous first binder in sight. Scroll to the top to find the new one. We saw this at 740 × 360 in AppPath.
- **Large text.** At 740 × 360 in AppPath, the More tab was 56 pixels tall at the usual text size, 8 at 180% and 0 at 200%. The 8-pixel tab still opened. At 200%, scrolling the side bar did not reveal More. A tap at y = 330 opened Scan and taps lower down stayed on Home. Turn the phone upright and tap More. The binder and search filter checks still worked at 85% and 200% in each size and orientation.
- **Navigation mode.** We switched between gestures and three buttons on Android 16 and 17 at 740 × 360 with 200% text. With gestures the More icon vanished on both. The hidden area could still open More. With three buttons the icon returned, its label was clipped and the system bar covered part of Refresh. Android 15 also clipped the label with three buttons. Turning the phone upright made More visible again.
- **Camera.** AppPath explains why the scanner needs a phone. WasmDroid reported no live camera and offered a photo picker. We declined camera access on the two SDK emulators and in apksim.
- **Pack Opening.** WasmDroid reached the pack chooser. We did not open a pack. AppPath explains its WebView limit. apksim showed a load error. The Android 15 SDK image showed a timeout and the app closed after we tried again. On the Android 16 image, the app closed before the chooser appeared.
- **WebView.** We tried a separate app that loads a local HTML page without network access. It displayed the page in WasmDroid with WebView 158.0.8127.92. It crashed on both SDK images. On each image, the top crash frame in `libwebviewchromium.so` matched the one from TCGer. The providers were 124.0.6367.219 on Android 15 and 133.0.6943.137 on Android 16. Check this on an accelerated emulator or a physical device before drawing conclusions about either Android version.
- **Dark mode.** Set the phone to Light, then choose Dark in TCGer. The clock was hard to read on all three Android versions. In screenshots, the clock contrast ratio was 1.08:1 on Android 15 and 16 and 1.13:1 on Android 17. The AppPath clock and gesture bar now follow the background. The preview clock improved from 1.13:1 to 15.76:1. These are samples of the digits against the dark background.
- **Keyboard.** The on-screen keyboard covered Create on Android 15, 16 and 17. Switching the keyboard settings on Android 15 and 16 reversed which phone showed Create. Dismiss the keyboard first. AppPath uses the computer's keyboard.

## Where to look in TCGer

The [Scan shortcut](https://github.com/ahzs645/TCGer/blob/33e53f52b67bf8fec9c873a4473b85427585f510/mobile-apps/android/app/src/main/java/com/ahmadjalil/tcger/ui/TCGerApp.kt#L425-L435) opens the scanner directly. The [tab handler](https://github.com/ahzs645/TCGer/blob/33e53f52b67bf8fec9c873a4473b85427585f510/mobile-apps/android/app/src/main/java/com/ahmadjalil/tcger/ui/TCGerApp.kt#L332-L338) saves and restores navigation state. Test both ways of entering Scan when changing how Home restores its previous screen.

The [navigation layout](https://github.com/ahzs645/TCGer/blob/33e53f52b67bf8fec9c873a4473b85427585f510/mobile-apps/android/app/src/main/java/com/ahmadjalil/tcger/ui/TCGerApp.kt#L214-L219) uses fewer tabs for large text on narrow screens. A wide, short screen keeps five items in the [side bar](https://github.com/ahzs645/TCGer/blob/33e53f52b67bf8fec9c873a4473b85427585f510/mobile-apps/android/app/src/main/java/com/ahmadjalil/tcger/ui/TCGerApp.kt#L370-L380). Check the available height after accounting for system bars. On Android 16 with three buttons, the accessibility tree reported a 40-pixel tap area and just 12 visible pixels of label height for More.

The [pack viewer](https://github.com/ahzs645/TCGer/blob/33e53f52b67bf8fec9c873a4473b85427585f510/mobile-apps/android/app/src/main/java/com/ahmadjalil/tcger/ui/packopening/PackOpeningWebHost.kt#L197-L238) handles page load errors. On the Android 15 image, the system log reported an unhandled renderer crash. Test [onRenderProcessGone](https://developer.android.com/reference/android/webkit/WebViewClient#onRenderProcessGone%28android.webkit.WebView,%20android.webkit.RenderProcessGoneDetail%29) with a fallback that removes the failed WebView and lets the user return to the collection. This would only cover cases where Android delivers the callback.

## Repeat the checks

1. Run the [preview tests](ANDROID.md#test-the-preview). Use all three sizes, both themes and both orientations to check layout. They all run the same app in Chromium.
2. Check out [TCGer](https://github.com/ahzs645/TCGer/tree/33e53f52b67bf8fec9c873a4473b85427585f510/mobile-apps/android) at the pinned revision. In `mobile-apps/android`, use JDK 17 and Android SDK 35 to run `./gradlew :app:assembleDebug`. The file is `app/build/outputs/apk/debug/app-debug.apk`. Install it on a fresh test device or in a local runtime.
3. Choose **Start on this device**, keep the three selected games and continue. The APK opens an empty collection. AppPath starts with two binders and sample cards.
4. In **Binders**, create **Parity Binder**. In **Search**, enter **Flame**. Use **Add** on the sample result, or **Add “Flame” manually** on the empty device. Pick the binder. Reopen it and check for a single copy. The sample card has a $15 price. A manually added card has no price.
5. Under **More → Wishlists**, make **Parity Wishlist**. Open it, press **Add cards** and then **Back**. Expect the wishlist. Edit it and press **Back** again. Only the dialog should close. Reopening **Wishlists** while its search is active can restore that search.
6. Under **Settings → Appearance**, change the theme. On AppPath, try the opposite phone theme too. Check the clock, icons and gesture bar. Close and reopen the app to check which changes survive.
7. For the timer, use `FocusDial.apk` from [Web Sim's examples](https://github.com/nearbycoder/web-sim/releases/tag/v0.1.0). Align and sign it once with a local test key for Android. Start at 25 minutes, pause, resume, reset to 25 and tap the left of the dial to set 45. Check both the number and the buttons.

## Use the Android SDK emulator

In Android Studio, use Device Manager to start a fresh virtual phone for each Android version. Use the same debug APK on both. Run these commands from TCGer's `mobile-apps/android` folder. Pick the serial from `adb devices` for the phone you want to check.

```sh
adb devices
phone=emulator-5554
adb -s "$phone" shell getprop ro.build.version.release
adb -s "$phone" install app/build/outputs/apk/debug/app-debug.apk
adb -s "$phone" shell am start -n com.ahmadjalil.tcger/.MainActivity
```

After adding the card, wait for the binder to show one copy. Close and reopen the app without clearing its data.

```sh
adb -s "$phone" shell am force-stop com.ahmadjalil.tcger
adb -s "$phone" shell am start -n com.ahmadjalil.tcger/.MainActivity
```

## Check large text and the keyboard

1. Set a small phone to 360 × 740 at 160 dpi, or use 720 × 1480 at 320 dpi. Turn it sideways. Start on Home at the usual text size. Look for More at the bottom left and Refresh at the top right.
2. Raise the system font size to 200%. Try both gestures and three-button navigation in the Android system settings. Check which icons and labels are visible, then tap them. Turn the phone upright and check More again.
3. On the 320 dpi Android 17 guest, a tap at pixel (88, 660) opened Scan. At (88, 690) it opened More, even when the More icon was missing. A tap at the equivalent of the first point on Android 16 opened More. Use these coordinates only to repeat this check at that size.
4. For the keyboard, use the 412 × 915 portrait layout at 100%. In the physical keyboard settings, switch the on-screen keyboard on and off. Enter a name in New Binder each time. Check whether you can see Create before pressing Back.
