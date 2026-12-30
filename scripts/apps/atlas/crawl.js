// Walk the real apps and record every screen, the taps between them and a
// picture of each. With --check, replay the recorded map instead and report
// the screens that can no longer be reached.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { choices, signature, similarity } from './screen.js';

const { values } = parseArgs({
  options: {
    app: { type: 'string', default: 'tcger,pgmaps' },
    screens: { type: 'string', default: '60' },
    depth: { type: 'string', default: '4' },
    seconds: { type: 'string', default: '600' },
    workers: { type: 'string', default: '3' },
    out: { type: 'string', default: fileURLToPath(new URL('data', import.meta.url)) },
    check: { type: 'boolean', default: false },
    only: { type: 'string', default: '' },
  },
});
const base = process.env.PAGES_URL;
assert(base, 'Set PAGES_URL to a built Pages site');
export const apps = {
  tcger: { title: 'TCGer', name: 'Home', url: 'lab/tcger-ios/?ap-view=uikit-home' },
  pgmaps: { title: 'PGMaps', name: 'Maps', url: 'lab/pgmaps-uikit/?page=maps' },
};
const same = 0.8;
const { outputFiles } = await build({
  entryPoints: [fileURLToPath(new URL('screen.js', import.meta.url))],
  bundle: true,
  format: 'iife',
  globalName: 'AppPathScreen',
  write: false,
});
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  args: ['--enable-unsafe-swiftshader', '--mute-audio'],
});

async function session(app) {
  const context = await browser.newContext({ viewport: { width: 402, height: 874 } });
  await context.addInitScript(() => {
    window.chrome ??= {};
    window.open = () => null;
  });
  await context.addInitScript({
    content: outputFiles[0].text + '\nglobalThis.AppPathScreen = AppPathScreen;',
  });
  const page = await context.newPage();
  page.on('popup', (popup) => popup.close());
  page.on('dialog', (dialog) => dialog.dismiss());
  const read = () => page.evaluate(() => AppPathScreen.describe(document));
  // Wait for the push, sheet or list to finish: two equal readings in a row.
  async function settle(least = 700) {
    await page.waitForTimeout(least);
    let last;
    for (let i = 0; i < 24; i++) {
      const items = await read();
      const text = JSON.stringify(items);
      if (items.length && text === last) return items;
      last = text;
      await page.waitForTimeout(250);
    }
    return read();
  }
  async function open(path) {
    await page.goto(new URL(app.url, base).href);
    await page.waitForFunction(
      () => {
        const root = document.documentElement.dataset;
        return (
          !document.getElementById('status') &&
          root.shortcut !== 'opening' &&
          AppPathScreen.describe(document).length > 3
        );
      },
      null,
      { timeout: 45000 },
    );
    let items = await settle();
    for (const step of path) {
      // The control can depend on data that is still loading.
      const ready = (step) => !!AppPathScreen.find(document, step) && !AppPathScreen.find(document, step).off;
      await page.waitForFunction(ready, step, { timeout: 15000 }).catch(() => {});
      if (!(await page.evaluate((step) => AppPathScreen.tap(document, step), step))) return null;
      items = await settle();
    }
    return items;
  }
  return { page, open, settle, close: () => context.close() };
}

// Pictures go into the site, so keep each to about ten kilobytes.
const encoder = await browser.newPage();
async function shrink(png) {
  const data = await encoder.evaluate(async (source) => {
    const blob = await (await fetch('data:image/png;base64,' + source)).blob();
    const picture = await createImageBitmap(blob, { resizeWidth: 268, resizeQuality: 'high' });
    const canvas = document.createElement('canvas');
    canvas.width = picture.width;
    canvas.height = picture.height;
    canvas.getContext('2d').drawImage(picture, 0, 0);
    return canvas.toDataURL('image/webp', 0.7).split(',')[1];
  }, png.toString('base64'));
  return Buffer.from(data, 'base64');
}

const place = (screens, items) => {
  const keys = signature(items);
  let best,
    score = 0;
  for (const screen of screens) {
    const value = similarity(keys, screen.keys);
    if (value > score) [best, score] = [screen, value];
  }
  return score >= same ? best : undefined;
};

