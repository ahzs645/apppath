import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { markerExposure } from '../scripts/apps/pgmaps/marker-exposure.js';

// Evaluate the same self-contained function that Playwright serializes.
function sample(scale, picker) {
  const node = (left, right, innerText, visible = true) => ({
    innerText,
    contains: (element) => element === innerText,
    checkVisibility: () => visible,
    getBoundingClientRect: () => ({ left, right, top: 0, bottom: 8 }),
  });
  const panels = [node(0, 12, 'hidden sheet', false)];
  if (picker) panels.push(node(0, 6, 'picker'));
  const markers = [node(0, 12, 'Library'), node(-6, 2, 'Offscreen'), node(0, 12, 'Hidden', false)];
  const data = new Uint8ClampedArray(12 * 8 * 4 * scale * scale);
  // An 8 x 4 point interior, with the final 2 columns white.
  for (let i = 0; i < data.length; i += 4) if ((i / 4) % (12 * scale) >= 8 * scale) data.fill(255, i, i + 4);
  const context = { drawImage() {}, getImageData: () => ({ data }) };
  return runInNewContext('(' + markerExposure.toString() + ')("")', {
    innerWidth: 12,
    innerHeight: 8,
    Image: class {
      width = 12 * scale;
      height = 8 * scale;
      async decode() {}
    },
    document: {
      createElement: () => ({ getContext: () => context }),
      querySelectorAll: (selector) => (selector.includes('.pg-sheet') ? panels : markers),
      elementFromPoint: () => (picker ? 'backdrop' : 'Library'),
    },
  });
}

test('campus paint and pointer hits are independent across the modal backdrop and display scales', async () => {
  for (const scale of [1, 3]) {
    const blocked = await sample(scale, true);
    assert.deepEqual({ ...blocked.Library }, { exposed: 0.5, dark: 8, light: 8, hit: false });
    assert.deepEqual({ ...blocked.Offscreen }, { exposed: 0, dark: 0, light: 0, hit: false });
    assert.equal(blocked.Hidden, undefined);
    const open = await sample(scale, false);
    assert.deepEqual({ ...open.Library }, { exposed: 1, dark: 24, light: 8, hit: true });
  }
});
