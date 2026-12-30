// Exercise the same Mini maps picker and viewer as the public UIKitWeb app.
// Only PGMaps' own fictional trail package is supplied. No remote server,
// download, permission prompt, map setter or injected app action is needed.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { chromePath } from '../../src/runtimes/web.js';

const entry = new URL('lab/pgmaps-uikit/?page=mini', process.env.PAGES_URL || 'http://127.0.0.1:4677/');
assert(['127.0.0.1', 'localhost', '[::1]'].includes(entry.hostname) && /^https?:$/.test(entry.protocol));
const out = process.env.MAPLIBRE_OUT || 'dist/maplibre/mini-local';
const sample = resolve(
  process.env.MOBILE_SOURCES || '.sources/mobile',
  'pgmaps/public/field/sample.pgmaps.zip',
);
const damaged = readFileSync(sample);
const offset = damaged.indexOf('Fictional trails');
assert(offset > 0, 'Expected the pinned PGMaps sample manifest');
damaged[offset] ^= 1;
const scale = Number(process.env.PGMAPS_TEST_SCALE || 1);
assert(scale >= 1 && scale <= 6);
mkdirSync(out, { recursive: true, mode: 0o700 });
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: [
    '--enable-unsafe-swiftshader',
    '--mute-audio',
    '--disable-background-networking',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1, EXCLUDE [::1]',
  ],
});
const context = await browser.newContext({
  viewport: { width: 402, height: 874 },
  hasTouch: true,
  permissions: [],
  acceptDownloads: false,
  serviceWorkers: 'block',
  colorScheme: 'light',
});
const page = await context.newPage();
page.setDefaultTimeout(30000 * scale);
const results = {
  passed: false,
  steps: [],
  trails: [],
  errors: 0,
  bootstrapBlocked: 0,
  requests: 0,
  websockets: 0,
};
let stage = 'bootstrap';
const fail = () => {
  results.errors++;
};
page.on('pageerror', fail);
page.on('dialog', async (d) => {
  fail();
  await d.dismiss();
});
page.on('popup', async (p) => {
  fail();
  await p.close();
});
page.on('download', fail);
const by = (id) => page.getByTestId(id).last();
const button = (name) => page.getByRole('button', { name, exact: true }).last();
const text = (name) => page.getByText(name, { exact: true }).last();
const step = (name) => {
  stage = name;
  console.log('Mini maps', name);
};
const shot = async (name) => {
  await page.screenshot({ path: out + '/' + name + '.png' });
  results.steps.push(name);
};
const inspect = () => page.evaluate(() => window.inspectMini());
const chooser = async (opener = by('mini-app-import')) => {
  const [picker] = await Promise.all([page.waitForEvent('filechooser'), opener.tap()]);
  assert(!picker.isMultiple());
  assert.match(await picker.element().getAttribute('accept'), /\.zip/);
  return picker;
};
const waitForPicker = async () => {
  await by('mini-app-import').waitFor();
  await page.locator('input[type=file]').waitFor({ state: 'detached' });
};
const closeSheet = async () => {
  const sheet = page.locator('.pg-sheet').last();
  await sheet.getByRole('button', { name: 'Close', exact: true }).tap();
  await sheet.waitFor({ state: 'hidden' });
};

