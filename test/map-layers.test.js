import test from 'node:test';
import assert from 'node:assert/strict';
import { installLayer } from '../scripts/apps/pgmaps/layer-style.js';

function display(ids) {
  const changes = [];
  return {
    changes,
    ids,
    addLayer({ id }, before) {
      ids.splice(before ? ids.indexOf(before) : ids.length, 0, id);
    },
    getLayer: (id) => ids.includes(id),
    removeLayer: (id) => ids.splice(ids.indexOf(id), 1),
    setLayoutProperty: (...args) => changes.push(['layout', ...args]),
    setPaintProperty: (...args) => changes.push(['paint', ...args]),
    setFilter: (...args) => changes.push(['filter', ...args]),
  };
}

test('room selection and switching to Plan leave floor geometry below labels and directions', () => {
  const map = display(['campus-buildings']);
  const id = 'unbc-floor-volumes';
  const room = (selected, visibility) =>
    JSON.stringify({
      id,
      type: 'fill-extrusion',
      source: 'unbc-floor',
      layout: { visibility },
      filter: ['has', 'height'],
      paint: {
        'fill-extrusion-color': ['case', ['==', ['get', 'id'], selected], '#fff', '#444'],
        'fill-extrusion-height': ['get', 'height'],
        'fill-extrusion-base': 0,
      },
    });
  const layer = installLayer(map, room('', 'visible'));
  map.ids.push('unbc-floor-labels-0', 'campus-route');
  layer.update(room('101', 'visible'));
  layer.update(room('101', 'none'));
  layer.update(room('101', 'none'));
  assert.deepEqual(map.ids, ['campus-buildings', id, 'unbc-floor-labels-0', 'campus-route']);
  assert.deepEqual(map.changes, [
    ['paint', id, 'fill-extrusion-color', ['case', ['==', ['get', 'id'], '101'], '#fff', '#444']],
    ['layout', id, 'visibility', 'none'],
  ]);
  layer.remove();
  assert.deepEqual(map.ids, ['campus-buildings', 'unbc-floor-labels-0', 'campus-route']);
});

test('layer defaults are restored and explicit zero opacity is preserved under a drawing ceiling', () => {
  const map = display(['pg-above-shapes', 'pg-above-points']);
  const id = 'blocks';
  const spec = { id, type: 'fill', source: 'district' };
  const layer = installLayer(
    map,
    JSON.stringify({
      ...spec,
      layout: { visibility: 'none' },
      paint: { 'fill-opacity': 1 },
      filter: ['has', 'count'],
    }),
    'pg-above-shapes',
  );
  layer.update(JSON.stringify({ ...spec, paint: { 'fill-opacity': 0 } }));
  assert.deepEqual(map.ids, [id, 'pg-above-shapes', 'pg-above-points']);
  assert.deepEqual(map.changes, [
    ['layout', id, 'visibility', null],
    ['paint', id, 'fill-opacity', 0],
    ['filter', id, null],
  ]);
  assert.equal(installLayer(map, JSON.stringify(spec)), undefined);
  map.ids.splice(0, 1);
  layer.remove();
  assert.deepEqual(map.ids, ['pg-above-shapes', 'pg-above-points']);
});
