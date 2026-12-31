# How to improve the interface and the animations

For people and coding agents. It covers two different things:

- **The phone:** what the apps draw. It should look and move like an iPhone. [Motion](MOTION.md) has the numbers, [scrolling](SCROLLING.md) the lists.
- **The viewer around it:** the list, toolbar, map, details, runs and comparison. It should stay quiet and look like one Mac app.

## The steps

1. **Name the difference.** Say which view, which control and what is wrong: "the sheet stops dead at its top edge", not "feels off".
2. **Find a source for the right behaviour.** Use the first that answers it:
   1. a measurement or a screen recording of an iPhone
   2. Apple's [design guidelines](https://developer.apple.com/design/human-interface-guidelines/), documentation and videos
   3. a project with an open licence, such as those in the [motion guide](MOTION.md#compared-with-other-implementations)
   4. your own estimate, called an estimate in the guide
3. **Record how it is now.** Take the frames or pictures below before you change anything.
4. **Change the shared value**, not one screen. See [where to change what](#where-to-change-what).
5. **Record it again and compare.** Then check the [list](#before-you-finish).
6. **Write it down:** the number and its source in [Motion](MOTION.md), a row [below](#what-was-improved-so-far), and what you could not test.

Recordings and screenshots that somebody gave you stay out of Git and the site. Write down what you measured in them. Proprietary apps are for ideas only: do not copy, decompile or trace their code.

## See an animation

A single picture does not show movement. This opens a view, presses something, holds every animation that it starts and puts the steps side by side:

```sh
export PAGES_URL=http://127.0.0.1:4677/
npm run frames -- results --tap ".pg-sheet input" --out dist/frames/before
npm run frames -- results --tap ".pg-sheet input" --out dist/frames/after
npm run frames -- results --tap ".pg-sheet input" --out dist/frames/calm --reduce
```

The name is that of a view in the [catalogue](../../VIEWS.md). `--tap` takes the words on a control or a CSS selector, and can be repeated for the way there. `--frames 10` takes more steps and `--dark` uses the dark side. You get `frames.png`, and `frames.json` with the place and opacity of each moving part. Read the numbers too: a part that should be still, or two that should touch, are easier to see there.

It holds CSS animations, transitions and Web Animations. It cannot hold TCGer's compiled Swift, the viewer's map or a drag, which draw or follow by themselves. For those:

- **Drags and springs:** the browser tests in the [motion guide](MOTION.md#checks) move a real pointer and measure on the way. Copy the nearest one.
- **Compiled Swift:** `npm run test:effects`.
- **In a test, measure places from the screen.** A fixed distance goes wrong when a bar changes its width.
- **Real speed:** no test here measures it. Record a [video](TOOLS.md#record) in Chrome on a computer, or try a phone.

For a still screen, use `npm run pictures`, the agent's `take_screenshot`, or [compare two versions](COMPARE.md) of TCGer.

## Where to change what

| To change                                             | Look in                                                                                                                                        |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Speed or bounce of sheets, tabs, menus, keyboard      | `profiles` in [motion.js](controls/motion.js)                                                                                                  |
| A spring from Apple's three forms                     | `spring()` in [springs.js](controls/springs.js)                                                                                                |
| Pulling past an edge                                  | `rubberBand` and `createBand` in [springs.js](controls/springs.js)                                                                             |
| Sheets, tab bar, menus, pages                         | [sheet.jsx](controls/sheet.jsx), [tabbar.js](controls/tabbar.js), [picker.jsx](controls/picker.jsx), [navigation.jsx](controls/navigation.jsx) |
| A menu that grows from its button                     | The steps in [morph.js](controls/morph.js). [picture.js](controls/picture.js) makes the still copy of what leaves                              |
| Lists on pages, and project sheets                    | `[data-ios-page]` in [pg-lists.css](controls/pg-lists.css), `[data-ios-paper]` in [inset.css](controls/inset.css)                              |
| Glass                                                 | [material.js](controls/material.js), [glass-optics.js](controls/glass-optics.js)                                                               |
| Text sizes and spacing on the phone                   | [typography.js](controls/typography.js)                                                                                                        |
| Haptics, and the dots for touches                     | [haptics.js](controls/haptics.js), [feedback.js](views/feedback.js)                                                                            |
| Tab bar, edges and haptics in TCGer's Swift           | [ios-effects.patch](uikit/patches/ios-effects.patch), as the [app guide](README.md#rebuild-and-verify-on-linux) says                           |
| Folding, and the phone in 3D                          | [fold.js](views/fold.js), [bend.js](views/bend.js), [solid.js](views/solid.js)                                                                 |
| The colours, the font and the dark side of every page | [theme.css](views/theme.css)                                                                                                                   |
| The viewer's buttons and layout                       | [views.css](views/views.css)                                                                                                                   |
| The App map's page                                    | [atlas.js](atlas/atlas.js) uses the viewer's parts. [atlas.css](atlas/atlas.css) has only what the crawler adds                                |
| The map's frames, lines and flights                   | [board.css](board/board.css), [arrows.js](board/arrows.js), `fly` in [board.js](board/board.js)                                                |

Change what AppPath draws, never the source of TCGer or PGMaps. If the app itself is wrong, say so to its owner.

## Rules for movement

- **Use a spring from `profiles`.** Give a new kind of surface its own profile. `installMotion` turns each one into `--ap-<name>-spring` and `--ap-<name>-time` for CSS. Browsers without `linear()` need a cubic Bézier fallback.
- **Follow the finger directly**, then hand its speed to the spring with `sampleDrag` and `releaseCurve`.
- **Never make the person wait.** The choice, the focus and the next screen come at once. What leaves is a copy that cannot be pressed (`leave`), or stays inert (`slideOut`).
- **Every movement can be interrupted.** Start from where the part is now, not from its beginning.
- **Reduce Motion takes the movement away**, also when it is switched on halfway. In CSS use the media query. In the viewer use its `still()` too, because the phone tools have a setting of their own.
- **Count time, not frames**, so that it takes as long on a slow computer.
- **Move `transform` and `opacity`.** Moving `top` or `height` lays the page out on each frame.
- **Motion says where something came from.** Leave it out where it says nothing.

## Rules for the viewer

- **One interface.** A page with screens in it uses [views.css](views/views.css), [board.js](board/board.js) and [panel.js](views/panel.js), as the App map does, and adds a small file for what only it has. Do not draw a second list, map or panel.
- **Use its colours by name**, never a new hex value: `--canvas`, `--surface`, `--ink`, `--muted`, `--line`, `--fill`, `--tint`. They have a light and a dark side in [theme.css](views/theme.css), which every page loads first. Only [run.css](run/run.css) and [compare.css](compare/compare.css) hold copies, because a saved run is one file and the comparison can be used by itself. Change those too.
- **One main button** in a group. Purple (`--own`) is only for what the person drew.
- **Text** is 13 px, with 12 px for details and 11 px for labels. Say things in plain, short words. A button says what it does.
- **Controls** have a corner of 7 or 8 px, panels 12 px. Use the shared `.choice` and `.switch` before making a new one.
- **Everything works by keyboard and by touch:** a visible focus ring, a name for each icon, and larger targets under `pointer: coarse`.
- **Names on the map keep their size** while it grows. Divide by `var(--z)`. Lines do too, but use `var(--hair)`: it lets them shrink with a very small map.
- **A line on the map has one head, whatever it means.** Colour and dashes tell lines apart, never the head. Draw it with `headOf` in [arrows.js](board/arrows.js), which keeps it joined to its line at every zoom. Lines and their names stay in the gaps between phones.
- **Buttons that belong together stand in one holder.** Two different jobs are two holders, such as the zoom and **App tree**.
- **Lists to choose from** are styled in [theme.css](views/theme.css). Chrome and Edge draw them. Safari and Firefox still show their own.
- **Movements are short:** 0.15 s for a control and 0.42 s for a flight over the map.
- The look follows [ScreenAtlas](https://github.com/rio-sanjuan/screen-atlas). Look there before you invent something.

## Before you finish

- [ ] Frames or pictures from before and after, looked at
- [ ] Light and dark
- [ ] Reduce Motion
- [ ] 390 px wide, 320 px wide and on a computer
- [ ] Keyboard only, and the largest text on the phone
- [ ] Interrupted halfway: press again, press back, drag the other way
- [ ] `npm test`, and the tests for the part from the [developer guide](../../DEVELOPING.md#check)
- [ ] For the phone: all the tests in the [motion guide](MOTION.md#checks), also `npm run test:ios-motion`, and with `-- --webkit` if you have it
- [ ] The guides say what changed, its source, and what was not tested

## What was improved so far

| Part                                                        | Before                                                               | Now                                                                                        | Source                                                 |
| ----------------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------ |
| Search on the phone                                         | No keyboard, and no swipe out of it                                  | The keyboard comes with it, and a swipe up from the bottom leaves                          | The owner's comparison with another simulator          |
| Home screen of the phone                                    | Icons of 62 points on every iPhone, and a dock that was nearly solid | 64 points from 390 wide, 68 from 414, and a clear dock                                     | The same. Measured in that simulator, not on an iPhone |
| Behind an app that opens                                    | The home screen faded                                                | It blurs and gets darker, and is not drawn once the app covers it                          | The same. The amounts are estimates                    |
| Icons of the phone's own apps                               | Plain signs on a colour, and a clock that stood still                | A camera lens, a gear with spokes, petals that mix, and a clock with the time              | The owner's comparison with another simulator          |
| Heads and names of the lines                                | Loose heads in two sizes. Names and lines lay over phones            | One head joined to its line, just before the phone. Lines and names keep to the gaps       | The owner's pictures                                   |
| Lines on the map                                            | A curve for each way. 34 lay over each other at one screen           | One line that branches and gets thinner. Names on demand                                   | The owner's pictures                                   |
| Components                                                  | Opened inside a narrow list                                          | Large in the panel on the right. Both sides can be made wider                              | The owner                                              |
| Toolbar                                                     | Loose buttons                                                        | Holders for the zoom, the tree, Play and the page                                          | The owner                                              |
| Lists to choose from                                        | The system's                                                         | The viewer's own, where the browser allows it                                              | The owner                                              |
| Labels on the phone                                         | Each had a layer, also far off the screen                            | Only those near the screen, all measured at once                                           | A recording of Chrome's performance tools              |
| App chooser of the viewer                                   | A row of tabs. The fourth stuck out of the list                      | One button with icon, name and count, and a menu. Nothing in the list can be wider than it | The owner's picture                                    |
| Selected tab in the dark                                    | Lighter than its bar in TCGer                                        | Darker, as in PGMaps, with a faint edge round the bar                                      | The owner's comparison. The amounts are estimates      |
| Tab bar under a finger                                      | Only the glass moved                                                 | Bar and icon grow a little                                                                 | The owner's comparison. The amount is an estimate      |
| Back button in a swipe back                                 | Moved with the page                                                  | Stays while both pages have one                                                            | The owner's comparison                                 |
| Keyboard on wide iPhones                                    | 328.5 points on all                                                  | 337 points from 414 points wide                                                            | The owner's comparison and the iPhone 6 Plus           |
| Keyboard                                                    | Slid up in 210 ms on a plain curve                                   | A spring of 383 ms, and the sheet moves with it                                            | Configuration in the supplied recordings               |
| Sheets                                                      | Stopped at their limits                                              | Resist past the edge and settle with the finger's speed                                    | Apple's scroll view formula, UiUi's spring             |
| Tab bar and sliders                                         | Moved without changing shape                                         | The glass lengthens with speed and springs back                                            | Apple's WWDC 2025 video. The amount is an estimate     |
| Menus and alerts                                            | Vanished                                                             | Shrink away as a copy, and focus returns at once                                           | Estimate                                               |
| Lists                                                       | Hard stop in desktop Chrome                                          | Bounce at the edge                                                                         | UiUi's estimate of iOS                                 |
| TCGer's Swift tab bar                                       | Ignored the calls for it                                             | Shrinks while scrolling, content blurs under the bars, haptics                             | Apple's documentation, else estimates                  |
| Touches and haptics                                         | Invisible                                                            | A dot for each touch and an arc for each haptic                                            | Our own design                                         |
| iPhone Duo                                                  | A jump between two sizes                                             | Folds, goes out of focus and dark, and wakes on the other screen                           | A recording of iOS 27.1                                |
| PGMaps' table and map                                       | A flat sheet and a white fade                                        | A floating sheet, round buttons, no fade, the battery's number                             | Two iPhone screenshots                                 |
| PGMaps' lists                                               | 19 px text in 56 px rows                                             | 17 px in 52, as at iOS's usual text size. XL gives the old look                            | iOS 27.2 Simulator                                     |
| Searching                                                   | A field in a half-height sheet                                       | Full height, the field in place of the bar, and a search key                               | iOS 27.2 Simulator                                     |
| Dark lists                                                  | The same greys everywhere                                            | A black page with `#1c1c1e` cards, and lighter greys on sheets                             | iOS 27.2 Simulator                                     |
| Map information                                             | A dark page and a sheet with Cancel                                  | A glass bubble beside its button                                                           | iOS 27.2 Simulator                                     |
| Projects, their sheets and the campus map                   | Larger text, glass sheets, tinted buttons                            | 17 px lists, solid sheets that float, plain and filled buttons                             | iOS 27.2 Simulator                                     |
| Pages, menus and tapped tabs                                | Slid or grew on one curve                                            | The page below moves and darkens, the button becomes the menu, the lens lifts              | iOS 27.2 Simulator                                     |
| Stories with the phone on its side                          | A panel without an end, and a narrow column                          | The panel ends with the screen, and the text has its width                                 | Our own design                                         |
| Starting                                                    | Could wait for ever                                                  | Says what is wrong and has **Try again**                                                   | Our own design                                         |
| The viewer                                                  | A list and a phone                                                   | List, toolbar, map and details, in light and dark                                          | ScreenAtlas                                            |
| Home, Renderer lab, UIKit support, Playground, Side by side | Green, and light only                                                | The viewer's colours, in light and dark                                                    | The viewer                                             |
| The App map                                                 | A page with a look of its own                                        | The viewer's list, map, arrows and panel                                                   | The viewer                                             |

[Change notes](../../CHANGES.md) has the features by date, and [ideas and gaps](../../IDEAS.md#reviewed-for-the-board-and-recording) what could come next: a sheet that changes shape while it is dragged, holding a menu and letting go on an item, and slow motion.

No iPhone was at hand for most of this. Values from real measurements are welcome and should replace the estimates.
