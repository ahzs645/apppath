import assert from 'node:assert/strict';
import test from 'node:test';
import { initialRideGear } from '../scripts/apps/pgmaps/ride-gear.js';

const links = [
  'ski-last-spike',
  'ski-last-spike-paused',
  'ski-last-spike-options',
  'ski-last-spike-expanded',
];
function phone(shortcut, saved = null) {
  const writes = [];
  const host = {
    previewDestination: { shortcut },
    localStorage: {
      getItem: (name) => (name === 'hart-ski-gear' ? saved : null),
      setItem: (...args) => writes.push(args),
    },
  };
  const frame = { parent: host, frameElement: { dataset: { widget: 'SkiRide' } } };
  const gear = () => initialRideGear({ ownerDocument: { defaultView: frame } }, host);
  return { frame, host, gear, writes };
}

test('only the first ride from each Last Spike link has a ski default', () => {
  for (const link of links) {
    const { gear, writes } = phone(link);
    assert.equal(gear(), 'skis');
    assert.equal(gear(), 'board');
    assert.deepEqual(writes, []);
  }
  for (const shortcut of [undefined, 'open-ski-hills', 'ski-last-spike-other', 'ski-runs'])
    assert.equal(phone(shortcut).gear(), 'board');
});

test('a saved gear choice takes precedence without writes or a parent lookup', () => {
  for (const saved of ['board', 'skis', 'unknown']) {
    const { frame, gear, writes } = phone(links[0], saved);
    Object.defineProperty(frame, 'parent', {
      get() {
        throw Error('Blocked');
      },
    });
    assert.equal(gear(), saved === 'skis' ? 'skis' : 'board');
    assert.deepEqual(writes, []);
  }
  assert.equal(phone(undefined, 'skis').gear(), 'skis');
});

test('the normal default survives inaccessible storage, a blocked parent or another widget', () => {
  const noStorage = phone(links[0]);
  Object.defineProperty(noStorage.host, 'localStorage', {
    get() {
      throw Error('Private');
    },
  });
  assert.equal(noStorage.gear(), 'board');
  const crossOrigin = phone(links[0]);
  Object.defineProperty(crossOrigin.frame, 'parent', {
    get() {
      throw Error('Blocked');
    },
  });
  assert.equal(crossOrigin.gear(), 'board');
  const other = phone(links[0]);
  other.frame.frameElement.dataset.widget = 'TerrainDOM';
  assert.equal(other.gear(), 'board');
  other.frame.frameElement = null;
  assert.equal(other.gear(), 'board');
});
