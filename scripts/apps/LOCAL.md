# On your own computer

`apppath open` shows the app of a checkout in the whole [viewer](../../VIEWS.md): map, details, tools, notes and runs. Save a file and the phone changes. Your coding agent uses the same workspace.

## Start

Build AppPath once, as the [app guide](README.md) says, and run `npm link` in its folder. Then go to a checkout of TCGer or PGMaps, whatever its folder is called:

```sh
apppath open
```

It looks for submodules that were not fetched, starts [hot reload](HOT-RELOAD.md) and opens the viewer. `apppath --help` has the options.

## The workspace

What you make is kept in a workspace: a folder in `~/AppPath`, one for each repository. **Nothing is written to the repository.** `APPPATH_HOME` chooses another place.

| Part                      | Holds                                                        |
| ------------------------- | ------------------------------------------------------------ |
| `workspace.json`          | Its name, the repository, and each branch and commit it used |
| `notes.json`, `links.txt` | Your notes and links                                         |
| `flows`, `versions`       | Workflows, and versions of screens                           |
| `runs`                    | The agent's [runs](RUNS.md)                                  |
| `stamps.json`             | The branch and commit that each thing was made at            |
| `local.json`              | Where the checkout is. It stays on this computer             |

The first time, notes and workflows that this browser had for the same address move into an empty workspace. Pictures that the browser takes, and the runs of your own replays, still stay in the browser.

### The repository, branch and commit

With a Git remote, the workspace remembers `owner/name`, the branch and the full commit, and whether some files were not committed. A user name or token in the address is left out. The next `apppath open` in any clone of that repository finds the same workspace.

Press the workspace under the app's name to see this, with links to GitHub. It follows when you change branch or commit. A commit that was not pushed has no link.

| You want                                      | Use                                           |
| --------------------------------------------- | --------------------------------------------- |
| Remember no repository                        | `apppath open --untied`                       |
| Tie one later, or forget the repository       | `apppath tie`, `apppath untie`                |
| Another workspace for the same repository     | `apppath open --new "Ideas"`                  |
| Choose one                                    | `apppath open --workspace "Ideas"`            |
| Keep it in the repository, to share it by Git | `apppath open --in-repo`, in `.apppath`       |
| Give it to somebody                           | `apppath export`, then `apppath import` there |
| Add a file to a workspace that you have       | `apppath import <file> --into "Ideas"`        |

`export` leaves out runs, because their pictures and requests can be private. `--runs` adds them.

The viewer does the same. Press the workspace under the app's name, then **Export** or **Import**. The file is the one that [the public site](../../VIEWS.md#export-and-import) uses, so work can go from there to your computer and back.

- Importing only adds. What is the same is left out, and a name that is taken gets a number.
- Each thing keeps the branch and commit that it was made at.
- `--into` needs the workspace to be closed. While it is open, import in the viewer.
- TCGer and PGMaps have [workspaces in this repository](../../workspaces/README.md), which you can open and add to.

## Your coding agent

Add AppPath once for all your repositories:

```sh
claude mcp add --scope user apppath -- apppath mcp
```

It takes the workspace of the folder that the agent works in, or the one that is open. `apppath open --connect` writes the same to the repository's `.mcp.json` instead, for everyone who uses it.

- `status` says which repository, branch and commit this is, and which screens run from your files.
- `wait_for_change` waits until a saved edit is on the phone, or answers with the error.
- The [other tools](AGENT.md) open, press, read and check screens.

The agent has its own phone. Your viewer follows it when you turn on [watching](AGENT.md#watch-it).

## Which screens are yours

**Runs from** in the details says **Your files** or **An older build**.

| Screens                                 | From your files              |
| --------------------------------------- | ---------------------------- |
| PGMaps                                  | Yes                          |
| TCGer, React Native and instant preview | Yes. The preview estimates   |
| TCGer, compiled Swift                   | With `--swift` and Swift 6.4 |
| TCGer for Android                       | No                           |

The pictures on the map, the app tree, **Components** and the list in **Redline** are those of the published site.

## Before App Review

`apppath review` reads the Swift source for two things that Apple refuses: functions that need a reason in `PrivacyInfo.xcprivacy`, and private parts of iOS. It does not see libraries or the built app. [sdk-surface](https://github.com/baekjosh/sdk-surface), where the idea is from, checks those on a Mac.

## Safety

The server listens only on this computer. Only the viewer that it served can change a workspace.
