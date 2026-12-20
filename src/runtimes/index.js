import { setTimeout as delay } from 'node:timers/promises';
import { webSim } from './web-sim.js';
import { zoes } from './zoes.js';
import { preview, swiftboard, openpeach } from './preview.js';
import { nativeApp } from './native.js';
import { web } from './web.js';

export const runtimes = {
  web,
  'openpeach-app': nativeApp,
  'web-sim': webSim,
  swiftboard,
  openpeach,
  zoes,
  preview,
};

export function getRuntime(id) {
  if (!Object.hasOwn(runtimes, id))
    throw Error('Unknown runtime. Choose ' + Object.keys(runtimes).join(', '));
  return runtimes[id];
}

export function validateAction(action) {
  const { type, x, y, toX, toY, duration = 350, text } = action;
  if (type === 'press' && typeof action.label === 'string' && action.label.trim())
    return { type, label: action.label };
  if (type === 'back' || type === 'enter') return { type };
  if (['click', 'fill'].includes(type) && typeof action.selector === 'string' && action.selector.trim()) {
    if (type === 'click') return { type, selector: action.selector };
    if (typeof text === 'string') return { type, selector: action.selector, text };
  }
  if (type === 'text' && typeof text === 'string' && text.length > 0 && text.length <= 2000)
    return { type, text };
  const point = (n) => Number.isFinite(n) && n >= 0 && n <= 1;
  if (point(x) && point(y)) {
    if (type === 'tap') return { type, x, y };
    if (
      type === 'swipe' &&
      point(toX) &&
      point(toY) &&
      Number.isInteger(duration) &&
      duration >= 50 &&
      duration <= 5000
    ) {
      return { type, x, y, toX, toY, duration };
    }
  }
  throw Error('Expected text or a tap/swipe with coordinates from 0 to 1.');
}

export async function takeFrame(session, { action: single, actions, wait = 350, expect }) {
  for (const action of actions || (single ? [single] : [])) {
    if (!session.web && !session.native && !['tap', 'swipe', 'text'].includes(action.type))
      throw Error('This action requires a web profile.');
    await session.perform(validateAction(action));
  }
  if (!Number.isInteger(wait) || wait < 0 || wait > 60000) throw Error('Invalid wait in milliseconds.');
  await delay(wait);
  return session.frame(expect);
}
