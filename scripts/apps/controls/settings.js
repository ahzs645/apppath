// The phone's own appearance, text size, motion, connection and place. The
// viewer's device panel changes them while the app runs. An address can hold
// them too:
// ?ap-scheme=dark&ap-text=XXXL&ap-motion=reduce&ap-offline=1
// ?ap-device=se&ap-locale=ar&ap-clock=test
import {
  colourFilters,
  devices,
  isAndroid,
  isSpot,
  locales,
  places,
  timeZones,
  usualDevice,
} from '../views/devices.js';
import { installClock, installLocale, installTimeZone } from './locale.js';
import { keepCanvas } from '../board/keep-canvas.js';
import { installLocation } from './location.js';
import { installNetwork } from './network.js';
import { installSlowMotion } from '../views/slow-motion.js';
import { options, optionValue } from '../views/options.js';

// UIKit's content size categories with React Native's scale for each.
export const textSizes = {
  XS: 0.823,
  S: 0.882,
  M: 0.941,
  L: 1,
  XL: 1.118,
  XXL: 1.235,
  XXXL: 1.353,
  AXM: 1.786,
  AXL: 2.143,
  AXXL: 2.643,
  AXXXL: 3.143,
  AXXXXL: 3.571,
};
const usual = {
  scheme: 'auto',
  text: 'L',
  motion: 'auto',
  offline: false,
  device: usualDevice,
  locale: 'auto',
  clock: 'real',
  zone: 'auto',
  contrast: 'auto',
  transparency: 'auto',
  glass: 'clear',
  tint: 92,
  filter: 'none',
  borders: false,
  slow: false,
  slowmo: false,
  location: 'browser',
  ...Object.fromEntries(Object.entries(options).map(([key, { usual }]) => [key, usual])),
};

export function clean(values) {
  const all = { ...usual, ...values };
  const { scheme, text, motion, device, locale, clock, zone, filter, location } = all;
  const on = (value) => value === true || value === '1';
  return {
    scheme: ['light', 'dark'].includes(scheme) ? scheme : 'auto',
    text: Object.hasOwn(textSizes, text) ? text : 'L',
    motion: motion === 'reduce' ? 'reduce' : 'auto',
    offline: on(all.offline),
    device: Object.hasOwn(devices, device) || isAndroid(device) ? device : usualDevice,
    locale: Object.hasOwn(locales, locale) ? locale : 'auto',
    clock: clock === 'test' ? 'test' : 'real',
    zone: Object.hasOwn(timeZones, zone) ? zone : 'auto',
    contrast: all.contrast === 'more' ? 'more' : 'auto',
    transparency: all.transparency === 'reduce' ? 'reduce' : 'auto',
    glass: all.glass === 'tinted' ? 'tinted' : 'clear',
    tint: /^\d{1,3}$/.test(all.tint) && all.tint <= 100 ? Number(all.tint) : usual.tint,
    filter: Object.hasOwn(colourFilters, filter) ? filter : 'none',
    borders: on(all.borders),
    slow: on(all.slow),
    slowmo: on(all.slowmo),
    location:
      location === 'off' || Object.hasOwn(places, location) || isSpot(location) ? location : 'browser',
    ...Object.fromEntries(Object.entries(options).map(([key, option]) => [key, optionValue(option, all[key])])),
  };
}

const scheme = /\(\s*prefers-color-scheme\s*:\s*(light|dark)\s*\)/gi;
const motion = /\(\s*prefers-reduced-motion\s*(?::\s*(reduce|no-preference)\s*)?\)/gi;
const transparency = /\(\s*prefers-reduced-transparency\s*(?::\s*(reduce|no-preference)\s*)?\)/gi;
const contrast = /\(\s*prefers-contrast\s*(?::\s*([a-z-]+)\s*)?\)/gi;
const answer = (yes) => (yes ? '(min-width: 0px)' : '(min-width: 999999px)');
// The same query with the chosen values filled in.
export function resolveQuery(query, state) {
  if (state.scheme !== 'auto')
    query = query.replace(scheme, (_, v) => answer(v.toLowerCase() === state.scheme));
  if (state.motion === 'reduce')
    query = query.replace(motion, (_, v) => answer(v?.toLowerCase() !== 'no-preference'));
  if (state.transparency === 'reduce')
    query = query.replace(transparency, (_, v) => answer(v?.toLowerCase() !== 'no-preference'));
  if (state.contrast === 'more')
    query = query.replace(contrast, (_, v) => answer(!v || v.toLowerCase() === 'more'));
  return query;
}
const follows = (query) =>
  /prefers-(?:color-scheme|reduced-motion|reduced-transparency|contrast)/i.test(query);

function readAddress() {
  const query = new URLSearchParams(location.search);
  return clean(
    Object.fromEntries(
      Object.keys(usual)
        .filter((key) => query.has('ap-' + key))
        .map((key) => [key, query.get('ap-' + key)]),
    ),
  );
}

