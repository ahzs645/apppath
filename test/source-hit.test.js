import test from 'node:test';
import assert from 'node:assert/strict';
import { dispatchMapPress, sourceHit } from '../scripts/apps/pgmaps/source-hit.js';

const point = Object.freeze({ x: 90, y: 100 });
const box = (size) => ({ left: size, top: size, right: size, bottom: size });
const handler = (hitbox) => ({ current: { onPress() {}, hitbox } });
const feature = (source, x, y, id = source) => ({ source, x, y, layer: { id } });
function scene(...features) {
  const calls = [];
  const layers = new Map(features.map(({ source, layer }) => [layer.id, { source }]));
  return {
    calls,
    getLayersOrder: () => [...layers.keys()].reverse(),
    getLayer: (id) => layers.get(id),
    queryRenderedFeatures(area) {
      calls.push(area);
      const [[left, top], [right, bottom]] = Array.isArray(area)
        ? area
        : [
            [area.x, area.y],
            [area.x, area.y],
          ];
      return features.filter(({ x, y }) => x >= left && x <= right && y >= top && y <= bottom);
    },
  };
}

test('A campus room within five pixels wins over a lower building layer', () => {
  const room = feature('unbc-floor', 95, 95, 'room');
  const wall = feature('unbc-floor', 90, 100, 'wall');
  const building = feature('campus', 90, 100);
  const map = scene(feature('basemap', 90, 100), room, wall, building);
  const handlers = new Map([
    ['campus', handler()],
    ['unbc-floor', handler(box(5))],
  ]);
  const hit = sourceHit(map, point, handlers);
  assert.equal(hit.onPress, handlers.get('unbc-floor').current.onPress);
  assert.deepEqual(hit.features, [room, wall]);
  assert.equal(map.calls.length, 1);
  assert.deepEqual(sourceHit(scene(feature('unbc-floor', 96, 100), building), point, handlers).features, [
    building,
  ]);
});

test('Trail taps use ten pixels only during selection, leaving sketch and planner taps to the map', () => {
  const trail = feature('mini-app', 80, 108);
  const map = scene(trail, feature('mini-app', 101, 100));
  const handlers = new Map([['mini-app', handler(box(10))]]);
  assert.deepEqual(sourceHit(map, point, handlers).features, [trail]);
  handlers.get('mini-app').current.onPress = undefined;
  assert.equal(sourceHit(map, point, handlers), undefined);
});

test('Other layers keep their own hit area and MapLibre paint order', () => {
  const handlers = new Map([
    ['wide', handler(box(10))],
    ['tight', handler(box(0))],
    ['arrow', handler({ top: 3 })],
  ]);
  const nearby = feature('tight', 94, 100, 'higher');
  const top = feature('arrow', 90, 97);
  const low = feature('tight', 90, 100, 'lower');
  const wide = feature('wide', 90, 109);
  // The higher layer belongs to the same source as the overlapping lower
  // feature. iOS ranks that whole source first, but returns only actual hits.
  assert.deepEqual(sourceHit(scene(nearby, top, low, wide), point, handlers).features, [low]);
  assert.deepEqual(sourceHit(scene(nearby, top, wide), point, handlers).features, [top]);
  assert.deepEqual(sourceHit(scene(nearby, low, wide), point, handlers).features, [low]);
  assert.deepEqual(sourceHit(scene(nearby, feature('arrow', 90, 101), wide), point, handlers).features, [
    wide,
  ]);
  assert.equal(sourceHit(scene(nearby), point, handlers), undefined);
});

test('An omitted source hitbox reaches 22 points in each direction and preserves feature order', () => {
  const northWest = feature('places', 68, 78, 'first');
  const southEast = feature('places', 112, 122, 'second');
  const outside = feature('label', 112.01, 100);
  const map = scene(outside, northWest, southEast, feature('places', 90, 122.01, 'third'));
  const handlers = new Map([
    ['label', handler()],
    ['places', handler()],
  ]);
  assert.deepEqual(sourceHit(map, point, handlers).features, [northWest, southEast]);
  assert.deepEqual(map.calls, [
    [
      [68, 78],
      [112, 122],
    ],
  ]);
  assert.equal(sourceHit(scene(outside), point, handlers), undefined);
});

test('The highest layer of a matching source wins even when another source is under the tap', () => {
  const label = feature('places', 180, 200, 'label');
  const road = feature('roads', 90, 100);
  const pin = feature('places', 105, 100, 'pin');
  const handlers = new Map([
    ['roads', handler()],
    ['places', handler()],
  ]);
  const hit = sourceHit(scene(label, road, pin), point, handlers);
  assert.equal(hit.onPress, handlers.get('places').current.onPress);
  assert.deepEqual(hit.features, [pin]);
});

test('A nearby path receives the original tap at every screen density, including near the map edge', () => {
  for (const ratio of [1, 2, 3]) {
    const path = feature('campus', 21, 14);
    const map = scene(path);
    map.getPixelRatio = () => ratio;
    const handlers = new Map([['campus', handler()]]);
    const event = { point: { x: 2, y: 8 }, lngLat: { toArray: () => [-122.8, 53.9] } };
    let received;
    handlers.get('campus').current.onPress = ({ nativeEvent }) => {
      received = nativeEvent;
    };
    dispatchMapPress(map, event, handlers, () => assert.fail('Unexpected bare map press'));
    assert.deepEqual(received, { point: [2, 8], lngLat: [-122.8, 53.9], features: [path] });
    assert.deepEqual(map.calls, [
      [
        [-20, -14],
        [24, 30],
      ],
    ]);
  }
});

test('An explicit zero hitbox still makes a single exact-point query', () => {
  const hit = feature('places', 90, 100);
  const map = scene(feature('label', 100, 80), feature('places', 91, 100), hit);
  assert.deepEqual(
    sourceHit(
      map,
      point,
      new Map([
        ['label', handler(box(0))],
        ['places', handler(box(0))],
      ]),
    ).features,
    [hit],
  );
  assert.deepEqual(map.calls, [point]);
});

test('A rendered source consumes one tap and a disabled or hidden source leaves it to the map', () => {
  const taps = [];
  const route = feature('route', 90, 100);
  const hidden = feature('hidden', 90, 100);
  hidden.layer.layout = { visibility: 'none' };
  const map = scene(hidden, route);
  const handlers = new Map([
    ['hidden', handler(box(15))],
    ['route', handler(box(5))],
  ]);
  const lngLat = Object.freeze([-122.8, 53.9]);
  const location = { point: [90, 100], lngLat };
  const event = {
    point,
    lngLat: { toArray: () => lngLat },
    originalEvent: { stopPropagation: () => taps.push('stop') },
  };
  const tap = () => dispatchMapPress(map, event, handlers, (e) => taps.push(e.nativeEvent));
  handlers.get('route').current.onPress = (e) => {
    taps.push(e.nativeEvent);
    e.stopPropagation();
  };
  tap();
  assert.deepEqual(taps, [{ ...location, features: [route] }, 'stop']);
  handlers.get('route').current.onPress = undefined;
  tap();
  assert.deepEqual(taps, [{ ...location, features: [route] }, 'stop', location]);
});
