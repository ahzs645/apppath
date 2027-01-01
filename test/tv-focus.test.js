import assert from 'node:assert/strict';
import test from 'node:test';
import { createMemory, firstFocus, nextFocus } from '../scripts/apps/tv/focus.js';
import { projectAt } from '../scripts/apps/tv/project.js';

// Two rows of three cards, and one wide button under them.
const cards = [
  [80, 100, 400, 200],
  [520, 100, 400, 200],
  [960, 100, 400, 200],
  [80, 400, 400, 200],
  [520, 400, 400, 200],
  [960, 400, 400, 200],
  [80, 700, 1280, 80],
];
const go = (from, way) => nextFocus(cards[from], cards, way);

test('an arrow goes to the next card in its row or column', () => {
  assert.equal(go(0, 'right'), 1);
  assert.equal(go(1, 'left'), 0);
  assert.equal(go(1, 'down'), 4);
  assert.equal(go(5, 'up'), 2);
  assert.equal(go(5, 'down'), 6);
});
test('an arrow at the edge stays', () => {
  assert.equal(go(0, 'left'), -1);
  assert.equal(go(2, 'right'), -1);
  assert.equal(go(1, 'up'), -1);
  assert.equal(go(6, 'down'), -1);
});
test('a card that faces this one comes before a closer one beside it', () => {
  const boxes = [
    [0, 0, 100, 100],
    [120, 130, 100, 100],
    [300, 0, 100, 100],
  ];
  assert.equal(nextFocus(boxes[0], boxes, 'right'), 2);
});
test('something off to the side is found when nothing faces it', () => {
  const boxes = [
    [0, 0, 100, 60],
    [600, 300, 100, 60],
  ];
  assert.equal(nextFocus(boxes[0], boxes, 'down'), 1);
});
test('a screen opens on the first card, or on what it prefers', () => {
  assert.equal(firstFocus([cards[4], cards[1], cards[0]]), 2);
  assert.equal(firstFocus(cards, 3), 3);
  assert.equal(firstFocus([]), -1);
});
test('going back finds what had the focus', () => {
  const memory = createMemory();
  memory.leave('Trails', 'Ridge');
  assert.equal(memory.find('Trails', ['Lookout', 'Ridge']), 1);
  assert.equal(memory.find('Trails', ['Lookout']), -1);
  assert.equal(memory.find('Other', ['Ridge']), -1);
});
test('a folder that is not a project says so', () => {
  assert.throws(() => projectAt('test'), /no package\.json/);
  assert.throws(() => projectAt('.'), /not a React Native project/);
});
