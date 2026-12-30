import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { mapImages } from '../scripts/apps/pgmaps/image-source.js';

async function compile(options) {
  const { outputFiles } = await build({
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    tsconfigRaw: { compilerOptions: {} },
    ...options,
  });
  return import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));
}

const { cachedMapPNG, services } = await compile({
  stdin: {
    resolveDir: resolve('scripts/apps'),
    contents: "export {services} from './services'; export {cachedMapPNG} from './memory-files';",
  },
  define: { SKI_ASSETS: '{}', window: 'globalThis' },
});
const { File, Paths } = services['expo-file-system'];
const key = () => 'ski-' + crypto.randomUUID() + '.png';
const pixel = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);
const corners = [
  [-118.2, 51],
  [-118.1, 51],
  [-118.1, 50.9],
  [-118.2, 50.9],
];
const abort = { name: 'AbortError' };
function file(bytes = pixel) {
  const png = new File(Paths.cache, key());
  png.write(bytes);
  return png;
}

function display() {
  const events = [];
  const layers = [
    { id: 'ski-area', source: 'hill' },
    { id: 'ski-boundary', source: 'hill' },
  ];
  const sources = new Map();
  return {
    events,
    layers,
    sources,
    getSource: (id) => sources.get(id),
    getStyle: () => ({ layers: layers.slice() }),
    addSource(id, options) {
      assert.equal(options.type, 'image');
      assert(!sources.has(id));
      events.push('add ' + id);
      sources.set(id, {
        ...options,
        updateImage(next) {
          events.push('update ' + id);
          Object.assign(this, next);
        },
      });
    },
    removeLayer(id) {
      events.push('remove ' + id);
      layers.splice(
        layers.findIndex((layer) => layer.id === id),
        1,
      );
    },
    removeSource(id) {
      events.push('remove ' + id);
      sources.delete(id);
    },
  };
}

function scene(decode) {
  const map = display();
  const images = mapImages(cachedMapPNG, decode);
  const item = images.attach(map, 'sky');
  const current = () => map.getSource('sky');
  const load = (url = current().url, controller = new AbortController()) =>
    images.load({ url, type: 'image' }, controller);
  return { images, map, item, current, load };
}

test('only generated cache PNGs can cross the bridge, even after a document is written', async () => {
  const { map, item, load, images } = scene();
  const name = key();
  for (const path of [
    Paths.document + '/' + name,
    'memory:cache/private/' + name,
    'memory:cache/../' + name,
    'memory:cache/private.png',
    'memory:cache/' + name + '?other',
    'memory:cache/' + name + '.txt',
  ]) {
    const other = new File(path);
    other.write(pixel);
    assert.equal(cachedMapPNG(path), undefined);
    assert.equal(item.update(path, corners), false);
    other.delete();
  }
  assert.equal(item.update('memory:cache/' + name, corners), false);
  assert.equal(item.update(file('hello').uri, corners), false);
  assert.equal(item.update(file(new Uint8Array([1, 2])).uri, corners), false);
  assert.equal(item.update(images.protocol + '://forged', corners), false);
  await assert.rejects(load(images.protocol + '://forged'), abort);
  assert.deepEqual(map.events, []);
});

test('in-place update keeps raster order and a snapshot until decode, including after File.delete', async () => {
  const { map, item, current, load, images } = scene((blob) => blob.bytes());
  const a = file();
  assert(item.update(a.uri, corners));
  map.layers.splice(1, 0, { id: 'fill', source: 'sky' });
  const original = current(),
    token = original.url;
  assert.match(token, /^apppath-image:\/\/[a-f0-9-]+$/);
  a.delete();
  assert.deepEqual((await load()).data, new Uint8Array(pixel));
  await assert.rejects(images.load({ url: token, type: 'json' }, new AbortController()), abort);
  const next = corners.map(([x, y]) => [x + 0.001, y]);
  assert(item.update(file().uri, next));
  assert.equal(current(), original);
  assert.equal(current().coordinates, next);
  assert.notEqual(current().url, token);
  await assert.rejects(load(token), abort);
  assert.deepEqual(map.events, ['add sky', 'update sky']);
  assert.deepEqual(
    map.layers.map((l) => l.id),
    ['ski-area', 'fill', 'ski-boundary'],
  );
  assert.equal(item.update(a.uri, corners), false);
  assert.equal(current(), original);
  assert.deepEqual(map.events, ['add sky', 'update sky']);
  item.remove(true);
  item.remove(true);
  assert.deepEqual(map.events.slice(-2), ['remove fill', 'remove sky']);
  assert.deepEqual(
    map.layers.map((l) => l.id),
    ['ski-area', 'ski-boundary'],
  );
  assert(!item.update(file().uri, corners));
});

