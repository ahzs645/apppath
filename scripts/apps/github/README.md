# An app from a GitHub link

Paste a link to a public repository on `lab/github/` and see its SwiftUI app on the phone. AppPath's [instant preview](../INSTANT.md) draws it from the source. Nothing is compiled, and no server of AppPath is in between.

**It is an estimate**, with the [limits of the instant preview](../INSTANT.md#what-it-does-not-do).

## Links that work

| You paste                                        | You get                                                           |
| ------------------------------------------------ | ----------------------------------------------------------------- |
| `https://github.com/owner/name`, or `owner/name` | The newest commit                                                 |
| A link to a branch, a tag or a commit            | That version. A branch may have a slash in its name               |
| A link to a folder                               | Only the app in that folder. Use this for a very large repository |
| A link to a Swift file                           | The whole app, open at a screen of that file                      |

The page then turns the address into `?repo=owner/name@commit&screen=Name`. It names one commit, so it shows the same thing for everybody, later too.

## What it shows

1. **Whole app:** what the app opens with.
2. **Previews in the code:** each `#Preview` and `PreviewProvider`. They often have sample data.
3. **Screens and parts:** every other view that needs no value from outside. It gets the environment that the app gives.
4. **Widgets:** each home screen and lock screen widget, once for each of its sizes, with its name from the code. It shows what the widget's own `#Preview` gives it, or else what its provider shows first. [How they are found](../WIDGETS.md#finding-widgets).

With more than one app in a repository you can choose. Live Activities, watch apps, tests and Pods are left out. **What will be missing** lists packages, UIKit parts, maps and the like. Under the phone is what the engine could not draw.

| Project                                  | From a link                                   |
| ---------------------------------------- | --------------------------------------------- |
| SwiftUI                                  | Yes, as an estimate                           |
| SwiftUI with UIKit                       | The SwiftUI views. UIKit parts are grey boxes |
| Widgets made with WidgetKit              | Yes, as an estimate                           |
| UIKit only, Objective-C, Flutter, Kotlin | No. They have to be compiled first            |
| React Native, Expo                       | Not yet. Use [your own computer](../EXPO.md)  |

## Where it reads

| Host                        | For                                                        | Other sites may read it       |
| --------------------------- | ---------------------------------------------------------- | ----------------------------- |
| `api.github.com`            | The commit and the list of files, two questions a link     | Yes                           |
| `raw.githubusercontent.com` | Each file                                                  | Yes                           |
| `data.jsdelivr.com`         | The list of a known commit, when GitHub's limit is used up | Yes, up to 50 MB a repository |
| `codeload.github.com`       | Not used: the zip of a repository                          | No                            |

GitHub answers 60 questions an hour from one connection without a token. When they are used up, the page says at what time to try again. A link to a commit then still works.

It reads up to 1,200 files and 8 MB of Swift, 1 MB for a file, and 40 MB of the app's pictures. For more it offers the folders. Git LFS files and submodules are not read.

## Safety

- The Swift is read as text and interpreted in WebAssembly, with a limit for each step. Nothing of a repository becomes HTML or a script.
- Both pages have a content security policy. They can talk only to this site and the three hosts above, so an app's pictures from the web do not load.
- No token, no cookies, no private repositories. The hosts see which repository you open.
- The last six versions that you read and the last eight names stay in this browser. **×** and **Forget all** remove them. **Settings › General** in the viewer can turn that off, and the use of the copy too.
- GitHub also gives commits of someone else's copy under the name of the original. A commit in a link is therefore no proof of who wrote it.

## Files

[link.js](link.js) reads a link, [files.js](files.js) chooses the files, [read.js](read.js) asks the hosts, and [swift.js](swift.js) finds the apps and screens. [phone/](phone/phone.js) is the phone. It can also be opened by the viewer: `lab/github/phone/?repo=owner/name@commit&view=Name`.

## Test

```sh
npm run test:github
```

It needs the built site, with `CHROME_PATH` and `PAGES_URL`. [stand-in.js](stand-in.js) answers for GitHub, so it needs no network.
