import assert from 'node:assert/strict';
import { getEventListeners } from 'node:events';
import test from 'node:test';
import { bindRideControl } from '../scripts/apps/pgmaps/ride-controls.js';

function control(t, hold = true, doc = new EventTarget()) {
  doc.defaultView ??= new EventTarget();
  const phases = [];
  const captured = [];
  const button = Object.assign(new EventTarget(), {
    ownerDocument: doc,
    setPointerCapture: (id) => captured.push(id),
    toggleAttribute(name, value) {
      assert.equal(name, 'data-ride-held');
      this.held = value;
    },
  });
  const release = bindRideControl(button, hold, (phase) => phases.push(phase));
  t.after(release);
  return {
    phases,
    captured,
    button,
    release,
    doc,
    fire: (type, data) => button.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), data)),
  };
}

test('ride buttons accept secondary touches and release independently outside their bounds', (t) => {
  const jump = control(t);
  const boost = control(t, true, jump.doc);
  const thumb = { pointerId: 2, button: 0, isPrimary: false };
  assert.equal(jump.fire('pointerdown', thumb), false);
  boost.fire('pointerdown', { ...thumb, pointerId: 3 });
  jump.fire('pointerdown', { ...thumb, pointerId: 4 });
  jump.fire('pointerup', { pointerId: 4 });
  assert.deepEqual(jump.captured, [2]);
  assert.deepEqual(jump.phases, ['down']);
  assert.equal(jump.button.held, true);
  boost.fire('pointercancel', { pointerId: 3 });
  boost.fire('lostpointercapture', { pointerId: 3 });
  jump.fire('pointerup', thumb);
  jump.fire('lostpointercapture', thumb);
  jump.fire('click', { detail: 1 });
  assert.deepEqual(jump.phases, ['down', 'up']);
  assert.deepEqual(boost.phases, ['down', 'cancel']);
  assert.equal(boost.button.held, false);
  assert.equal(jump.button.held, false);
});

test('losing capture or leaving the ride cancels a hold exactly once and releases listeners', (t) => {
  for (const stop of ['lostpointercapture', 'blur', 'hidden', 'unmount']) {
    const { phases, fire, doc, release, button } = control(t);
    const thumb = { pointerId: 1, button: 0 };
    fire('pointerdown', thumb);
    if (stop === 'blur') doc.defaultView.dispatchEvent(new Event('blur'));
    if (stop === 'hidden') {
      doc.hidden = true;
      doc.dispatchEvent(new Event('visibilitychange'));
    }
    if (stop === 'lostpointercapture') fire(stop, thumb);
    release();
    fire('pointerup', thumb);
    assert.deepEqual(phases, ['down', 'cancel']);
    assert.equal(button.held, false);
    assert.equal(getEventListeners(button, 'pointerdown').length, 0);
    assert.equal(getEventListeners(doc, 'visibilitychange').length, 0);
    assert.equal(getEventListeners(doc.defaultView, 'blur').length, 0);
  }
});

test('Space and Enter hold until keyup and keyboard blur cancels the pending action', (t) => {
  const { phases, fire } = control(t);
  assert.equal(fire('keydown', { key: ' ' }), false);
  fire('keydown', { key: ' ', repeat: true });
  fire('keyup', { key: 'Enter' });
  assert.deepEqual(phases, ['down']);
  fire('keyup', { key: ' ' });
  fire('keydown', { key: 'Enter' });
  fire('blur');
  fire('keyup', { key: 'Enter' });
  assert.deepEqual(phases, ['down', 'up', 'down', 'cancel']);
});

test('accessible activation completes a hold, while a toolbar click emits a single tap', (t) => {
  const jump = control(t);
  jump.fire('click', { detail: 0 });
  assert.deepEqual(jump.phases, ['down', 'up']);
  const pause = control(t, false);
  pause.fire('pointerdown', { button: 0, pointerId: 1 });
  pause.fire('pointerup', { button: 0, pointerId: 1 });
  assert.deepEqual(pause.phases, []);
  pause.fire('click', { detail: 1 });
  assert.deepEqual(pause.phases, ['tap']);
  assert.equal(pause.fire('keydown', { key: 'Enter' }), true);
  pause.fire('click', { detail: 0 });
  assert.deepEqual(pause.phases, ['tap', 'tap']);
});
