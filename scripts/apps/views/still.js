// Is the screen of a phone at rest? The viewer asks this instead of waiting a
// fixed time after a screen appears or a control is pressed. A phone is at rest
// when its page did not change for a moment, asked for no new picture, runs no
// animation that ends and waits for no answer from a server.
import { inside } from '../atlas/screen.js';

const seen = new WeakMap();

const everything = { childList: true, subtree: true, attributes: true, characterData: true };

function follow(doc) {
  const view = doc.defaultView;
  let last = seen.get(doc);
  if (!last) {
    seen.set(doc, (last = { changed: performance.now() }));
    new view.MutationObserver(() => (last.changed = performance.now())).observe(doc, everything);
    // A canvas changes without a change to the page. Its app asks for the next
    // picture first.
    const ask = view.requestAnimationFrame;
    view.requestAnimationFrame = (draw) => {
      last.changed = performance.now();
      return ask.call(view, draw);
    };
  }
  // Compose brings its controls up to date about a tenth of a second after the
  // last picture. A press on a control of the screen before makes it fail.
  const apart = inside(doc);
  if (apart !== doc && last.controls === undefined) {
    last.controls = 0;
    new view.MutationObserver(() => (last.controls = last.changed = performance.now())).observe(
      apart,
      everything,
    );
  }
  return last;
}

// The tab bar's lens starts with a movement from its place to the same place.
const nowhere = /^(?:none|translate\w*\((?:0(?:px|%)?[, ]*)+\))$/;
const moves = ({ effect, transitionProperty }) =>
  transitionProperty !== 'transform' ||
  !effect.getKeyframes().every(({ transform }) => nowhere.test(transform));
const ends = (animation) =>
  animation.playState === 'running' &&
  Number.isFinite(animation.effect?.getComputedTiming().endTime) &&
  moves(animation);

// How long nothing changed, in milliseconds. 0 while something is under way.
export function restingFor(iframe) {
  const doc = iframe.contentDocument;
  if (!doc?.defaultView) return 0;
  const { changed } = follow(doc);
  const rows = doc.defaultView.AppPathDevice?.settings?.network?.rows?.() || [];
  if (
    doc.fonts?.status === 'loading' ||
    doc.querySelector('[data-map-drawing=pending]') ||
    rows.some(({ ms }) => ms === undefined) ||
    doc.getAnimations().some(ends)
  )
    return 0;
  return performance.now() - changed;
}

const pause = (ms) => new Promise((next) => setTimeout(next, ms));

// Goes on when the phone is at rest, and after `most` at the latest. With
// `since`, something has to change after that time first: an app can take a
// moment before it reacts to a press.
export async function still(iframe, { quiet = 120, most = 450, since } = {}) {
  const began = performance.now();
  for (;;) {
    const rest = restingFor(iframe);
    const last = seen.get(iframe.contentDocument);
    const compose = since !== undefined && last?.controls !== undefined;
    const until = began + (compose ? Math.max(most, 1500) : most);
    if (!iframe.isConnected || performance.now() >= until) return;
    const reacted = since === undefined || (last && (last.controls ?? last.changed) > since);
    if (rest >= quiet && reacted) return;
    await pause(Math.min(30, Math.max(1, until - performance.now())));
  }
}
