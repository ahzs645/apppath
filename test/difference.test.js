import assert from 'node:assert/strict';
import test from 'node:test';
import { findDifference } from '../scripts/apps/compare/difference.js';

const width = 400;
const height = 600;
const white = [255, 255, 255];
function picture(paint, back = white) {
  const data = new Uint8ClampedArray(width * height * 4);
  const image = {
    data,
    width,
    height,
    dot(x, y, [r, g, b]) {
      if (x < 0 || y < 0 || x >= width || y >= height) return;
      data.set([r, g, b, 255], (y * width + x) * 4);
    },
    block(x, y, w, h, colour) {
      for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) image.dot(i, j, colour);
    },
    // Something like a line of text: thin strokes that never repeat, each with
    // a grey edge.
    words(x, y, seed, length = 12) {
      let n = (seed * 747796405 + 12345) & 0x7fffffff;
      const next = () => (n = (n * 1103515245 + 12345) & 0x7fffffff) >> 16;
      for (let k = 0; k < length; k++) {
        const left = x + k * 9;
        for (let part = 0; part < 3; part++) {
          const [i, j, tall] = [next() % 6, next() % 8, next() % 2];
          const [w, h] = tall ? [2, 8] : [6, 2];
          image.block(left + i, y + j, w, h, [20, 20, 20]);
          image.block(left + i - 1, y + j, 1, h, [200, 200, 200]);
          image.block(left + i + w, y + j, 1, h, [120, 120, 120]);
        }
      }
    },
  };
  image.block(0, 0, width, height, back);
  paint?.(image);
  return image;
}
// The same picture, half a pixel to the right.
function halfway(image) {
  const data = image.data.slice();
  for (let i = 4; i < data.length; i++)
    if ((i / 4) % width >= 1) data[i] = (image.data[i] + image.data[i - 4]) / 2;
  return { ...image, data };
}
const covers = ([x, y, w, h], [bx, by, bw, bh], room = 4) =>
  x <= bx + room && y <= by + room && x + w >= bx + bw - room && y + h >= by + bh - room;
const closeTo = (box, wanted, room = 5) =>
  assert(
    box.every((n, i) => Math.abs(n - wanted[i]) <= room),
    box + ' is not ' + wanted,
  );

