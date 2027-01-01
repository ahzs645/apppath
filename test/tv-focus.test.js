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
const go = (from, way) => nextFocus(from, cards, way);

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
  assert.equal(nextFocus(0, boxes, 'right'), 2);
});
test('something off to the side is not reached', () => {
  const boxes = [
    [0, 0, 100, 60],
    [600, 300, 100, 60],
  ];
  assert.equal(nextFocus(0, boxes, 'down'), -1);
});
test('of two as near, the one before the middle', () => {
  // Measured on Apple's TV: [from, first, second, which].
  for (const [a, b, to] of [
    [[500, 460], [980, 120], 1],
    [[100, 860], [980, 260], 1],
    [[100, 830], [950, 260], 2],
    [[660, 260], [940, 860], 2],
    [[0, 1050], [1070, 100], 1],
    [[830, 80], [930, 600], 2],
  ]) {
    const boxes = [[800, 500, 300, 90], ...[a, b].map(([x, width]) => [x, 700, width, 90])];
    assert.equal(nextFocus(0, boxes, 'down'), to);
  }
});
test('a section is one large thing, and the nearest in it takes the focus', () => {
  const boxes = [
    [1000, 600, 200, 100],
    [80, 400, 200, 100],
    [340, 400, 200, 100],
  ];
  assert.equal(nextFocus(0, boxes, 'up'), -1);
  const sections = [{ box: [80, 400, 1760, 100], has: [1, 2] }];
  assert.equal(nextFocus(0, boxes, 'up', sections), 2);
  // From inside it only what is straight ahead counts.
  assert.equal(nextFocus(1, boxes, 'down', sections), -1);
});
test('a screen opens on the first card, or on what it prefers', () => {
  assert.equal(firstFocus([cards[4], cards[1], cards[0]]), 2);
  assert.equal(firstFocus(cards, 3), 3);
  // The nearest to the corner, not the highest.
  const far = [
    [1500, 100, 200, 100],
    [80, 600, 200, 100],
  ];
  assert.equal(firstFocus(far), 1);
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

test('a picker is one thing: an arrow goes on from its edge, not from one of its parts', () => {
  const boxes = [
    [510, 507, 300, 66],
    [810, 507, 300, 66],
    [1110, 507, 300, 66],
    [510, 622, 200, 120],
    [1210, 622, 200, 120],
  ];
  const picker = [{ box: [510, 499, 900, 84], has: [0, 1, 2], one: true }];
  assert.equal(nextFocus(1, boxes, 'down', picker), 3);
  assert.equal(nextFocus(1, boxes, 'right', picker), 2);
  assert.equal(nextFocus(2, boxes, 'right', picker), -1);
});
