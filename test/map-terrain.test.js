import test from 'node:test';
import assert from 'node:assert/strict';
import { findTerrainHandle, registerTerrainMap, terrainBridge } from '../scripts/apps/pgmaps/terrain.js';

test('only software-rendered terrain gets the extended first-frame deadline', () => {
  const handle = {};
  const gl = { RENDERER: 12, getExtension: () => null, getParameter: () => 'Apple GPU' };
  const map = { getContainer: () => handle, getCanvas: () => ({ getContext: () => gl }), on() {}, off() {} };
  const stop = registerTerrainMap(map);
  assert.equal(terrainBridge.groundTimeout(handle), 45000);
  gl.getParameter = () => 'ANGLE (Google, Vulkan 1.3, SwiftShader Device)';
  assert.equal(terrainBridge.groundTimeout(handle), 150000);
  stop();
  assert.equal(terrainBridge.groundTimeout(handle), 45000);
});

function field() {
  const container = {};
  const sources = new Map();
  const listeners = new Map();
  const map = {
    getContainer: () => container,
    getSource: (id) => sources.get(id),
    getCenter: () => ({ lng: -122, lat: 53 }),
    setTerrain(data) {
      this.terrain = data;
    },
    getTerrain() {
      return this.terrain;
    },
    queryTerrainElevation() {
      return this.height;
    },
    on: (name, fn) => listeners.set(name, fn),
    off: (name) => listeners.delete(name),
  };
  const stop = registerTerrainMap(map, { fromLngLat: ({ lng }) => ({ x: (lng + 180) / 360, y: 0.32 }) });
  const handle = findTerrainHandle({
    querySelector: (selector) => selector === '.maplibregl-map' && container,
  });
  return { map, sources, handle, listeners, stop };
}

test('terrain waits for its DEM and attaches only to the selected map', async () => {
  const active = field(),
    other = field();
  const set = (n) => terrainBridge.setTerrain(active.handle, 'field-dem', n);
  assert.equal(await set(1), false);
  active.sources.set('field-dem', { type: 'raster' });
  assert.equal(await set(1), false);
  active.sources.set('field-dem', { type: 'raster-dem' });
  assert.equal(await set(NaN), false);
  assert.equal(await set(-1), false);
  assert.equal(await set(1), true);
  assert.deepEqual(active.map.getTerrain(), { source: 'field-dem', exaggeration: 1 });
  assert.equal(other.map.getTerrain(), undefined);
  assert.equal(await terrainBridge.hasTerrainElevation(active.handle), false);
  active.map.height = 565.8;
  assert.equal(await terrainBridge.hasTerrainElevation(active.handle), true);
  assert.equal(await set(0), true);
  assert.equal(active.map.getTerrain(), null);
  assert.equal(await terrainBridge.hasTerrainElevation(active.handle), false);
  active.stop();
  assert.equal(active.listeners.size, 0);
  assert.equal(await set(1), false);
  other.stop();
});

test('missing tiles do not masquerade as sea level', async () => {
  const { map, sources, handle, listeners, stop } = field();
  sources.set('field-dem', { type: 'raster-dem' });
  await terrainBridge.setTerrain(handle, 'field-dem', 1);
  map.height = 0;
  const ready = () => terrainBridge.hasTerrainElevation(handle);
  const loaded = (sourceId, x, dem) =>
    listeners.get('sourcedata')({
      sourceId,
      tile: { dem },
      coord: { canonical: { x, y: 1, z: 2 } },
    });
  loaded('field-dem', 0, null);
  loaded('field-dem', 1, {});
  loaded('another-source', 0, {});
  assert.equal(await ready(), false);
  loaded('field-dem', 0, {});
  assert.equal(await ready(), true);
  map.getCenter = () => ({ lng: -63, lat: 53 });
  assert.equal(await ready(), false, 'the previous centre tile cannot establish sea level after a pan');
  loaded('field-dem', 1, {});
  assert.equal(await ready(), true);
  await terrainBridge.setTerrain(handle, 'field-dem', 0);
  await terrainBridge.setTerrain(handle, 'field-dem', 1);
  assert.equal(await ready(), false);
  stop();
});
