import assert from 'node:assert/strict';
import test from 'node:test';
import { createBand } from '../scripts/apps/controls/springs.js';

const settle = (band, step, extent = 800) => {
  const path = [];
  while (band.advance(step) && path.length < 5000) path.push(band.distance(extent));
  return path;
};

test('a list resists the pull past its edge and never follows it all the way', () => {
  const band = createBand();
  band.pull(100);
  const near = band.distance(800);
  assert(near > 0 && near < 100);
  band.pull(10000);
  assert(band.distance(800) < 800);
});

test('the content returns to its edge without crossing it at any refresh rate', () => {
  const lengths = [30, 60, 120].map((rate) => {
    const band = createBand();
    band.pull(200);
    const path = settle(band, 1 / rate);
    assert(path.every((d) => d >= 0));
    assert(path.every((d, i) => !i || d <= path[i - 1]));
    assert.equal(band.active, false);
    return path.length / rate;
  });
  assert(Math.max(...lengths) < 2);
  assert(Math.max(...lengths) - Math.min(...lengths) < 0.06);
});

test('pushing back inwards stops at the edge', () => {
  const band = createBand();
  band.pull(-40);
  band.pull(300);
  assert.equal(band.distance(800), 0);
});