test('Two equal pictures have no difference', () => {
  const draw = (image) => image.words(30, 40, 1);
  assert.deepEqual(findDifference(picture(draw), picture(draw)), { boxes: [], share: 0, resized: false });
});
test('A letter that is drawn half a pixel further is not a change', () => {
  const one = picture((image) => image.words(30, 40, 1));
  assert.deepEqual(findDifference(one, halfway(one)).boxes, []);
});
test('A new colour is one area, also if it is only a little different', () => {
  const card = (colour) => (image) => {
    image.words(30, 40, 1);
    image.block(50, 200, 120, 60, colour);
  };
  for (const colour of [
    [220, 40, 40],
    [242, 242, 247],
  ]) {
    const { boxes, share } = findDifference(picture(card(white)), picture(card(colour)));
    assert.equal(boxes.length, 1);
    assert.equal(boxes[0].kind, 'changed');
    closeTo(boxes[0].box, [50, 200, 120, 60], 2);
    assert(Math.abs(share - 7200 / (width * height)) < 0.004, share);
  }
});
test('Changed words in one line are one area, and far ones are two', () => {
  const lines = (a, b) => (image) => {
    image.words(30, 100, a);
    image.words(30, 400, b);
    image.words(30, 250, 9);
  };
  const near = findDifference(picture(lines(1, 5)), picture(lines(2, 5))).boxes;
  assert.equal(near.length, 1);
  closeTo(near[0].box, [30, 100, 108, 16], 8);
  assert.equal(findDifference(picture(lines(1, 5)), picture(lines(2, 6))).boxes.length, 2);
});
test('A tiny spot is dropped', () => {
  const spot = picture((image) => image.block(200, 200, 2, 2, [0, 0, 0]));
  assert.deepEqual(findDifference(picture(), spot).boxes, []);
});
test('Something that moved has its old and its new place', () => {
  for (const [dx, dy] of [
    [0, 12],
    [0, -70],
    [60, 0],
    [40, 33],
  ]) {
    const at = (x, y) => (image) => {
      image.words(30, 20, 3);
      image.words(x, y, 4, 14);
      image.words(x, y + 20, 5, 10);
    };
    const { boxes } = findDifference(picture(at(100, 200)), picture(at(100 + dx, 200 + dy)));
    assert.equal(boxes.length, 1, dx + ' ' + dy + ' ' + JSON.stringify(boxes));
    const [{ kind, box, from }] = boxes;
    assert.equal(kind, 'moved');
    assert.deepEqual([box[0] - from[0], box[1] - from[1]], [dx, dy]);
    closeTo(from, [100, 200, 126, 36], 9);
  }
});
test('Beyond the search it is a change in two places', () => {
  const at = (y) => (image) => image.words(100, y, 4);
  const { boxes } = findDifference(picture(at(100)), picture(at(300)));
  assert.deepEqual(
    boxes.map(({ kind }) => kind),
    ['changed', 'changed'],
  );
});
test('A new row is a change, and the rows below it moved', () => {
  const rows = (list) => (image) => {
    image.words(30, 20, 99);
    list.forEach((seed, i) => image.words(30, 100 + i * 44, seed, 20));
  };
  const { boxes } = findDifference(picture(rows([1, 2, 3, 4])), picture(rows([1, 7, 2, 3, 4])));
  assert.deepEqual(
    boxes.map(({ kind }) => kind),
    ['changed', 'moved'],
    JSON.stringify(boxes),
  );
  closeTo(boxes[0].box, [30, 144, 180, 14], 12);
  assert.equal(boxes[1].box[1] - boxes[1].from[1], 44);
  assert(covers(boxes[1].box, [30, 188, 180, 100], 8));
});
test('Lost detail is not a change, and a real one is still found', () => {
  const noisy = (image, seed) => {
    let n = seed;
    const { data } = image;
    for (let i = 0; i < data.length; i += 4) {
      n = (n * 1103515245 + 12345) & 0x7fffffff;
      const shift = ((n >> 16) % 25) - 12;
      for (const k of [0, 1, 2]) data[i + k] += shift;
    }
    return image;
  };
  const draw = (seed, back) => (image) => {
    image.words(30, 40, 1);
    image.words(30, 300, seed);
    if (back) image.block(0, 400, width, 200, back);
  };
  const before = noisy(picture(draw(2)), 1);
  assert.deepEqual(findDifference(before, noisy(picture(draw(2)), 5), { lossy: true }).boxes, []);
  const { boxes } = findDifference(before, noisy(picture(draw(3)), 5), { lossy: true });
  assert.equal(boxes.length, 1);
  assert(boxes[0].box[1] >= 290 && boxes[0].box[1] < 312);
});
test('A flat area with a slightly new colour shows in a lossy picture', () => {
  const { boxes } = findDifference(
    picture(),
    picture((image) => image.block(0, 400, width, 200, [242, 242, 247])),
    { lossy: true },
  );
  assert.equal(boxes.length, 1);
  closeTo(boxes[0].box, [0, 400, 400, 200], 1);
});
test('Boxes are in points, and a new size is named', () => {
  const draw = (image) => image.block(100, 200, 60, 40, [0, 90, 200]);
  assert.deepEqual(findDifference(picture(), picture(draw), { scale: 2 }).boxes, [
    { kind: 'changed', box: [50, 100, 30, 20] },
  ]);
  const smaller = { data: new Uint8ClampedArray(100 * 100 * 4).fill(255), width: 100, height: 100 };
  assert.deepEqual(findDifference(picture(), smaller), { boxes: [], share: 0, resized: true });
});
test('A screen that is all new is found soon', () => {
  const dark = picture((image) => image.words(30, 40, 1), [10, 10, 10]);
  const began = performance.now();
  const { boxes, share } = findDifference(picture(), dark);
  assert(share > 0.9 && boxes.length === 1);
  assert(performance.now() - began < 3000);
});
