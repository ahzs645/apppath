import assert from 'node:assert/strict';
import test from 'node:test';
import { sourceRef } from '../scripts/apps/pgmaps/source-ref.js';

test('a trail query reads every loaded line fragment for its own source and layer', async () => {
  const filter = ['==', ['id'], 1];
  const features = ['LineString', 'MultiLineString'].map(type => ({
    type: 'Feature', id: 1, geometry: { type }, properties: { name: 'Pine Bend' }
  }));
  const holder = { map: {
    getSource: id => id === 'mini-app',
    querySourceFeatures(id, options) {
      assert.equal(id, 'mini-app');
      assert.deepEqual(options, { sourceLayer: 'paths', filter });
      return features;
    },
  }};
  const ref = sourceRef(holder, 'mini-app', 'vector');
  const pending = ref.querySourceFeatures(Object.freeze({ sourceLayer: 'paths', filter }));
  assert(pending instanceof Promise);
  assert.equal(await pending, features);
});

test('missing tiles and style changes can be retried through the same vector reference', async () => {
  const holder = { map: null };
  const ref = sourceRef(holder, 'mini-app', 'vector');
  const options = { sourceLayer: 'paths' };
  assert.deepEqual(await ref.querySourceFeatures(options), []);
  holder.map = { getSource: () => undefined };
  assert.deepEqual(await ref.querySourceFeatures(options), []);
  holder.map = { getSource: () => ({}), querySourceFeatures: () => [{ id: 2 }] };
  assert.deepEqual(await ref.querySourceFeatures(options), [{ id: 2 }]);
  holder.map.querySourceFeatures = () => { throw Error('Invalid filter'); };
  await assert.rejects(ref.querySourceFeatures(options), /Invalid filter/);
});

test('place clusters still return their expansion zoom and individual pins', async () => {
  const pins = [{ id: 12 }, { id: 15 }];
  const source = {
    async getClusterLeaves(...args) {
      assert.deepEqual(args, [7, 2, 0]);
      return pins;
    },
    async getClusterExpansionZoom(id) { assert.equal(id, 7); return 15; },
  };
  const holder = { map: { getSource: id => id === 'places' && source } };
  const ref = sourceRef(holder, 'places', 'geojson');
  assert.equal(await ref.getClusterLeaves(7, 2, 0), pins);
  assert.equal(await ref.getClusterExpansionZoom(7), 15);
});
