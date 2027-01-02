# Symbols and letters

Apple's SF Symbols and San Francisco font cannot be on a website. AppPath draws free ones in their place. A **pack** swaps them, on every phone, TV and watch here that AppPath draws itself.

| Pack          | Symbols                                                                                                                         | Letters                 | Where             |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------- | ----------------------- | ----------------- |
| AppPath's own | 1,707 names with [Phosphor](https://phosphoricons.com) and [Lucide](https://lucide.dev)                                         | Inter and others        | Everywhere        |
| Material      | 864 names with [Material Symbols](https://github.com/google/material-design-icons) 0.51, rounded. The others stay AppPath's own | Roboto                  | Everywhere        |
| Lucide        | 530 names, all as lines                                                                                                         | AppPath's own           | Everywhere        |
| Apple         | All 9,649, as on your Mac                                                                                                       | San Francisco, New York | Only on your Mac  |
| Your file     | What you put in it                                                                                                              | What you put in it      | Only your browser |

## Choose one

- **Phone**: **Device**, then **Symbols and letters**.
- **TV and watch**: **Settings**.
- In an address: `symbols=material&fonts=material`. An agent sets `symbols` and `fonts` with `set_phone`.

It changes at once. A name that the pack does not have is drawn with AppPath's own symbol. TCGer's compiled screens and Android have theirs inside of them, so nothing changes there.

## Apple's own

On a Mac:

```sh
npm run packs -- apple
```

This takes about three minutes. It reads the shapes of every symbol and the fonts from macOS, and writes one file of 12 MB to `.runtimes/packs`, which Git ignores. Then run `npm run serve`, or `npm run tv`, and choose **Apple**.

**Do not publish this file or send it to anybody.** Apple's licence does not allow it. The site's check stops when it finds one.

With it, AppPath also says which names do not exist. Apple draws nothing for those, and so does AppPath.

## Make your own

Put SVG files in a folder. Name each like the symbol that it replaces, such as `heart.fill.svg`:

```sh
npm run packs -- ./my-icons --name "My icons"
```

Other names need a list, one on each line: `heart favorite`. A filled symbol then takes `favorite-fill.svg` if there is one.

| Option                                     | What it is                      |
| ------------------------------------------ | ------------------------------- |
| `--names list.txt`                         | Apple's names, each with a file |
| `--font`, `--rounded`, `--mono`, `--serif` | Fonts, as `.ttf` files          |
| `--licence "MIT"`                          | Shown beside the choice         |
| `--out file.apppack`                       | Where it goes                   |

**Add a pack…** opens the file on any page, also on the public site. It stays in that browser.

A free pack for everybody goes in [packs/free](packs/free), with its names beside it. To change one, edit its `.txt` and run the command again with `--out`. The Material files are in the npm package `@material-symbols/svg-400`, folder `rounded`. [usual.js](packs/usual.js) makes AppPath's own again after the engine's symbols change.

## How close it is to Apple's

Compared on January 1, 2027 with the tvOS 27.3 simulator, in dark, with the Apple pack.

- 600 symbols, picked by chance: 599 look the same. macOS and tvOS draw `circle.bottomhalf.filled.inverse` in two ways.
- The size of a symbol follows Apple's rounding. Of 5,040 sizes in seven weights and three scales, 98% are equal, and the others differ by a pixel.
- `symbolRenderingMode`, `foregroundStyle` with two or three colours, `symbolVariant`, `imageScale` and weights look the same.
- Words are within about a pixel of Apple's. A very large bold title is 3 pixels narrower.

Not done: the movements of symbols, such as `symbolEffect(.bounce)` layer by layer, and `variableValue`. Not compared: a real phone.

## How it works

One file format, [format.js](packs/format.js), and two readers: the engine for Swift (`crates/symbols/src/pack.rs` in its [patch](instant/patches)) and [draw.js](packs/draw.js) for phones made of web pages. [outlines.swift](packs/outlines.swift) reads the shapes from macOS. It uses names that Apple does not document, so a new macOS may need a change there.

Run `node --test test/packs.test.js` and `npm run test:tv` after a change.