test('newer choices, cancellation, style changes and unmount discard an unfinished decode', async () => {
  for (const action of ['choice', 'abort', 'style', 'remove', 'map disposed']) {
    const pending = Promise.withResolvers();
    const { map, item, current, load } = scene(() => pending.promise);
    item.update(file().uri, corners);
    const { url } = current();
    const controller = new AbortController();
    const decoded = load(url, controller);
    const freshStyle = { url: 'https://example.invalid/plan.png' };
    if (action === 'choice') item.update(file().uri, corners);
    if (action === 'abort') controller.abort();
    if (action === 'style') map.sources.set('sky', freshStyle);
    if (!['choice', 'abort'].includes(action)) item.remove(action !== 'map disposed');
    let closed = 0;
    pending.resolve({ close: () => closed++ });
    await assert.rejects(decoded, abort);
    assert.equal(closed, 1);
    if (action === 'style') assert.equal(current(), freshStyle);
    if (action !== 'abort') await assert.rejects(load(url), abort);
  }
});

test('a late decode failure is suppressed when the replacement is missing', async () => {
  const pending = Promise.withResolvers();
  const { item, current, load } = scene(() => pending.promise);
  item.update(file().uri, corners);
  const original = current();
  const decoded = load();
  assert.equal(item.update('memory:cache/' + key(), corners), false);
  pending.reject(new Error('old image no longer available'));
  await assert.rejects(decoded, abort);
  assert.equal(current(), original);
  await assert.rejects(load(), abort);
  item.remove(true);
});

test('GL JS rejecting a source invalidates the unused key and allows a retry', async () => {
  const { map, item, current, load } = scene((blob) => blob.bytes());
  const add = map.addSource;
  let discarded;
  map.addSource = (_, options) => {
    discarded = options.url;
    throw Error('style changed');
  };
  const png = file();
  assert.throws(() => item.update(png.uri, corners), /style changed/);
  await assert.rejects(load(discarded), abort);
  map.addSource = add;
  assert(item.update(png.uri, corners));
  assert.notEqual(current().url, discarded);
  assert.deepEqual((await load()).data, new Uint8Array(pixel));
  item.remove(true);
});

test('remote project images stay with GL JS and never enter the file store', () => {
  const map = display();
  const image = mapImages(() => assert.fail('unexpected cache lookup')).attach(map, 'plan');
  assert(image.update('https://example.invalid/a.png', corners));
  const first = map.getSource('plan');
  assert(image.update('https://example.invalid/b.png', corners));
  assert.equal(first, map.getSource('plan'));
  assert.equal(first.url, 'https://example.invalid/b.png');
  image.remove(true);
});

const root = resolve(process.env.MOBILE_SOURCES || '.sources/mobile', 'pgmaps');
const hill = join(root, 'vendor/hart-ski-hill');
const fixture = join(hill, 'src/hill/package.fixture.ts');
const modules = resolve('scripts/apps/node_modules');
const installed = [
  fixture,
  join(hill, 'public/hills/revelstoke/terrain.bin'),
  join(modules, 'fast-png'),
].every(existsSync);
test(
  'actual Revelstoke terrain PNGs widen the custom overlay at 15 degrees',
  {
    skip: !installed && 'Run scripts/apps/setup.sh for the pinned PGMaps hill and host packages',
  },
  async () => {
    const { loadPackage, analysisPng, skiGrid, hillOptions, decode } = await compile({
      stdin: {
        contents:
          "export * from './apps/mobile/src/ski/terrain.ts';" +
          "export {hillOptions} from './apps/mobile/src/ski/choices.ts';" +
          "export {loadPackage} from './vendor/hart-ski-hill/src/hill/package.fixture.ts';" +
          "export {decode} from 'fast-png';",
        resolveDir: root,
        loader: 'ts',
      },
      define: { 'import.meta.url': JSON.stringify(pathToFileURL(fixture).href) },
      alias: { '@': join(root, 'src'), '@pgmaps/geo-toolkit': join(root, 'packages/geo-toolkit/src') },
      nodePaths: [modules],
    });
    const grid = skiGrid(loadPackage('revelstoke'));
    const { item, current, load } = scene(async (blob) => decode(await blob.bytes()));
    const masks = [];
    for (const minSlope of [35, 15]) {
      const options = { ...hillOptions('revelstoke'), terrainAnalysis: 'custom', minSlope };
      const png = file(analysisPng(grid, options, { lng: -118.1, lat: 50.97 }, new Date(0)));
      assert(item.update(png.uri, grid.coordinates));
      png.delete();
      const { data: image } = await load();
      assert.deepEqual([image.width, image.height], [358, 304]);
      assert.deepEqual(current().coordinates, grid.coordinates);
      const pink = image.palette.findIndex(([r, g, b, a]) => r === 229 && g === 23 && b === 126 && a === 255);
      masks.push(image.data.filter((value) => value === pink).length);
    }
    assert.deepEqual(masks, [742, 2955]);
    item.remove(true);
  },
);
