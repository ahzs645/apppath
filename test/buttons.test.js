import assert from 'node:assert/strict';
import test from 'node:test';
import { createButtons, times } from '../scripts/apps/phone/buttons.js';
import { buttonsOf, devices } from '../scripts/apps/views/devices.js';

/** A phone without a screen: a clock that only moves when asked, and a list of what happened. */
function phone({ camera = false } = {}) {
  let now = 0;
  const waits = new Map();
  const said = [];
  const state = { off: false, camera };
  const say =
    (name) =>
    (...values) =>
      said.push([name, ...values].join(' '));
  const acts = Object.fromEntries(
    ['side', 'slider', 'shot', 'volume', 'photo', 'video', 'action', 'hint', 'silent', 'camera', 'zoom'].map(
      (name) => [name, say(name)],
    ),
  );
  const buttons = createButtons(
    {
      ...acts,
      start() {
        state.off = false;
        said.push('start');
      },
      off: () => state.off,
      inCamera: () => state.camera,
    },
    {
      later(act, time) {
        const id = {};
        waits.set(id, { at: now + time, act });
        return id;
      },
      stop: (id) => waits.delete(id),
    },
  );
  const wait = (time) => {
    const end = now + time;
    for (;;) {
      const next = [...waits].filter(([, { at }]) => at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!next) break;
      waits.delete(next[0]);
      now = next[1].at;
      next[1].act();
    }
    now = end;
  };
  const take = () => said.splice(0);
  return { ...buttons, wait, take, state };
}
const click = (one, name, time = 80) => {
  one.press(name);
  one.wait(time);
  one.release(name);
};

test('The side button sleeps on a click and offers to turn off when held', () => {
  const one = phone();
  click(one, 'side');
  assert.deepEqual(one.take(), ['side']);
  click(one, 'side', times.off + 10);
  assert.deepEqual(one.take(), ['slider']);
});

test('The side button and volume up take a screenshot, in either order', () => {
  for (const [first, second] of [
    ['side', 'up'],
    ['up', 'side'],
  ])
    for (const gone of ['side', 'up']) {
      const one = phone();
      one.press(first);
      one.wait(40);
      one.press(second);
      one.wait(100);
      one.release(gone);
      one.release(gone === 'up' ? 'side' : 'up');
      one.wait(2000);
      // The button for the volume acted before the other one came.
      assert.deepEqual(
        one.take().filter((what) => what !== 'volume 1'),
        ['shot'],
      );
    }
});

test('Both held offer to turn off and take no screenshot', () => {
  const one = phone();
  one.press('side');
  one.press('down');
  one.wait(times.off + 10);
  one.release('down');
  one.release('side');
  assert.deepEqual(one.take(), ['slider']);
  one.press('side');
  one.press('down');
  one.release('side');
  one.release('down');
  assert.deepEqual(one.take(), []);
});

test('The volume goes on while its button is held', () => {
  const one = phone();
  click(one, 'down', times.first + 2 * times.repeat + 10);
  assert.deepEqual(one.take(), Array(4).fill('volume -1'));
  one.wait(1000);
  assert.deepEqual(one.take(), []);
});

test('In Camera the buttons take photos and videos', () => {
  const one = phone({ camera: true });
  click(one, 'up');
  click(one, 'camera');
  assert.deepEqual(one.take(), ['photo', 'camera']);
  for (const name of ['down', 'camera']) {
    click(one, name, times.video + 10);
    assert.deepEqual(one.take(), ['video true', 'video false']);
  }
  one.press('camera');
  one.slide('camera', 3);
  one.slide('camera', 20);
  one.slide('camera', 50);
  one.wait(2000);
  one.release('camera');
  assert.deepEqual(one.take(), ['zoom 20', 'zoom 30']);
});

test('The Action button needs a hold, and a phone that is off only starts', () => {
  const one = phone();
  click(one, 'action');
  click(one, 'action', times.action + 10);
  assert.deepEqual(one.take(), ['hint', 'action']);
  one.state.off = true;
  for (const name of ['action', 'up', 'camera', 'side']) click(one, name);
  assert.deepEqual(one.take(), []);
  click(one, 'side', times.off + 10);
  assert.deepEqual(one.take(), ['start']);
});

test('Each iPhone has the buttons of the real one', () => {
  assert.deepEqual(buttonsOf('17-pro'), ['side', 'up', 'down', 'action', 'camera']);
  assert.deepEqual(buttonsOf('17e'), ['side', 'up', 'down', 'action']);
  assert.deepEqual(buttonsOf('15'), ['side', 'up', 'down', 'silent']);
  assert.deepEqual(buttonsOf('duo'), ['side', 'up', 'down', 'camera']);
  for (const id of Object.keys(devices)) assert(buttonsOf(id).includes('side'), id);
});
