import assert from 'node:assert/strict';
import test from 'node:test';
import { softwareRide } from '../scripts/apps/pgmaps/software-ride.js';

function context(name, debug = true) {
  return {
    RENDERER: 1,
    TIMEOUT_EXPIRED: 2,
    SYNC_GPU_COMMANDS_COMPLETE: 3,
    getExtension: () => (debug ? { UNMASKED_RENDERER_WEBGL: 4 } : null),
    getParameter(parameter) {
      assert.equal(parameter, debug ? 4 : 1);
      return name;
    },
    isContextLost: () => false,
  };
}

test('only a known CPU renderer selects reduced ride effects', () => {
  assert.equal(softwareRide(context('Apple M3')), null);
  assert.equal(softwareRide(context('WebKit WebGL', false)), null);
  assert.equal(softwareRide(context('ANGLE (AMD Radeon)')), null);
  assert(softwareRide(context('ANGLE (Google, Vulkan SwiftShader Device)')));
  assert(softwareRide(context('llvmpipe (LLVM)', false)));
});

test('a slow software renderer keeps at most one GPU frame in flight', (t) => {
  const gl = context('SwiftShader');
  let ready = false;
  let frame = null;
  let rendered = 0;
  const deleted = [];
  const callbacks = [];
  t.after(() => {
    delete globalThis.requestAnimationFrame;
    delete globalThis.cancelAnimationFrame;
  });
  globalThis.requestAnimationFrame = (task) => {
    assert.equal(frame, null);
    callbacks.push(task);
    frame = callbacks.length;
    return frame;
  };
  globalThis.cancelAnimationFrame = (id) => {
    assert.equal(id, frame);
    frame = null;
  };
  function step() {
    const fn = callbacks[frame - 1];
    frame = null;
    fn();
  }
  gl.fenceSync = () => rendered;
  gl.flush = () => {};
  gl.clientWaitSync = (fence, flags, timeout) => {
    assert.deepEqual([fence, flags, timeout], [rendered, 0, 0]);
    return ready ? 1 : gl.TIMEOUT_EXPIRED;
  };
  gl.deleteSync = (fence) => deleted.push(fence);
  const rider = softwareRide(gl);
  const draw = () => rendered++;
  rider.draw(draw);
  rider.draw(draw);
  rider.draw(draw);
  step();
  assert.equal(rendered, 1);
  ready = true;
  step();
  assert.equal(rendered, 2);
  assert.deepEqual(deleted, [1]);
  ready = false;
  rider.draw(draw);
  rider.dispose();
  assert.equal(frame, null);
  assert.deepEqual(deleted, [1, 2]);
  rider.draw(draw);
  assert.equal(rendered, 2);
});
