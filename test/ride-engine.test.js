import assert from 'node:assert/strict';
import { createHash, webcrypto } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { transformSync } from 'esbuild';
import { canOfferRideEngine, verifiedRideEntry } from '../scripts/apps/pgmaps/ride-engine.js';
import { widgets, rideScreenErrors } from '../scripts/apps/pgmaps/widget-loader.js';

const origin = 'https://pgmaps.ahmadjalil.com/engines/smartimposter/';
const plan = { engine: 'smartimposter', label: 'SmartImposter', url: origin + 'pgmaps-engine.js?embed' };
const sha = (text) => createHash('sha256').update(text).digest('hex');
const source = readFileSync(new URL('../scripts/apps/pgmaps/ride-engine.js', import.meta.url), 'utf8');
const fixture = {
  'LICENSE-SMARTIMPOSTER': 'Permission for this synthetic fixture.',
  'live.mjs': 'export const x = 0',
  'scene.mjs': "import { x } from './live.mjs'",
  'pipelines.mjs': 'export const shader = 0',
  'pkg/si_web_harness.js': 'export const harness = 0',
  'pgmaps-engine.js': `import { harness } from './pkg/si_web_harness.js'
async function checkedFetch(request) {
  const response = await fetch(request)
  return response
}`,
  'pkg/si_web_harness_bg.wasm': 'original',
  'assets/forest.bin.br': 'trees',
};
const files = Object.fromEntries(
  Object.entries(fixture).map(([path, body]) => [
    path,
    { bytes: Buffer.byteLength(body), sha256: sha(body) },
  ]),
);
const manifest = JSON.stringify({ files });
const entries = { ...fixture, 'engine-manifest.json': manifest };

// The production pin is never a runtime option. Substitute an offline fixture
// into an in-memory copy of the loader to exercise the full verification path.
const testSource = source
  .replace('./ride-support.js', new URL('../scripts/apps/pgmaps/ride-support.js', import.meta.url).href)
  .replace('882f2ce1cb52f8d151366b169c6594e7156ccfcc1cacc027d8d4249eeb9b6ae8', sha(manifest))
  .replace('const manifestBytes = 25494;', 'const manifestBytes = ' + Buffer.byteLength(manifest) + ';');
const { verifiedRideEntry: load } = await import(
  'data:text/javascript;base64,' + Buffer.from(testSource).toString('base64')
);

function browser(overrides = {}) {
  const calls = [],
    blobs = new Map(),
    revoked = [];
  const stop = new AbortController();
  let count = 0;
  const host = {
    isSecureContext: true,
    Worker: class {},
    OffscreenCanvas: class {},
    Blob,
    WebAssembly,
    crypto: webcrypto,
    AbortSignal,
    HTMLCanvasElement: class {
      transferControlToOffscreen() {}
    },
    navigator: { gpu: { requestAdapter: async () => ({}) } },
    URL: {
      createObjectURL(blob) {
        const url = 'blob:test-' + ++count;
        blobs.set(url, blob);
        return url;
      },
      revokeObjectURL(url) {
        revoked.push(url);
        blobs.delete(url);
      },
    },
    async fetch(url, opts) {
      calls.push({ url, opts });
      const name = url.slice(origin.length).split('?')[0];
      const body = Object.hasOwn(overrides, name) ? overrides[name] : entries[name];
      if (typeof body === 'function') return body(opts.signal);
      return body == null ? new Response(null, { status: 404 }) : new Response(body);
    },
  };
  return { host, stop, calls, blobs, revoked };
}

