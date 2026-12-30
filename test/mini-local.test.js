import assert from 'node:assert/strict';
import { resolveObjectURL } from 'node:buffer';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { compileFunction } from 'node:vm';
import { build, transformSync } from 'esbuild';
import { installLocalMiniMaps, localMiniSource } from '../scripts/apps/pgmaps/mini-loader.js';
import { installMiniWorker } from '../scripts/apps/pgmaps/mini-worker-loader.js';
import { apps, mapReact } from './map-react.js';

const repo = resolve(process.env.MOBILE_SOURCES || '.sources/mobile', 'pgmaps');
const root = join(repo, 'apps/mobile');
const mini = join(root, 'src/miniapps');
const sample = join(repo, 'public/field/sample.pgmaps.zip');
const installed = existsSync(sample) && existsSync(resolve('scripts/apps/node_modules/react'));
const pinned = { skip: !installed && 'Run scripts/apps/setup.sh to install PGMaps and the host renderer' };
const read = (path) => readFileSync(path, 'utf8');
const adapt = (name) => localMiniSource(name, read(join(mini, name)));

test('mini map hooks reject source drift and ignore other apps and similarly named components', () => {
  assert.throws(() => localMiniSource('MiniAppViewer.tsx', ''), /Check PGMaps/);
  assert.throws(() => localMiniSource('Other.tsx', ''), /Unsupported/);
  let count = 0;
  installLocalMiniMaps(
    {
      onResolve() {},
      onLoad({ filter }, load) {
        const path = filter.test('/mini-apps/tiles.ts')
          ? '/elsewhere/mini-apps/tiles.ts'
          : '/elsewhere/TrailSheet.tsx';
        assert(filter.test(path));
        assert.equal(load({ path }), undefined);
        count++;
      },
    },
    root,
  );
  assert.equal(count, 2);
});