export function createSettings(view = window) {
  keepCanvas(view);
  let state = readAddress();
  if (state.locale !== 'auto') installLocale(view, state.locale);
  if (state.zone !== 'auto') installTimeZone(view, state.zone);
  if (state.clock === 'test') installClock(view);
  const listeners = new Set();
  const network = installNetwork(view, state);
  const location = installLocation(view, state.location, () => state);
  const views = new Set();
  // The app opens at its usual speed. It is slow from the first touch.
  const slowMotion = installSlowMotion(view);
  const touched = () => slowMotion.set(state.slowmo);
  for (const type of ['pointerdown', 'keydown', 'wheel'])
    view.addEventListener(type, touched, { capture: true, once: true, passive: true });

  // Give a document's scripts and styles the chosen values. Widgets inside the
  // app have documents of their own.
  function adopt(target) {
    if (!target || [...views].some((item) => item.view === target)) return;
    const native = target.matchMedia.bind(target);
    const queries = new Map();
    target.matchMedia = (text) => {
      const query = String(text);
      if (!follows(query)) return native(query);
      let item = queries.get(query);
      if (!item) queries.set(query, (item = createQuery(target, native, query, () => state)));
      return item.list;
    };
    const original = new WeakMap();
    function restyle(rules) {
      for (const rule of rules) {
        if (rule.media && 'conditionText' in rule) {
          const text = original.get(rule) ?? rule.media.mediaText;
          if (follows(text)) {
            original.set(rule, text);
            const next = resolveQuery(text, state);
            if (rule.media.mediaText !== next) rule.media.mediaText = next;
          }
        }
        if (rule.cssRules?.length) restyle(rule.cssRules);
      }
    }
    const styles = () => {
      for (const sheet of target.document.styleSheets) {
        try {
          restyle(sheet.cssRules);
        } catch {
          // Another origin's style sheet cannot be read.
        }
      }
    };
    const forced = () =>
      ['scheme', 'motion', 'contrast', 'transparency'].some((key) => state[key] !== 'auto');
    const late = () => forced() && styles();
    const observer = new target.MutationObserver(late);
    if (target.document.head) observer.observe(target.document.head, { childList: true, subtree: true });
    target.document.addEventListener('load', late, true);
    const item = {
      view: target,
      update() {
        target.document.documentElement.style.colorScheme = state.scheme === 'auto' ? '' : state.scheme;
        styles();
        for (const query of queries.values()) query.update();
      },
    };
    views.add(item);
    if (target !== view) {
      network.adopt(target);
      target.addEventListener('pagehide', () => views.delete(item));
    }
    if (forced()) item.update();
  }
  adopt(view);

  const publish = () => {
    // UIKitWeb reads this at the start and on the event.
    view.document.documentElement.dataset.dynamicType = state.text;
    // Style sheets which set a size of their own multiply it by this.
    view.document.documentElement.style.setProperty('--ap-text', textSizes[state.text]);
    const { dataset } = view.document.documentElement;
    dataset.glass = state.glass;
    view.document.documentElement.style.setProperty('--ap-tint-amount', state.tint + '%');
    dataset.borders = state.borders;
    // The style sheets read these.
    for (const key of ['island', 'keys', 'swell', 'tabs', 'rim', 'back']) dataset[key] = state[key];
    paintFilter(view.document, state.filter);
  };
  publish();
  return {
    network,
    // Where the phone says it is: a place, null when it may not say, or
    // undefined when that is up to the browser.
    place: () => location.get(),
    // The whole phone asks somebody before an app is told.
    guardPlace: (ask) => location.guard(ask),
    adopt,
    get: () => ({ ...state }),
    fontScale: () => textSizes[state.text],
    set(changes) {
      // The app would have to start again for another language, clock or zone.
      const { locale, clock, zone } = state;
      const next = { ...clean({ ...state, ...changes }), locale, clock, zone };
      if (Object.keys(next).every((key) => next[key] === state[key])) return;
      const text = next.text !== state.text;
      state = next;
      network.set(state);
      location.set(state.location);
      if (view.document.readyState === 'complete' || !state.slowmo) slowMotion.set(state.slowmo);
      for (const item of views) item.update();
      publish();
      if (text) view.dispatchEvent(new Event('dynamictypechange'));
      for (const listener of [...listeners]) listener(state);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

// Shows the whole phone in other colours.
function paintFilter(document, name) {
  const id = 'ap-colour-filter';
  document.getElementById(id)?.closest('svg').remove();
  const page = document.documentElement;
  page.style.filter = name === 'none' ? '' : `url(#${id})`;
  if (name === 'none') return;
  const rows = colourFilters[name][1];
  const values = [0, 3, 6].map((at) => rows.slice(at, at + 3).join(' ') + ' 0 0').join(' ') + ' 0 0 0 1 0';
  const box = document.createElement('div');
  box.innerHTML = `<svg width="0" height="0" aria-hidden="true" style="position:fixed"><filter id="${id}" x="0" y="0" width="1" height="1"><feColorMatrix values="${values}"/></filter></svg>`;
  page.append(box.firstChild);
}

// A MediaQueryList which follows the settings as well as the browser.
function createQuery(view, native, query, state) {
  let source, matches;
  const list = new view.EventTarget();
  // An app can ask whether it is a real one, as Compose does.
  Object.setPrototypeOf(list, view.MediaQueryList.prototype);
  const update = () => {
    source?.removeEventListener('change', update);
    source = native(resolveQuery(query, state()));
    source.addEventListener('change', update);
    const before = matches;
    matches = source.matches;
    if (before === undefined || before === matches) return;
    const event = new view.MediaQueryListEvent('change', { matches, media: query });
    list.dispatchEvent(event);
    list.onchange?.call(list, event);
  };
  Object.defineProperties(list, {
    matches: { get: () => matches },
    media: { value: query },
    onchange: { value: null, writable: true },
    addListener: { value: (fn) => fn && list.addEventListener('change', fn) },
    removeListener: { value: (fn) => fn && list.removeEventListener('change', fn) },
  });
  update();
  return { list, update };
}
