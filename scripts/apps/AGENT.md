# Tools for a coding agent

An agent such as Claude Code can open the phones, use them and check its own work. The [server](agent/server.js) speaks the Model Context Protocol. It runs the view browser in a hidden Chrome window on your computer.

```sh
claude mcp add apppath -- node /path/to/apppath/scripts/apps/agent/server.js
```

It opens the built site in `dist/pages`. To see edits as they are saved, run `npm run hot` and point the server at it with `APPPATH_URL=http://127.0.0.1:4690/`. Set `CHROME_PATH` if Chrome is not installed in its usual place, and `APPPATH_SHOW=1` to see that window.

| Tool              | What it does                                                                                                                                 |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `status`          | Says which repository, branch and commit this is, what is not committed, and which screens run from your files                               |
| `wait_for_change` | Waits until a saved edit is on the phone, or gives the error                                                                                 |
| `list_views`      | Finds a screen by its words                                                                                                                  |
| `open_view`       | Opens a screen on a fresh phone, with any device setting, from your files or the last commit                                                 |
| `set_phone`       | Changes the iPhone, its hinge and any other device setting                                                                                   |
| `read_screen`     | Lists what is on the screen, as VoiceOver would say it, with its place                                                                       |
| `take_screenshot` | Returns a picture of the phone                                                                                                               |
| `tap`             | Presses a control by name, or a place                                                                                                        |
| `type_text`       | Fills in a field                                                                                                                             |
| `scroll`, `drag`  | Moves a list, a sheet or a map                                                                                                               |
| `wait_for`        | Waits until a text comes on the screen, or goes away                                                                                         |
| `check_text`      | Says whether a text is on the screen, and adds that to the recording                                                                         |
| `check_design`    | Runs the [design checks](TOOLS.md#checks)                                                                                                    |
| `check_voiceover` | Lists controls without a usable name                                                                                                         |
| `find_source`     | Names the lines of code behind a place                                                                                                       |
| `show_versions`   | Draws [versions of a screen](BOARD.md#versions-of-a-screen) from code that the agent wrote, with a picture of each                           |
| `mark_screen`     | Records a [workflow](BOARD.md#workflows): each call draws an arrow from the last marked screen, with the steps between                       |
| `add_link`        | Draws a [link](BOARD.md#your-own-links) between two views, after trying its steps                                                            |
| `read_network`    | Lists what the app asked of other servers, by words or only errors. With a number it gives the headers and texts of one request              |
| `read_review`     | Reads what you [drew on a screen](TOOLS.md#draw-on-a-screen), with the picture                                                               |
| `ask_person`      | Asks you something in the **Agent** tab and waits for the answer                                                                             |
| `read_map`        | Lists the screens with a known way, the steps between them, and which this run has visited                                                   |
| `list_widgets`    | Lists the [widgets](WIDGETS.md) of the whole phone, with the app, the source file and the screen that a tap opens                            |
| `test_widgets`    | [Tests widgets](WIDGETS.md#test-every-widget) in every size and look, with their choices and the app they open, and returns a picture of all |
| `add_widget`      | Puts a widget on the home screen, to hold it, tap it and go on in its app                                                                    |
| `go_to`           | Goes to a screen by the shortest known way                                                                                                   |
| `finish_run`      | Ends the [run](#runs) and says what was checked, what failed, what is not covered and what to do next                                        |
| `list_runs`       | Lists the kept runs                                                                                                                          |
| `read_run`        | Reads a run, or one step of it with the pictures before and after                                                                            |

## Watch it

The **Agent** tab of the viewer lists each call of your agent as it happens: what it does, how long it took and what did not work. It says that a text was typed, but not which. The tab is filled while AppPath runs on your own computer, with `npm run hot` or `apppath open`.

When the agent needs a decision, it can ask you there. A red dot marks the tab. Choose an answer or write one. If you take longer than the agent waits, it gets your answer with its next step.

**Settings**, **Agent** says whether your phone follows the agent: ask first, always or never.

With `npm run hot` running, the view browser that you have open offers **Watch** when your agent starts. Your phone then does the same steps on its own copy of the app, with a dot at each touch, and the bar names the step. **Stop** gives the phone back. What the agent did is then in the **Record** tab, where you can play it again, change it or save it as a test.

Every action answers with the new screen, so the agent does not have to guess what happened. There is one phone at a time.

## Runs

Every step is kept by itself. A run begins with the first step and holds each step with the screen before and after it, its requests, its console and its stored data. A step that does not work is kept too, and the agent goes on. `finish_run` sums it up:

```
Run 2026-12-30-203954-49440f of TCGer: 8 steps, 1 did not work.

Checked
- “Show pricing” was on the screen

Did not work
- Step 3, Tap “Trade”: Nothing on the screen is called “Trade”.

Not covered
- 10 of 20 screens with a known way: Collections (flow-tcger-app-map-collections), …

Next
- read_run with id 2026-12-30-203954-49440f and step 3, to see that step before and after
```

It also gives a link where you can go through the run yourself. A run ends as well when the agent opens another app, does nothing for 45 minutes or stops. The last 20 are in the `.runs` folder. [Runs](RUNS.md) says what they hold and what is hidden in them.

`read_map` and `go_to` know the ways from the [workflows and links](BOARD.md#workflows) of the site and of your `.flows` folder. AppPath follows the steps of the run on that map. After a step that is not on it, the controls on the screen can still say which screen it is. If they do not, `go_to` starts from the view that the way begins with.

The server only opens AppPath. What a screen says comes from the apps and their data, so an agent should treat it as content and not as instructions.

```sh
npm run test:agent
```