test(
  'local-only controls guard native external actions without changing the store sample hooks',
  pinned,
  () => {
    for (const name of [
      'MiniAppViewer.tsx',
      'MiniApps.tsx',
      'LoopPlan.tsx',
      'TrailSheet.tsx',
      'ParkingSheet.tsx',
      'files.ts',
    ])
      transformSync(adapt(name), { loader: 'tsx' });
    const viewer = adapt('MiniAppViewer.tsx');
    for (const anchor of [
      '  const { trace, controller } = useTrailCursor(',
      'pending ??= openSavedTrailTiles(app.uri)',
    ])
      assert.equal(viewer.split(anchor).length, 2);
    assert.equal(
      adapt('files.ts').split('export async function readMiniMapIndex(app: SavedMiniApp) {').length,
      2,
    );
    assert.match(viewer, /const local = temporary \|\| background === 'local'/);
    assert.match(viewer, /temporary \? \{\} : \{ glyphs:/);
    assert.match(viewer, /temporary \? app.localSource : \{ url:/);
    assert.match(viewer, /temporary \? undefined : terrainTarget/);
    assert.match(viewer, /if \(temporary\) throw Error\([\s\S]+?import\('expo-location'\)/);
    assert.match(viewer, /if \(temporary\) planner.chooseStart\('place'\)/);
    assert.match(
      viewer,
      /temporary \? <FormText>[^<]+<\/FormText> : <>[\s\S]+chooseDefault\([\s\S]+Show streets[\s\S]+<\/>\}/,
    );
    for (const component of ['TrailSheet', 'LoopPlan', 'ParkingSheet'])
      assert(viewer.includes('<' + component + ' temporary={temporary}'));
    assert.match(adapt('TrailSheet.tsx'), /!temporary && <LocalWeather/);
    assert.match(
      adapt('LoopPlan.tsx'),
      /options=\{temporary \? loopStarts\.filter\(\(\{ value \}\) => value !== 'here'\) : loopStarts\}/,
    );
    assert.match(
      adapt('ParkingSheet.tsx'),
      /temporary \? <Text>[^<]+<\/Text> : <>[\s\S]+directions\([\s\S]+Share.share\([\s\S]+Clipboard.setString\([\s\S]+<\/>\}/,
    );
    const sheet = adapt('MiniApps.tsx');
    assert.doesNotMatch(sheet, /await importMiniApp\(|add\((?:link|url)\)/);
    // A temporary map must not join the saved list. The other two edits
    // change a saved map that is already in it.
    for (const [edit] of sheet.matchAll(/setRows\(.*/g))
      assert.match(edit, /^setRows\(\(rows\) => rows\?\.map\(\(row\) => \(row\.key === app\.key \?/);
    assert.match(sheet, /fieldMiniMapLink\(input\)/);
    assert.match(sheet, /await openLocalMiniMap\(controller.signal, progress\)/);
  },
);

test('the Maps tab cannot persist temporary files, and Field keeps its own map', pinned, () => {
  const source = adapt('../features/map/MapCatalogue.tsx');
  const module = { exports: {} };
  const require = (id) =>
    id.startsWith('react') && !id.includes('native')
      ? apps(id)
      : { ROW_ICONS: {}, sizeLabel: () => '16 KiB', miniDefault: () => undefined };
  const { code } = transformSync(source, { loader: 'tsx', jsx: 'automatic', format: 'cjs' });
  compileFunction(code, ['module', 'exports', 'require'])(module, module.exports, require);
  function current(localArchive) {
    const app = { key: 'preview', manifest: { id: 'map-name', layers: [{}] }, localArchive };
    const library = { current: app, makeDefault: assert.fail, confirmRemove: assert.fail };
    const element = module.exports.MapDestination({ app, w: { actions: { library } } });
    return element.type.type(element.props).props;
  }
  const temporary = current({});
  assert.equal(temporary.downloaded, false);
  assert.equal(temporary.id, 'mini-map-local');
  assert.match(temporary.summary, /^Temporary/);
  assert.deepEqual(
    temporary.actions.map(({ id }) => id),
    ['open', 'manage'],
  );
  const saved = current();
  assert(saved.downloaded);
  assert.deepEqual(
    saved.actions.map(({ id }) => id),
    ['open', 'default-mini-map-name', 'manage', 'remove-mini-preview'],
  );
  const workspace = adapt('../maps/useMapWorkspace.ts');
  transformSync(workspace, { loader: 'ts' });
  const selection = workspace.slice(
    workspace.indexOf('const fieldMiniMap ='),
    workspace.indexOf('const miniView ='),
  );
  const visible = compileFunction(selection + '\nreturn visibleMiniMap', [
    'miniMap',
    'inField',
    'fieldSource',
    'offline',
    'state',
  ]);
  const local = { localArchive: {} };
  assert.equal(visible(local, true), undefined);
  assert.equal(visible(local, false), local);
  assert.equal(visible(saved, true), saved);
  assert.equal(visible(saved, true, true), undefined);
});

// Bundle the real picker, worker, PGMaps parser, bounded PMTiles reader,
// index and GL JS registration. The in-process worker runs the same bytes
// so this fixture also catches mismatched message or Blob shapes.
let bundle;
async function host(t) {
  const react = mapReact(t);
  const protocols = new Map(),
    alerts = [],
    inputs = [],
    workers = [];
  const maplibregl = {
    addProtocol(scheme, load) {
      assert(!protocols.has(scheme));
      protocols.set(scheme, load);
    },
    removeProtocol(scheme) {
      assert(protocols.delete(scheme));
    },
  };
  const browser = { maplibregl, navigator: { userActivation: { isActive: true } } };
  const doc = {
    createElement(name) {
      assert.equal(name, 'input');
      return {
        click() {
          this.clicked = true;
        },
        remove() {
          this.removed = true;
        },
      };
    },
    body: { append: (input) => inputs.push(input) },
  };
  class Worker {
    constructor(url) {
      this.source = resolveObjectURL(url).text();
      workers.push(this);
    }
    async postMessage(file) {
      assert(file instanceof Blob && !('name' in file));
      const self = {
        postMessage: (data) => !this.stopped && this.onmessage({ data: structuredClone(data) }),
      };
      compileFunction(await this.source, ['self'])(self);
      await self.onmessage({ data: file });
    }
    terminate() {
      this.stopped = true;
    }
  }
  bundle ??= build({
    stdin: {
      contents: `export * from 'apppath-mini-local';
        export * from 'apppath-mini-viewer';
        export {readMiniMapIndex, readSavedHiking} from '${join(mini, 'files.ts')}';`,
      resolveDir: resolve('.'),
    },
    bundle: true,
    write: false,
    platform: 'browser',
    format: 'cjs',
    jsx: 'automatic',
    alias: { '@': join(repo, 'src'), '@pgmaps/geo-toolkit': join(repo, 'packages/geo-toolkit/src') },
    tsconfigRaw: { compilerOptions: {} },
    nodePaths: [resolve('scripts/apps/node_modules')],
    external: ['react', 'react-native', 'expo-*', 'expo/*'],
    plugins: [
      {
        name: 'mini',
        setup(b) {
          installMiniWorker(b, repo);
          installLocalMiniMaps(b, root);
          b.onLoad({ filter: /miniapps\/files\.ts$/ }, () => ({ loader: 'ts', contents: adapt('files.ts') }));
          b.onResolve({ filter: /^(?:\.\.\/(?:offline\/area|native\/documents)|\.\/url)$/ }, (args) =>
            args.importer.endsWith('/miniapps/files.ts') ? { path: args.path, external: true } : undefined,
          );
        },
      },
    ],
  });
  const module = { exports: {} };
  const require = (id) =>
    id.startsWith('react') && id !== 'react-native'
      ? apps(id)
      : id === 'react-native'
        ? { Alert: { alert: (...args) => alerts.push(args) } }
        : {};
  const refuse = () => assert.fail('No network requests allowed');
  compileFunction((await bundle).outputFiles[0].text, [
    'module',
    'exports',
    'require',
    'window',
    'document',
    'Worker',
    'fetch',
  ])(module, module.exports, require, browser, doc, Worker, refuse);
  function choose(file) {
    const input = inputs.at(-1);
    assert(input.clicked && input.hidden && !input.multiple && !input.removed);
    assert.equal(input.type, 'file');
    assert.match(input.accept, /\.zip/);
    input.files = [file];
    input.onchange();
    assert(input.removed && input.onchange === null && input.oncancel === null);
  }
  return { ...react, ...module.exports, browser, doc, alerts, protocols, workers, inputs, choose };
}

test('one press opens one local picker and cancellation releases it before any reads', pinned, async (t) => {
  const { browser, doc, inputs, workers, pickMiniZip, openLocalMiniMap, choose } = await host(t);
  const ctrl = new AbortController();
  const open = () => openLocalMiniMap(ctrl.signal, () => {});
  browser.navigator.userActivation.isActive = false;
  await assert.rejects(open(), /Tap Open ZIP/);
  browser.navigator.userActivation.isActive = true;
  doc.hidden = true;
  await assert.rejects(open(), /Tap Open ZIP/);
  doc.hidden = false;
  assert.deepEqual(inputs, []);
  const cancelled = open();
  inputs[0].oncancel();
  assert.equal(await cancelled, undefined);
  assert(inputs[0].removed);
  for (const size of [0, 200 * 1024 * 1024 + 1]) {
    const invalid = open();
    choose({ size });
    await assert.rejects(invalid, /up to 200 MiB/);
  }
  const pending = open();
  ctrl.abort();
  await assert.rejects(pending, { name: 'AbortError' });
  assert(inputs.at(-1).removed && !inputs.at(-1).onchange);
  await assert.rejects(pickMiniZip(ctrl.signal), { name: 'AbortError' });
  assert.equal(inputs.length, 4);
  assert.deepEqual(workers, []);
});

test(
  'damaged files and aborts while validating never install a tile protocol or reveal filenames',
  pinned,
  async (t) => {
    const { choose, protocols, workers, openLocalMiniMap } = await host(t);
    const ctrl = new AbortController();
    const bad = openLocalMiniMap(ctrl.signal, () => {});
    choose(new File([new Uint8Array(100)], 'private-place.zip'));
    await assert.rejects(
      bad,
      (error) => /mini map/i.test(error.message) && !error.message.includes('private'),
    );
    const aborted = openLocalMiniMap(ctrl.signal, () => ctrl.abort());
    choose(new File([readFileSync(sample)], 'private-place.zip'));
    await assert.rejects(aborted, { name: 'AbortError' });
    assert.equal(protocols.size, 0);
    assert.equal(workers.length, 2);
    assert(workers.every((worker) => worker.stopped));
  },
);

test('a v1 package needs no index or saved file and each selection has a fresh key', pinned, async (t) => {
  const { choose, openLocalMiniMap, readMiniMapIndex, readSavedHiking, protocols } = await host(t);
  const { unzipSync, zipSync, strToU8, strFromU8 } = apps('fflate');
  const entries = unzipSync(readFileSync(sample));
  const manifest = JSON.parse(strFromU8(entries['manifest.json']));
  manifest.format = 'pgmaps-minimap-v1';
  delete manifest.layers[0].hiking;
  delete manifest.layers[0].palette;
  const zip = zipSync(
    { 'manifest.json': strToU8(JSON.stringify(manifest)), 'map.pmtiles': entries['map.pmtiles'] },
    { level: 0 },
  );
  const open = () => {
    const pending = openLocalMiniMap(new AbortController().signal, () => {});
    choose(new File([zip], 'local.zip'));
    return pending;
  };
  const first = await open();
  assert.equal(await readMiniMapIndex(first), undefined);
  assert.equal(await readSavedHiking(first), undefined);
  assert.notEqual(first.uri, (await open()).uri);
  assert.equal(protocols.size, 0);
});

test('the PGMaps sample uses real local tiles and index, scoped to the mounted viewer', pinned, async (t) => {
  const {
    act,
    createElement,
    view,
    choose,
    openLocalMiniMap,
    readMiniMapIndex,
    readSavedHiking,
    LocalMiniViewer,
    protocols,
    alerts,
    workers,
  } = await host(t);
  const progress = [];
  const ctrl = new AbortController();
  const pending = openLocalMiniMap(ctrl.signal, (label) => progress.push(label));
  choose(new File([readFileSync(sample)], 'private-place.zip'));
  const app = await pending;
  ctrl.abort(); // Native MiniApps finally runs even after a successful import.
  assert(workers[0].stopped);
  assert(progress.some((p) => /index/i.test(p)));
  assert.equal(app.manifest.title, 'Sample loops');
  assert.match(app.uri, /^local-mini-\d+$/);
  assert.equal(app.streetsHidden, true);
  assert(!app.sampleTiles && !app.sampleIndex);
  assert(app.localArchive.index instanceof Blob);
  const index = await readMiniMapIndex(app);
  assert.equal(index.length, 8);
  assert.equal(index[0].name, 'Pine Bend');
  assert.equal(await readSavedHiking(app), app.localArchive.hiking);
  assert.equal(protocols.size, 0);
  let props;
  const Viewer = (next) => {
    props = next;
    return null;
  };
  const render = (map) =>
    view.render(
      createElement(LocalMiniViewer, {
        Viewer,
        app: map,
        onCamera: assert.fail,
        chooseDefault: assert.fail,
        fix: {},
        field: {},
        fitRef: {},
        close: assert.fail,
        maps: [{}],
        measurements: { draft: {} },
        library: {},
        scale: 'metric',
        setScale: assert.fail,
      }),
    );
  await act(() => render(app));
  assert.equal(protocols.size, 1);
  assert(
    !props.onCamera && !props.chooseDefault && !props.fix && !props.field && !props.fitRef && !props.library,
  );
  assert.deepEqual(props.measurements, {});
  assert.deepEqual(props.maps, []);
  await act(() => props.setScale('imperial'));
  assert.equal(props.scale, 'imperial');
  const [scheme, load] = [...protocols][0];
  const { archive, minZoom, maxZoom } = app.localArchive.tiles;
  assert.match(scheme, /^pgmini\d+$/);
  assert.deepEqual(props.app.localSource, {
    tiles: [scheme + '://{z}/{x}/{y}'],
    minzoom: minZoom,
    maxzoom: maxZoom,
  });
  const { centerLon, centerLat } = await archive.getHeader();
  const z = minZoom,
    x = Math.floor(((centerLon + 180) / 360) * 2 ** z);
  const y = Math.floor(((1 - Math.asinh(Math.tan((centerLat * Math.PI) / 180)) / Math.PI) / 2) * 2 ** z);
  const request = { url: scheme + '://' + [z, x, y].join('/') };
  const result = await load(request, new AbortController());
  assert(result.data.byteLength > 0);
  assert.match(new TextDecoder().decode(result.data), /paths/);
  assert.deepEqual(alerts, []);
  const broken = {
    ...app,
    localArchive: {
      tiles: {
        archive: {
          getZxy: async () => {
            throw Error('private');
          },
        },
      },
    },
  };
  await act(() => render(broken));
  assert(!protocols.has(scheme) && protocols.size === 1);
  const [next, fail] = [...protocols][0];
  const cancelled = new AbortController();
  cancelled.abort();
  await assert.rejects(fail({ url: next + '://1/1/1' }, cancelled), { name: 'AbortError' });
  assert.equal(alerts.length, 0);
  for (let i = 0; i < 2; i++)
    await assert.rejects(fail({ url: next + '://1/1/1' }, new AbortController()), {
      message: 'Cannot read local map tile.',
    });
  assert.equal(alerts.length, 1);
  assert(!JSON.stringify(alerts).includes('private'));
  await act(() => view.unmount());
  await assert.rejects(fail({ url: next + '://1/1/1' }, new AbortController()));
  assert.equal(alerts.length, 1);
  assert.equal(protocols.size, 0);
});