async function crawl(id) {
  const app = apps[id];
  const screens = [],
    links = [];
  const until = Date.now() + values.seconds * 1000;
  const pictures = values.out + '/' + id;
  mkdirSync(pictures, { recursive: true });
  const queue = [];
  let busy = 0,
    failures = 0;

  async function add(page, items, path, title) {
    const screen = { id: 's' + (screens.length + 1), title, path, items, keys: signature(items) };
    screens.push(screen);
    screen.picture = id + '/' + screen.id + '.webp';
    if (path.length < values.depth) for (const step of choices(items)) queue.push({ from: screen, step });
    const shot = await page.screenshot({ type: 'png', scale: 'css' });
    writeFileSync(values.out + '/' + screen.picture, await shrink(shot));
    return screen;
  }
  const first = await session(app);
  await add(first.page, await first.open([]), [], app.name);

  async function worker(tab) {
    let at;
    while (Date.now() < until && failures < 40) {
      // Prefer another tap on the screen that is already open.
      const index = Math.max(0, at ? queue.findIndex((job) => job.from === at) : 0);
      const [job] = queue.splice(index, 1);
      if (!job) {
        if (!busy) break;
        await tab.page.waitForTimeout(200);
        continue;
      }
      busy++;
      const { from, step } = job;
      try {
        if (at !== from) {
          const items = await tab.open(from.path);
          at = items && place(screens, items) === from ? from : undefined;
          if (!at) {
            failures++;
            continue;
          }
        }
        if (!(await tab.page.evaluate((step) => AppPathScreen.tap(document, step), step))) {
          at = undefined;
          continue;
        }
        const items = await tab.settle();
        let to = place(screens, items);
        if (!to && screens.length < values.screens) {
          const { kind, name, nth } = step;
          to = await add(tab.page, items, [...from.path, { kind, name, nth }], name);
        }
        if (to && to !== from)
          links.push({
            from: from.id,
            to: to.id,
            kind: step.kind,
            name: step.name,
            nth: step.nth,
            box: step.box,
          });
        // Reaching the same screen can still have changed a switch or a list.
        at = to === from && step.kind !== 'switch' ? from : undefined;
      } catch (error) {
        failures++;
        at = undefined;
        console.error(id, step.name, String(error.message).split('\n')[0]);
      } finally {
        busy--;
      }
    }
    await tab.close();
  }
  const rest = await Promise.all(Array.from({ length: values.workers - 1 }, () => session(app)));
  await Promise.all([first, ...rest].map(worker));
  console.log(
    app.title,
    screens.length,
    'screens,',
    links.length,
    'links,',
    queue.length,
    'taps not tried,',
    failures,
    'failures',
  );
  return {
    app: id,
    title: app.title,
    url: app.url,
    untried: queue.length,
    screens: screens.map(({ keys, items, ...screen }) => ({
      ...screen,
      items: items.map(({ kind, name, box }) => ({ kind, name, box })),
    })),
    links,
  };
}

async function check(id) {
  const map = JSON.parse(readFileSync(values.out + '/' + id + '.json', 'utf8'));
  const known = map.screens.map((screen) => ({ ...screen, keys: signature(screen.items) }));
  const only = values.only.split(',').filter(Boolean);
  const jobs = known.filter((screen) => !only.length || only.includes(screen.id));
  const total = jobs.length;
  const broken = [];
  await Promise.all(
    Array.from({ length: values.workers }, async () => {
      const tab = await session(apps[id]);
      for (let screen; (screen = jobs.shift());) {
        let items = null;
        try {
          items = await tab.open(screen.path);
        } catch {
          // Reported below as unreachable.
        }
        const score = items ? similarity(signature(items), screen.keys) : 0;
        if (score < 0.6) broken.push({ screen: screen.id, title: screen.title, score: +score.toFixed(2) });
      }
      await tab.close();
    }),
  );
  console.log(map.title, total - broken.length, 'of', total, 'screens reached');
  for (const { screen, title, score } of broken)
    console.log('  ', screen, title, score ? 'changed, ' + score + ' alike' : 'cannot be reached');
  return broken.length;
}

const ids = values.app.split(',');
for (const id of ids) assert(apps[id], 'Unknown app ' + id);
if (values.check) {
  const broken = await Promise.all(ids.map(check));
  process.exitCode = broken.some(Boolean) ? 1 : 0;
} else {
  for (const map of await Promise.all(ids.map(crawl)))
    writeFileSync(values.out + '/' + map.app + '.json', JSON.stringify(map) + '\n');
}
await browser.close();
