import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { build } from 'esbuild';
import { installCampus } from '../scripts/apps/pgmaps/campus-loader.js';
import { dispatchMapPress } from '../scripts/apps/pgmaps/source-hit.js';

const repo = resolve(process.env.MOBILE_SOURCES || '.sources/mobile', 'pgmaps');
const layers = 'apps/mobile/src/indoor/CampusLayers.tsx';
const web = join(repo, 'src/pages/dev-indoor-maps');
const picker = join(web, 'floorOverlay.ts');
const paths = join(web, 'outdoorVisibility.ts');
const pinned = {
  skip:
    ![join(repo, layers), picker, paths].every(existsSync) &&
    'Run scripts/apps/setup.sh to check the pinned PGMaps source',
};

// Render the adapted campus component far enough to capture its actual
// source listeners. Keep PGMaps' original label and floor hit tester.
async function campus() {
  const { outputFiles } = await build({
    entryPoints: [join(repo, layers), picker, paths],
    outdir: 'unused',
    write: false,
    bundle: true,
    external: ['*'],
    format: 'cjs',
    jsx: 'automatic',
    tsconfigRaw: { compilerOptions: { jsx: 'react-jsx' } },
    plugins: [
      {
        name: 'campus',
        setup(build) {
          installCampus(build);
        },
      },
    ],
  });
  const nodes = new Map();
  const element = (type, props) => nodes.set(props.id ?? type, props);
  const presentation = {
    campusPalette: () => ({ route: {}, badge: {} }),
    drawnColour: (value) => value,
    drawingColours: {},
    slopeColours: {},
  };
  const deps = {
    react: { memo: (f) => f, useMemo: (f) => f(), useEffect() {}, useRef: () => ({}) },
    'react/jsx-runtime': { jsx: element, jsxs: element },
    'react-native': {
      useWindowDimensions: () => ({ width: 402, height: 874 }),
      StyleSheet: { create: (s) => s },
    },
    './FloorLayers': { FloorLayers: 'floor' },
    '../maps/labelAnchor': { useRoadLabelAnchor() {} },
    './presentation': presentation,
    '@/pages/dev-indoor-maps/presentation': presentation,
  };
  const load = (name) => {
    const module = {};
    const code = outputFiles.find((file) => file.path.endsWith('/' + name + '.js')).text;
    runInNewContext(code, { module, require: (id) => deps[id] ?? {} });
    return module.exports;
  };
  deps['@/pages/dev-indoor-maps/outdoorVisibility'] = load('outdoorVisibility');
  const { CampusLayers } = load('CampusLayers');
  const { pointed } = load('floorOverlay');
  return {
    render: (overlay) => CampusLayers({ overlay: { data: {}, labelsOff: new Set(), ...overlay } }),
    nodes,
    pointed,
  };
}

test(
  'the active mesh can pick a room through a building, while regular rooms and outdoor paths still work',
  pinned,
  async () => {
    const { render, nodes, pointed } = await campus();
    const point = { x: 220, y: 448 };
    const at = [-122.8133393, 53.8928646];
    const event = { point, lngLat: { toArray: () => at } };
    const floor = { level: '1' };
    const calls = [];
    const room = { room: '05-136', storey: floor.level };
    const box = { x0: 187, x1: 253, y0: 441, y1: 455 };
    const mesh = ([x, y]) => calls.push(pointed([{ box, drawn: true, hit: room }], [], { x, y }));
    const path = (edge, lngLat) => calls.push([edge, ...lngLat]);
    function tap(overlay) {
      render({ ...overlay, path });
      const features = overlay.floor
        ? [{ source: 'campus', layer: { id: 'campus-buildings' }, properties: { kind: 'building' } }]
        : nodes.get('campus-path-targets').layout.visibility === 'visible'
          ? [{ source: 'campus', layer: { id: 'campus-path-targets' }, properties: { edge: 'walk' } }]
          : [];
      if (overlay.floor && !nodes.get('floor').covered)
        features.unshift({ source: 'unbc-floor', layer: { id: 'unbc-floor-rooms' } });
      const map = {
        getLayersOrder: () => features.map((f) => f.layer.id).reverse(),
        getLayer: (id) => features.find((f) => f.layer.id === id),
        queryRenderedFeatures: () => features,
      };
      const handlers = new Map([
        ['campus', { current: nodes.get('campus') }],
        ['unbc-floor', { current: { onPress: () => calls.push('regular room') } }],
      ]);
      dispatchMapPress(map, event, handlers, (e) => overlay.mesh?.(e.nativeEvent.point));
    }
    tap({ floor, mesh, paths: true });
    tap({ floor, mesh, paths: false });
    tap({ floor, paths: true });
    tap({ paths: false });
    tap({ paths: true });
    assert.deepEqual(calls, [room, room, 'regular room', ['walk', ...at]]);
  },
);
