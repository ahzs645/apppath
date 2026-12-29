import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { build } from 'esbuild';
import { browserWheel, guardWheelIdle, installWheel } from '../scripts/apps/pgmaps/wheel-loader.js';
import { widgets } from '../scripts/apps/pgmaps/widget-loader.js';

const root = resolve(process.env.MOBILE_SOURCES || '.sources/mobile', 'pgmaps/apps/mobile');
const repo = resolve(root, '../..');
const hook = join(repo, 'vendor/spinnerwheel/packages/spinner-wheel/src/hooks/useWinwheel.ts');
const host = join(root, 'src/widgets/Wheel.tsx');
const pinned = { skip: !existsSync(host) && 'Run scripts/apps/setup.sh to check the pinned PGMaps source' };
const native = 'spinning ? 10500 : 9000';

test('a changed or duplicate PGMaps wheel watchdog requires review', () => {
  assert.throws(() => browserWheel(''), /Check PGMaps Wheel/);
  assert.throws(() => browserWheel(native + native), /Check PGMaps Wheel/);
  assert.throws(() => guardWheelIdle(''), /Check PGMaps wheel idle effects/);
});

// Run the real useWinwheel effects with a controllable first paint. The two
// deferred callbacks may run after the host has already accepted a press.
async function wheelHook(current) {
  const { outputFiles } = await build({
    entryPoints: [hook], write: false, bundle: true, external: ['*'], format: 'cjs', logLevel: 'error',
    plugins: [{ name: 'widgets', setup(b) { widgets(b, repo, current); } }],
  });
  const frames = new Set(), timers = new Set(), module = {};
  class Winwheel {
    constructor(options) { this.animation = options.animation; }
    startAnimation() { this.playing = true; }
    stopAnimation() { this.playing = false; }
    clearCanvas() {}
  }
  const modules = {
    react: {
      useRef: current => ({ current }), useMemo: fn => fn(), useCallback: fn => fn,
      useEffect: effect => { effect(); },
    },
    '../lib/Winwheel': { Winwheel },
    '../utils/colors': { generateSegments: entries => entries },
    'expo/dom': { useDOMWindow: () => ({ document: { getElementById: () => ({}) } }) },
  };
  runInNewContext(outputFiles[0].text, {
    module, require: id => modules[id],
    requestAnimationFrame(fn) { frames.add(fn); return fn; },
    setTimeout(fn) { timers.add(fn); return fn; },
  });
  const winners = [];
  const control = module.exports.useWinwheel({
    canvasId: 'wheel', entries: [{ name: 'A' }, { name: 'B' }], spinDuration: 4,
    onSpinComplete: segment => winners.push(segment.fullText),
  });
  return { ...control, frames, timers, winners };
}

test('a pending idle draw cannot replace a newly started spin in the current phone', {
  skip: !existsSync(hook) && 'Run scripts/apps/setup.sh for the PGMaps wheel',
}, async () => {
  for (const current of [false, true]) {
    for (const timerFirst of [false, true]) {
      const wheel = await wheelHook(current);
      assert.equal(wheel.frames.size, 1);
      if (timerFirst) {
        // The 100 ms paint fallback may have already drawn the idle face.
        for (const run of wheel.timers) run();
        assert.equal(wheel.wheelRef.current.animation.type, 'spinOngoing');
      }
      wheel.startRealSpin(1);
      const spin = wheel.wheelRef.current;
      assert.equal(spin.animation.type, 'spinToStop');
      for (const draw of wheel.frames) draw();
      if (!timerFirst) for (const run of wheel.timers) run();
      assert.equal(spin.playing, current);
      if (current) {
        assert.equal(wheel.wheelRef.current, spin);
        assert.deepEqual(wheel.winners, []);
        spin.animation.callbackFinished({ fullText: 'B' });
        assert.deepEqual(wheel.winners, ['B']);
      } else {
        assert.equal(wheel.wheelRef.current.animation.type, 'spinOngoing');
      }
    }
  }
});

async function compile(adapt) {
  const { outputFiles } = await build({
    entryPoints: [host], write: false, bundle: true, external: ['*'], format: 'cjs', jsx: 'automatic',
    tsconfigRaw: { compilerOptions: { jsx: 'react-jsx' } },
    plugins: adapt ? [{ name: 'wheel', setup(b) { installWheel(b, root); } }] : [],
  });
  return outputFiles[0].text;
}

