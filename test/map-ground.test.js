import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { build } from 'esbuild';

// The campus drawing goes under the street labels. PGMaps chooses the place
// itself. Check it on the styles that AppPath's map adapter gives it.
const indoor = resolve(process.env.MOBILE_SOURCES || '.sources/mobile', 'pgmaps/apps/mobile/src');
const anchor = join(indoor, 'maps/labelAnchor.ts');
const entry = join(indoor, 'indoor/grounds.ts');
const setup = {
  skip: ![anchor, entry].every(existsSync) && 'Run scripts/apps/setup.sh to check the pinned PGMaps source',
};

async function load(file) {
  const bundle = await build({
    entryPoints: [file],
    bundle: true,
    write: false,
    format: 'esm',
    loader: { '.json': 'text' },
    // Only the hooks need React.
    plugins: [
      {
        name: 'react',
        setup(b) {
          b.onResolve({ filter: /^react$/ }, () => ({ path: 'react', namespace: 'none' }));
          b.onLoad({ filter: /.*/, namespace: 'none' }, () => ({
            contents: 'export const useEffect=()=>{}, useState=()=>[]',
          }));
        },
      },
    ],
  });
  const code = Buffer.from(bundle.outputFiles[0].contents).toString('base64');
  return import('data:text/javascript;base64,' + code);
}

test('the campus overlay keeps road labels above all transportation lines', setup, async () => {
  const { roadLabelAnchor } = await load(anchor);
  const layers = [
    { type: 'symbol', id: 'water' },
    { type: 'line', 'source-layer': 'transportation' },
    { type: 'symbol', id: 'minor' },
    { type: 'line', 'source-layer': 'transportation' },
    { type: 'symbol', id: 'road-name' },
    { type: 'symbol', id: 'town' },
  ];
  assert.equal(roadLabelAnchor({ layers }), 'road-name');
  assert.equal(roadLabelAnchor({ layers: layers.slice(0, 3) }), 'minor');
  assert.equal(roadLabelAnchor({ layers: layers.slice(0, 4) }), undefined);
});

test('satellite, raster and loading styles retain their existing campus sources', setup, async () => {
  const { roadLabelAnchor } = await load(anchor);
  for (const style of [
    null,
    {},
    { layers: [] },
    { layers: [{ type: 'raster' }, { type: 'symbol', id: 'town' }] },
  ])
    assert.equal(roadLabelAnchor(style), undefined);
});

test('the bundled campus drawing renders 190 features without any network requests', setup, async () => {
  const { campusGrounds } = await load(entry);
  const { type, features } = JSON.parse(campusGrounds());
  assert.equal(type, 'FeatureCollection');
  assert.equal(features.length, 190);
  const count = (kind) => features.filter((feature) => feature.properties.kind === kind).length;
  assert.equal(count('stall'), 17);
  assert.equal(count('building'), 7);
  assert(count('road') > 0);
  assert(features.every((f) => f.geometry?.coordinates?.length > 0));
});
