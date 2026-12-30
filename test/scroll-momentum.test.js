import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { transformSync } from 'esbuild';

const entry = resolve('scripts/apps/controls/scroll-momentum.jsx');
const app = createRequire(entry);
const { code } = transformSync(readFileSync(entry, 'utf8'), { loader: 'jsx', format: 'cjs' });

function fixture({ native = true, step = 200 } = {}) {
  const timers = new Set(), listeners = new Map(), events = [];
  const module = {};
  runInNewContext(code, {
    module,
    require: app,
    setTimeout(fn) { timers.add(fn); return fn; },
    clearTimeout(fn) { timers.delete(fn); },
  });
  const node = {
    ...(native && { onscrollend: null }),
    scrollTop: 8, scrollLeft: 0, scrollWidth: 1002, scrollHeight: 474,
    clientWidth: 402, offsetWidth: 402, offsetHeight: 300,
    addEventListener(name, callback, opts) {
      assert.equal(opts.passive, true);
      listeners.set(name, callback);
    },
    removeEventListener(name, callback) {
      assert.equal(listeners.get(name), callback);
      listeners.delete(name);
    },
  };
  const stop = module.exports.observeMomentum(node, step, e => events.push(structuredClone(e)));
  const fire = (type, extra = {}) => listeners.get(type)?.({ target: node, ...extra });
  const scroll = (x) => { node.scrollLeft = x; fire('scroll'); };
  const flush = () => {
    const waiting = [...timers];
    timers.clear();
    for (const fn of waiting) fn();
  };
  return { node, stop, fire, scroll, flush, listeners, timers, events, ...module.exports };
}

test('native scrollend emits the final horizontal position once and leaves onScroll alone', () => {
  const { node, fire, scroll, events, timers, listeners, stop } = fixture();
  fire('scrollend');
  node.scrollTop = 30;
  fire('scroll');
  fire('scrollend');
  assert.equal(events.length, 0);
  scroll(72);
  scroll(139);
  assert.equal(timers.size, 0);
  fire('scrollend', { target: {} });
  assert.equal(events.length, 0);
  scroll(200);
  fire('scrollend');
  fire('scrollend');
  assert.equal(events.length, 1);
  assert.deepEqual(events[0].nativeEvent, {
    contentOffset: { x: 200, y: 30 },
    contentSize: { width: 1002, height: 474 },
    layoutMeasurement: { width: 402, height: 300 },
  });
  assert(Number.isFinite(events[0].timeStamp));
  stop();
  assert.equal(listeners.size, 0);
});

test('debounce waits for fingers and inertia, ignores snap echoes and cancels on unmount', () => {
  const { fire, scroll, events, timers, flush, stop, listeners, node } = fixture({ native: false });
  fire('touchstart', { touches: [{}] });
  scroll(130);
  flush();
  assert.equal(events.length, 0);
  fire('touchend', { touches: [] });
  scroll(220);
  scroll(336);
  assert.equal(timers.size, 1);
  flush();
  assert.equal(node.scrollLeft, 400);
  assert.deepEqual(events.map(e => e.nativeEvent.contentOffset.x), [400]);
  fire('scroll');
  flush();
  assert.equal(events.length, 1);
  scroll(60);
  fire('touchstart', { touches: [{}] });
  flush();
  assert.equal(events.length, 1);
  fire('touchcancel', { touches: [] });
  flush();
  assert.equal(events.at(-1).nativeEvent.contentOffset.x, 0);
  scroll(175);
  stop();
  flush();
  assert.equal(events.length, 2);
  assert.equal(timers.size, 0);
  assert.equal(listeners.size, 0);
});

test('page width, grid interval, final partial interval and free scrolling remain distinct', () => {
  for (const [step, x, expected] of [
    ['page', 246, 402], [200, 246, 200], [250, 574, 600], [0, 246, 246], [200, 628, 600],
  ]) {
    const { fire, scroll, events, node } = fixture({ step });
    scroll(x);
    fire('scrollend');
    assert.equal(events[0].nativeEvent.contentOffset.x, expected);
    node.isConnected = false;
    scroll(39);
    fire('scrollend');
    assert.equal(events.length, 1);
  }
});

test('the two RN Web variants retain native paging, ordinary lists and Animated.event', {
  skip: !existsSync('scripts/apps/node_modules/react-native-web') && 'Run scripts/apps/setup.sh first',
}, () => {
  const { withHorizontalMomentum } = fixture();
  const { createElement } = app('react');
  const { renderToStaticMarkup } = app('react-dom/server');
  const { Animated, ScrollView, View } = app('react-native-web');
  for (const Base of [ScrollView, Animated.ScrollView]) {
    const Scroll = withHorizontalMomentum(Base);
    const render = (Type, props) =>
      renderToStaticMarkup(createElement(Type, props, createElement(View, { style: { width: 1002 } })));
    const onScroll = Animated.event([{ nativeEvent: { contentOffset: { x: new Animated.Value(0) } } }],
      { useNativeDriver: false });
    const plain = { testID: 'plain', onScroll, scrollEventThrottle: 16 };
    assert.equal(render(Scroll, plain), render(Base, plain));
    const page = { ...plain, pagingEnabled: true, horizontal: true };
    assert.equal(render(Scroll, { ...page, onMomentumScrollEnd() {} }), render(Base, page));
    const grid = render(Scroll, { ...plain, horizontal: true, snapToInterval: 200, onMomentumScrollEnd() {} });
    assert.match(grid, /scroll-snap-type:x mandatory/);
    assert.doesNotMatch(grid, /snapToInterval|onMomentumScrollEnd/);
  }
});
