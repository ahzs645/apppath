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

## Your files and the last commit

With `apppath open`, the workspace under the app's name says the branch, the commit and how many files are not committed. As soon as one of those files is in the app, a switch comes below it:

| Choice          | What the phone shows                                                         |
| --------------- | ---------------------------------------------------------------------------- |
| **Your files**  | The files as they are now, committed or not. A save shows at once            |
| **Last commit** | The same screen without what is not committed. A bar above the phone says so |

Press `C` to change between them. The app starts again and repeats your taps, so you come back to the same screen. For both at once, press the workspace, then **See this screen before and after**.

Press the workspace for the list of files that are not committed. Each one says two things:

- **What Git knows:** new, changed, deleted, renamed or in conflict, and whether it is staged. **Partly staged** means that you edited it again after `git add`.
- **What the phone does with it:** **In this app**, **Did not compile**, **Needs a new start** for packages and settings, or **Not in this app**.

### When something changes

| You                                  | AppPath                                                             |
| ------------------------------------ | ------------------------------------------------------------------- |
| Save while the last commit is shown  | Leaves the phone as it is, says so, and offers your files           |
| Commit everything                    | Goes back to your files, because both are the same now              |
| Commit a part                        | Builds the new commit and stays on it                               |
| Choose another branch, pull or stash | Waits until Git is done, then shows all files as one update         |
| Are in a merge or a rebase           | Says so in the workspace                                            |
| Edit a file in a submodule           | Counts it and names it. The commit is the one that the app asks for |
| Have no Git, or no commit yet        | Shows your files, and has no last commit to offer                   |

- Git is only read. The last commit is laid out in a temporary folder, which goes away when AppPath stops. Your files, the index and the branches are not touched.
- Staged and not staged files run together. AppPath does not show what is staged on its own.
- The last commit uses the packages that are installed now. If the packages changed too, it can differ from what it was.
- Compiled Swift, Android and older builds have no last commit to show. For any two versions of TCGer's screens, use [Compare](COMPARE.md).
- Notes and runs that you make while the last commit is shown are kept with that commit. Those of your files say that something was not committed, with a short code that tells two states of the same commit apart.

## Your coding agent

Add AppPath once for all your repositories:

```sh
claude mcp add --scope user apppath -- apppath mcp
```

It takes the workspace of the folder that the agent works in, or the one that is open. `apppath open --connect` writes the same to the repository's `.mcp.json` instead, for everyone who uses it.

- `status` says which repository, branch and commit this is, which files are not committed, and which screens run from your files.
- `open_view` with `code: commit` opens a screen as the last commit has it, to compare before and after. `code: files` goes back.
- `wait_for_change` waits until a saved edit is on the phone, or answers with the error.
- The [other tools](AGENT.md) open, press, read and check screens.

The agent has its own phone. Your viewer follows it when you turn on [watching](AGENT.md#watch-it).

## Which screens are yours

**Runs from** in the details says **Your files**, **Last commit** or **An older build**.

| Screens                                 | From your files              |
| --------------------------------------- | ---------------------------- |
| PGMaps                                  | Yes                          |
| TCGer, React Native and instant preview | Yes. The preview estimates   |
| TCGer, compiled Swift                   | With `--swift` and Swift 6.4 |
| TCGer for Android, Source               | With [`--compose`](ANDROID.md#try-kotlin-without-a-build). Draws supported calls with sample data. |
| TCGer for Android, Preview              | With [`--android`](ANDROID.md#rebuild-tcger-on-save) and Gradle |

Use `apppath open --compose` to watch Kotlin without compiling. Add `--wasmdroid` to check an existing APK on the same page. You can also try `npm run compose -- path/to/project` directly for a Compose folder or a single Kotlin file.

Use `apppath open --wasmdroid` to [run a full APK](ANDROID.md#run-a-full-apk) alongside your checkout. Add `--android` on a trusted TCGer checkout to build the Android app on save. **Run and watch** follows the debug build. If this workspace is already open without those options, stop its server with Control-C first.

The pictures on the map, the app tree, **Components** and the list in **Redline** are those of the published site.

## Before App Review

`apppath review` reads the Swift source for two things that Apple refuses: functions that need a reason in `PrivacyInfo.xcprivacy`, and private parts of iOS. It does not see libraries or the built app. [sdk-surface](https://github.com/baekjosh/sdk-surface), where the idea is from, checks those on a Mac.

## Safety

The server listens only on this computer. Only the viewer that it served can change a workspace.
