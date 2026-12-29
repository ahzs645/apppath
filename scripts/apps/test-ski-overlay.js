// Test the real Field controls. Read GL's source and frame before the
// renderer discards its drawing buffer. Never set layer or camera state.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { decode } from 'fast-png';
import { chromium } from 'playwright-core';
import { chromePath } from '../../src/runtimes/web.js';

const out = process.env.MAPLIBRE_OUT || 'dist/maplibre/ski-overlay';
const scale = Number(process.env.PGMAPS_TEST_SCALE || 1);
const base = new URL(
  'lab/pgmaps-uikit/?page=open-ski-hills',
  process.env.PAGES_URL || 'http://127.0.0.1:4677/',
);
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
  colorScheme: 'light',
  permissions: [],
  acceptDownloads: false,
});
page.setDefaultTimeout(40000 * scale);
const results = { passed: false, errors: 0, frames: [] };
page.on('pageerror', () => results.errors++);
page.on('requestfailed', (request) => {
  if (request.url().startsWith('memory:')) results.errors++;
});
page.on('dialog', async (dialog) => {
  results.errors++;
  await dialog.dismiss();
});

async function watch() {
  await page.addInitScript(() => {
    const maps = [];
    let library;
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
          }
        };
      },
    });
    let lastImage, firstSource, firstLayer;
    const active = () => maps.findLast((map) => map.getCanvas()?.isConnected && map.getLayer('ski-boundary'));
    window.skiOverlayReady = () => {
      const map = active();
      const source = map?.getSource('ski-analysis');
      const layer = map?.getLayer('ski-analysis-fill');
      return !!(
        source?.loaded() &&
        source.image &&
        source.image !== lastImage &&
        layer &&
        map.getLayoutProperty(layer.id, 'visibility') !== 'none' &&
        !map.isMoving()
      );
    };
    window.skiOverlayFrame = async () => {
      const map = active();
      // The first frame installs the decoded texture. Read during a second render.
      const paint = () => {
        const painted = map.once('render');
        map.triggerRepaint();
        return painted;
      };
      await paint();
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(Error('No ski map frame')), 60000);
        map.once('render', () => {
          clearTimeout(timer);
          try {
            const source = map.getSource('ski-analysis');
            const layer = map.getLayer('ski-analysis-fill');
            firstSource ??= source;
            firstLayer ??= layer;
            const canvas = document.createElement('canvas');
            lastImage = source.image;
            canvas.width = lastImage.width;
            canvas.height = lastImage.height;
            canvas.getContext('2d').drawImage(lastImage, 0, 0);
            const ids = map.getLayersOrder();
            resolve({
              png: canvas.toDataURL(),
              screen: map.getCanvas().toDataURL(),
              sameSource: source === firstSource,
              sameLayer: layer === firstLayer,
              order: ['ski-area', layer.id, 'ski-boundary'].map((id) => ids.indexOf(id)),
              opacity: map.getPaintProperty(layer.id, 'raster-opacity'),
              corners: source.coordinates,
              camera: [...map.getCenter().toArray(), map.getZoom(), map.getPitch(), map.getBearing()],
            });
          } catch (error) {
            reject(error);
          }
        });
        map.triggerRepaint();
      });
    };
  });
}

const sheet = page.locator('.pg-sheet[aria-label="Map options"]');
const picker = sheet.getByTestId('ski-analysis');
async function choose(control, title) {
  console.log('Choosing', title);
  await control.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await control.tap();
  const menu = page.locator('dialog.ap-choice-host[open]');
  await menu.getByText(title, { exact: true }).tap();
  await menu.waitFor({ state: 'hidden' });
}

function pixels(uri, name) {
  const png = Buffer.from(uri.split(',')[1], 'base64');
  writeFileSync(out + '/' + name + '.png', png, { mode: 0o600 });
  const { width, height, channels, data } = decode(png);
  let ink = 0,
    pink = 0;
  for (let i = 0; i < data.length; i += channels) {
    if (channels === 4 && data[i + 3] === 0) continue;
    ink++;
    // The upstream Custom filter is #e5177e at 60% over the winter basemap.
    const r = data[i],
      g = data[i + 1],
      b = data[i + 2];
    if (r > g + 55 && b > g + 25 && r > b + 25) pink++;
  }
  return { width, height, ink, pink, hash: createHash('sha256').update(data).digest('hex') };
}

async function record(name) {
  await page.waitForFunction(() => window.skiOverlayReady(), null, { polling: 250 });
  const { png, screen, ...frame } = await page.evaluate(() => window.skiOverlayFrame());
  frame.name = name;
  frame.image = pixels(png, name + '-grid');
  frame.map = pixels(screen, name + '-map');
  results.frames.push(frame);
  console.log(name, 'grid pixels', frame.image.ink, 'map highlights', frame.map.pink, 'order', frame.order);
  assert(frame.sameSource && frame.sameLayer, 'Replacing the filter rebuilt the source or layer');
  const [area, fill, boundary] = frame.order;
  assert(area >= 0 && area < fill && fill < boundary, 'Analysis should remain below the hill boundary');
  assert(frame.opacity > 0 && frame.image.ink > 0 && frame.map.ink > 0);
  return frame;
}

try {
  await watch();
  await page.goto(base.href, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.appPathUIKit?.name === 'UIKitWeb');
  await page.getByText('Revelstoke Mountain Resort', { exact: true }).first().waitFor();
  await page.getByLabel('Map options and credits', { exact: true }).last().tap();
  await sheet.waitFor();
  if ((await sheet.getAttribute('data-detent')) !== 'large') {
    await sheet.locator('.pg-handle').press('End');
    await page.locator('.pg-sheet[aria-label="Map options"][data-detent=large]').waitFor();
  }
  await choose(picker, 'Slope angle (avalanche terrain)');
  const slope = await record('slope');
  await choose(picker, 'Custom filter');
  const custom = await record('custom');
  await choose(sheet.getByLabel('Minimum slope', { exact: true }), 'Minimum slope · 15°');
  const adjusted = await record('slope-15');
  await page.screenshot({ path: out + '/filter-controls.png' });
  assert.deepEqual(custom.corners, adjusted.corners);
  assert.deepEqual(custom.camera, adjusted.camera);
  assert.notEqual(slope.image.hash, custom.image.hash);
  assert.notEqual(custom.image.hash, adjusted.image.hash);
  assert(
    custom.image.pink > 0 && adjusted.image.pink > custom.image.pink,
    '15° did not widen the terrain mask',
  );
  assert(adjusted.map.pink > custom.map.pink, 'The wider mask did not paint on the actual map');
  assert.equal(results.errors, 0);
  results.passed = true;
} finally {
  if (!results.passed) await page.screenshot({ path: out + '/failure.png', timeout: 15000 }).catch(() => {});
  writeFileSync(out + '/results.json', JSON.stringify(results, null, 2) + '\n', { mode: 0o600 });
  await browser.close();
}
