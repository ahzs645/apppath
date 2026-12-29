import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { isVisible } from '../scripts/apps/views/ready.js';

const route = 'project-example-prague';
const row = (chapter) => ({ id: route + '--chapter-' + chapter, app: 'PGMaps', parent: route, chapter, url: '' });
const canvas = () => ({
  isConnected: true, width: 804, height: 800, clientWidth: 402, clientHeight: 400, closest: () => null,
});

function reader({ chapter = 4, pair = [], loading = false, error = '' } = {}) {
  const body = { innerText: 'The Diverse Prague\n' + error, querySelectorAll: () => [], isConnected: true, childElementCount: 1 };
  const visible = {
    getClientRects: () => [{}], closest: () => null, getBoundingClientRect: () => ({ top: 400, height: 300 }),
  };
  const controls = {
    '[data-testid="story-narrative"]': visible,
    ['[data-testid="story-chapter-' + (chapter - 1) + '"]']: visible,
    '[aria-label="Loading both maps"]': loading && visible,
    '[data-testid="comparison-divider"]': pair.length && {
      ...visible, parentElement: { querySelectorAll: (key) => key === '.maplibregl-canvas' ? pair : [] },
    },
  };
  return {
    body, documentElement: { dataset: {} }, defaultView: { appPathUIKit: { name: 'UIKitWeb' } },
    getElementById: (key) => key === 'mobile' ? body : null,
    querySelector: (key) => controls[key] || null, fonts: { ready: Promise.resolve() },
  };
}

test('a comparison needs both painted maps next to the divider, even with the right narrative', () => {
  const check = (opts) => isVisible(reader(opts), row(opts.chapter ?? 4));
  const left = canvas(), right = canvas();
  const pair = [left, right];
  assert.equal(check({}), undefined);
  assert.equal(check({ pair: [left] }), undefined);
  assert.equal(check({ pair, loading: true }), undefined);
  assert.equal(check({ pair }), 'ready');
  right.clientHeight = 0;
  assert.equal(check({ pair }), undefined);
  right.clientHeight = 400;
  right.closest = (selector) => selector.includes('data-map-drawing') ? {} : null;
  assert.equal(check({ pair }), undefined);
  assert.equal(check({ chapter: 5 }), 'ready');
  assert.equal(check({ chapter: 5, loading: true }), undefined);
  assert.equal(check({ error: 'Couldn’t load both maps.' }), 'manual');
  assert.equal(check({ error: "Couldn't load both maps." }), 'manual');
});

// Stop the embedded phone just before it boots Swift. Use its real map
// observer, chapter selection and paint loop with a deterministic clock.
const player = readFileSync(new URL('../scripts/apps/research/player.js', import.meta.url), 'utf8');
const probe = player.slice(0, player.indexOf('  async function openContents')) + `
  watchMaps();
  for (const canvas of canvases) new window.maplibregl.Map(canvas);
  return painted(document.body);
})()`;
async function paint({ chapter = 4, pair = [], idle = true, tiles = true, repaint = true,
  interrupt = false, swap = false, ...params } = {}) {
  const document = reader({ chapter, pair, ...params });
  let now = 0, requests = 0, touch;
  const events = [];
  const destination = { embedded: true, chapter: String(chapter) };
  class Surface {
    handlers = {};
    constructor(canvas) { this.canvas = canvas; events.push(this.handlers); }
    getCanvas() { return this.canvas; }
    on(name, callback) { this.handlers[name] = callback; }
    isMoving() { return false; }
    isStyleLoaded() { return true; }
    areTilesLoaded() { return tiles; }
    loaded() { return tiles; }
    triggerRepaint() { requests++; if (repaint) this.handlers.idle(); }
  }
  document.addEventListener = (event, callback) => { if (event === 'pointerdown') touch = callback; };
  const result = await runInNewContext(probe, {
    document, parent: {}, innerHeight: 874, innerWidth: 402, canvases: [canvas(), ...pair],
    getComputedStyle: () => ({ opacity: '1' }),
    window: { name: JSON.stringify({ mode: 'pgmaps', route, destination }), maplibregl: { Map: Surface } },
    performance: { now: () => now },
    setTimeout(resolve) {
      if (!now && interrupt) touch({ isTrusted: true });
      if (!now && idle) for (const map of events) map.idle();
      now += 3000;
      resolve();
    },
    requestAnimationFrame(resolve) {
      if (swap) { events[0].resize(); tiles = false; }
      resolve();
    },
  });
  return { result, requests, reason: document.documentElement.dataset.previewWaiting, elapsed: now };
}

test('a private reader never counts Explorer as the requested comparison', async () => {
  assert.equal((await paint({})).reason, 'comparison divider');
  assert.equal((await paint({ pair: [canvas()] })).reason, 'both comparison canvases');
  assert.equal((await paint({ loading: true })).reason, 'comparison layers');
  const failed = await paint({ error: 'Couldn’t load both maps.' });
  assert.equal(failed.result, false);
  assert.match(failed.reason, /could not load both maps/);
  assert(failed.elapsed < 5000);
  const loaded = await paint({ pair: [canvas(), canvas()] });
  assert.equal(loaded.result, true);
  assert.equal(loaded.requests, 0);
});

test('a loaded chapter may ask for one repaint but still needs idle and tiles after the final frame', async () => {
  const check = (options) => paint({ chapter: 6, ...options });
  const ready = await check({ idle: false });
  assert.equal(ready.result, true);
  assert.equal(ready.requests, 1);
  const stopped = await check({ idle: false, repaint: false });
  assert.equal(stopped.result, false);
  assert.equal(stopped.reason, 'map idle');
  assert.equal(stopped.requests, 1);
  assert(stopped.elapsed < 152000);
  for (const options of [{ interrupt: true, idle: false }, { tiles: false }, { swap: true }]) {
    const state = await check(options);
    assert.equal(state.requests, 0);
    assert.equal(state.result, false);
  }
});
