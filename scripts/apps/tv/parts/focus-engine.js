// The focus of a TV for elements on a page. An arrow moves it, Select presses what has it.
import { firstFocus, nextFocus } from '../focus.js';

const listeners = new Set();
export function hear(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
const boxOf = (el) => {
  const { x, y, width, height } = el.getBoundingClientRect();
  return [x, y, width, height];
};
// What is inside something that takes the focus cannot take it, as in UIKit.
const items = () =>
  [...document.querySelectorAll('[data-tv-item]')].filter(
    (el) =>
      !el.dataset.tvOff &&
      el.getAttribute('aria-disabled') !== 'true' &&
      !el.parentElement.closest('[data-tv-item]') &&
      el.checkVisibility({ visibilityProperty: true }) &&
      el.offsetWidth > 1,
  );
const has = (all) => all.indexOf(document.activeElement);
const give = (el) => {
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
};
/** Gives the focus to something when nothing has it, for example on a new screen. */
function settle() {
  const all = items();
  if (!all.length || has(all) >= 0) return;
  give(
    all[
      firstFocus(
        all.map(boxOf),
        all.findIndex((el) => el.dataset.tvPreferred),
      )
    ],
  );
}
export function look() {
  let waiting;
  const soon = () => (waiting ??= requestAnimationFrame(() => ((waiting = undefined), settle())));
  new MutationObserver(soon).observe(document.documentElement, { childList: true, subtree: true });
  window.appPathTV = { press, focused: () => document.activeElement?.innerText };
}
function press(name) {
  const all = items();
  const now = all[has(all)];
  for (const listener of [...listeners]) listener({ eventType: name, eventKeyAction: -1 });
  if (!now) return;
  if (name === 'select') now.click();
  else if (['up', 'down', 'left', 'right'].includes(name)) {
    const next = nextFocus(all.indexOf(now), all.map(boxOf), name);
    if (next >= 0) give(all[next]);
  }
}
