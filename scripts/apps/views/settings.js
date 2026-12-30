// The phone's settings as the viewer keeps them: in the page's own address, so
// a copied link opens the phone the same way.
import { deviceOf, devices, locales, usualDevice } from './devices.js';

export const textSizes = [
  ['XS', 'Extra small'],
  ['S', 'Small'],
  ['M', 'Medium'],
  ['L', 'Large (usual)'],
  ['XL', 'Extra large'],
  ['XXL', 'Extra extra large'],
  ['XXXL', 'Largest without accessibility sizes'],
  ['AXM', 'Accessibility medium'],
  ['AXL', 'Accessibility large'],
  ['AXXL', 'Accessibility extra large'],
  ['AXXXL', 'Accessibility extra extra large'],
  ['AXXXXL', 'Accessibility largest'],
];
export const usual = {
  scheme: 'auto',
  text: 'L',
  motion: 'auto',
  turn: 'portrait',
  offline: false,
  device: usualDevice,
  locale: 'auto',
  clock: 'real',
};
// The app has to start again for these.
export const atStart = ['locale', 'clock'];
const choices = {
  scheme: ['light', 'dark'],
  text: textSizes.map(([id]) => id),
  motion: ['reduce'],
  turn: ['landscape'],
  device: Object.keys(devices),
  locale: Object.keys(locales),
  clock: ['test'],
};

export function readSettings(query) {
  const settings = { ...usual };
  for (const [key, allowed] of Object.entries(choices))
    if (allowed.includes(query.get(key))) settings[key] = query.get(key);
  settings.offline = query.get('offline') === '1';
  return settings;
}

// Only what differs from a usual phone goes into an address.
export function writeSettings(query, settings, prefix = '') {
  for (const key of Object.keys(usual)) {
    if (settings[key] === usual[key]) query.delete(prefix + key);
    else query.set(prefix + key, settings[key] === true ? '1' : settings[key]);
  }
}

// The app reads these before it starts.
export function phoneAddress(row, settings, renderer, base = location.href) {
  const url = new URL(row.url, base);
  if (renderer === 'skia') url.searchParams.set('ap-renderer', 'skia');
  writeSettings(url.searchParams, { ...settings, turn: usual.turn }, 'ap-');
  return url.href;
}
export function phoneSize({ turn, device }) {
  const [width, height] = deviceOf(device).size;
  return turn === 'landscape' ? [height, width] : [width, height];
}

export const describeSettings = (settings) =>
  [
    settings.device !== usualDevice && deviceOf(settings.device).name,
    { light: 'Light', dark: 'Dark' }[settings.scheme],
    settings.text !== 'L' && 'Text ' + settings.text,
    settings.motion === 'reduce' && 'Reduce Motion',
    settings.turn === 'landscape' && 'Landscape',
    settings.locale !== 'auto' && locales[settings.locale],
    settings.clock === 'test' && '9:41',
    settings.offline && 'Offline',
  ]
    .filter(Boolean)
    .join(', ') || 'Usual settings';
