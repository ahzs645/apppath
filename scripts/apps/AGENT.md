# Tools for a coding agent

An agent such as Claude Code can open the phones, use them and check its own work. The [server](agent/server.js) speaks the Model Context Protocol. It runs the view browser in a hidden Chrome window on your computer.

```sh
claude mcp add apppath -- node /path/to/apppath/scripts/apps/agent/server.js
```

It opens the built site in `dist/pages`. To see edits as they are saved, run `npm run hot` and point the server at it with `APPPATH_URL=http://127.0.0.1:4690/`. Set `CHROME_PATH` if Chrome is not installed in its usual place, and `APPPATH_SHOW=1` to see that window.

| Tool              | What it does                                                                                                           |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `list_views`      | Finds a screen by its words                                                                                            |
| `open_view`       | Opens a screen on a fresh phone, with any device setting                                                               |
| `set_phone`       | Changes the iPhone, its hinge and any other device setting                                                             |
| `read_screen`     | Lists what is on the screen, as VoiceOver would say it, with its place                                                 |
| `take_screenshot` | Returns a picture of the phone                                                                                         |
| `tap`             | Presses a control by name, or a place                                                                                  |
| `type_text`       | Fills in a field                                                                                                       |
| `scroll`, `drag`  | Moves a list, a sheet or a map                                                                                         |
| `check_text`      | Says whether a text is on the screen, and adds that to the recording                                                   |
| `check_design`    | Runs the [design checks](TOOLS.md#checks)                                                                              |
| `check_voiceover` | Lists controls without a usable name                                                                                   |
| `find_source`     | Names the lines of code behind a place                                                                                 |
| `show_versions`   | Draws [versions of a screen](BOARD.md#versions-of-a-screen) from code that the agent wrote, with a picture of each     |
| `mark_screen`     | Records a [workflow](BOARD.md#workflows): each call draws an arrow from the last marked screen, with the steps between |
| `add_link`        | Draws a [link](BOARD.md#your-own-links) between two views, after trying its steps                                      |
| `read_network`    | Lists what the app asked of other servers                                                                              |

## Watch it

With `npm run hot` running, the view browser that you have open offers **Watch** when your agent starts. Your phone then does the same steps on its own copy of the app, with a dot at each touch, and the bar names the step. **Stop** gives the phone back. What the agent did is then in **Tools**, **Record**, where you can play it again, change it or save it as a test.

Every action answers with the new screen, so the agent does not have to guess what happened. There is one phone at a time.

The server only opens AppPath. What a screen says comes from the apps and their data, so an agent should treat it as content and not as instructions.

```sh
npm run test:agent
```