test('local plans, unsupported browsers and other engine URLs never start downloads', async () => {
  const { host, stop, calls } = browser();
  assert(canOfferRideEngine(host));
  let requests = 0;
  host.navigator.gpu.requestAdapter = () => {
    requests++;
    return null;
  };
  for (const reason of [undefined, 'SmartImposter needs a connection to start.']) {
    const local = { engine: null, label: null, url: null, reason };
    assert.equal(await verifiedRideEntry(local, stop.signal, host), local);
  }
  for (const key of [
    'Worker',
    'OffscreenCanvas',
    'isSecureContext',
    'WebAssembly',
    'navigator',
    'crypto',
    'HTMLCanvasElement',
    'URL',
    'AbortSignal',
  ]) {
    const blocked = { ...host, [key]: undefined };
    assert(!canOfferRideEngine(blocked));
    assert.equal((await verifiedRideEntry(plan, stop.signal, blocked)).engine, null);
  }
  for (const entry of [
    { ...plan, engine: 'other' },
    { ...plan, url: plan.url + '&extra=1' },
    { ...plan, url: 'https://elsewhere.invalid/' },
  ])
    assert.equal((await verifiedRideEntry(entry, stop.signal, host)).url, null);
  assert.equal(requests, 0);
  assert.deepEqual(calls, []);
});

test('a confirmed ride asks for the same adapter preference as the SmartImposter worker', async () => {
  const { host, stop, calls } = browser();
  const probe = test.mock.fn(async () => null);
  host.navigator.gpu.requestAdapter = probe;
  await verifiedRideEntry(plan, stop.signal, host);
  assert.equal(probe.mock.callCount(), 1);
  assert.deepEqual(probe.mock.calls[0].arguments, [{ powerPreference: 'high-performance' }]);
  assert.deepEqual(calls, []);
});

test('missing, refused or slow GPU adapters fall back before any download', async () => {
  for (const requestAdapter of [
    () => null,
    () => {
      throw Error('Policy denied the adapter');
    },
    () => Promise.reject(Error('blocked')),
    () => new Promise(() => {}),
  ]) {
    const { host, stop, calls } = browser();
    host.navigator.gpu.requestAdapter = requestAdapter;
    host.AbortSignal = {
      any: AbortSignal.any,
      timeout(ms) {
        assert.equal(ms, 1500);
        const deadline = new AbortController();
        setImmediate(() => deadline.abort());
        return deadline.signal;
      },
    };
    const entry = await verifiedRideEntry(plan, stop.signal, host);
    assert.equal(entry.url, null);
    assert.equal(entry.engine, null);
    assert.match(entry.reason, /WebGPU adapter/);
    assert.deepEqual(calls, []);
  }
});

test('a new manifest, module or licence and missing resources cannot start any worker', async () => {
  const malicious = 'globalThis.bad=1';
  for (const override of [
    { 'engine-manifest.json': manifest.replace('"bytes":', '"sizes":') },
    { 'live.mjs': malicious.padEnd(fixture['live.mjs'].length) },
    { 'LICENSE-SMARTIMPOSTER': fixture['LICENSE-SMARTIMPOSTER'].toUpperCase() },
    { 'pipelines.mjs': null },
    { 'pgmaps-engine.js': () => Promise.reject(Error('blocked')) },
  ]) {
    const { host, stop, calls, blobs, revoked } = browser(override);
    const entry = await load(plan, stop.signal, host);
    assert.equal(entry.engine, null);
    assert.equal(entry.url, null);
    if ('engine-manifest.json' in override) assert.equal(calls.length, 1);
    assert.equal(blobs.size, 0);
    assert.deepEqual(revoked, []);
    assert.equal(globalThis.bad, undefined);
  }
});

test('startup deadlines and leaving the hill abort outstanding module reads', async () => {
  for (const leave of [false, true]) {
    const deadline = new AbortController();
    const { host, stop, calls, blobs } = browser({
      'live.mjs': (signal) =>
        new Promise((resolve, reject) => {
          signal.addEventListener('abort', () => reject(signal.reason));
          setImmediate(() => (leave ? stop.abort() : deadline.abort()));
        }),
    });
    host.AbortSignal = {
      any: AbortSignal.any,
      timeout: (ms) => (ms === 15000 ? deadline.signal : new AbortController().signal),
    };
    const entry = await load(plan, stop.signal, host);
    assert.equal(entry.engine, null);
    assert(calls.every(({ opts }) => opts.signal.aborted));
    assert.equal(blobs.size, 0);
  }
});

