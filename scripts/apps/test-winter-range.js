// Exercise Field's real download, filter and GL layers through the WARS
// controls. No replacement records, map state or source handlers.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { chromePath } from '../../src/runtimes/web.js';

const out = process.env.MAPLIBRE_OUT || 'dist/maplibre/winter-range';
const root = new URL('lab/pgmaps-uikit/?page=mode-wars', process.env.PAGES_URL || 'http://127.0.0.1:4677/');
const scale = Number(process.env.PGMAPS_TEST_SCALE || 1);
assert(scale >= 1 && scale <= 6);
mkdirSync(out, { recursive: true, mode: 0o700 });
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ['--enable-unsafe-swiftshader', '--mute-audio'],
  ...(process.env.LAB_PROXY
    ? { proxy: { server: process.env.LAB_PROXY, bypass: '127.0.0.1,localhost' } }
    : {}),
});
const page = await browser.newPage({
  viewport: { width: 402, height: 874 },
  hasTouch: true,
  permissions: [],
  acceptDownloads: false,
});
page.setDefaultTimeout(45000 * scale);
// Field decodes over 150 MB of GeoJSON and GL JS indexes it in a worker.
// Keep the long budget local to the two stages of this first activation.
const loadBudget = { timeout: Math.max(180000, 45000 * scale) };
const results = { passed: false, responses: [], errors: 0 };
const path = '/data/boundaries/BCUWR/ungulate_winter_range.geojson.gz';
const stamp = () => Math.round(performance.now());
const start = stamp();
let archive;
page.on('pageerror', () => results.errors++);
page.on('response', (response) => {
  if (new URL(response.url()).pathname === path) {
    results.responses.push(response.status());
    console.log('Winter range response', response.status());
    if (
      process.env.WINTER_RANGE_ARCHIVE &&
      response.url() === 'https://pgmaps.ahmadjalil.com' + path &&
      response.status() === 200
    ) {
      archive = response
        .body()
        .then((bytes) => {
          assert(bytes[0] === 31 && bytes[1] === 139, 'Expected the original gzip response');
          writeFileSync(process.env.WINTER_RANGE_ARCHIVE, bytes, { mode: 0o600, flag: 'wx' });
          console.log('Archived the unmodified provincial boundary file', bytes.length);
        })
        .catch(() => {
          results.archiveFailed = true;
        });
    }
  }
});
page.on('requestfailed', (request) => {
  if (request.url().startsWith('memory:') || new URL(request.url()).pathname === path) results.errors++;
});
const sheet = page.locator('.pg-sheet[aria-label="Map legend"]');
const toggle = page.getByTestId('wars-winter-range');
const by = (id) => page.getByTestId(id).first();
const shoot = (name) => page.screenshot({ path: out + '/' + name + '.png' });
const centre = (row) => row.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));

async function counts() {
  const body = await page.locator('body').innerText();
  const match = /([\d,]+) of ([\d,]+) filtered reports inside the mapped moose range extent/.exec(body);
  assert(match, 'Missing overlap data');
  const [inside, extent] = match.slice(1).map((value) => Number(value.replaceAll(',', '')));
  assert(inside >= 0 && extent >= inside);
  return { inside, extent };
}

