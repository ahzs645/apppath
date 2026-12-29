import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { compileFunction } from 'node:vm';
import { build } from 'esbuild';
import { apps, mapReact } from './map-react.js';

const app = new URL('../scripts/apps/', import.meta.url);
const skip = !existsSync(new URL('node_modules/react', app)) && 'Run npm ci --prefix scripts/apps';

// Supply the context that Field normally creates. Keep the actual Source
// effects, parsing, normalization and ref updates from the mobile host.
async function compile() {
  const { outputFiles } = await build({
    stdin: {
      contents: readFileSync(new URL('maps.jsx', app), 'utf8') + '\nexport { Context }',
      resolveDir: fileURLToPath(app),
      loader: 'jsx',
    },
    bundle: true,
    write: false,
    platform: 'node',
    format: 'cjs',
    external: ['react', 'react-native-web', 'react-dom', 'pmtiles'],
    define: { PEACH: 'false' },
  });
  const module = { exports: {} };
  compileFunction(outputFiles[0].text, ['module', 'exports', 'require', 'window'])(
    module,
    module.exports,
    apps,
    {},
  );
  return module.exports;
}

test(
  'GeoJSON installs once and still updates on new data, settings and style changes',
  { skip },
  async (t) => {
    const { Context, maps } = await compile();
    const { act, createElement: h, view } = mapReact(t);
    const sources = new Map(),
      added = [],
      changed = [],
      removed = [];
    const map = {
      getSource: (id) => sources.get(id),
      addSource(id, spec) {
        assert(!sources.has(id));
        added.push(spec.data);
        sources.set(id, { setData: (data) => changed.push(structuredClone(data)) });
      },
      getStyle: () => ({ layers: [] }),
      removeSource(id) {
        assert(sources.delete(id));
        removed.push(id);
      },
    };
    const holder = { map, handlers: new Map() };
    const render = (data, { epoch = 1, onPress, cluster } = {}) =>
      act(async () => {
        view.render(
          h(
            Context.Provider,
            { value: { holder, epoch } },
            h(maps.GeoJSONSource, { id: 'area', data, onPress, cluster }),
          ),
        );
      });
    const first = 'blob:https://example.test/a';
    const second = 'blob:https://example.test/b';
    const point = { type: 'Point', coordinates: [3, 8] };
    try {
      await render(first, { onPress: () => 1 });
      assert.deepEqual(added, [first]);
      assert.deepEqual(changed, []);
      assert.equal(holder.handlers.get('area').current.onPress(), 1);
      await render(first, { onPress: () => 2 });
      assert.equal(holder.handlers.get('area').current.onPress(), 2);
      assert.deepEqual(changed, []);
      await render(second);
      await render(first);
      await render(point);
      await render(JSON.stringify({ type: 'Point', coordinates: [4, 9] }));
      point.coordinates[0] = 5;
      await render(point);
      assert.deepEqual(changed, [
        second,
        first,
        { type: 'Point', coordinates: [3, 8] },
        { type: 'Point', coordinates: [4, 9] },
        { type: 'Point', coordinates: [5, 8] },
      ]);
      await render(second, { cluster: true });
      assert.deepEqual(added, [first, second]);
      assert.equal(changed.length, 5);
      await render(first, { epoch: 0 });
      assert.equal(sources.size, 0);
      await render(second, { epoch: 0 });
      await render(second, { epoch: 2 });
      assert.deepEqual(added, [first, second, second]);
      assert.equal(changed.length, 5);
      await render(first, { epoch: 2 });
      assert.equal(changed.at(-1), first);
    } finally {
      await act(async () => view.unmount());
    }
    assert.equal(sources.size, 0);
    assert.equal(holder.handlers.size, 0);
    assert.deepEqual(removed, ['area', 'area', 'area']);
  },
);
