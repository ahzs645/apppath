// Exercise actual MapLibre Native-style controls on PGMaps' UIKitWeb entry.
// The driver reads the rendered map, but only real controls change app state.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromePath } from '../../src/runtimes/web.js';
import { observeMaps, settleMaps } from './pgmaps/map-ready.js';

const groups = process.argv.slice(2);
const all = ['terrain', 'campus', 'outdoors'];
for (const group of groups) assert(all.includes(group), 'Use terrain, campus or outdoors');
const output = process.env.MAPLIBRE_OUT || 'dist/maplibre';
const base = new URL('lab/pgmaps-uikit/', process.env.PAGES_URL || 'http://127.0.0.1:4677/');
const scale = Number(process.env.PGMAPS_TEST_SCALE || 1);
assert(scale >= 1 && scale <= 6);
mkdirSync(output, { recursive: true });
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
  deviceScaleFactor: Number(process.env.MAPLIBRE_DPR || 1),
});
page.setDefaultTimeout(40000 * scale);
await observeMaps(page);
const records = [],
  errors = [],
  requests = [];
const goto = (route) => page.goto(new URL('?page=' + route, base).href, { waitUntil: 'domcontentloaded' });
const label = (name) => page.getByLabel(name, { exact: true }).last();
const by = (id) => page.getByTestId(id).first();
const shot = (id) => page.screenshot({ path: output + '/' + id + '.png' });
page.on('pageerror', (error) => errors.push(error.message));
page.on('response', (r) => {
  if (new URL(r.url()).hostname === 'tiles.mapterhorn.com') requests.push(r.status());
});
page.on('dialog', async (d) => {
  errors.push(d.message());
  await d.dismiss();
});
async function record(name) {
  const state = await page.evaluate(() => ({
    camera: window.previewTerrain(),
    floor: window.previewFloor(),
    campus: window.previewCampus(),
    credits: document.querySelector('.maplibregl-ctrl-attrib-inner')?.textContent,
    compass: !!document.querySelector('.maplibregl-ctrl-compass')?.getClientRects().length,
  }));
  records.push({ name, ...state });
  console.log(name, JSON.stringify(state));
  await shot(name);
  return records.at(-1);
}
async function outdoors() {
  // The iPhone reference is an outdoor map with the menu reopened. Use
  // the public deep link, which drives PGMaps' ordinary floor controls.
  await goto('open-unbc&ap-view=unbc-floor-picker');
  await page.waitForFunction(() => ['ready', 'manual'].includes(document.documentElement.dataset.shortcut));
  assert.equal(await page.evaluate(() => document.documentElement.dataset.shortcut), 'ready');
  const menu = page.locator('dialog[open] [data-ios-surface="floor"]');
  await menu.waitFor();
  await settleMaps(page, 'open-unbc', scale);
  const state = await record('outdoors-menu');
  const layout = await page.evaluate(() => {
    function box(node) {
      if (!node) return;
      const { x, y, width, height } = node.getBoundingClientRect();
      return [x, y, width, height].map((v) => Math.round(v * 10) / 10);
    }
    return {
      floor: box(document.querySelector('[data-testid=indoor-floor]')),
      menu: box(document.querySelector('[data-ios-surface=floor]')),
      fit: box(document.querySelector('[aria-label="Fit campus"]')),
      locate: box(document.querySelector('[aria-label="Centre on me"]')),
      rows: [...document.querySelectorAll('[data-testid^="indoor-floor-"]')].map((el) => [
        el.innerText,
        el.getAttribute('aria-pressed'),
        box(el),
      ]),
      markers: [...document.querySelectorAll('.maplibregl-marker')].map((el) => [el.innerText, box(el)]),
    };
  });
  state.layout = layout;
  console.log('outdoor-layout', JSON.stringify(layout));
  const close = (actual, expected) =>
    actual?.length === expected.length && actual.every((v, i) => Math.abs(v - expected[i]) < 2.5);
  assert(close(layout.menu, [28, 183, 260, 350]));
  assert(close(layout.floor, [12, 122, 157, 48]));
  assert(close(layout.fit, [342, 598, 48, 48]));
  assert(close(layout.locate, [342, 654, 48, 48]));
  assert(Math.abs(state.camera.zoom - 14.61) < 0.03);
  assert.equal(state.campus.groundLayers, 14);
  assert(state.campus.painted > 0, 'The campus drawing is present but has not painted');
  assert.equal(state.campus.roads, 'none');
  assert.equal(state.campus.paths, 'none');
  assert.equal(state.campus.targets, 'none');
  const names = ['Floor 4', 'Floor 3', 'Floor 2', 'Floor 1', 'Basement', 'Campus outdoors'];
  assert.deepEqual(layout.rows.map(([name]) => name), names);
  layout.rows.forEach(([name, selected, rect], i) => {
    assert.equal(selected, String(name === 'Campus outdoors'));
    assert(close(rect, [46, 223 + i * 44, 224, 44]), name);
  });
  const marker = (name) => layout.markers.find(([text]) => name === text)?.[1];
  const [x, y, w, h] = marker('14');
  assert(close([x + w / 2, y + h / 2], [222, 586]));
  assert(close(marker('Northern Sport Centre')?.slice(0, 2), [238, 575]));
  for (const name of ['Health Sciences Centre', 'McCaffray Hall', 'Weller Library']) {
    assert(marker(name), name);
  }
  await by('indoor-floor-campus').tap();
  await menu.waitFor({ state: 'hidden' });
  assert.equal(await by('indoor-floor').evaluate((el) => getComputedStyle(el).outlineStyle), 'none');
  await record('outdoors-open');
  await label('Centre on me').tap();
  await page.getByText('Centre on me?', { exact: true }).waitFor();
  await shot('location-prompt');
  await page.getByText('Cancel', { exact: true }).tap();
  await page.getByText('Centre on me?', { exact: true }).waitFor({ state: 'hidden' });
  await label('Map information').tap();
  const paths = by('indoor-paths');
  await paths.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await paths.tap();
  await page.waitForFunction(() => window.previewCampus()?.paths === 'visible');
  await page.keyboard.press('Escape');
  await paths.waitFor({ state: 'hidden' });
  await settleMaps(page, 'open-unbc', scale);
  const network = await record('outdoors-paths');
  assert.equal(network.campus.targets, 'visible');
  const badge = page.locator('[data-map-marker="campus-14"][role=button]');
  assert.equal(await badge.getAttribute('tabindex'), '0');
  assert.match(await badge.getAttribute('aria-label'), /Northern Sport Centre/);
  await page.locator('[data-map-marker="campus-name-14"]').tap();
  await page.waitForFunction(() => document.querySelector('[data-testid=indoor-floor]')?.innerText.includes('Main'));
  await settleMaps(page, 'open-unbc', scale);
  const sport = await record('sport-centre-main');
  assert(sport.floor.rooms > 20 && sport.floor.labels > 0);
  assert.equal(sport.floor.volumes, 'visible');
  assert(sport.camera.zoom > 17 && sport.camera.pitch > 40);
}
async function terrain() {
  await goto('layers');
  const toggle = by('terrain-3d');
  await toggle.waitFor();
  await toggle.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await settleMaps(page, 'layers', scale);
  await record('field-flat');
  await toggle.tap();
  await page.waitForFunction(() => {
    const c = window.previewTerrain();
    return (
      (c?.source && c.elevation > 0 && !c.moving && Math.abs(c.pitch - 50) < 0.2) ||
      document.body.innerText.includes('3D terrain unavailable')
    );
  });
  const raised = await record('field-raised');
  assert.equal(
    raised.camera?.source,
    'field-dem',
    'Terrain unavailable. Check Mapterhorn responses in results.json.',
  );
  assert.equal(raised.camera.encoding, 'terrarium');
  assert(
    raised.camera.elevation > 350 && raised.camera.elevation < 1200,
    'Unexpected elevation at Prince George',
  );
  assert.match(raised.credits, /Mapterhorn/);
  assert(requests.includes(200));
  await toggle.tap();
  await page.waitForFunction(() => {
    const c = window.previewTerrain();
    return c && !c.source && !c.moving && Math.abs(c.pitch) < 0.2;
  });
  await settleMaps(page, 'layers', scale);
  const flat = await record('field-reset');
  assert.doesNotMatch(flat.credits, /Mapterhorn/);
}
async function campus() {
  await goto('open-unbc');
  await by('indoor-legend').waitFor();
  await page.waitForFunction(() => window.previewFloor()?.rooms > 0);
  await settleMaps(page, 'open-unbc', scale);
  const start = await record('floor-3d');
  assert(Math.abs(start.camera.pitch - 42) < 0.1);
  assert.equal(start.floor.volumes, 'visible');
  assert(start.floor.rooms > 20);
  await by('indoor-angle').tap();
  await page.waitForFunction(() => {
    const camera = window.previewCamera();
    return (
      camera && !camera.moving && Math.abs(camera.pitch) < 0.1 && window.previewFloor()?.volumes === 'none'
    );
  });
  const floor = await record('floor-plan');
  assert.deepEqual(floor.floor.order, start.floor.order);
  assert.equal(floor.floor.order.length, 3);
  const point = floor.floor.point;
  assert(point, 'No interactive room under a visible map pixel');
  await page.touchscreen.tap(point.x, point.y);
  await label('Clear place').waitFor();
  await settleMaps(page, 'open-unbc', scale);
  const room = await record('room-selected');
  assert.deepEqual(room.floor.order, start.floor.order);
  await label('Clear place').tap();
  await label('Clear place').waitFor({ state: 'hidden' });
  await page.mouse.move(154, 422);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(266, 422, { steps: 8 });
  await page.mouse.up({ button: 'right' });
  const compass = page.locator('.maplibregl-ctrl-compass');
  await compass.waitFor();
  assert(Math.abs(await page.evaluate(() => window.previewCamera().bearing)) > 1);
  await record('compass-rotated');
  await compass.tap();
  await page.waitForFunction(() => {
    const c = window.previewCamera();
    return c && !c.moving && Math.abs(c.bearing) < 0.001;
  });
  await compass.waitFor({ state: 'hidden' });
  const north = await record('compass-north');
  assert.equal(north.compass, false);
}
try {
  for (const id of groups.length ? groups : all) {
    try {
      await { campus, terrain, outdoors }[id]();
    } catch (e) {
      errors.push(id + ' ' + e.message.slice(0, 380));
      console.error(id, e.message.slice(0, 380));
      await record(id + '-failure')
        .catch(() => shot(id + '-failure'))
        .catch(() => {});
    }
  }
  assert.deepEqual(errors, []);
} finally {
  writeFileSync(output + '/results.json', JSON.stringify({ requests, records, errors }, null, 2) + '\n');
  await browser.close();
}