try {
  await page.addInitScript(() => {
    let library, first;
    const maps = [];
    window.winterLoads = 0;
    Object.defineProperty(window, 'maplibregl', {
      configurable: true,
      get: () => library,
      set(value) {
        library = value;
        if (!value?.Map) return;
        value.Map = class extends value.Map {
          constructor(...args) {
            super(...args);
            maps.push(this);
            // GL JS emits metadata after each complete GeoJSON worker
            // index, including a redundant setData of the original URL.
            this.on('sourcedata', (event) => {
              if (event.sourceId === 'wars-winter-range' && event.sourceDataType === 'metadata')
                window.winterLoads++;
            });
          }
        };
      },
    });
    window.winterFrame = () => {
      const map = maps.findLast((m) => m.getCanvas()?.isConnected && m.getLayer('wars-range-lines'));
      if (!map || map.isMoving() || !map.isSourceLoaded('wars-winter-range')) return;
      const source = map.getSource('wars-winter-range');
      first ??= source;
      const ids = map.getLayersOrder();
      const points = ids.find((id) => map.getLayer(id)?.source?.startsWith('map-point-'));
      const layers = ['wars-range-fill', 'wars-range-lines'];
      const visible = layers.map((id) => map.getLayoutProperty(id, 'visibility'));
      return {
        zoom: map.getZoom(),
        sameSource: first === source,
        order: [...layers, 'pg-above-shapes', points].map((id) => ids.indexOf(id)),
        visible,
        hits: map.queryRenderedFeatures({ layers }).length,
      };
    };
  });
  await page.goto(root.href, { waitUntil: 'domcontentloaded' });
  await page
    .getByLabel(/^WARS wildlife collisions\. .*results/)
    .first()
    .waitFor();
  await by('open-legend').tap();
  await sheet.waitFor();
  if ((await sheet.getAttribute('data-detent')) !== 'large') {
    await sheet.locator('.pg-handle').press('End');
    await page.locator('.pg-sheet[aria-label="Map legend"][data-detent=large]').waitFor();
  }
  await centre(toggle);
  assert.equal(await toggle.getAttribute('aria-checked'), 'false');
  assert.equal(results.responses.length, 0);
  console.log('Requesting winter range through the map legend');
  const pressed = stamp();
  results.startupMs = pressed - start;
  await toggle.tap();
  await page.waitForFunction(
    () =>
      /filtered reports inside|Winter range unavailable|Overlap unavailable/.test(document.body.innerText),
    null,
    loadBudget,
  );
  results.summaryMs = stamp() - pressed;
  await centre(toggle);
  await shoot('range');
  results.all = await counts();
  assert(results.all.inside > 0);
  console.log('All years', results.all);
  await page.waitForFunction(
    () => window.winterFrame()?.visible.every((v) => v === 'visible'),
    null,
    loadBudget,
  );
  results.renderMs = stamp() - pressed;
  console.log('Loaded GL polygons after', results.renderMs, 'ms');
  results.initial = await page.evaluate(() => window.winterFrame());
  const order = results.initial.order;
  assert(
    order[0] >= 0 && order.every((item, i) => i === 0 || item > order[i - 1]),
    'Winter layers must sit below the reports',
  );
  const year = by('wars-year');
  const choose = async (name) => {
    await centre(year);
    await year.tap();
    await page.getByRole('menuitemradio', { name, exact: true }).tap();
    await page.locator('[role=menuitemradio]').first().waitFor({ state: 'hidden' });
  };
  await choose('Latest ten years');
  results.filtered = await counts();
  await centre(toggle);
  assert(results.filtered.extent < results.all.extent);
  await shoot('filtered');
  await choose('All years');
  assert.deepEqual(await counts(), results.all);
  await centre(toggle);
  await toggle.tap();
  await page.waitForFunction(() => window.winterFrame()?.visible.every((v) => v === 'none'));
  results.off = await page.evaluate(() => window.winterFrame());
  assert.equal(results.off.hits, 0);
  await toggle.tap();
  await page.waitForFunction(() => window.winterFrame()?.visible.every((v) => v === 'visible'));
  await page.keyboard.press('Escape');
  await sheet.waitFor({ state: 'hidden' });
  // The initial city viewport may not include a designated polygon.
  // Zoom out with real wheel input until the rural layer is visible.
  await page.mouse.move(201, 430);
  for (let n = 0; n < 5; n++) {
    const frame = await page.evaluate(() => window.winterFrame());
    if (frame?.hits) break;
    await page.mouse.wheel(0, 600);
    await page.waitForFunction((zoom) => window.winterFrame()?.zoom < zoom, frame.zoom);
  }
  await page.waitForFunction(() => window.winterFrame()?.hits > 0);
  results.map = await page.evaluate(() => window.winterFrame());
  await shoot('map');
  results.indexes = await page.evaluate(() => window.winterLoads);
  results.totalMs = stamp() - start;
  assert.equal(results.indexes, 1, 'The same file should be indexed only once');
  assert(results.off.sameSource && results.map.sameSource);
  assert.deepEqual(results.map.order, order);
  assert.deepEqual(results.responses, [200]);
  if (process.env.WINTER_RANGE_ARCHIVE) {
    await archive;
    assert(archive && !results.archiveFailed, 'Could not save the requested original gzip file');
  }
  assert.equal(results.errors, 0);
  results.passed = true;
  console.log('OK winter range', results);
} finally {
  await archive;
  if (!results.passed) await page.screenshot({ path: out + '/failure.png', timeout: 15000 }).catch(() => {});
  writeFileSync(out + '/results.json', JSON.stringify(results, null, 2) + '\n', { mode: 0o600 });
  await browser.close();
}
