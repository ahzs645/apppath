# Free packs

Packs that the site may offer, because their licences allow it. Each has its names beside it.

| Pack     | Symbols                                                                                    | Letters             |
| -------- | ------------------------------------------------------------------------------------------ | ------------------- |
| Material | [Material Symbols](https://github.com/google/material-design-icons) 0.51, rounded, Apache 2.0 | Roboto, SIL OFL 1.1 |
| Lucide   | [Lucide](https://lucide.dev) 1.94, ISC                                                     | AppPath's own       |

To make one again after you change its names, put the SVG files in a folder and run, for example:

```sh
npm run packs -- <folder> --names scripts/apps/packs/free/material.txt --name Material \
  --licence "Apache 2.0 and OFL 1.1" --font scripts/apps/android-ui/web/fonts/roboto.ttf \
  --out scripts/apps/packs/free/material.apppack
```

The Material icons come from the package `@material-symbols/svg-400`, folder `rounded`.
