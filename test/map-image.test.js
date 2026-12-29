import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import { createStaticMapImage } from '../scripts/apps/pgmaps/static-image.js';

const options = { output: 'base64' };
const png =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

function scene() {
  const map = new EventEmitter();
  const gl = { isContextLost: () => false };
  const canvas = {
    isConnected: true,
    width: 1,
    height: 1,
    getContext: (kind) => (kind === 'webgl2' ? gl : null),
    toDataURL(type) {
      assert.equal(type, 'image/png');
      map.reads++;
      return png;
    },
  };
  map.reads = map.paints = 0;
  map.getCanvas = () => canvas;
  map.triggerRepaint = () => map.paints++;
  return { map, canvas, gl };
}

test('PGMaps captures the next frame synchronously and returns the MLRN PNG data URI', async () => {
  const { map } = scene();
  const first = createStaticMapImage(map, options);
  const second = createStaticMapImage(map, options);
  assert.equal(map.paints, 1);
  assert.equal(map.reads, 0);
  map.emit('render');
  assert.equal(map.reads, 1);
  map.emit('render');
  assert.equal(map.reads, 1);
  assert.deepEqual(await Promise.all([first, second]), [png, png]);
  assert.deepEqual(map.eventNames(), []);
  const next = createStaticMapImage(map, options);
  assert.equal(map.paints, 2);
  map.emit('render');
  assert.equal(await next, png);
  assert.equal(map.reads, 2);
});

test('unmount and context loss cancel a pending capture without affecting another map', async () => {
  for (const event of ['remove', 'webglcontextlost']) {
    const { map, canvas } = scene();
    const other = scene().map;
    const interrupted = createStaticMapImage(map, options);
    const active = createStaticMapImage(other, options);
    canvas.isConnected = false;
    map.emit(event);
    await assert.rejects(interrupted, /finish drawing/);
    assert.deepEqual(map.eventNames(), []);
    map.emit('render');
    assert.equal(map.reads, 0);
    other.emit('render');
    assert.equal(await active, png);
  }
});

test('rejects file output and unavailable or oversized maps before scheduling a repaint', async () => {
  const { map, canvas, gl } = scene();
  await assert.rejects(createStaticMapImage(map, { output: 'file' }), /base64/);
  await assert.rejects(createStaticMapImage(null, options), /open/);
  gl.isContextLost = () => true;
  await assert.rejects(createStaticMapImage(map, options), /unavailable/);
  canvas.width = canvas.height = 8192;
  await assert.rejects(createStaticMapImage(map, options), /too large/);
  canvas.isConnected = false;
  await assert.rejects(createStaticMapImage(map, options), /open/);
  assert.equal(map.paints, 0);
  assert.deepEqual(map.eventNames(), []);
});

test('fails if a canvas detaches, loses its size or becomes unreadable before render', async () => {
  for (const change of [
    { isConnected: false },
    { width: 0 },
    { toDataURL: () => 'data:,' },
    { toDataURL: () => 'data:image/png;base64,broken' },
    {
      toDataURL: () => {
        throw new DOMException('Tainted canvas', 'SecurityError');
      },
    },
  ]) {
    const { map, canvas } = scene();
    const result = createStaticMapImage(map, options);
    Object.assign(canvas, change);
    map.emit('render');
    await assert.rejects(result, /open|read|Tainted/);
    assert.deepEqual(map.eventNames(), []);
  }
});

test('stalled or failed repaints release all listeners and allow another request', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { map } = scene();
  const result = createStaticMapImage(map, options);
  t.mock.timers.tick(5000);
  await assert.rejects(result, /finish drawing/);
  assert.deepEqual(map.eventNames(), []);
  map.triggerRepaint = () => {
    throw Error('Repaint failed');
  };
  await assert.rejects(createStaticMapImage(map, options), /Repaint failed/);
  assert.deepEqual(map.eventNames(), []);
  map.triggerRepaint = () => map.emit('render');
  assert.equal(await createStaticMapImage(map, options), png);
});