// Exercise the compiled Field host with a controllable clock and motion
// preference. Keep the real effects, callbacks, button logic and DOM props.
async function mount(code, { reduce = false, count = 2 } = {}) {
  const timers = new Map(), slots = [], finished = [], nodes = [];
  let cursor, now = 0, resets = 0, motion;
  const hooks = {
    useState(initial) {
      const i = cursor++;
      if (!(i in slots)) slots[i] = initial;
      return [slots[i], value => { slots[i] = value; }];
    },
    useEffect(effect, deps) {
      const i = cursor++, prior = slots[i];
      if (prior && deps.every((d, k) => d === prior.deps[k])) return;
      prior?.cleanup?.();
      slots[i] = { deps, cleanup: effect() };
    },
  };
  const element = (_, props) => { nodes.push(props); return props; };
  const modules = {
    react: hooks, 'react/jsx-runtime': { jsx: element, jsxs: element },
    '@expo/ui': { FieldGroup: {} }, '../components/haptics': { haptic: { press() {} } },
    'react-native': {
      useWindowDimensions: () => ({ width: 402 }),
      AccessibilityInfo: {
        isReduceMotionEnabled: async () => reduce,
        addEventListener(_, fn) { motion = fn; return { remove: () => { motion = null; } }; },
      },
    },
  };
  const module = {};
  runInNewContext(code, {
    module, require: name => modules[name] ?? {},
    setTimeout(fn, ms) { timers.set(fn, now + ms); return fn; },
    clearTimeout: fn => timers.delete(fn),
  });
  const props = {
    sound: 'off', visible: true, spinning: false, again: false,
    entries: Array.from({ length: count }, (_, i) => ({ id: String(i), name: 'Choice ' + i })),
    onStart() { props.spinning = true; },
    onReset() { props.spinning = false; resets++; },
    onFinish(id) { finished.push(id); props.spinning = false; props.again = true; },
  };
  function render() {
    cursor = nodes.length = 0;
    module.exports.Wheel(props);
  }
  render();
  await Promise.resolve();
  render();
  return {
    timers, finished, resets: () => resets,
    get dom() { return nodes.find(p => p.onReady); },
    get spin() { return nodes.find(p => p.testID === 'spin-wheel-centre'); },
    get manual() { return nodes.find(p => p.testID === 'spin-wheel'); },
    get failed() { return nodes.some(p => typeof p.children === 'string' && p.children.includes('unavailable')); },
    render, changeMotion(enabled) { motion(enabled); render(); },
    tick(ms) {
      now += ms;
      for (const [fn, end] of timers) if (end <= now) { timers.delete(fn); fn(); }
      render();
    },
    unmount() { for (const slot of slots) slot?.cleanup?.(); },
  };
}

test('the web host permits a late ready signal and winner without altering the spin or selection', pinned, async () => {
  const source = readFileSync(host, 'utf8');
  assert.equal(browserWheel(source).replace('spinning ? 70000 : 45000', native), source);
  for (const adapted of [false, true]) {
    const code = await compile(adapted);
    const opening = await mount(code);
    opening.tick(9000);
    assert.equal(opening.failed, !adapted);
    if (adapted) {
      opening.tick(28000);
      await opening.dom.onReady();
      opening.render();
      assert.equal(opening.spin.accessibilityLabel, 'Spin wheel');
      assert.equal(opening.timers.size, 0);
    }
    const wheel = await mount(code);
    await wheel.dom.onReady();
    wheel.render();
    wheel.spin.onPress();
    wheel.render();
    assert(wheel.spin.disabled && wheel.spin.accessibilityState.busy);
    wheel.tick(10500);
    assert.equal(wheel.failed, !adapted);
    assert.deepEqual(wheel.finished, []);
    if (adapted) {
      wheel.tick(50000);
      await wheel.dom.onFinish('1');
      wheel.render();
      wheel.tick(70000);
      assert.deepEqual(wheel.finished, ['1']);
      assert.equal(wheel.resets(), 0);
      assert.equal(wheel.spin.accessibilityLabel, 'Spin wheel again');
    }
  }
});

test('a failed canvas or stalled spin still offers a manual pick and never invents a winner', pinned, async () => {
  const code = await compile(true);
  for (const spinning of [false, true]) {
    const wheel = await mount(code);
    if (spinning) {
      await wheel.dom.onReady();
      wheel.render();
      wheel.spin.onPress();
      wheel.render();
    }
    wheel.tick(spinning ? 69999 : 44999);
    assert(!wheel.failed);
    wheel.tick(1);
    assert(wheel.failed && !wheel.dom && !wheel.spin);
    assert.equal(wheel.resets(), 1);
    assert.deepEqual(wheel.finished, []);
    assert.equal(wheel.manual.children, 'Pick without animation');
    wheel.manual.onPress();
    assert.equal(wheel.finished.length, 1);
    assert(['0', '1'].includes(wheel.finished[0]));
  }
});

test('Reduce Motion, single choices and unmount cleanup remain under Field control', pinned, async () => {
  const code = await compile(true);
  const quiet = await mount(code, { reduce: true });
  assert(!quiet.dom && quiet.manual && !quiet.timers.size);
  quiet.changeMotion(false);
  assert(quiet.dom && quiet.timers.size === 1);
  quiet.changeMotion(true);
  quiet.tick(90000);
  assert(!quiet.failed && !quiet.dom && !quiet.timers.size);
  const one = await mount(code, { count: 1 });
  assert.equal(one.manual.children, 'Choose this place');
  assert(!one.spin && !one.timers.size);
  const closed = await mount(code);
  assert.equal(closed.timers.size, 1);
  closed.unmount();
  assert.equal(closed.timers.size, 0);
});
