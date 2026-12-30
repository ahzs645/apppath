# App map

`lab/atlas/` shows the screens of TCGer and PGMaps, the taps between them and the controls on each. **Open it live** starts the app in the phone and repeats the taps, so you arrive at the running screen. The search field finds a screen or a button by name.

[The crawler](atlas/crawl.js) makes the map from a built site. It opens the app, reads the names that the controls give to screen readers, taps each one and records where it leads. Two screens that share at least 80% of their controls count as one. Of several rows with the same shape it tries two.

```sh
export PAGES_URL=http://127.0.0.1:4677/
npm run atlas -- --app pgmaps --screens 60 --seconds 540
npm run atlas -- --check
npm run atlas -- --check --app pgmaps --only s36,s37
```

`--check` replays the recorded path to every screen. It fails when a screen cannot be reached or its controls have changed, which makes the map a navigation test as well.

- The map covers what was reached within the limits on screens, depth and time. The page shows the number of taps that were not tried.
- Text entry, holds, swipes and gestures on a map are not explored.
- A control without a name cannot be tapped by the crawler, or found with a screen reader.
- PGMaps uses live public data, so the names on a screen can change between runs.

The idea of a map of screens and paths comes from [Revyl Atlas](https://revyl.com/platform/atlas/), which records hosted builds. This version runs on the two apps here and uploads nothing.
