# Compare two versions

[Compare two versions of TCGer](https://projects.ahmadjalil.com/apppath/lab/compare/) draws the app from two versions of its source and shows what is different on each screen. Nothing is built. The browser reads the source from GitHub and the [instant preview](INSTANT.md) draws it.

## Choose the versions

Write a branch, a tag, a commit or a GitHub link of `ahzs645/TCGer` in **Before** and **After**, then press **Compare**. At first it compares the version that this site was built with to `main`. The address keeps the choice, so you can send it: `lab/compare/?from=v1.0&to=main&screen=home`.

If both versions went on after they split, the picture before is the place where they split. You then see only what the second one adds, as in a pull request. The page shows the commit of each side.

## Look at a screen

| Do                       | To                                                       |
| ------------------------ | -------------------------------------------------------- |
| **Side by side**, or `1` | See both pictures                                        |
| **Flip**, or `2`         | See one picture. Press it or the space bar for the other |
| **Live**, or `3`         | Use both screens. What you do on one happens on both     |
| **Marks**, or `m`        | Show or hide the marks                                   |
| Up and down              | Go to the next screen                                    |
| Escape                   | Go back to the list on a phone                           |

A box marks a part that changed. An arrow goes from the old place of a part to its new one. **What changed** says it in words; press a line to see its place. **Changed files that lead to it** starts with the files that draw the screen, then those that they use. It is found by names in the source, so it can list a file too many.

## What to know

- The preview is an estimate. It does not compile the app and does not know every part of SwiftUI.
- It draws the 27 sample screens in light mode on the usual iPhone, from their first state. A change on another screen, or behind a tap, does not show.
- A change further down than the first view is only given in words.
- The first visit reads about 240 files. The browser keeps them, and later reads only what changed.
- GitHub answers 60 questions an hour for one connection. A new pair of versions takes about 3 to 8. The page says when you can go on.
- Only commits on TCGer's own branches and tags are read, never those of someone else's copy.
- TCGer's source goes from GitHub to your browser. It is not on this site.

## Compare two sets of pictures

The [board](BOARD.md#pictures) keeps a picture of each view. This compares two folders of them, for example from before and after your change:

```sh
cp -r .sources/pictures /tmp/before
npm run pictures -- --again
npm run compare -- --from /tmp/before --to .sources/pictures --out /tmp/changes
```

It writes `changes.json` with the views that are new, gone or changed, the areas that changed, how much of the picture that is, and the changes to buttons and other controls in words. Light and dark are compared separately. The pictures are slightly blurred by their format, so a very faint change is left out. A map or a moving picture can count as changed although the app is the same.

[changes.js](board/changes.js) reads the file. The same comparison makes the [history](BOARD.md#history) of the site.

## Files

| File                                   | What it does                                      |
| -------------------------------------- | ------------------------------------------------- |
| [compare.js](compare/compare.js)       | The page                                          |
| [github.js](compare/github.js)         | Finds versions and reads what changed             |
| [phones.js](compare/phones.js)         | The hidden phones that draw the screens           |
| [difference.js](compare/difference.js) | Finds the changed and moved areas of two pictures |
| [words.js](compare/words.js)           | Says what changed, and finds the files behind it  |
| [folders.js](compare/folders.js)       | `npm run compare`                                 |

`difference.js` is made after the visual comparison of [Screenmap](https://github.com/aleqsio/screenmap), and the look of the page after [Screen Atlas](https://github.com/rio-sanjuan/screen-atlas). Both have the MIT licence; [their notices](licenses) are published with the page.

## Test

```sh
npm test
PAGES_URL=http://127.0.0.1:8000/ npm run test:compare
```

The second one needs a [built site](../../VIEWS.md) and `CHROME_PATH`. GitHub's answers are made up in the test. Name parts to run only those, such as `npm run test:compare -- changes folders`.
