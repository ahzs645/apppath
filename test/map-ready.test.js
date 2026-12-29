import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { observeMaps } from '../scripts/apps/pgmaps/map-ready.js';

// Playwright serializes the init script before any map exists. Exercise
// that same boundary without loading a browser, tiles, or a GL context.
async function observe() {
  const window = {};
  window.top = window;
  const canvas = {
    isConnected: true,
    clientWidth: 402,
    clientHeight: 874,
    width: 1206,
    height: 2622,
    getBoundingClientRect: () => ({ left: 10, top: 20, width: 201, height: 437 }),
  };
  const document = { elementFromPoint: () => canvas };
  await observeMaps({
    addInitScript(fn, frames) {
      runInNewContext('(' + fn + ')(' + frames + ')', { window, document, performance });
    },
  });
  window.maplibregl = {
    Map: class {
      on() {}
    },
  };
  const map = Object.assign(new window.maplibregl.Map(), {
    getCanvas: () => canvas,
    getCenter: () => ({ lng: -122.76, lat: 53.91 }),
    getBounds: () => ({ toArray: () => [] }),
    getZoom: () => 12,
    getPitch: () => 0,
    getBearing: () => 0,
    isMoving: () => false,
    getLayer: () => true,
    getLayersOrder: () => [
      'campus-buildings',
      'unbc-floor-rooms',
      'unbc-floor-volumes',
      'unbc-plan-selection',
      'unbc-floor-labels-0',
    ],
    getLayoutProperty: () => 'none',
    project: ([x, y]) => ({ x, y }),
  });
  return { window, map, document, canvas };
}

const room = (id, layer = 'unbc-floor-rooms') => ({
  layer: { id: layer },
  properties: { kind: 'room', id, footprint: 'shared' },
  geometry: { type: 'Polygon', coordinates: [[[220, 448]]] },
});
const label = (id, x = 219) => ({
  layer: { id: 'unbc-floor-labels-0' },
  properties: { kind: 'label', id, text: 'Library desk' },
  geometry: { type: 'Point', coordinates: [x, 447] },
});

test('floor probes count distinct room IDs across tiles and layers while retaining tappable copies', async () => {
  const { window, map, document, canvas } = await observe();
  const desk = '05-136';
  const neighbour = '05-136A';
  const selected = room(desk, 'unbc-plan-selection');
  const features = [
    room(neighbour),
    room(desk),
    room(desk, 'unbc-floor-volumes'),
    selected,
    selected,
    label(desk, -30),
    label(desk, 100),
    label(desk),
    { properties: { kind: 'wall', id: 'wall' } },
    room(undefined),
    room(7),
    { properties: null },
  ];
  document.elementFromPoint = (x, y) => (x === 120 && y === 244 ? canvas : null);
  map.queryRenderedFeatures = (point, options) => {
    if (point.layers) {
      assert(!point.layers.includes('campus-buildings'));
      return features;
    }
    if (options.layers.includes('campus-buildings')) {
      assert.deepEqual([...point], [220, 448]);
      return [{}];
    }
    assert.deepEqual(
      Array.from(point, (p) => [...p]),
      [
        [215, 443],
        [225, 453],
      ],
    );
    return features;
  };
  const result = structuredClone(window.previewFloor(desk));
  assert.equal(result.rooms, 2);
  assert.equal(result.roomFeatures, 5);
  assert.equal(result.labels, 1);
  assert.equal(result.labelFeatures, 3);
  assert.deepEqual(result.selected, [desk]);
  assert.deepEqual(result.point, {
    x: 120,
    y: 244,
    id: desk,
    ids: [neighbour, desk],
    label: 'Library desk',
    building: true,
  });
});

test('floor targets require a visible label with an unambiguous hit at the actual touch', async () => {
  const { window, map, document, canvas } = await observe();
  const id = '05-136';
  const painted = [label(id), room(id)];
  let hits = [room(id)];
  map.queryRenderedFeatures = (point) => (point.layers ? painted : hits);
  assert.equal(window.previewFloor(id).point, undefined, 'a matching underlying fill is insufficient');
  assert.equal(window.previewFloor('09-200').point, undefined, 'never substitute the first label');
  hits = [label(id), label('05-136A')];
  assert.equal(window.previewFloor(id).point, undefined);
  hits = [label(id)];
  document.elementFromPoint = () => null;
  assert.equal(window.previewFloor(id).point, undefined, 'a drawer obscures the target');
  map.isMoving = () => true;
  assert.equal(window.previewFloor(id), null);
  map.isMoving = () => false;
  canvas.isConnected = false;
  assert.equal(window.previewFloor(id), null);
});

test('a shared polygon is never resolved by the first fill or a hidden floor', async () => {
  const { window, map } = await observe();
  const id = '09-200';
  let features = [room(id), room(id, 'unbc-floor-volumes')];
  map.queryRenderedFeatures = () => features;
  assert.equal(window.previewFloor().point.id, id);
  assert.equal(window.previewFloor(id).point, undefined, 'a requested label needs its own hit');
  features.push(room('09-205'));
  assert.equal(window.previewFloor().point, undefined);
  features = [];
  const hidden = window.previewFloor();
  assert.equal(hidden.rooms, 0);
  assert.equal(hidden.labels, 0);
  assert.equal(hidden.selected.length, 0);
  assert.equal(hidden.point, undefined);
});

test('terrain probes distinguish rendered height from ground meters and disabled terrain', async () => {
  const { window, map } = await observe();
  const terrain = { source: 'field-dem', exaggeration: 1.5 };
  map.getTerrain = () => terrain;
  map.getStyle = () => ({ sources: { 'field-dem': { type: 'raster-dem', encoding: 'terrarium' } } });
  map.queryTerrainElevation = () => 877.5;
  const raised = window.previewTerrain();
  assert.equal(raised.sourceType, 'raster-dem');
  assert.equal(raised.encoding, 'terrarium');
  assert.equal(raised.elevation, 877.5);
  assert.equal(raised.groundMeters, 585);
  delete terrain.exaggeration;
  assert.equal(window.previewTerrain().exaggeration, 1);
  assert.equal(window.previewTerrain().groundMeters, 877.5);
  map.queryTerrainElevation = () => null;
  assert.equal(window.previewTerrain().groundMeters, null);
  map.queryTerrainElevation = () => 0;
  assert.equal(window.previewTerrain().groundMeters, 0);
  terrain.exaggeration = 0;
  assert.equal(window.previewTerrain().groundMeters, null);
  map.getTerrain = () => null;
  map.queryTerrainElevation = () => assert.fail('no active terrain');
  const flat = window.previewTerrain();
  assert.equal(flat.elevation, null);
  assert.equal(flat.groundMeters, null);
  assert.equal(flat.exaggeration, null);
});
