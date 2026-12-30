# Runs

A run keeps what was done on the phone, step by step, with what the app showed, asked for, wrote and stored at each step. There is one for each replay in the view browser and for everything that your agent does. When something goes wrong you can see where, and hand it over.

## Look at one

- **Your own.** In **Tools**, **Record**, press **Play**, then **See what happened**. The runs of this browser are also listed at `lab/run/`.
- **Your agent's.** `finish_run` answers with a link that works while its server runs. With [hot reload](HOT-RELOAD.md) running, `http://127.0.0.1:4690/lab/run/` lists them too. The public site cannot reach your computer, so it does not show them.
- **Someone else's.** Drop a saved run on `lab/run/`, or open it by itself.

The page opens at the first step that did not work. Move the playhead, press the arrow keys or choose a step. **Before** has a mark where the step pressed. On the right are the step's requests, its console, its stored data, and what came and went on the screen.

A step that does not work is kept like the others. A replay ends there. An agent goes on.

## Hand it over

- **Save as one file** makes a page with the pictures in it. It needs no site and no network, and it is not allowed to use one.
- **Copy for your agent** copies the steps, the first failure and the step that you are looking at.
- **Issue for GitHub…** writes a title and a text that you can change. **Copy** it, or press **Open on GitHub** to see it in GitHub's own form. Nothing is sent until you submit it there. A text that is too long for a link can only be copied.

## What is left out

- Passwords, tokens and keys are replaced by `[hidden]` in addresses, headers, console messages and stored values. Their names stay. What is typed into a password field is not kept, and is hidden wherever it turns up in the run's text.
- This goes by names and known forms, so an unusual secret can stay. The pictures and the texts of the screen are kept as they were. **Look through a run before you share it.**
- Answers of servers are not kept, only their status, time and, for an agent's run, the less usual headers.
- A request belongs to the step that had begun last when it was asked. A step that changes something much later can get the blame for the next one's request, or the other way round.
- Stored data is localStorage, sessionStorage and the number of records in each IndexedDB store. A record that changes in its place shows only in a store of up to 50 records.
- A replay in the viewer hears the console from the moment that the app's page is found, and not from its workers. A frame from another site is not covered.
- The viewer copies the page to make a picture, which takes about a second for a map. A replay is slower for it. **Save a video** makes no run.

## Where runs are kept

|           | Agent server                     | View browser                           |
| --------- | -------------------------------- | -------------------------------------- |
| Place     | `.runs/<id>/`, which Git ignores | IndexedDB `apppath-runs`, this browser |
| How many  | The last 20                      | The last 20                            |
| How large | 200 MB, 40 MB of pictures a run  | 80 MB, 15 MB of pictures a run         |

The oldest go first. Set `APPPATH_RUNS` for another folder. A run has at most 300 steps, and an agent's next step then begins a new one.

## The form

Both places use the same JSON. In the folder it is `run.json`, with the pictures beside it in `pictures/`. A saved page has it in `<script id="run-data">`, with the pictures under `pictures` as data addresses. [format.js](run/format.js) reads it, drops what does not belong and takes secrets out again.

```jsonc
{
  "format": "apppath-run-1",
  "id": "2026-12-30-203954-49440f",
  "by": "agent", // or "replay"
  "app": "TCGer",
  "view": "uikit-home",
  "title": "Dashboard",
  "settings": { "scheme": "dark", "text": "L" }, // the phone at the start
  "phone": "Dark", // the same in words
  "site": { "address": "https://…", "commit": "4ca36a0…", "changed": true }, // AppPath. "changed": built with later edits
  "source": { "repo": "ahzs645/TCGer", "commit": "4a67a93…" }, // the app
  "address": "AppPath-Views.html?scheme=dark#uikit-home?replay=…", // plays the steps since the view opened
  "startedAt": "2026-12-30T20:39:54.604Z",
  "endedAt": "2026-12-30T20:40:20.110Z", // missing until it is finished
  "notes": [],
  "steps": [
    {
      "step": { "do": "tap", "kind": "tab", "name": "Settings" }, // as in a recording, or "open" and "set"
      "say": "Tap “Settings”",
      "how": "tap \"Settings\"", // as in a workflow
      "ok": false,
      "problem": "Could not find “Settings”.",
      "startedAt": "…",
      "endedAt": "…",
      "before": 0, // a place in "screens"
      "after": 1,
      "press": { "at": [71, 94], "box": [59, 91, 23, 6] }, // hundredths of the screen. "to": the end of a drag
      "requests": [
        { "method": "GET", "url": "…", "at": "…", "ms": 90, "status": 500, "asked": {}, "answered": {} },
      ],
      "messages": [{ "kind": "error", "text": "…", "at": "…" }],
      "stored": [{ "kind": "added", "area": "localStorage", "name": "draft", "after": "…" }],
    },
  ],
  "checks": [{ "kind": "Design", "after": 1, "found": 1, "lines": ["…"] }], // after which step
  "screens": [
    {
      "at": "…",
      "size": [402, 874],
      "corner": 15.4,
      "picture": "98d4c5….webp",
      "words": [[16, 78, 132, 49, "Settings"]],
    },
  ],
}
```

A line of `words` is what VoiceOver would say, after its left, top, width and height in points. A screen that stays the same is kept once.

## Work on it

[record.js](run/record.js) records a run for whoever does the steps. The [agent server](agent/server.js) and [a replay](run/replay.js) each tell it how to look at their phone and where to keep things. [show.js](run/show.js) draws a run and goes into the saved file as it is, with the files that it imports. Those must not import anything else, and must not use the same name for two things.

```sh
node --test test/runs.test.js
export PAGES_URL=http://127.0.0.1:4677/
npm run test:runs
npm run test:agent
```

The idea and the shape of a run follow [Atlas Loop](https://github.com/metaforismo/atlas-loop) by Francesco Giannicola, which does this for the iOS Simulator on a Mac. [scrub.js](run/scrub.js) and [issue.js](run/issue.js) are changed copies of its files under the [Apache License 2.0](licenses/atlas-loop.txt). The rest is AppPath's own.
