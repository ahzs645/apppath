import test from 'node:test';
import assert from 'node:assert/strict';
import { attachCompass } from '../scripts/apps/pgmaps/compass.js';

class NavigationControl {
  constructor(options) {
    this.options = options;
  }
}

function field() {
  const group = { style: {} };
  const button = { style: {}, parentElement: group, firstElementChild: { style: {} } };
  const listeners = new Map();
  let bearing = 0;
  const map = {
    getContainer: () => ({ querySelector: (key) => key === '.maplibregl-ctrl-compass' && button }),
    getBearing: () => bearing,
    rotate(value) {
      bearing = value;
      listeners.get('rotate')?.();
    },
    on: (event, listener) => listeners.set(event, listener),
    off: (event, listener) => {
      assert.equal(listeners.get(event), listener);
      listeners.delete(event);
    },
    addControl(control, corner) {
      assert.equal(corner, 'top-right');
      this.control = control;
    },
    hasControl(control) {
      return this.control === control;
    },
    removeControl(control) {
      assert.equal(this.control, control);
      this.control = null;
    },
  };
  return { map, group, button, listeners };
}

test('Field compass follows the bearing and hides at north without a zoom or pitch control', () => {
  const { map, group, button, listeners } = field();
  const stop = attachCompass(map, NavigationControl, { top: 59 + 126, right: 16 });
  assert.deepEqual(map.control.options, { showZoom: false, showCompass: true, visualizePitch: false });
  assert.equal(group.hidden, true);
  assert.equal(group.style.margin, '181px 12px 0 0');
  assert.equal(button.style.width, '44px');
  map.rotate(-18);
  assert.equal(group.hidden, false);
  map.rotate(0.000001);
  assert.equal(group.hidden, true);
  map.rotate(65);
  assert.equal(group.hidden, false);
  stop();
  assert.equal(listeners.size, 0);
  assert.equal(map.control, null);
});

test('landscape compass can stay visible at north and detach after map teardown', () => {
  const { map, group, listeners } = field();
  const stop = attachCompass(map, NavigationControl, { top: 10 + 12, right: 78 }, false);
  assert.equal(group.style.margin, '18px 74px 0 0');
  assert.equal(group.hidden, false);
  map.removeControl(map.control);
  stop();
  assert.equal(listeners.size, 0);
});
