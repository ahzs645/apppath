// Scores how alike two pictures of the same view are: Page against Canvas, or
// either against a native screenshot.
//   npm run compare:renderers -- [--dark] [--references folder] view-id ...
// A references folder holds <view-id>.png files from a simulator or an iPhone.
// Keep those out of Git when they show private data.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright-core';
import { chromePath } from '../../src/runtimes/web.js';
import { compareImages } from './compare-images.js';

const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    dark: { type: 'boolean', default: false },
    references: { type: 'string' },
    out: { type: 'string', default: 'dist/renderers' },
    // A lower similarity fails the run.
    minimum: { type: 'string', default: '0' },
    settle: { type: 'string', default: '2000' },
  },
});
const base = process.env.PAGES_URL || 'http://127.0.0.1:4677/';
const response = await fetch(new URL('lab/views/catalogue.json', base));
assert(response.ok, 'Serve the lab and set PAGES_URL');
const catalogue = await response.json();
const rows = Array.isArray(catalogue) ? catalogue : catalogue.views || catalogue.rows;
const ids = positionals.length
  ? positionals
  : ['uikit-home', 'uikit-search', 'mode-explorer', 'maps-filter', 'appearance'];
const views = ids.map((id) => rows.find((row) => row.id === id) || assert.fail('Unknown view ' + id));
const out = resolve(options.out);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ['--enable-unsafe-swiftshader', '--mute-audio'],
  ...(process.env.LAB_PROXY
    ? { proxy: { server: process.env.LAB_PROXY, bypass: '127.0.0.1,localhost' } }
    : {}),
});

async function capture(row, renderer) {
  const context = await browser.newContext({
    viewport: { width: 402, height: 874 },
    deviceScaleFactor: 2,
    colorScheme: options.dark ? 'dark' : 'light',
  });
  try {
    // Headless Chrome lacks this object, which selects the refracting glass.
    await context.addInitScript(() => (window.chrome ??= {}));
    // Both pictures show the same time.
    await context.clock.setFixedTime(new Date('2026-12-30T09:41:00'));
    const page = await context.newPage();
    const url = new URL(row.url, base);
    if (renderer === 'canvas') url.searchParams.set('ap-renderer', 'skia');
    await page.goto(url.href, { waitUntil: 'domcontentloaded' });
    await page.evaluate(
      async (path) => (window.apppathReady = await import(path)),
      new URL('lab/views/ready.js', base).href,
    );
    const ready = await page.waitForFunction((row) => window.apppathReady.isVisible(document, row), row, {
      timeout: 90000,
    });
    assert.equal(await ready.jsonValue(), 'ready', row.id + ' needs a person to open it');
    if (renderer === 'canvas')
      assert.equal(
        await page.locator('html').getAttribute('data-renderer'),
        'skia',
        'The canvas did not start',
      );
    await page.waitForTimeout(Number(options.settle));
    const file = join(out, row.id + '-' + renderer + '.png');
    writeFileSync(file, await page.screenshot());
    return file;
  } finally {
    await context.close();
  }
}

const tools = await browser.newPage();
const scores = {};
let failed = false;
for (const row of views) {
  const page = await capture(row, 'page');
  const canvas = await capture(row, 'canvas');
  const pairs = { 'page-canvas': [page, canvas] };
  const reference = options.references && resolve(options.references, row.id + '.png');
  if (reference && existsSync(reference))
    Object.assign(pairs, { 'native-page': [reference, page], 'native-canvas': [reference, canvas] });
  else if (reference) console.log(row.id + ' has no native reference');
  scores[row.id] = {};
  for (const [name, files] of Object.entries(pairs)) {
    const { difference, ...score } = await compareImages(tools, ...files.map((file) => readFileSync(file)));
    writeFileSync(join(out, row.id + '-' + name + '.png'), difference);
    scores[row.id][name] = score;
    if (score.similarity < Number(options.minimum)) failed = true;
    console.log(
      row.id,
      name,
      'similarity ' + score.similarity.toFixed(4),
      'changed ' + (score.changed * 100).toFixed(2) + '%',
    );
  }
}
writeFileSync(join(out, 'scores.json'), JSON.stringify(scores, null, 2) + '\n');
await browser.close();
if (failed) process.exitCode = 1;
