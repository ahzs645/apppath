import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { compileFunction } from 'node:vm';
import { build } from 'esbuild';
import { browserTableBounds, installTableBounds } from '../scripts/apps/pgmaps/table-loader.js';

const root = resolve(process.env.MOBILE_SOURCES || '.sources/mobile', 'pgmaps/apps/mobile');
const hook = join(root, 'src/maps/useMapPresentation.ts');
const apps = createRequire(new URL('../scripts/apps/package.json', import.meta.url));
const installed =
  existsSync(hook) && existsSync(new URL('../scripts/apps/node_modules/react', import.meta.url));
const pinned = { skip: !installed && 'Run scripts/apps/setup.sh to install PGMaps and the host renderer' };

test('only the intended PGMaps bounds effect in the current source tree is eligible', () => {
  const effect = `if (isTable && !bounds) capture()
  }, [isTable, bounds, capture, context])`;
  assert.throws(() => browserTableBounds(''), /Check PGMaps table bounds/);
  assert.throws(() => browserTableBounds(effect + effect), /Check PGMaps table bounds/);
  assert.equal(browserTableBounds(effect), effect.replace('context]', 'context, rest]'));
  installTableBounds(
    {
      onLoad({ filter }, read) {
        assert(filter.test(hook));
        assert.equal(read({ path: '/other/src/maps/useMapPresentation.ts' }), undefined);
      },
    },
    root,
  );
});

// Bundle the pinned presentation hook, useLiveAction and mapFrame. The
// sheet reports its resting position separately from initial map layout.
async function compile(adapt, viewport) {
  const { outputFiles } = await build({
    entryPoints: [hook],
    bundle: true,
    write: false,
    platform: 'node',
    format: 'cjs',
    tsconfigRaw: { compilerOptions: {} },
    external: [
      'react',
      'react-native',
      'react-native-safe-area-context',
      '../components/native/Sheet',
      '../projects/reading',
    ],
    alias: { '@': resolve(root, '../../src') },
    plugins: adapt
      ? [
          {
            name: 'table',
            setup(b) {
              installTableBounds(b, root);
            },
          },
        ]
      : [],
  });
  const modules = {
    'react-native': { useWindowDimensions: () => viewport },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 59, bottom: 34 }) },
    '../components/native/Sheet': { tableUsesSheet: true, supportsPeek: true },
    '../projects/reading': {},
  };
  const module = { exports: {} };
  compileFunction(outputFiles[0].text, ['module', 'exports', 'require'])(
    module,
    module.exports,
    (id) => modules[id] ?? apps(id),
  );
  return module.exports.useMapPresentation;
}

test(
  'a batched first table measurement uses the resting crop and preserves it while reading',
  pinned,
  async (t) => {
    // No browser or map service. The component renders no DOM nodes, using
    // the same React renderer and effect batching as the mobile host.
    const doc = { nodeType: 9, addEventListener() {}, activeElement: null, body: null };
    const win = {
      document: doc,
      HTMLIFrameElement: class {},
      addEventListener() {},
      removeEventListener() {},
    };
    doc.defaultView = win;
    for (const [key, value] of Object.entries({
      window: win,
      document: doc,
      IS_REACT_ACT_ENVIRONMENT: true,
    })) {
      const old = Object.getOwnPropertyDescriptor(globalThis, key);
      t.after(() => {
        if (old) Object.defineProperty(globalThis, key, old);
        else delete globalThis[key];
      });
      globalThis[key] = value;
    }
    const { act, createElement } = apps('react');
    const { createRoot } = apps('react-dom/client');
    const { flushSync } = apps('react-dom');
    const phone = { width: 402, height: 874 };
    for (const adapt of [false, true]) {
      const viewport = { ...phone };
      const useMapPresentation = await compile(adapt, viewport);
      const view = createRoot({
        nodeType: 1,
        nodeName: 'DIV',
        tagName: 'DIV',
        ownerDocument: doc,
        addEventListener() {},
      });
      const captures = [],
        map = { current: null };
      let state;
      function Probe({ panel }) {
        state = useMapPresentation(map, panel, 'explorer-', false, false, false);
        const { left, width, bottom } = state.frame;
        map.current = {
          async visibleBounds() {
            captures.push(bottom);
            return [left, 0, width, bottom];
          },
          followTable() {},
        };
        return null;
      }
      const render = (panel) => view.render(createElement(Probe, { panel }));
      try {
        await act(async () => render('results'));
        await act(async () => {
          flushSync(() => render('table'));
          // Resolve the map promise, then deliver the geometry before React
          // commits those updates. A fresh Table initially has no bounds.
          await Promise.resolve();
          state.measure(463);
        });
        assert.equal(state.frame.bottom, 463);
        if (!adapt) {
          assert.deepEqual(captures, [408]);
          assert.equal(state.bounds, undefined);
          continue;
        }
        const extent = state.bounds;
        assert.deepEqual(extent, [0, 0, 402, 463]);
        Object.assign(viewport, { width: 874, height: 402 });
        await act(async () => render('table'));
        await act(async () => state.measure(200));
        assert.equal(state.bounds, extent, 'rotation should retain the visible rows');
        Object.assign(viewport, phone);
        await act(async () => render('table'));
        await act(async () => state.measure(463));
        await act(async () => state.rememberTable());
        await act(async () => render('detail'));
        await act(async () => render('table'));
        assert.equal(state.bounds, extent, 'return from a row should keep the same crop');
        assert.deepEqual(captures, [408, 463]);
        await act(async () => state.onGesture());
        assert.notEqual(state.bounds, extent, 'an explicit map gesture should refresh the crop');
        assert.deepEqual(captures, [408, 463, 463]);
      } finally {
        await act(async () => view.unmount());
      }
    }
  },
);
