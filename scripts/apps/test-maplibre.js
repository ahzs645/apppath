// Exercise actual MapLibre Native-style controls on PGMaps' UIKitWeb entry.
// The driver reads the rendered map, but only real controls change app state.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromePath } from '../../src/runtimes/web.js';
import { observeMaps, settleMaps } from './pgmaps/map-ready.js';
import { markerExposure } from './pgmaps/marker-exposure.js';

const groups = process.argv.slice(2);
const all = ['terrain', 'campus', 'outdoors'];
for (const group of groups) assert([...all, 'mesh'].includes(group), 'Use terrain, campus, outdoors or mesh');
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
async function record(name, roomId) {
  const state = await page.evaluate(
    (room) => ({
      camera: window.previewTerrain(),
      floor: window.previewFloor(room),
      campus: window.previewCampus(),
      credits: document.querySelector('.maplibregl-ctrl-attrib-inner')?.textContent,
      compass: !!document.querySelector('.maplibregl-ctrl-compass')?.getClientRects().length,
    }),
    roomId,
  );
  records.push({ name, ...state });
  console.log(name, JSON.stringify(state));
  const bytes = await shot(name);
  if (name === 'outdoors-menu' || name === 'outdoors-open') {
    records.at(-1).exposure = await page.evaluate(markerExposure, bytes.toString('base64'));
    console.log(name + '-exposure', JSON.stringify(records.at(-1).exposure));
  }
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
  assert.equal(state.campus.paths, 'none');
  assert.equal(state.campus.targets, 'none');
  const names = ['Floor 4', 'Floor 3', 'Floor 2', 'Floor 1', 'Basement', 'Campus outdoors'];
  assert.deepEqual(
    layout.rows.map(([name]) => name),
    names,
  );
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
  // These two labels sit below the picker. The other three can have
  // only a few letters exposed on the right, so just log their samples.
  const sportMarkers = ['14', 'Northern Sport Centre'];
  for (const name of sportMarkers) {
    const sample = state.exposure[name];
    assert(sample?.exposed === 1 && sample.dark >= 4 && sample.light >= 4, name + ' marker not painted');
  }
  await by('indoor-floor-campus').tap();
  await menu.waitFor({ state: 'hidden' });
  assert.equal(await by('indoor-floor').evaluate((el) => getComputedStyle(el).outlineStyle), 'none');
  const open = await record('outdoors-open');
  for (const name of sportMarkers) assert(open.exposure[name]?.hit, name + ' marker cannot receive taps');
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
  await page.waitForFunction(() =>
    document.querySelector('[data-testid=indoor-floor]')?.innerText.includes('Main'),
  );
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
  const initial = await record('field-flat');
  assert.equal(initial.camera.groundMeters, null);
  assert.doesNotMatch(initial.credits, /Mapterhorn/);
  await toggle.tap();
  await page.waitForFunction(() => {
    const c = window.previewTerrain();
    return (
      (c?.source && c.groundMeters > 0 && !c.moving && Math.abs(c.pitch - 50) < 0.2) ||
      document.body.innerText.includes('3D terrain unavailable')
    );
  });
  const raised = await record('field-raised');
  assert.equal(
    raised.camera?.source,
    'field-dem',
    'Terrain unavailable. Check Mapterhorn responses in results.json.',
  );
  assert.equal(raised.camera.sourceType, 'raster-dem');
  assert.equal(raised.camera.encoding, 'terrarium');
  assert.equal(raised.camera.exaggeration, 1);
  assert(
    raised.camera.groundMeters > 350 && raised.camera.groundMeters < 1200,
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
  assert.equal(flat.camera.elevation, null);
  assert.equal(flat.camera.groundMeters, null);
  assert.doesNotMatch(flat.credits, /Mapterhorn/);
}
const theatre = { id: '09-200', label: 'Theatre', detail: 'Floor 1 · Theatre' };
async function recordTarget(name, target) {
  // The symbols can still be settling after the camera stops. Never
  // substitute an adjacent polygon or the first item in GL's draw order.
  await page.waitForFunction((id) => !!window.previewFloor(id)?.point, target.id, { polling: 350 });
  const state = await record(name, target.id);
  const point = state.floor?.point;
  assert.equal(point?.id, target.id);
  assert.equal(point.label, target.label);
  assert(point.ids.includes(target.id));
  assert.equal(new Set(point.ids).size, point.ids.length);
  assert.deepEqual(state.floor.selected, []);
  assert.equal(await label('Clear place').count(), 0);
  return state;
}
async function recordSelection(name, target) {
  await label('Clear place').waitFor();
  // Read the two fields on the same selection card, independently of
  // the map marker and any labels under the camera after it zooms.
  // React Native Web's multiline Text has an extra clamping wrapper.
  // Start at the nearest card that also owns the clear button.
  const card = page
    .getByText(target.detail, { exact: true })
    .last()
    .locator('xpath=ancestor::*[.//*[@aria-label="Clear place"]][1]');
  const detail = card.getByText(target.detail, { exact: true });
  const room = card.getByText(target.id, { exact: true });
  await detail.waitFor();
  await room.waitFor();
  assert((await card.boundingBox())?.height < 140, 'Expected the selected place card');
  await settleMaps(page, 'open-unbc', scale);
  const state = await record(name);
  state.selection = { room: await room.innerText(), detail: await detail.innerText() };
  assert.deepEqual(state.selection, { room: target.id, detail: target.detail });
  return state;
}
// The campus opens outdoors. Choose Floor 1 as a person would.
async function openFirstFloor() {
  await goto('open-unbc');
  await by('indoor-legend').waitFor();
  await by('indoor-floor').tap();
  await by('indoor-floor-1').tap();
  await label('Floor, Floor 1').waitFor();
  await page.waitForFunction(() => window.previewFloor()?.rooms > 0);
}
async function mesh() {
  await openFirstFloor();
  await settleMaps(page, 'open-unbc', scale);
  // Zoom in on the theatre. Few rooms have a name while the whole floor shows.
  await page.mouse.move(204, 410);
  for (let i = 0; i < 8; i++) await page.mouse.wheel(0, -100);
  await page.waitForFunction(() => window.previewCamera()?.zoom > 16.5);
  await settleMaps(page, 'open-unbc', scale);
  const start = await recordTarget('mesh-before', theatre);
  assert.equal(start.floor.volumes, 'visible');
  const point = start.floor.point;
  assert(point.building, 'The test needs an outdoor building fill underneath the room');
  start.target = point;
  const toggle = page.getByRole('switch', { name: 'Use WebGL for 3D floors', exact: true });
  async function switchFloor(enabled) {
    await label('Map information').tap();
    await toggle.scrollIntoViewIfNeeded();
    assert.equal(await toggle.getAttribute('aria-checked'), String(!enabled));
    await toggle.tap();
    await toggle.and(page.locator('[aria-checked="' + enabled + '"]')).waitFor();
    await page.keyboard.press('Escape');
    await toggle.waitFor({ state: 'hidden' });
  }
  await switchFloor(true);
  // A checked switch alone doesn't prove that Field displayed the mesh.
  // Require the overlay to paint at the landmark and the normal volumes
  // to disappear. The transparent widget leaves touches on the map.
  const proof = await page.waitForFunction(
    ({ x, y }) => {
      const frame = document.querySelector('iframe[data-widget=IndoorDOM]');
      const [mesh, labels] = frame?.contentDocument?.querySelectorAll('canvas.floor-canvas') ?? [];
      if (!mesh || !labels || !mesh.checkVisibility() || !labels.checkVisibility()) return false;
      if (
        getComputedStyle(mesh).visibility !== 'visible' ||
        getComputedStyle(labels).visibility !== 'visible'
      )
        return false;
      if (window.previewFloor()?.volumes !== 'none') return false;
      if (!document.elementFromPoint(x, y)?.matches('.maplibregl-canvas')) return false;
      const rect = frame.getBoundingClientRect();
      const sx = labels.width / rect.width,
        sy = labels.height / rect.height;
      const ctx = labels.getContext('2d');
      if (!ctx || !rect.width || !rect.height) return false;
      const { data } = ctx.getImageData((x - rect.left - 12) * sx, (y - rect.top - 7) * sy, 24 * sx, 14 * sy);
      let ink = 0;
      for (let i = 3; i < data.length; i += 4) if (data[i] > 128) ink++;
      if (ink > 8 * sx * sy)
        return { width: mesh.width, height: mesh.height, labelInk: Math.round(ink / sx / sy) };
    },
    point,
    { polling: 400 },
  );
  const active = await record('mesh-active');
  active.mesh = await proof.jsonValue();
  await proof.dispose();
  assert(Math.abs(active.camera.pitch - 42) < 0.1 && Math.abs(active.camera.zoom - start.camera.zoom) < 0.01);
  assert.equal(active.floor.rooms, 0);
  assert.equal(active.floor.labels, 0);
  assert.equal(await label('Clear place').count(), 0);
  await page.touchscreen.tap(point.x, point.y);
  const selected = await recordSelection('mesh-room', theatre);
  assert.equal(selected.floor.volumes, 'none');
  await switchFloor(false);
  await page.waitForFunction(() => window.previewFloor()?.volumes === 'visible');
  const restored = await recordSelection('mesh-restored', theatre);
  assert(restored.floor.rooms > 0);
}
async function campus() {
  await openFirstFloor();
  await settleMaps(page, 'open-unbc', scale);
  const start = await record('floor-3d');
  assert(Math.abs(start.camera.pitch - 42) < 0.1);
  assert.equal(start.floor.volumes, 'visible');
  assert(start.floor.rooms > 20);
  assert(start.floor.roomFeatures > start.floor.rooms, 'Expected overlapping fill and extrusion layers');
  await by('indoor-angle').tap();
  await page.waitForFunction(() => {
    const camera = window.previewCamera();
    return (
      camera && !camera.moving && Math.abs(camera.pitch) < 0.1 && window.previewFloor()?.volumes === 'none'
    );
  });
  const floor = await recordTarget('floor-plan', theatre);
  assert.deepEqual(floor.floor.order, start.floor.order);
  assert.equal(floor.floor.order.length, 3);
  const point = floor.floor.point;
  await page.touchscreen.tap(point.x, point.y);
  const room = await recordSelection('room-selected', theatre);
  assert.deepEqual(room.floor.order, start.floor.order);
  assert.deepEqual(room.floor.selected, [theatre.id]);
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
  assert.deepEqual(north.floor.selected, []);
}
try {
  for (const id of groups.length ? groups : all) {
    try {
      await { campus, terrain, outdoors, mesh }[id]();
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
