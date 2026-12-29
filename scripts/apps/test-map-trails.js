// Read the same VectorSource ref PGMaps uses to estimate trail elevation.
// Every trail in this test belongs to the app's fictional Sample loops archive.
import { mkdirSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { chromePath } from '../../src/runtimes/web.js';

const root = new URL('lab/pgmaps-uikit/', process.env.PAGES_URL || 'http://127.0.0.1:4677/');
const scale = Number(process.env.PGMAPS_TEST_SCALE || 1);
assert(scale >= 1 && scale <= 6);
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ['--enable-unsafe-swiftshader', '--mute-audio'],
  ...(process.env.LAB_PROXY
    ? { proxy: { server: process.env.LAB_PROXY, bypass: '127.0.0.1,localhost' } }
    : {}),
});
try {
  const page = await browser.newPage({
    viewport: { width: 402, height: 874 },
    hasTouch: true,
    permissions: [],
    acceptDownloads: false,
  });
  page.setDefaultTimeout(45000 * scale);
  let errors = 0;

  const out = process.env.MAPLIBRE_OUT || 'dist/maplibre/sample-trails';
  page.on('pageerror', (e) => { errors++; console.error(e.message); });
  await page.addInitScript(() => {
    // Observe the original components before the app reads the host modules.
    Object.defineProperty(window, 'AppPathModules', {
      configurable: true,
      set(modules) {
        Object.defineProperty(window, 'AppPathModules', { value: modules, configurable: true });
        const { react } = modules;
        const maps = modules['@maplibre/maplibre-react-native'];
        const Source = maps.VectorSource;
        maps.VectorSource = react.forwardRef((props, ref) => {
          if (props.id === 'mini-app') window.trailRef = ref;
          return react.createElement(Source, { ...props, ref });
        });
        const proto = window.maplibregl.Map.prototype;
        const add = proto.addSource;
        proto.addSource = function (id, options) {
          if (id === 'mini-app') window.trailMap = this;
          return add.call(this, id, options);
        };
      },
    });
  });
  await page.goto(new URL('?page=sample-loop', root).href, { waitUntil: 'domcontentloaded' });
  await page.getByText('2.77 km · 41 min', { exact: true }).first().waitFor();
  await page.waitForFunction(() => {
    const map = window.trailMap;
    return window.trailRef?.current && map?.getSource('mini-app') &&
      !map.isMoving() && map.isSourceLoaded('mini-app') &&
      map.queryRenderedFeatures().some(f => f.source === 'mini-app' && f.id === 1);
  });
  mkdirSync(out, { recursive: true });
  await page.screenshot({ path: out + '/sample-loop.png' });
  const result = await page.evaluate(async (timeout) => {
    const ref = window.trailRef.current;
    const map = window.trailMap;
    const paths = { sourceLayer: 'paths' };
    const only = { ...paths, filter: ['==', ['id'], 1] };
    const all = await ref.querySourceFeatures(paths);
    const selected = await ref.querySourceFeatures(only);
    const missing = await ref.querySourceFeatures({ ...paths, filter: ['==', ['id'], 999] });
    const ids = [...new Set(all.map(f => f.id))].sort((a, b) => a - b);
    const describe = (features) => features.map(f => JSON.stringify([f.id, f.geometry])).sort();
    const layers = map.getStyle().layers.filter(l => l.source === 'mini-app');
    // Filter out Pine Bend visually. Keep the source in use so the tiles
    // and offscreen fragments remain available for the profile reader.
    for (const layer of layers) {
      const hide = ['!=', ['id'], 1];
      map.setFilter(layer.id, layer.filter ? ['all', layer.filter, hide] : hide);
    }
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('The filtered map did not settle')), timeout);
      map.once('idle', () => { clearTimeout(timer); resolve(); });
    });
    const hidden = await ref.querySourceFeatures(only);
    const rendered = map.queryRenderedFeatures().filter(f => f.source === 'mini-app' && f.id === 1);
    return {
      ids, layers: layers.length, fragments: selected.length, missing: missing.length,
      selectedLines: selected.every(f => f.id === 1 && /^(Multi)?LineString$/.test(f.geometry.type)),
      renderedAfterFilter: rendered.length,
      retainedGeometry: JSON.stringify(describe(hidden)) === JSON.stringify(describe(selected)),
    };
  }, 45000 * scale);
  assert.deepEqual(result.ids, [1, 2, 3, 4, 5, 6, 7, 8]);
  assert(result.layers > 0 && result.fragments > 0 && result.selectedLines, JSON.stringify(result));
  assert.equal(result.missing, 0);
  assert.equal(result.renderedAfterFilter, 0);
  assert(result.retainedGeometry);
  assert.equal(errors, 0);
  writeFileSync(out + '/results.json', JSON.stringify(result, null, 2) + '\n');
  console.log('Verified sample trail geometry', result);
} finally {
  await browser.close();
}
