import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { apps, mapReact } from './map-react.js';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { compileFunction } from 'node:vm';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';
import { browserWinterRange, installWinterRange } from '../scripts/apps/pgmaps/winter-range-loader.js';

const root = resolve(process.env.MOBILE_SOURCES || '.sources/mobile', 'pgmaps/apps/mobile');
const entry = join(root, 'src/maps/useWinterRange.ts');
const installed =
  existsSync(entry) && existsSync(new URL('../scripts/apps/node_modules/react', import.meta.url));
const pinned = { skip: !installed && 'Run scripts/apps/setup.sh to install PGMaps and the host renderer' };
const polygonURL = 'https://pgmaps.ahmadjalil.com/data/boundaries/BCUWR/ungulate_winter_range.geojson.gz';

test('the adapter is restricted to the pinned mobile winter range reader', () => {
  assert.throws(() => browserWinterRange(''), /Check PGMaps winter range reader/);
  installWinterRange(
    {
      onLoad({ filter }, read) {
        assert(filter.test(entry));
        assert.equal(read({ path: '/other/maps/useWinterRange.ts' }), undefined);
      },
    },
    root,
  );
});

// Keep the real Field reader, bounded decoder, sampler and React hook.
// Only the HTTP response is supplied here, using the same polygon with
// a hole and coincident reports as PGMaps' warsOverlap test.
async function compile(request, adapt = true) {
  const { outputFiles } = await build({
    entryPoints: [entry],
    bundle: true,
    write: false,
    platform: 'browser',
    format: 'cjs',
    alias: { '@': resolve(root, '../../src') },
    tsconfigRaw: { compilerOptions: {} },
    nodePaths: [resolve('scripts/apps/node_modules')],
    define: { 'process.env.EXPO_PUBLIC_PGMAPS_SITE': '"https://pgmaps.ahmadjalil.com"' },
    external: ['react', 'expo-file-system', 'expo-crypto'],
    plugins: adapt ? [{ name: 'winter', setup: (b) => installWinterRange(b, root) }] : [],
  });
  const module = { exports: {} };
  compileFunction(outputFiles[0].text, ['module', 'exports', 'require', 'fetch'])(
    module,
    module.exports,
    (id) => (id.startsWith('expo-') ? { FileMode: {} } : apps(id)),
    (url, { signal }) => {
      assert.equal(url, polygonURL);
      return request(signal);
    },
  );
  return module.exports;
}

const point = (x, y) => ({ geometry: { type: 'Point', coordinates: [x, y] } });
const rows = [point(1, 1), point(1, 1), point(5, 5), point(12, 4)];
const data = JSON.stringify({
  type: 'FeatureCollection',
  metadata: { featureCount: 1 },
  features: [
    {
      type: 'Feature',
      properties: { SPECIES_1: 'M-ALAM', note: 'é'.repeat(35000) },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [0, 0],
            [10, 0],
            [10, 10],
            [0, 10],
            [0, 0],
          ],
          [
            [3, 3],
            [7, 3],
            [7, 7],
            [3, 7],
            [3, 3],
          ],
        ],
      },
    },
  ],
});

test(
  'the web reader retains all polygon bytes, holes, duplicate reports and filtered counts',
  pinned,
  async () => {
    const signal = new AbortController().signal;
    const native = await compile(() => new Response(data), false);
    await assert.rejects(native.winterRangeFile({ create() {} }, signal, rows), /open is not a function/);
    for (const body of [data, gzipSync(data)]) {
      const { winterRangeFile } = await compile(() => new Response(body));
      const { file, query } = await winterRangeFile(signal, rows);
      assert.equal(file.type, 'application/geo+json');
      assert.equal(await file.text(), data);
      const points = rows.map((row) => row.geometry.coordinates);
      assert.deepEqual(query(points), { withinExtent: 3, insideRange: 2 });
      assert.deepEqual(query(points.slice(1)), { withinExtent: 2, insideRange: 1 });
      await assert.rejects(winterRangeFile(AbortSignal.abort(), rows), /Cancelled/);
    }
  },
);

test(
  'abort, retry, a hidden layer, dataset replacement and unmount manage the real object URL',
  pinned,
  async (t) => {
    const { act, createElement, view } = mapReact(t);
    const requests = [];
    const { useWinterRange } = await compile(
      (signal) => new Promise((reply) => requests.push({ signal, reply })),
    );
    let state;
    function Probe({ base, filtered }) {
      state = useWinterRange(true, true, base, filtered);
      return null;
    }
    const render = (base, filtered = base) =>
      act(async () => view.render(createElement(Probe, { base, filtered })));
    const toggle = (on) => act(async () => state.toggle(on));
    async function reply(i, status = 200) {
      const { signal, reply } = requests[i];
      await act(async () => reply(new Response(data, { status })));
      // PGMaps yields with a timer after 14ms of work. Under load both
      // 64 KiB chunks may yield, after React has flushed its microtasks.
      const chunks = Math.ceil(Buffer.byteLength(data) / 65536);
      for (let i = 0; i <= chunks && !signal.aborted && !state.overlay && !state.failed; i++) {
        await act(async () => new Promise((resume) => setTimeout(resume, 0)));
      }
    }
    let last;
    try {
      await render(rows);
      assert.equal(requests.length, 0);
      await toggle(true);
      await toggle(false);
      assert(requests[0].signal.aborted);
      await toggle(true);
      await reply(1, 503);
      assert(state.failed);
      await act(async () => state.retry());
      await reply(2);
      assert.deepEqual(state.overlap, { withinExtent: 3, insideRange: 2 });
      const first = state.overlay.uri;
      assert(first.startsWith('blob:'));
      assert.equal(await (await fetch(first)).text(), data);
      await reply(0); // Ignored response from the earlier, cancelled tap.
      assert.equal(state.overlay.uri, first);
      await render(rows, rows.slice(1));
      assert.deepEqual(state.overlap, { withinExtent: 2, insideRange: 1 });
      await toggle(false);
      assert.deepEqual(state.overlay, { uri: first, show: false });
      await toggle(true);
      assert.deepEqual(state.overlay, { uri: first, show: true });
      assert.equal(requests.length, 3);
      await render([...rows]);
      assert.equal(state.overlay, undefined);
      await assert.rejects(fetch(first));
      await toggle(true);
      await reply(3);
      last = state.overlay.uri;
      assert.notEqual(first, last);
    } finally {
      await act(async () => view.unmount());
    }
    await assert.rejects(fetch(last));
  },
);
