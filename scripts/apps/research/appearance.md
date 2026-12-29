# Fonts and glass in AppPath

The [public previews](https://projects.ahmadjalil.com/apppath/) use the device's Apple system font when available and bundled Inter on other platforms. The private comparison can load the supplied SF Pro files. **The public Linux rendering still differs from the reference.** For example, the fallback changed the position or size of about half the measured labels by more than one reference pixel.

## What changed

- The [text renderer](../controls/typography.js) waits for the selected font before Swift measures a line. Canvas labels and browser controls share a font choice, point-size-dependent letter spacing and tabular digits. The WOFF2 faces have optical sizes and kerning. They lack the CoreText tracking table. The browser interpolates spacing from measured sizes. A single global letter spacing left different errors in the navigation title and the large heading.
- The [material renderer](../controls/material.js) samples the backdrop, softens the interior and shades the curved edge. The pressed indicator follows the pointer. Available CSS and SVG filter support varies. For example, Chromium can use a displacement filter where another engine may use just a backdrop blur and highlights. Reduced transparency and forced colours simplify these effects. To see the difference, scroll contrasting content underneath a floating control, then press and drag across the tabs.
- The [comparison page](compare/site.js) keeps a still reference separate from an interactive render. Its wipe control helps identify shifts. Its event handlers implement the sample interactions. The still images alone cannot show how a native control animates.

## Results on the two supplied samples

The samples were Groceries at 804 × 1748 and Chats at 360 × 783. Each browser rendered a 402 × 874 point viewport at 2×. The [measurement script](compare/measure.py) compares on each reference's own pixel grid. A label passes when the absolute difference in **each** of x, y, width and height is at most one reference pixel. There are 37 labels in Groceries and 39 in Chats.

| Face used in the private comparison | Chromium 156 | WebKit 27.2 | Largest difference in either engine |
| --- | ---: | ---: | ---: |
| SF Pro Graded | 76/76 | 76/76 | 1 px |
| SF Pro Variant | 76/76 | 76/76 | 1 px |
| SF Pro | 76/76 | 76/76 | 1 px |
| Inter | 37/76 | 39/76 | 5 px |

This test cannot identify a unique font file from a screenshot. All three SF faces pass the same position and size threshold. Text weight, antialiasing and backdrop colours can still differ. The following numbers show mean absolute error per RGB channel from 0 to 255 with SF Pro Graded. Zero would mean identical colours in the measured area.

| Region | Chromium | WebKit |
| --- | ---: | ---: |
| Groceries frame | 1.783 | 1.907 |
| Chats frame | 2.295 | 2.603 |
| Chats tab bar and rows behind it | 5.738 | 6.825 |

The larger residual in the last row matters when reviewing the glass. It includes both the material and the content behind it. The score cannot tell how much of the error belongs to each.

## PGMaps and TCGer

The [pinned listing examples](compare/store.json) are a separate set of five views per app. The [region check](compare/measure-store.py) searches for the best alignment in 45 predefined areas across the ten frames. The [text check](compare/measure-labels.py) measures 120 label boxes on 3× captures and converts differences to points.

| Private comparison | Chromium | WebKit |
| --- | ---: | ---: |
| Regions with zero best shift at 1× | 42/45 | 39/45 |
| Regions within one point at 1× | 45/45 | 45/45 |
| Label boxes within one point at 3× | 120/120 | 120/120 |
| Frames identical at 1× | 0/10 | 0/10 |

These numbers describe the selected release examples and data, with the private font. Other app revisions, platforms, user data, accessibility settings and viewing distances require their own checks. A zero best shift can still leave visible differences in texture, glyphs and colour.

## Reproduce

Start with the [local reference setup](README.md#local-reference-and-raw-app). These commands need the built private review, Python with NumPy and Pillow, and a compatible browser. Run them from the repository root. Do not publish the inputs, generated comparison page or screenshots.

```sh
set -eu
export APPPATH_PRIVATE_REFERENCE=1
dir=scripts/apps/research/compare
export COMPARE_OUT=dist/new/reference/typefaces
node "$dir/test.js" --quick --typefaces
python3 -B "$dir/measure.py" --captures "$COMPARE_OUT" --check
python3 -B "$dir/measure.py" --captures "$COMPARE_OUT/variant" --check
python3 -B "$dir/measure.py" --captures "$COMPARE_OUT/boot" --check
python3 -B "$dir/measure.py" --captures "$COMPARE_OUT/fallback"
```

For WebKit use `COMPARE_OUT=dist/new/reference/webkit-typefaces` and add `--webkit` to the Node command. The fallback run reports its errors without requiring the SF threshold.

With the [private viewer](README.md#approve-a-direct-path) served on loopback, check the release examples separately.

```sh
set -eu
dir=scripts/apps/research/compare
export PREVIEW_URL=http://127.0.0.1:4832/
out=dist/new/store/verified/chromium
STORE_SCALE=1 STORE_OUT="$out" node "$dir/test-store.js"
python3 -B "$dir/measure-store.py" "$out" --out "$out/measurements.json" --check
STORE_SCALE=3 STORE_OUT="$out/retina" node "$dir/test-store.js"
python3 -B "$dir/measure-labels.py" "$out/retina" --out "$out/retina/labels.json" --max-error 1
```

Repeat with `out=dist/new/store/verified/webkit` and `--webkit` on both Node commands. The [report builder](results.cjs) reads the two sets of measurements. For public checks without the private captures use the [public verification instructions](../../../VIEWS.md#verify-and-publish).
