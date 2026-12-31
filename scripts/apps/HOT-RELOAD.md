# Hot reload

Edit TCGer or PGMaps and see the change in the phone beside your editor. Build the lab once with the [Linux instructions](README.md#rebuild-and-verify-on-linux), then run:

```sh
npm run hot
```

The command prints a link for each app. Save a file in a checkout and the phone changes. The checkouts are the ones in `.sources/mobile`. To use your own, point `MOBILE_SOURCES` at a folder that holds `tcger` and `pgmaps`.

| Option            | What it does                                                                          |
| ----------------- | ------------------------------------------------------------------------------------- |
| `-- --app pgmaps` | Runs one app. The other keeps its last build.                                         |
| `-- --port 4700`  | Uses another port. The usual one is 4690.                                             |
| `-- --editor zed` | Opens code links in Zed, Cursor, Windsurf or VS Code Insiders instead of VS Code.     |
| `-- --wasmdroid`  | Adds [Full APK](ANDROID.md#run-a-full-apk) to Android. Pick a build in the viewer.    |
| `-- --compose`    | Watches [Kotlin Source](ANDROID.md#try-kotlin-without-a-build) directly. No Gradle build. |
| `-- --android`    | [Rebuilds TCGer's Android Preview](ANDROID.md#rebuild-tcger-on-save). With `--wasmdroid` it also runs the checkout's Gradle wrapper for a debug APK. |
| `-- --swift`      | Also compiles TCGer's Swift app when a Swift file changes. Needs the Swift toolchain. |

TCGer's Swift files need no option. The [instant preview](INSTANT.md) draws them from their source as soon as they are saved.

With `--wasmdroid`, editing Swift leaves **Full APK** on screen. If a change needs a restart, the viewer waits for you to choose **Preview** and opens the latest build. Choosing another screen skips the pending restart.

For fast feedback on both languages, use `npm run hot -- --app tcger --compose --wasmdroid`. **Source** draws Kotlin layouts with sample data, **Instant Swift** follows iOS edits and **Full APK** runs the signed build you pick. Use `TCGER_ANDROID` if the Kotlin sources are in a separate TCGer checkout. Omit `--wasmdroid` to skip the Android download.

To check the compiled result, use `npm run hot -- --app tcger --android --wasmdroid` on a trusted checkout. This also keeps Source available during the build. Add `--swift` for compiled Swift. On Android, **Run and watch** follows the Kotlin app. For a smaller example try the [counter](ANDROID.md#try-an-edit-on-the-counter).

## What happens after a save

| Change                                             | Result                                                                                              |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| A component's text, layout or style                | The component is drawn again and keeps its state                                                    |
| A component's hooks, or the first value of a state | That component starts again                                                                         |
| A file of constants or helpers                     | It runs again with every file that uses it, up to the nearest components                            |
| A mistake                                          | The message shows on the phone. The last version that worked keeps running.                         |
| A file that is removed                             | What imported it is built again, and says what is missing                                           |
| Another branch, a pull or a stash                  | All files come as one update, after Git is done                                                     |
| AppPath's own files in `scripts/apps`              | The app starts again. In the view browser, the phone then repeats your taps to return to the screen |
| A Swift file, on an instant screen                 | The screen can keep the tab and search text. Changes to sample data can be lost.                    |
| A Swift file, with `--swift`                       | The app is compiled and starts again the same way. State is not kept.                               |
| A Kotlin file, with `--compose`                    | Source redraws supported calls. Simple counters and switches keep their values. An unfinished quote keeps the last drawing. |
| A Kotlin screen, with `--android`                  | Gradle rebuilds Preview. AppPath can replay taps after the preview restarts. A build error leaves the last working screen open. |
| Android app source, with **Run and watch**        | Gradle builds a debug APK. WasmDroid installs changed builds in the same phone. The process restarts and saved app data can survive. |

In the test, a saved TCGer component reached the phone in 0.1 seconds. A PGMaps component took 0.5 to 0.8 seconds, and a shared PGMaps list took about 1 second. A changed Swift file took 0.2 seconds on the instant preview. A compiled Swift edit was on the screen in 2.5 seconds, and in 5 seconds the first time. It took 16 before AppPath compiled only TCGer's own files. These times come from Linux machines with four cores.

## How it works

[modules.js](hot/modules.js) builds every file of the app on its own, with the same esbuild settings as the published bundle. [runtime.js](hot/runtime.js) runs those files in the phone and replaces the ones that change. [React Refresh](https://www.npmjs.com/package/react-refresh) then redraws the components. The [server](hot/server.js) lays the live apps over `dist/pages` and does not change that folder, except for the Swift build.

The server accepts requests from this computer only.

All phones and tabs [share their connection](hot/events.js) for live changes. A browser allows six to one server, and a phone with one of its own soon left none for the next. Chrome on Android cannot share them, so keep fewer than six phones open there.

[code.js](workspace/code.js) reads from Git what is not committed. For [the last commit](LOCAL.md#your-files-and-the-last-commit) it makes a temporary folder with the old text of the changed files and links to all others. The app is built from there when somebody first asks for it, which took 1 to 2 seconds for TCGer and 4 to 7 for PGMaps.

With `--swift`, the server builds everything once when it starts. After that [quick.py](ios/quick.py) compiles only TCGer's files that changed, with the settings of that first build but without optimisation, and links them to the finished libraries. A file that the preview leaves out starts nothing. If another set of files belongs to the app, the server builds everything again. Each compiled edit replaces the TCGer app in `dist/pages` with a larger, slower one. Run `npm run build:uikitweb -- ios` on a clean checkout before you publish that folder.

## Limits

- React Native files are swapped. Changes to native modules, `app.config.ts` or packages need a new `npm run hot`.
- The Swift and React Native previews run in their web form. Editing them does not update an iPhone. For any other Expo project, see [your Expo app on the phone](EXPO.md).
- The Android Preview uses a development WebAssembly build in memory. Only **Run and watch** installs APKs. Editing a Kotlin file does not swap code into a running process.
- Newer PGMaps files that AppPath stages outside the checkout are watched too, but editing them does not change the checkout.

```sh
npm run test:hot
```

`npm run test:hot-swift` does the same for `--swift` and needs the Swift toolchain. The tests edit real files in the checkouts and put them back. `npm run test:code` commits, changes branch and removes files, on copies in a temporary folder.

## When a change of AppPath no longer fits

AppPath changes some lines of PGMaps for the browser. If you edit such a line, the terminal says which change no longer fits, and your file is used as it is. Only the hook that opens a view in `App.tsx` has to fit. Without it no view could show its screen, so there you get an error.
