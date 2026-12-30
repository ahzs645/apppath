import assert from 'node:assert/strict';
import test from 'node:test';
import { rubberBand, settlingTime, spring, springStep } from '../scripts/apps/controls/springs.js';
import { haptics, patterns } from '../scripts/apps/controls/haptics.js';

const near = (actual, expected, tolerance) =>
  assert(Math.abs(actual - expected) <= tolerance, actual + ' is not close to ' + expected);

test('each Apple spring form describes the same system', () => {
  // Both pairs are the worked examples in Apple's SwiftUI Spring reference.
  for (const [perceptual, physical] of [
    [
      { duration: 0.5, bounce: 0.3 },
      { mass: 1, stiffness: 157.9, damping: 17.6 },
    ],
    [
      { duration: 0.63, bounce: 0.5 },
      { mass: 1, stiffness: 100, damping: 10 },
    ],
  ]) {
    const a = spring(perceptual),
      b = spring(physical);
    near(a.omega, b.omega, 0.05);
    near(a.damping, b.damping, 0.002);
  }
  // TCGer's colour picker uses .spring(response: 0.3).
  assert.deepEqual(
    spring({ response: 0.3, dampingFraction: 0.7 }),
    spring({ duration: 0.3, bounce: 1 - 0.7 }),
  );
  // Mass matters. PGMaps moves its map controls with mass 0.9.
  near(spring({ mass: 0.9, stiffness: 320, damping: 34 }).damping, 1.002, 0.001);
});

test('bounce overshoots, zero is smooth and a flattened spring is slower', () => {
  const peak = (profile) =>
    Math.max(...Array.from({ length: 2000 }, (_, ms) => springStep(profile, ms / 1000)));
  assert(peak(spring({ duration: 0.5, bounce: 0.3 })) > 1.02);
  assert(peak(spring({ duration: 0.5, bounce: 0 })) <= 1);
  assert(peak(spring({ duration: 0.5, bounce: -0.4 })) <= 1);
  const settle = (bounce) => settlingTime(spring({ duration: 0.5, bounce }));
  assert(settle(-0.4) > settle(0));
  near(1 - springStep(spring({ duration: 0.5 }), settle(0) / 1000), 0.01, 0.0005);
});

test('rubber banding resists more with distance and never reaches the limit', () => {
  assert.equal(rubberBand(0, 62), 0);
  assert.equal(rubberBand(40, 0), 0);
  assert.equal(rubberBand(-30, 62), -rubberBand(30, 62));
  let last = 0,
    step = Infinity;
  for (let distance = 10; distance <= 5000; distance += 10) {
    const moved = rubberBand(distance, 62);
    assert(moved > last && moved < 62 && moved - last < step);
    step = moved - last;
    last = moved;
  }
});

test('haptic calls play a pattern where supported and stay silent elsewhere', async (t) => {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  t.after(() => Object.defineProperty(globalThis, 'navigator', old));
  const played = [];
  const use = (value) => Object.defineProperty(globalThis, 'navigator', { configurable: true, value });
  use({ vibrate: (pattern) => played.push(pattern) });
  await haptics.impactAsync(haptics.ImpactFeedbackStyle.Light);
  await haptics.selectionAsync();
  await haptics.notificationAsync(haptics.NotificationFeedbackType.Error);
  assert.deepEqual(played, [patterns.light, patterns.selection, patterns.error]);
  use({});
  await haptics.impactAsync();
  for (const name of [
    ...Object.values(haptics.ImpactFeedbackStyle),
    ...Object.values(haptics.NotificationFeedbackType),
  ])
    assert(patterns[name], name);
});
