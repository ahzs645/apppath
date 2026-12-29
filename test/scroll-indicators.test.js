import assert from 'node:assert/strict';
import test from 'node:test';
import { scrollThumb } from '../scripts/apps/controls/scroll-indicators.js';

test('a list without overflow or a visible track has no scroll indicator', () => {
  for (const args of [
    [761, 761, 0, 755],
    [761, 685, 0, 755],
    [0, 438, 0, 30],
    [66, 421, 40, 0],
  ]) {
    assert.equal(scrollThumb(...args), null);
  }
});

test('scrolling a list moves a proportional thumb without overrunning a safe-area inset', () => {
  const track = 680;
  assert.deepEqual(scrollThumb(760, 1900, 0, track), { start: 0, length: 272 });
  assert.deepEqual(scrollThumb(760, 1900, 570, track), { start: 204, length: 272 });
  assert.deepEqual(scrollThumb(760, 1900, 1140, track), { start: 408, length: 272 });
  assert.deepEqual(scrollThumb(250, 18000, 17750, 244), { start: 226, length: 18 });
});

test('WebKit bounce shrinks the thumb at its respective edge', () => {
  assert.deepEqual(scrollThumb(100, 200, -12, 90), { start: 0, length: 33 });
  assert.deepEqual(scrollThumb(100, 200, 112, 90), { start: 57, length: 33 });
  assert.deepEqual(scrollThumb(100, 200, 1000, 90), { start: 84, length: 6 });
});
