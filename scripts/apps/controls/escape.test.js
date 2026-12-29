import assert from 'node:assert/strict';
import test from 'node:test';
import { dismissOnEscape } from './escape.js';

function keyboard() {
  const host = new EventTarget();
  const key = (type, name='Escape', repeat=false) => {
    const e = Object.assign(new Event(type, {cancelable:true}), {key:name, repeat});
    host.dispatchEvent(e);
    return e;
  };
  dismissOnEscape(key('keydown'), host);
  return key;
}

test('dismiss only the active modal on a press, including repeats', () => {
  const key = keyboard();
  assert(!key('keyup', 'Shift').defaultPrevented);
  assert(key('keydown', 'Escape', true).defaultPrevented);
  assert(key('keyup').defaultPrevented);
  assert(!key('keydown').defaultPrevented);
  assert(!key('keyup').defaultPrevented);
});

test('a new key or loss of focus releases a stale guard', () => {
  for (const signal of ['blur','pagehide','keydown']) {
    const key = keyboard();
    key(signal);
    assert(!key('keyup').defaultPrevented, signal);
  }
});
