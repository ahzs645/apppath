import assert from 'node:assert/strict';
import test from 'node:test';
import {
  profiles,
  springCurve,
  springStep,
  sampleDrag,
  landing,
  slideOut,
} from '../scripts/apps/controls/motion.js';

test('spring curves reach rest and sample smoothly at multiple refresh rates', () => {
  for (const profile of Object.values(profiles)) {
    const curve = springCurve(profile);
    assert(curve.startsWith('linear(0,'));
    const values = curve.slice(7, -1).split(',').map(Number);
    assert.equal(values.at(-1), 1);
    assert(values.every((v) => Number.isFinite(v) && v >= 0 && v < 1.09));
    for (const hz of [60, 90, 120, 144]) {
      for (let i = 0; i < (hz * profile.duration) / 1000; i++) {
        const time = i / hz,
          fraction = (time * 1000) / profile.duration;
        const step = fraction * (values.length - 1),
          j = Math.floor(step);
        const interpolated = values[j] + (values[j + 1] - values[j]) * (step - j);
        assert(Math.abs(interpolated - springStep(profile, time)) < 0.008);
      }
    }
  }
  assert(springStep(profiles.lens, 0.205) > 1);
  assert(springStep(profiles.press, 0.16) > 1);
  assert(springStep(profiles.push, 0.22) < 1);
});

test('keyboard rise follows a nearly critically damped response over 383.3 milliseconds', () => {
  assert.equal(profiles.keyboard.duration, 383.3);
  let previous = 0;
  for (let t = 0; t < 383; t++) {
    const x = springStep(profiles.keyboard, t / 1000);
    assert(x >= previous && x < 1);
    previous = x;
  }
  assert((1 - previous) * 328.5 < 0.5);
  assert(springStep(profiles.panel, 0.03, 10) > springStep(profiles.panel, 0.03));
});
test('a flick moves the panel, a held short drag returns it and a locked panel cannot dismiss', () => {
  const stops = [144, 455, 812].map((height) => ({ height }));
  const sample = { lastTime: 10, lastY: 500, velocity: 0 };
  sampleDrag(sample, 480, 25);
  sampleDrag(sample, 480, 30);
  assert.equal(landing(stops, 0, 144, 20, sample.velocity, false), 1);
  sampleDrag(sample, 480, 270);
  assert.equal(landing(stops, 0, 144, 20, sample.velocity, false), 0);
  assert.equal(landing(stops, 1, 455, 325, 0, false), 2);
  assert.equal(landing(stops, 2, 812, -59, -1, true), 1);
  assert.equal(landing(stops, 0, 144, -95, 0, true), 0);
  assert.equal(landing(stops, 0, 144, -95, 0, false), -1);
  assert.equal(landing(stops, 0, 144, -14, -5, false), 0);
  assert.equal(landing(stops, 1, 455, 10, 3, false), 1);
});

test('reduced motion closes the live panel immediately without constructing an animation', (t) => {
  const old = globalThis.matchMedia;
  t.after(() => {
    if (old) globalThis.matchMedia = old;
    else delete globalThis.matchMedia;
  });
  globalThis.matchMedia = () => ({ matches: true });
  let called = 0;
  slideOut({ animate: () => assert.fail('animated') }, 'panel', () => called++);
  assert.equal(called, 1);
});
