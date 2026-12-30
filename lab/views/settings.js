// The phone's settings as the viewer keeps them: in the page's own address, so
// a copied link opens the phone the same way.
import {
  androids,
  colourFilters,
  deviceOf,
  devices,
  isAndroid,
  isSpot,
  locales,
  places,
  timeZones,
  usualAndroid,
  usualDevice,
} from './devices.js';
import { postureOf, usesCover } from './fold.js';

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
  zone: 'auto',
  hinge: 180,
  look: 'flat',
  contrast: 'auto',
  transparency: 'auto',
  glass: 'clear',
  // How much of the tint covers what is behind, in percent.
  tint: 92,
  filter: 'none',
  borders: false,
  slow: false,
  location: 'browser',
};
// These are about how you hold the phone. The app only sees its screen's size.
const held = ['turn', 'hinge', 'look'];
const choices = {
  scheme: ['light', 'dark'],
  text: textSizes.map(([id]) => id),
  motion: ['reduce'],
  turn: ['landscape'],
  look: ['3d'],
  device: [...Object.keys(devices), ...Object.keys(androids)],
  locale: Object.keys(locales),
  clock: ['test'],
  zone: Object.keys(timeZones),
  contrast: ['more'],
  transparency: ['reduce'],
  glass: ['tinted'],
  filter: Object.keys(colourFilters),
  location: ['off', ...Object.keys(places)],
};

export function readSettings(query) {
  const settings = { ...usual };
  for (const [key, allowed] of Object.entries(choices))
    if (allowed.includes(query.get(key))) settings[key] = query.get(key);
  for (const key of ['offline', 'slow', 'borders']) settings[key] = query.get(key) === '1';
  if (isSpot(query.get('location'))) settings.location = query.get('location');
  for (const [key, most] of [
    ['hinge', 180],
    ['tint', 100],
  ])
    if (/^\d{1,3}$/.test(query.get(key))) settings[key] = Math.min(most, Number(query.get(key)));
  return settings;
}

// TCGer's Android app is on an Android phone and the others on an iPhone.
export const fitsApp = (device, { app }) => isAndroid(device) === (app === 'Android');
export const usualFor = ({ app }) => (app === 'Android' ? usualAndroid : usualDevice);

// An iPhone starts an app again for another language, clock or time zone, and
// when it gives or takes away the right to know where the phone is.
export function startsAgain(before, after) {
  const knows = ({ location }) => (['browser', 'off'].includes(location) ? location : 'a place');
  return (
    ['locale', 'clock', 'zone'].some((key) => before[key] !== after[key]) || knows(before) !== knows(after)
  );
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
  const seen = { ...settings, ...Object.fromEntries(held.map((key) => [key, usual[key]])) };
  writeSettings(url.searchParams, seen, 'ap-');
  return url.href;
}
export function phoneSize({ turn, device, hinge = usual.hinge }) {
  const { size, screens } = deviceOf(device);
  const [width, height] = size || (usesCover(hinge) ? screens.cover : screens.inner).size;
  return turn === 'landscape' ? [height, width] : [width, height];
}

export const describeSettings = (settings) =>
  [
    settings.device !== usualDevice && deviceOf(settings.device).name,
    deviceOf(settings.device).screens &&
      { closed: 'Closed', partial: settings.hinge + '° open', open: 'Open' }[postureOf(settings.hinge)],
    { light: 'Light', dark: 'Dark' }[settings.scheme],
    settings.text !== 'L' && 'Text ' + settings.text,
    settings.motion === 'reduce' && 'Reduce Motion',
    settings.turn === 'landscape' && 'Landscape',
    settings.look === '3d' && 'In 3D',
    settings.locale !== 'auto' && locales[settings.locale],
    settings.clock === 'test' && '9:41',
    settings.zone !== 'auto' && timeZones[settings.zone],
    settings.contrast === 'more' && 'Increase Contrast',
    settings.transparency === 'reduce' && 'Reduce Transparency',
    settings.glass === 'tinted' &&
      'Tinted glass' + (settings.tint === usual.tint ? '' : ' ' + settings.tint + '%'),
    settings.filter !== 'none' && colourFilters[settings.filter][0],
    settings.borders && 'Borders',
    settings.location === 'off' && 'No location',
    settings.location !== 'off' &&
      settings.location !== 'browser' &&
      (places[settings.location]?.[0] || settings.location),
    settings.slow && 'Slow connection',
    settings.offline && 'Offline',
  ]
    .filter(Boolean)
    .join(', ') || 'Usual settings';