test('only verified, locally linked modules run and every URL is released on exit', async () => {
  const { host, stop, calls, blobs, revoked } = browser();
  const entry = await load(plan, stop.signal, host);
  assert.equal(entry.engine, 'smartimposter');
  assert.equal(entry.label, 'SmartImposter');
  assert(blobs.has(entry.url));
  assert.equal(blobs.size, 5);
  assert.equal(calls.length, 7);
  for (const { url, opts } of calls) {
    assert(url.startsWith(origin));
    assert.equal(opts.credentials, 'omit');
    assert.equal(opts.referrerPolicy, 'no-referrer');
    assert.equal(opts.redirect, 'error');
  }
  for (const blob of blobs.values()) {
    const code = await blob.text();
    assert(code.includes(fixture['LICENSE-SMARTIMPOSTER']));
    assert.doesNotMatch(code, /from ['"]\.\//);
  }
  const worker = await blobs.get(entry.url).text();
  assert.match(worker, /from "blob:test-4"/);
  const wasm = 'pkg/si_web_harness_bg.wasm',
    forest = 'assets/forest.bin.br';
  const body = { ...fixture };
  // Only this synthetic checkedFetch runs here. Keep downloaded code out of the VM.
  const read = runInNewContext(worker.replace(/^import .*$/m, '') + '\ncheckedFetch', {
    crypto: webcrypto,
    Response,
    URL,
    AbortSignal,
    fetch: async (request, options) => {
      assert.equal(options.credentials, 'omit');
      const path = request.url.slice(origin.length).split('?')[0];
      return body[path] ? new Response(body[path]) : new Response(null, { status: 404 });
    },
  });
  const asset = (path) => read({ url: origin + path + '?v=example' });
  assert.equal((await asset(wasm)).headers.get('content-type'), 'application/wasm');
  assert.equal(await (await asset(forest)).text(), 'trees');
  body[wasm] = 'tampered';
  let executed = false;
  await assert.rejects(
    asset(wasm).then(() => {
      executed = true;
    }),
    /Graphics file changed/,
  );
  assert.equal(executed, false);
  body[forest] = null;
  await assert.rejects(asset(forest), /unavailable/);
  await assert.rejects(asset('other'), /Unknown graphics file/);
  const urls = [...blobs.keys()];
  stop.abort();
  assert.deepEqual(revoked, urls);
  assert.equal(blobs.size, 0);
});

const repo = resolve(process.env.MOBILE_SOURCES || '.sources/mobile', 'pgmaps');
const ski = join(repo, 'apps/mobile/src/ski');

function bridge(current) {
  const hooks = [];
  widgets(
    {
      onResolve() {},
      onLoad({ filter }, read) {
        hooks.push({ filter, read });
      },
    },
    repo,
    current,
  );
  return (file) => {
    const path =
      file === 'engineRide' ? join(repo, 'src/pages/dev-ski-hills/engineRide.ts') : join(ski, file + '.tsx');
    return hooks.find((h) => h.filter.test(path))?.read({ path })?.contents;
  };
}

test(
  'only current Field adds the opt-in switch and waits for the worker on the pinned SkiRide',
  {
    skip: !existsSync(join(ski, 'SkiRide.tsx')) && 'Run scripts/apps/setup.sh for the pinned PGMaps source',
  },
  () => {
    const current = bridge(true),
      historical = bridge(false);
    const map = current('SkiMap'),
      ride = current('SkiRide');
    // Off until the person turns it on, and never offered without support.
    assert.match(map, /nativeThumbs && canOfferRideEngine\(\) && choices\.engine === true/);
    assert.match(map, /\{nativeThumbs && canOfferRideEngine\(\) && \(/);
    assert.doesNotMatch(map, /preferRideEngine/);
    assert.match(
      map,
      /testID="ski-engine" accessibilityHint="Your next ride downloads SmartImposter and forest models from PGMaps\."/,
    );
    assert.match(ride, /planWithAdapter\(\s*fieldRidePlan\(latest\.current\.preferEngine/);
    // No worker starts from an address that the verified loader has not made.
    assert.match(
      ride,
      /const plan = await verifiedRideEntry\(chosen, stop\.signal\)\s*if \(stop\.signal\.aborted\) return plan\s*if \(plan\.engine\) release = warmEngineWorker/,
    );
    assert.doesNotMatch(ride, /localWorkerEntry/);
    assert.match(
      ride,
      /if \(stop\.signal\.aborted\) return\s[\s\S]{0,240}?const renderer = engineRideRenderer\(plan,/,
    );
    assert.match(ride, /isolateWidget\(SkiRide, "SkiRide", "[^"]*--ride-font:var\(--app-font\)/);
    assert.equal(historical('SkiMap'), undefined);
    assert.match(historical('SkiRide'), /localWorkerEntry\(/);
    assert.doesNotMatch(historical('SkiRide'), /--ride-font/);
  },
);

test(
  'failed local stage construction or resizing reports a graphics failure after releasing the worker',
  {
    skip: !existsSync(join(ski, 'SkiRide.tsx')) && 'Run scripts/apps/setup.sh for the pinned PGMaps source',
  },
  () => {
    const current = bridge(true),
      historical = bridge(false);
    const engine = current('engineRide');
    const signature = 'private fallBack(reason: string): void {';
    const method = engine.slice(engine.indexOf(signature), engine.indexOf('  /** The canvas a clip'));
    const { code } = transformSync('class Ride { ' + method + ' }\nRide.prototype.fallBack;', {
      loader: 'ts',
    });
    for (const failure of ['create', 'resize', 'dispose', null]) {
      const marks = [];
      const stage = {
        setGear(gear) {
          marks.push(gear);
        },
        showRider(show) {
          assert(show);
        },
        setRoute(route) {
          marks.push(route);
        },
        resize(w, h) {
          assert.equal(w, 402);
          assert.equal(h, 874);
          if (failure) throw Error('resize failed');
        },
        dispose() {
          marks.push('disposed');
          if (failure === 'dispose') throw Error('lost context');
        },
      };
      const fallBack = runInNewContext(code, {
        window: {
          clearInterval() {
            marks.push('timer');
          },
        },
        createRideStage() {
          marks.push('create');
          if (failure === 'create') throw Error('No WebGL context');
          return stage;
        },
      });
      let status;
      const ride = {
        session: {
          dispose() {
            marks.push('worker');
          },
        },
        box: {
          remove() {
            marks.push('canvas');
          },
        },
        gear: 'skis',
        shown: true,
        route: 'the-last-spike',
        size: [402, 874],
        options: {
          label: 'SmartImposter',
          onStatus(next) {
            status = next;
          },
        },
      };
      fallBack.call(ride, 'SmartImposter did not start.');
      assert.deepEqual(marks.slice(0, 4), ['timer', 'worker', 'canvas', 'create']);
      assert.equal(ride.session, null);
      assert.equal(ride.box, null);
      if (failure) {
        assert.equal(status.phase, 'graphics-failed');
        assert.match(status.reason, /SmartImposter did not start.+Three\.js could not start.+WebGL/);
        assert.equal(marks.includes('disposed'), failure !== 'create');
        assert(!ride.fallback);
      } else {
        assert.equal(status.phase, 'fallback');
        assert.equal(ride.fallback, stage);
        assert.deepEqual(marks.slice(4), ['skis', 'the-last-spike']);
      }
    }
    const screen = rideScreenErrors(readFileSync(join(ski, 'RideScreen.tsx'), 'utf8'));
    assert.equal(current('RideScreen'), undefined);
    assert.match(current('SkiRide'), /return send\('graphics-failed', next.reason\)/);
    assert.match(screen, /setGraphicsFailed\(status === 'graphics-failed'\)/);
    assert.match(screen, /testID=\{graphicsFailed \? 'ride-graphics-error' : undefined\}/);
    assert.match(screen, /!!error && !graphicsFailed && \([\s\S]*?Try again/);
    assert.match(screen, /label="Back to trail map" onPress=\{close\}/);
    assert.equal(historical('engineRide'), undefined);
    assert.equal(historical('RideScreen'), undefined);
  },
);
