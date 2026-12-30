import assert from 'node:assert/strict';
import test from 'node:test';
import { readyState } from './tcger-ready.js';
import { flows } from './tcger-release.js';

function scanner({ legacy = false, missing = false, missingEngine = false } = {}) {
  const taps = [], stops = [], reads = [];
  let time = 0;
  return {
    taps, stops, reads,
    tap: (x, y) => taps.push([x, y]),
    textTap: label => taps.push(label),
    iconTap: icon => taps.push('symbol:' + icon),
    capture: (id, title, group, path, expected, absent) => stops.push({ id, expected, absent }),
    ready: async (yes, no) => {
      const control = yes[0];
      if (!control.icon) return;
      let paints = 0;
      return readyState({
        now: () => time, errors: [], wait: ms => { time += ms; },
        stats() {
          reads.push(control.label);
          const frame = { phase: 'running', errors: [], labels: ['MTG', 'Card'], icons: [] };
          if (missing || ++paints < 3) return frame;
          if (control.label === 'Binder') {
            if (legacy) frame.icons.push(['symbol:square.grid.3x3']);
            else frame.labels.push('Binder');
          } else if (legacy || missingEngine) {
            frame.icons.push(['symbol:photo.stack']);
            if (!missingEngine) frame.icons.push(['symbol:cpu']);
          } else frame.labels.push('Recognition Engine', 'Load Photo', 'Load Photos in Bulk');
          return frame;
        },
      }, yes, no, 750);
    },
  };
}

test('release scanner waits through old menu paints before selecting a mode or the engine picker', async () => {
  for (const legacy of [false, true]) {
    const trial = scanner({ legacy });
    await flows.scanner(trial);
    assert.deepEqual(trial.reads, [
      'Binder', 'Binder', 'Binder', 'Recognition Engine', 'Recognition Engine', 'Recognition Engine',
    ]);
    assert.deepEqual(trial.taps.slice(-3), [
      legacy ? 'symbol:square.grid.3x3' : 'Binder', [348, 94], legacy ? 'symbol:cpu' : 'Recognition Engine',
    ]);
    assert.equal(trial.stops.length, 6);
    assert.deepEqual(trial.stops.at(-1), {
      id: 'scanner-engine', expected: ['Automatic', 'On-Device'], absent: ['Hash', 'Embedding'],
    });
  }
});

test('a bulk photo import symbol alone cannot stand in for the recognition picker', async () => {
  const trial = scanner({ missingEngine: true });
  await assert.rejects(flows.scanner(trial), /missing Recognition Engine or symbol:cpu/);
  assert.deepEqual(trial.taps.at(-1), [348, 94]);
  assert.equal(trial.stops.at(-1).id, 'scanner-binder');
});

test('a missing mode menu cannot trigger a blind selection or a successful capture', async () => {
  const trial = scanner({ missing: true });
  await assert.rejects(flows.scanner(trial), /missing Binder or symbol:square.grid.3x3/);
  assert.deepEqual(trial.taps.at(-1), [64, 824]);
  assert.deepEqual(trial.stops.map(s => s.id), ['scanner', 'scanner-games']);
});

test('scanning a set waits for a complete menu even when the rows have only symbols', async () => {
  const option = 'Scan cards from this set';
  for (const mode of ['labels', 'symbols', 'partial']) {
    const trial = scanner();
    let time = 0;
    trial.ready = async (yes, no) => {
      if (!yes[0].icon) return;
      return readyState({
        now: () => time, errors: [], wait: ms => { time += ms; },
        stats: () => ({
          phase: 'running', errors: [],
          labels: mode === 'labels' ? [option, 'Track this set in a wishlist'] : [],
          icons: mode === 'labels' ? [] : mode === 'symbols' && time >= 210
            ? [['symbol:viewfinder'], ['symbol:heart.text.square']] : [['symbol:viewfinder']],
        }),
      }, yes, no, 750);
    };
    if (mode === 'partial') {
      await assert.rejects(flows.setScanner(trial), /missing Track this set in a wishlist/);
      assert.equal(trial.taps.at(-1), 'symbol:ellipsis.circle');
      assert.equal(trial.stops.length, 0);
      continue;
    }
    await flows.setScanner(trial);
    assert.equal(trial.taps.at(-2), mode === 'labels' ? option : 'symbol:viewfinder');
    assert.equal(trial.stops[0].id, 'set-scanner');
    if (mode === 'symbols') assert(time >= 210);
  }
});