// Observe dedicated workers as well as the page. Block the initial Explorer
// basemap. Once the first picker is requested even same-origin HTTP fails.
try {
  await context.routeWebSocket('**/*', (socket) => {
    results.websockets++;
    return socket.close();
  });
  await context.route('**/*', (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.protocol === 'data:' || (url.protocol === 'blob:' && url.origin === entry.origin))
      return route.continue();
    if (stage === 'bootstrap') {
      if (url.origin === entry.origin && ['GET', 'HEAD'].includes(request.method())) return route.continue();
      results.bootstrapBlocked++;
    } else results.requests++;
    return route.abort('blockedbyclient');
  });
  await page.addInitScript(() => {
    let map, library;
    const active = new Set(),
      scripts = new Set();
    const counts = {
      started: 0,
      terminated: 0,
      unnamedBlobs: 0,
      added: 0,
      removed: 0,
      disposed: 0,
      geo: 0,
      mapErrors: 0,
    };
    const original = window.Worker;
    window.Worker = class extends original {
      constructor(url, options) {
        super(url, options);
        if (options?.name !== 'PGMaps mini map reader') return;
        counts.started++;
        scripts.add(String(url));
        const post = this.postMessage;
        this.postMessage = function (data, ...rest) {
          if (data instanceof Blob && !(data instanceof File)) counts.unnamedBlobs++;
          return post.call(this, data, ...rest);
        };
        const stop = this.terminate;
        this.terminate = function () {
          counts.terminated++;
          return stop.call(this);
        };
      }
    };
    const revoke = URL.revokeObjectURL;
    URL.revokeObjectURL = function (url) {
      scripts.delete(String(url));
      return revoke.call(this, url);
    };
    for (const name of ['getCurrentPosition', 'watchPosition']) {
      if (!navigator.geolocation) continue;
      const original = navigator.geolocation[name];
      navigator.geolocation[name] = function (...args) {
        counts.geo++;
        return original.apply(this, args);
      };
    }
    Object.defineProperty(window, 'maplibregl', {
      configurable: true,
      get: () => library,
      set(gl) {
        library = gl;
        const add = gl.addProtocol,
          remove = gl.removeProtocol,
          source = gl.Map.prototype.addSource;
        gl.addProtocol = function (id, ...args) {
          if (/^pgmini\d+$/.test(id)) {
            counts.added++;
            active.add(id);
          }
          return add.call(this, id, ...args);
        };
        gl.removeProtocol = function (id) {
          if (active.delete(id)) counts.removed++;
          return remove.call(this, id);
        };
        gl.Map.prototype.addSource = function (id, ...args) {
          if (id === 'mini-app') {
            map = this;
            this.on('error', () => counts.mapErrors++);
            this.once('remove', () => {
              counts.disposed++;
              if (map === this) map = undefined;
            });
          }
          return source.call(this, id, ...args);
        };
      },
    });
    window.inspectMini = () => ({
      ...counts,
      active: active.size,
      scripts: scripts.size,
      live: !!map?.getCanvas().isConnected,
    });
    window.miniFrame = () => {
      if (!map?.getLayer('mini-paths') || !map.getLayer('label:paths') || map.isMoving()) return;
      const style = map.getStyle();
      const vector = style.sources['mini-app'];
      const ids = (layers) =>
        [...new Set(map.queryRenderedFeatures({ layers }).map((f) => f.id))].sort((a, b) => a - b);
      const selection = map.getLayersOrder().filter((id) => id.startsWith('selected-mini-line:'));
      return {
        local:
          !style.glyphs &&
          !style.sprite &&
          vector.type === 'vector' &&
          !vector.url &&
          vector.tiles?.length === 1 &&
          active.has(vector.tiles[0].split(':')[0]) &&
          /^pgmini\d+:\/\/\{z\}\/\{x\}\/\{y\}$/.test(vector.tiles[0]),
        visible: map.getLayoutProperty('mini-paths', 'visibility'),
        labels: map.getLayoutProperty('label:paths', 'visibility'),
        ids: ids(['mini-paths']),
        selected: selection.length ? ids(selection) : [],
      };
    };
    // Pick a point lying on a rendered line with no other features in
    // Field's ten-point touch margin. Send a real touchscreen tap later.
    window.miniTarget = (id) => {
      if (!map || map.isMoving()) return;
      const canvas = map.getCanvas(),
        box = canvas.getBoundingClientRect();
      const candidates = map.queryRenderedFeatures({ layers: ['mini-paths'] }).filter((f) => f.id === id);
      for (const { geometry } of candidates) {
        const lines = geometry.type === 'LineString' ? [geometry.coordinates] : geometry.coordinates;
        for (const line of lines)
          for (let i = 1; i < line.length; i++) {
            const a = map.project(line[i - 1]),
              b = map.project(line[i]);
            const x = Math.round((a.x + b.x) / 2),
              y = Math.round((a.y + b.y) / 2);
            const px = Math.round(box.x + (x * box.width) / canvas.clientWidth),
              py = Math.round(box.y + (y * box.height) / canvas.clientHeight);
            if (document.elementFromPoint(px, py) !== canvas) continue;
            const hits = map
              .queryRenderedFeatures([
                [x - 11, y - 11],
                [x + 11, y + 11],
              ])
              .filter((f) => f.source === 'mini-app');
            if (hits.length && hits.every((f) => f.id === id)) return { x: px, y: py };
          }
      }
    };
    window.miniStorage = async () => {
      const { Directory, Paths } = window.AppPathModules['expo-file-system'];
      const dir = new Directory(Paths.document, 'mini-apps');
      return {
        saved: dir.exists ? dir.list().length : 0,
        local: localStorage.length,
        session: sessionStorage.length,
        databases: (await indexedDB.databases()).length,
        cache: (await caches.keys()).length,
        cookies: document.cookie.length,
      };
    };
  });
  await page.goto(entry.href, { waitUntil: 'domcontentloaded', timeout: 45000 * scale });
  await by('mini-app-import').waitFor({ timeout: 45000 * scale });
  await page.waitForLoadState('networkidle');
  const storage = () => page.evaluate(() => window.miniStorage());
  results.before = await storage();
  assert.equal(results.before.saved, 0);
  await shot('picker');
  step('cancel');
  await (await chooser()).setFiles([]);
  await waitForPicker();
  await chooser();
  await text('Cancel import').tap();
  await waitForPicker();
  step('pasted link');
  const address = by('mini-app-url');
  await address.fill('https://localhost/only-local.pgmaps.zip');
  await by('mini-app-download').tap();
  const review = page.getByRole('alertdialog', { name: 'Open a local ZIP?' });
  await review.waitFor();
  assert.match(await review.innerText(), /cannot download links/);
  assert(!/only-local/.test(await review.innerText()));
  await shot('link');
  await (await chooser(review.getByRole('button', { name: 'Open ZIP' }))).setFiles([]);
  await waitForPicker();
  await address.fill('');
  assert.equal((await inspect()).started, 0);
  step('damaged');
  await (await chooser()).setFiles({ name: 'damaged.zip', mimeType: 'application/zip', buffer: damaged });
  const alert = page.getByRole('alertdialog', { name: 'Cannot open mini map' });
  await alert.waitFor();
  assert.match(await alert.innerText(), /Damaged mini map manifest/);
  assert(!/damaged\.zip/.test(await alert.innerText()));
  await shot('damaged');
  await alert.getByRole('button', { name: 'OK' }).tap();
  await waitForPicker();
  assert.equal((await inspect()).added, 0);
  step('official sample');
  await (await chooser()).setFiles(sample);
  await by('mini-app-title').waitFor();
  assert.match(await by('mini-app-title').innerText(), /Sample loops/);
  await page.waitForFunction(() => window.miniFrame()?.ids.length === 8);
  const frame = () => page.evaluate(() => window.miniFrame());
  results.initial = await frame();
  assert(results.initial.local);
  assert.deepEqual(results.initial.ids, [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.equal(results.initial.labels, 'visible');
  assert.equal(results.initial.visible, 'visible');
  assert.deepEqual(await storage(), results.before);
  await shot('map');
  step('legend');
  const toggle = async (name, key, value) => {
    await page.getByLabel(name, { exact: true }).last().tap();
    await page.waitForFunction(({ key, value }) => window.miniFrame()?.[key] === value, { key, value });
  };
  await toggle('Line labels', 'labels', 'none');
  await toggle('Line labels', 'labels', 'visible');
  await toggle('Show trails', 'visible', 'none');
  await page.waitForFunction(() => window.miniFrame()?.ids.length === 0);
  results.hidden = await frame();
  await shot('hidden');
  await toggle('Show trails', 'visible', 'visible');
  await page.waitForFunction(() => window.miniFrame()?.ids.length === 8);
  await by('mini-app-legend').tap();
  step('feature');
  const hit = await page.waitForFunction(() => window.miniTarget(1));
  const target = await hit.jsonValue();
  await page.touchscreen.tap(target.x, target.y);
  async function verifyTrail(name, id) {
    await page.getByRole('dialog', { name, exact: true }).waitFor();
    await button('Reverse profile').waitFor();
    await page.getByLabel('Trail start', { exact: true }).waitFor();
    await page.getByLabel('Trail finish', { exact: true }).waitFor();
    await page.waitForFunction((id) => window.miniFrame()?.selected.includes(id), id);
    assert.deepEqual((await frame()).selected, [id]);
    assert.equal(await page.getByText(/Local weather|Estimating elevation/).count(), 0);
    results.trails.push({ via: stage, name, id });
  }
  await verifyTrail('Pine Bend', 1);
  await button('Reverse profile').tap();
  await text('Reversed').waitFor();
  await shot('trail');
  await closeSheet();
  step('search');
  await button('Search this map').tap();
  await by('mini-map-result-7').waitFor();
  const records = page.locator('[data-testid^="mini-map-result-"]');
  assert.equal(await records.count(), 8);
  await page.getByPlaceholder('Search all layers').fill('Aspen Ridge');
  await text('1 result').waitFor();
  assert.equal(await records.count(), 1);
  assert.match(await records.first().innerText(), /Aspen Ridge/);
  await shot('search');
  await records.first().tap();
  await verifyTrail('Aspen Ridge', 2);
  await shot('search-trail');
  await closeSheet();
  step('table');
  await button('Map table').tap();
  await text('8 records').waitFor();
  await by('table-rows').waitFor();
  await shot('table');
  await page.getByPlaceholder('Search table').fill('Willow Walk');
  await text('1 record').waitFor();
  await button('Willow Walk').tap();
  await verifyTrail('Willow Walk', 3);
  await shot('table-trail');
  await closeSheet();
  step('credits');
  await button('Mini map information').tap();
  await text('Sources and credits').tap();
  await text('PGMaps Field sample').waitFor();
  assert.equal(await page.getByText(/Make default|Show streets|Centre on me/).count(), 0);
  await shot('credits');
  await closeSheet();
  step('loop planner');
  await button('Fit mini map to screen').tap();
  await page.waitForFunction(() => window.miniFrame()?.ids.length === 8);
  await button('Plan a walk').tap();
  await text('Choose on map').waitFor();
  assert.equal(await text('My location').count(), 0);
  await by('walk-place-start').tap();
  await page.getByText(/^Tap the map or a parking symbol/).waitFor();
  await page.touchscreen.tap(201, 260);
  await by('walk-place-start').getByText('Tap to choose on the map').waitFor();
  await button('Find loop').tap();
  const loop = page.getByText(/^\d+(?:\.\d+)? km · \d+ min$/).last();
  await loop.waitFor();
  await page
    .getByText(/^Start \d+ m away$/)
    .last()
    .waitFor();
  results.loop = await loop.innerText();
  await shot('loop');
  await button('Done').tap();
  await button(results.loop).waitFor();
  step('close');
  await button('Close mini map').tap();
  await by('current-maps').waitFor();
  await by('mini-app-title').waitFor({ state: 'detached' });
  await page.waitForFunction(() => window.inspectMini().disposed === 1);
  assert.equal(await by('mini-map-local').count(), 0);
  await button('Add mini map').tap();
  await waitForPicker();
  assert.equal(await page.locator('[data-testid^="mini-app-open-"]').count(), 0);
  assert.equal(await text('Sample loops').count(), 0);
  await shot('closed');
  results.after = await storage();
  assert.deepEqual(results.after, results.before);
  results.cleanup = await inspect();
  assert.deepEqual(results.cleanup, {
    started: 2,
    terminated: 2,
    unnamedBlobs: 2,
    added: 1,
    removed: 1,
    disposed: 1,
    geo: 0,
    mapErrors: 0,
    active: 0,
    scripts: 0,
    live: false,
  });
  assert.equal(results.errors, 0);
  assert.equal(results.requests, 0);
  assert.equal(results.websockets, 0);
  results.passed = true;
  console.log('Verified local ZIP, rendered trails, search, table and teardown with no network requests.');
} catch (error) {
  results.failedStage = stage;
  results.state = await inspect().catch(() => null);
  await shot('failure').catch(() => {});
  console.error('Mini map test failed at', stage);
  throw error;
} finally {
  writeFileSync(out + '/results.json', JSON.stringify(results, null, 2) + '\n', { mode: 0o600 });
  await browser.close();
}
