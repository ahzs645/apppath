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
| `-- --swift`      | Also compiles TCGer's Swift app when a Swift file changes. Needs the Swift toolchain. |

TCGer's Swift files need no option. The [instant preview](INSTANT.md) draws them from their source as soon as they are saved.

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
| A Swift file, on an instant screen                 | The screen is drawn again from the source and keeps its state. It is an estimate.                   |
| A Swift file, with `--swift`                       | The app is compiled and starts again the same way. State is not kept.                               |

In the test, a saved TCGer component reached the phone in 0.1 seconds. A PGMaps component took 0.5 to 0.8 seconds, and a shared PGMaps list took about 1 second. A changed Swift file took 0.2 seconds on the instant preview. Compiling TCGer's Swift dashboard took 16 seconds. These times come from one Linux machine.

## How it works

[modules.js](hot/modules.js) builds every file of the app on its own, with the same esbuild settings as the published bundle. [runtime.js](hot/runtime.js) runs those files in the phone and replaces the ones that change. [React Refresh](https://www.npmjs.com/package/react-refresh) then redraws the components. The [server](hot/server.js) lays the live apps over `dist/pages` and does not change that folder, except for the Swift build.

The server accepts requests from this computer only.

[code.js](workspace/code.js) reads from Git what is not committed. For [the last commit](LOCAL.md#your-files-and-the-last-commit) it makes a temporary folder with the old text of the changed files and links to all others. The app is built from there when somebody first asks for it, which took 1 to 2 seconds for TCGer and 4 to 7 for PGMaps.

With `--swift`, the server compiles once when it starts, and each compiled edit replaces the TCGer app in `dist/pages`. Run `npm run build:uikitweb -- ios` on a clean checkout before you publish that folder.

## Limits

- React Native files are swapped. Changes to native modules, `app.config.ts` or packages need a new `npm run hot`.
- The two apps run in their web form, as everywhere in AppPath. This is not Metro and does not update an iPhone. For any other Expo project, see [your Expo app on the phone](EXPO.md).
- Newer PGMaps files that AppPath stages outside the checkout are watched too, but editing them does not change the checkout.

```sh
npm run test:hot
```

The test edits real files in the checkouts and puts them back. `npm run test:code` commits, changes branch and removes files, on copies in a temporary folder.

## When a change of AppPath no longer fits

AppPath changes some lines of PGMaps for the browser. If you edit such a line, the terminal says which change no longer fits, and your file is used as it is. Only the hook that opens a view in `App.tsx` has to fit. Without it no view could show its screen, so there you get an error.
