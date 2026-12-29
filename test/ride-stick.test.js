import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { build } from 'esbuild';
import { bindRideControl } from '../scripts/apps/pgmaps/ride-controls.js';
import { installRideSchool, rideFiles } from '../scripts/apps/pgmaps/ride-school-loader.js';
import { startsRideStick } from '../scripts/apps/pgmaps/ride-stick.js';

const repo = resolve(process.env.MOBILE_SOURCES || '.sources/mobile', 'pgmaps');
const reader = resolve(process.env.PGMAPS_FIELD_READER || '.sources/field-update');
const entry = join(repo, 'vendor/hart-ski-hill/src/game/controls.ts');
const view = join(repo, 'vendor/hart-ski-hill/src/game/rideView.ts');
const staged = rideFiles.every((file) => existsSync(join(reader, 'vendor/hart-ski-hill', file)));
const setup = { skip: !existsSync(entry) && 'Run scripts/apps/setup.sh for the pinned Hart simulator' };
const stick = { getBoundingClientRect: () => ({ left: 16, top: 708, width: 116, height: 116 }) };
const point = { pointerType: 'mouse', button: 0, clientX: 74, clientY: 766 };

test('a mouse or pen starts on the circle, while touch keeps the original zone', () => {
  assert(startsRideStick(stick, point));
  assert(startsRideStick(stick, { ...point, pointerType: 'pen', clientX: 132 }));
  for (const patch of [
    { clientX: 133 },
    { clientX: 17, clientY: 709 },
    { button: 1 },
    { button: 2 },
    { pointerType: 'pen', button: 5 },
    { ctrlKey: true },
    { altKey: true },
    { metaKey: true },
  ])
    assert(!startsRideStick(stick, { ...point, ...patch }));
  assert(startsRideStick(stick, { ...point, pointerType: 'touch', clientY: 400 }));
  assert(!startsRideStick({ getBoundingClientRect: () => ({ width: 0, height: 0 }) }, point));
});

