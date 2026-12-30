# App map

`lab/atlas/` shows the screens of each app, the taps between them and the controls on each. It is made of the viewer's own parts: the list, the map with its arrows, the toolbar and the panel. **App map** in the viewer's left bar opens it, and **Screens** goes back. In the panel, **Screen** says how to get to a screen and where it leads, and **Crawler** says where the crawler goes. **Open it live** starts the app and repeats the taps, so you arrive at the running screen. The search field finds a screen or a button by name. The same maps are on the [board](BOARD.md#workflows) as **Workflow: App map**.

[The crawler](atlas/crawl.js) makes a map from a running app. It opens the app, reads the names that the controls give to screen readers, presses each one and records where it leads. It works on the phones here and on any web app.

```sh
export PAGES_URL=http://127.0.0.1:4677/
npm run atlas -- --app pgmaps                  # map one app again
npm run atlas -- --app apppath --window phone  # only one window size
npm run atlas -- --app tcger --seconds 60 --screens 20 --out /tmp/try
npm run atlas -- --check                       # replay the saved maps
npm run atlas -- --check --app pgmaps --only s36,s37
npm run atlas:coverage                         # compare with the source again
```

It uses two pages at a time (`--workers`). `--verbose` names each screen as it is found. `--check` replays the way to every screen. It fails when a screen cannot be reached or its controls have changed, which makes the map a navigation test as well.

## See and steer where it goes

Open **Crawler** in the panel of the App map. Each screen says how many controls were not tried, left or blocked, and the selected screen shows them in colour on its picture. The list beside it says what happened to each control, and has a choice:

| Choice                       | What the crawler does                                                               |
| ---------------------------- | ----------------------------------------------------------------------------------- |
| **Auto**                     | Decides by [its own rules](#how-it-goes-about-it)                                   |
| **Follow**                   | Presses it. In a list, only the rows you follow are pressed and the others are left |
| **Block**                    | Never presses it on this screen                                                     |
| **Stop at this screen**      | Keeps the screen, and presses nothing on it but the way back                        |
| **Rows to try in each list** | How many rows of a list to press, when you do not want to choose them               |

Screens that nothing else leads to turn pale as you choose, so you see what the next map leaves out. This is how to keep a list without an end small: on PGMaps' **Projects**, four projects of different kinds are followed and the other rows are left.

To watch a crawl, and to steer it while it runs:

```sh
npm run atlas -- --app pgmaps --watch
```

Open the address it prints. Choose, then press **Start**. A ring shows the screens it is on, and **Follow along** keeps the current one in view. **Pause** holds it. A choice counts at once: a screen that is blocked is left, and goes from the map. **Stop and save** checks the ways to what was found and saves the map. Your choices are saved in the app's settings file. The page is only served to this computer (`--port`, usually 4690). Ctrl+C ends it, and a crawl that is still running is not saved.

At the end the crawler says which names in the plan matched nothing.

On the website the choices stay in your browser. **Copy the plan** gives the text for the settings file:

```json
{
  "plan": {
    "Projects": { "follow": ["Flight paths", "Climate and Health"], "block": ["Project folder"] },
    "Map legend": { "stop": true },
    "Search": { "rows": 3 },
    "*": { "block": ["Share"] }
  }
}
```

A screen has the name it has on the map, and `*` is every screen. A control is named in full or by its first line, and `Flight*` is all that starts so. Numbers and dates may differ. A [dangerous control](#what-it-never-presses) stays alone even if you follow it. Only `allow` can permit it.

## Add an app

Write a file `atlas/apps/<name>.json`. Only `url` is needed.

```json
{
  "title": "My shop",
  "kind": "web",
  "url": "https://localhost:3000/",
  "windows": [
    { "id": "phone", "width": 390, "height": 844, "touch": true },
    { "id": "desktop", "width": 1280, "height": 800 }
  ],
  "skip": ["Start import"]
}
```

| Setting            | What it says                                                                                                                     |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| `title`, `first`   | The name of the app and of its first screen                                                                                      |
| `kind`             | `phone` (the usual) or `web`. A web app's screens are known by their address too                                                 |
| `url`              | Where it starts, from `PAGES_URL` or as a whole address                                                                          |
| `windows`          | The sizes to map. Each has an `id`                                                                                               |
| `ready`            | When it has started: `show` and `hide` are selectors, `controls` is the least number of controls                                 |
| `origins`, `paths` | Other sites that belong to the app, and the pages to stay on. `lab/*` means all below `lab/`                                     |
| `ignore`, `hash`   | Parts of the query that do not matter, and `"hash": true` if the part after # is a page                                          |
| `skip`, `allow`    | Controls never to press, by words, and controls to press although a [dangerous word](#what-it-never-presses) is in them, by name |
| `languages`        | The languages of the app, such as `["de"]`, if the page does not say                                                             |
| `names`            | Better names: `{ "Add a sample card": "Add card" }`                                                                              |
| `plan`             | [What to follow and what to leave alone](#see-and-steer-where-it-goes), by screen                                                |
| `limits`           | `screens`, `states`, `depth`, `seconds`, `rows`, `most` and `loading`. [settings.js](atlas/settings.js) explains each            |
| `session`          | A [saved sign-in](#apps-with-a-sign-in)                                                                                          |
| `board`            | The view that the workflow on the board starts from. Without it, the map stays out of the board                                  |
| `source`           | `pgmaps` or `tcger`, to compare the map with that source                                                                         |

Map only apps that are yours or that you may test. The crawler presses every button it does not know to be dangerous.

## What it never presses

Controls with words such as delete, remove, erase, sign out, pay, buy, send, invite or call are left alone. [The list](atlas/never.js) is compared by whole words with the label, the id and the address that a form goes to. It also covers links that phone or write to somebody, and downloads. Other languages are used when the page or `languages` names them. Each screen in the map lists what was left alone and why.

A word can be missing from the list, and an icon can have no name at all. Use an account and data that you can lose.

## How it goes about it

- **Same screen or not.** Two readings are one screen if they share 80% of their controls and do not have different headings. In a web app they also need the same address, where `/users/42` counts as `/users/:id`. A sheet that opens over two screens is one screen.
- **States.** A sheet pulled higher, or a list that is filtered, has almost nothing new. It is saved with `state: true` and `of`, the screen it belongs to. States have a limit of their own.
- **Names.** The heading or title of the screen comes first, then the control that led there. "Close" or "Change panel height" is never a name.
- **Loading.** It waits up to ten seconds while a screen says that it is loading. A screen that never finished is marked `loading`.
- **Walking.** It goes on from the screen it is on, along the shortest way it knows, and starts the app again only when that is faster. At the end it tries the way to every screen from a fresh start and takes the picture there. A way that did not work again is marked `unsure`. A tab can remember where you were in it, so only the first place it showed counts.
- **Lists.** After two rows led to the same kind of screen the rest are left. A menu goes on to eight. A control that did the same on two screens, such as "Add" on every map, is left on the others.
- **Other sites.** All links that leave the app lead to one screen, "Outside the app", with the addresses. They are not opened.
- **Ids.** A new map is compared with the saved one, and a screen that is still there keeps its id and its name. Your notes and links stay valid. `--rename` makes new names. The id of a screen that is gone is not used again.

## Apps with a sign-in

Sign in once in a browser window and save it. The file is as good as your password.

```sh
mkdir -p .sessions
npx playwright-core open --save-storage=.sessions/shop.json https://localhost:3000/
```

Put `"session": ".sessions/shop.json"` in the settings. Git leaves out `.sessions/` and `*.session.json`, and the crawler stops if Git would keep the file. The map and its pictures show what is in that account, so nothing is saved without `--save-signed-in`.

## What the source has besides

PGMaps and TCGer's instant preview say which components are on the screen. [component-index.js](views/component-index.js) looks in the source for every view that is opened as a sheet, a page or a tab, and `npm run atlas:coverage` prints those that no screen shows. The map file has the count in `coverage`. Ways that are only in the code are in `codeLinks`, each with `code: true`, because nobody has seen them work.

## The map file

`atlas/data/<name>.json`, with the pictures in a folder beside it.

| Part        | What is in it                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `windows`   | `id`, `width`, `height`, the `first` screen, and how many taps were not tried (`untried`), left (`skipped`), blocked by the plan (`blocked`), too many taps away (`deep`) or dangerous (`never`)                                                                                                                                                                                                                                                     |
| `screens`   | `id`, `title`, `window`, `picture`, `path` (the taps from the start) and `items` (the controls with their places). `more` counts controls left out of a long list. Each control says what was done with it in `tap`: `done`, `same`, `familiar`, `left`, `waiting`, `deep`, `blocked`, `never`, `failed` or `full`. `list` numbers the list that a `row` is in. Maybe `address`, `heading`, `state` with `of`, `never`, `views`, `loading`, `unsure` |
| `pair`      | On a screen in the second window: the same screen in the first                                                                                                                                                                                                                                                                                                                                                                                       |
| `links`     | `from`, `to` and the control: `kind`, `name`, `nth`, `box`. `address` for another site. `doubt` if it did not lead there from a fresh start                                                                                                                                                                                                                                                                                                          |
| `coverage`  | `opened`, `onMap` and the list `missing`                                                                                                                                                                                                                                                                                                                                                                                                             |
| `codeLinks` | `from`, maybe `to`, `view`, `how` and `place` in the source                                                                                                                                                                                                                                                                                                                                                                                          |

## What it does not do

- The map covers what was reached within the limits. The page shows the number of taps that were not tried.
- Text entry, holds, swipes and gestures on a map are not explored.
- A control without a name cannot be pressed by the crawler, or found with a screen reader.
- PGMaps uses live public data, so the names on a screen can change between runs.

The idea of a map of screens and paths comes from [Revyl Atlas](https://revyl.com/platform/atlas/), which records hosted builds. This version runs on your computer and uploads nothing. The same-screen test, the walk over known links, the rule for lists, the match of two crawls and part of the list of dangerous words are adapted from [AppScreenMap](https://github.com/MKS-01/appscreenmap), and the look into the source from [app-map](https://github.com/qaulv/app-map-skill). Both are under the MIT licence ([1](licenses/appscreenmap.txt), [2](licenses/app-map-skill.txt)).
