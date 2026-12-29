import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import { build } from 'esbuild';
import { roadLabelAnchor } from '../scripts/apps/pgmaps/campus-ground-data.js';
import { campusAliases, installCampus } from '../scripts/apps/pgmaps/campus-loader.js';

test('the campus overlay keeps road labels above all transportation lines', () => {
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

test('satellite, raster and loading styles retain their existing campus sources', () => {
  for (const style of [null, {}, {layers:[]}, {layers:[{type:'raster'}, {type:'symbol',id:'town'}]}])
    assert.equal(roadLabelAnchor(style), undefined);
});

const reader = resolve(process.env.PGMAPS_FIELD_READER || '.sources/field-update');
const entry = campusAliases(resolve('scripts/apps'), reader)['apppath-campus-drawing'];
test('the upstream bundled drawing renders 190 features without any network requests', {
  skip: !existsSync(entry) && 'Run scripts/apps/setup.sh to check the pinned PGMaps source',
}, async () => {
  const bundle = await build({
    entryPoints:[entry],bundle:true,write:false,format:'esm',loader:{'.json':'text'},
    plugins:[{name:'campus',setup(b){installCampus(b,reader)}}],
  });
  const code = bundle.outputFiles[0].contents;
  const {campusGrounds} = await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
  const {type, features} = JSON.parse(campusGrounds());
  assert.equal(type,'FeatureCollection');
  assert.equal(features.length,190);
  const count = kind=>features.filter(feature=>feature.properties.kind===kind).length;
  assert.equal(count('stall'),17);
  assert.equal(count('building'),7);
  assert(count('road')>0);
  assert(features.every(f=>f.geometry?.coordinates?.length>0));
});