async function bundle(target = repo, path = entry) {
  const result = await build({
    entryPoints: [path],
    bundle: true,
    write: false,
    format: 'cjs',
    plugins: [
      {
        name: 'ride-controls',
        setup(b) {
          installRideSchool(b, target, reader);
          // Test the input and command handlers without loading the renderer.
          b.onResolve({ filter: /^\.{1,2}\// }, ({ path }) => ({ path, external: true }));
        },
      },
    ],
  });
  return result.outputFiles[0].text;
}

// Run Hart's actual input handlers with the capture, target and bubble
// phases of a pointer in the left zone. A CSS class controls visibility.
function controls(code, native = true, coarse = false) {
  const RideControls = runInNewContext(code + '; module.exports.RideControls', {
    module: { exports: {} },
    window: { matchMedia: () => ({ matches: coarse }) },
  });
  let visible = false;
  const captures = [],
    phases = [[], [], []];
  const zone = {
    addEventListener(name, fn) {
      phases[1].push([name, fn]);
    },
    closest: (selector) => (selector.includes('.touch-zone') ? zone : null),
    getBoundingClientRect: () => ({ left: 0, top: 296 }),
    setPointerCapture(id) {
      captures.push(id);
    },
  };
  const knob = {
    ...stick,
    style: { setProperty() {}, removeProperty() {} },
    classList: { add() {}, remove() {} },
  };
  const root = {
    addEventListener(name, fn, options) {
      phases[options?.capture ? 0 : 2].push([name, fn]);
    },
    closest: (selector) => (native && selector === '[data-thumbs="native"]' ? root : null),
    querySelector: (selector) => (selector === '.touch-zone' ? zone : knob),
    querySelectorAll: () => [],
    classList: {
      toggle(name, value) {
        if (name === 'is-touch') visible = value;
      },
    },
  };
  const input = new RideControls(root, { onTouchChange() {} });
  function send(name, patch = {}) {
    const event = {
      ...point,
      pointerId: 1,
      target: zone,
      currentTarget: zone,
      preventDefault() {},
      ...patch,
    };
    for (const phase of phases) for (const [type, listener] of phase) if (name === type) listener(event);
  }
  return { input, send, captures, visible: () => visible };
}

test('desktop stick pushes, steers and brakes with the simulator’s own controls', setup, async () => {
  const code = await bundle();
  for (const pointerType of ['mouse', 'pen']) {
    const { input, send, visible, captures } = controls(code);
    assert(visible());
    send('pointerdown', { pointerType });
    assert.deepEqual(captures, [1]);
    assert(!input.wantsToMove);
    send('pointermove', { pointerType, clientY: 700, clientX: 138 });
    assert(input.read().tuck);
    assert.equal(input.read().steer, 1);
    assert.equal(input.look.yaw, 0);
    send('pointermove', { pointerType, clientY: 829 });
    assert(input.read().brake);
    send('lostpointercapture', { pointerType });
    assert(!input.wantsToMove);
    input.keyDown('KeyW');
    assert(input.read().tuck);
    assert(!input.touch);
    assert(visible());
    input.keyUp('KeyW');
    send('pointerdown', { pointerType });
    assert(input.touch);
    send('pointercancel', { pointerType });
    assert(!input.wantsToMove);
  }
});

test('outside drags look around, and touch still steers from elsewhere in the left zone', setup, async () => {
  const { input, send, captures } = controls(await bundle());
  send('pointerdown', { clientY: 450 });
  send('pointermove', { clientX: 128, clientY: 410 });
  assert(!input.wantsToMove);
  assert.notEqual(input.look.yaw, 0);
  assert.deepEqual(captures, []);
  send('pointerup');
  send('pointerdown', { pointerType: 'touch', clientY: 450 });
  send('pointermove', { pointerType: 'touch', clientY: 398 });
  assert(input.read().tuck);
  send('pointerup', { pointerType: 'touch' });
  assert(!input.wantsToMove);
});

test('ordinary and unrelated Hart instances keep their original input mode', setup, async () => {
  const selected = await bundle();
  const unrelated = await bundle(repo + '-other');
  for (const [code, native] of [
    [selected, false],
    [unrelated, true],
  ]) {
    const { input, send, visible } = controls(code, native);
    assert(!visible());
    send('pointerdown', { pointerType: 'touch' });
    assert(visible());
    send('pointerup', { pointerType: 'touch' });
    send('pointerdown');
    assert(!visible());
    input.keyDown('ArrowLeft');
    assert.equal(input.read().steer, -1);
    input.press('grab', 'down', undefined, true);
    input.press('grab', 'up');
    assert(!input.read().grab);
    assert(controls(code, native, true).visible());
  }
});

test(
  'a ground Switch survives one frame boundary, and holds still track the finger',
  {
    skip: setup.skip || (!(staged && existsSync(view)) && 'Run scripts/apps/setup.sh for the Field overlay'),
  },
  async (t) => {
    const { input } = controls(await bundle());
    const RideView = runInNewContext((await bundle(repo, view)) + '; module.exports.RideView', {
      module: { exports: {} },
      require: () => ({}),
    });
    const scene = Object.assign(Object.create(RideView.prototype), {
      active: true,
      controls: input,
      callbacks: {},
      audio: { resume() {} },
      ride: { grounded: true, down: 0 },
    });
    function button(action) {
      const node = Object.assign(new EventTarget(), {
        ownerDocument: Object.assign(new EventTarget(), { defaultView: new EventTarget() }),
        setPointerCapture() {},
        toggleAttribute() {},
      });
      t.after(bindRideControl(node, true, (phase) => scene.command(action, phase)));
      return (type) =>
        node.dispatchEvent(
          Object.assign(new Event(type), {
            pointerType: 'touch',
            pointerId: 2,
            button: 0,
            detail: 0,
          }),
        );
    }
    const grab = button('grab');
    const boost = button('boost');
    // A full touch between successive reads, as well as a screen reader click.
    grab('pointerdown');
    grab('pointerup');
    assert(input.read().grab);
    assert(!input.read().grab);
    grab('click');
    assert(input.read().grab);
    assert(!input.read().grab);
    grab('pointerdown');
    grab('pointercancel');
    assert(!input.read().grab);
    grab('click');
    input.clear();
    assert(!input.read().grab);
    grab('pointerdown');
    assert(input.read().grab);
    assert(input.read().grab);
    grab('pointerup');
    assert(!input.read().grab);
    scene.ride.grounded = false;
    grab('pointerdown');
    grab('pointerup');
    assert(!input.read().grab);
    grab('pointerdown');
    assert(input.read().grab);
    grab('pointerup');
    assert(!input.read().grab);
    scene.ride.grounded = true;
    boost('pointerdown');
    boost('pointerup');
    assert(!input.read().boost);
    boost('pointerdown');
    assert(input.read().boost);
    boost('pointerup');
    assert(!input.read().boost);
  },
);
