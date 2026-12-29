import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import { watchStyleFailures } from '../scripts/apps/pgmaps/style-failure.js';

test('only the current unaccepted stylesheet can fail and each style reports once', () => {
  const style = {};
  const map = Object.assign(new EventEmitter(), { style, getStyle: () => undefined });
  let calls = 0;
  const stop = watchStyleFailures(map, (...args) => {
    assert.deepEqual(args, [], 'Field needs the failure signal only');
    calls++;
  });
  const error = new Error('failed request');
  const emit = (extra) => map.emit('error', { style, error, ...extra });
  for (const extra of [
    { style: {} },
    { style: undefined },
    { error: new DOMException('aborted', 'AbortError') },
    { source: {} },
    { sourceId: 'hill' },
    { layer: {} },
    { tile: {} },
  ])
    emit(extra);
  assert.equal(calls, 0);
  emit();
  emit();
  assert.equal(calls, 1);
  map.style = {};
  map.getStyle = () => ({ version: 8 });
  emit({ style: map.style });
  assert.equal(calls, 1, 'a parsed style can still be waiting for sprites');
  map.emit('style.load', { style: map.style });
  map.getStyle = () => assert.fail('avoid serializing a settled map on tile errors');
  emit({ style: map.style });
  map.style = {};
  map.getStyle = () => undefined;
  emit();
  assert.equal(calls, 1, 'a previous style cannot change the new screen');
  emit({ style: map.style });
  assert.equal(calls, 2);
  stop();
  assert.equal(map.listenerCount('error'), 0);
  assert.equal(map.listenerCount('style.load'), 0);
});

const require = createRequire(new URL('../scripts/apps/package.json', import.meta.url));
const installed = existsSync(new URL('../scripts/apps/node_modules/maplibre-gl', import.meta.url));
test(
  'GL JS 5.15 bubbles a rejected style request and validation errors before accepting a stylesheet',
  {
    skip: !installed && 'Run scripts/apps/setup.sh to install the pinned GL JS renderer',
    timeout: 8000,
  },
  async (t) => {
    // Exercise GL's event chain, request handler and validator without
    // creating a canvas, WebGL context or workers. The protocol stays local.
    const gl = require('maplibre-gl');
    const map = Object.create(gl.Map.prototype);
    map._requestManager = { transformRequest: (url) => ({ url }) };
    function nextStyle() {
      const style = Object.create(gl.Style.prototype);
      style.map = map;
      map.style = style;
      style.setEventedParent(map, { style });
      return style;
    }
    const calls = [];
    t.after(watchStyleFailures(map, (...args) => calls.push(args)));
    gl.addProtocol('test-style', async () => {
      throw Error('style request failed');
    });
    t.after(() => gl.removeProtocol('test-style'));
    const request = nextStyle();
    const failed = map.once('error');
    request.loadURL('test-style://offline');
    assert.equal((await failed).error.message, 'style request failed');
    assert.deepEqual(calls, [[]]);
    const invalid = nextStyle();
    let rejected = 0;
    map.on('error', () => rejected++);
    invalid._load({ version: 0 }, { validate: true });
    assert(rejected > 1, 'the malformed style should report several distinct errors');
    assert.equal(map.getStyle(), undefined);
    assert.deepEqual(calls, [[], []]);
    const current = nextStyle();
    const source = new gl.Evented();
    source.setEventedParent(current, { sourceId: 'ski-trails', source: { type: 'geojson' } });
    source.fire('error', { error: Error('no tile') });
    invalid._load({ version: 0 }, { validate: true });
    current.fire('style.load');
    current.fire('error', { error: Error('no sprite') });
    assert.deepEqual(calls, [[], []]);
  },
);
