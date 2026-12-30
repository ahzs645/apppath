import assert from 'node:assert/strict';
import test from 'node:test';
import { costOf, outgrown, roomFor } from '../scripts/apps/views/shelf.js';

test('A phone with little memory keeps no spare phones', () => {
  assert.equal(roomFor({ phone: true }), 0);
  assert.equal(roomFor({ phone: true, memory: 4 }), 0);
  assert(roomFor({ phone: true, memory: 8 }) < costOf({ app: 'PGMaps' }));
  assert.equal(roomFor({ memory: 2 }), 0);
  assert(roomFor({ memory: 4 }) >= costOf({ app: 'PGMaps' }));
});
test('The longest unused ones go first, by memory and by number', () => {
  const item = (used, cost) => ({ used, cost });
  const [a, b, c] = [item(1, 240), item(3, 240), item(2, 35)];
  assert.deepEqual(outgrown([a, b, c], 35, 600), []);
  assert.deepEqual(outgrown([b, a, c], 240, 500), [a, c, b].slice(0, 2));
  const many = Array.from({ length: 6 }, (_, i) => item(i, 1));
  assert.deepEqual(outgrown(many, 1, 500), [many[0]]);
});
