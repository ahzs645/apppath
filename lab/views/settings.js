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
import { options, sayOption } from './options.js';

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
// Every setting of the phone, once. The page, its address, the agent's tools and
// the table in TOOLS.md are made from this list.
//   usual    what a phone has before you change anything
//   values   what it can be. For a number, the least and the most
//   words    what it is, for a person and for an agent
//   held     about how you hold the phone, so the app is not told
//   viewer   only for looking, so an agent has no use for it
//   also     other values that are fine
// The rest of them, about how the phone behaves, are in options.js.
const onOff = (words) => ({ usual: false, values: [false, true], words });
export const list = {
  scheme: { usual: 'auto', values: ['auto', 'light', 'dark'], words: 'Appearance' },
  text: { usual: 'L', values: textSizes.map(([id]) => id), words: 'Text size. L is the usual one' },
  motion: { usual: 'auto', values: ['auto', 'reduce'], words: 'Reduce Motion' },
  turn: { usual: 'portrait', values: ['portrait', 'landscape'], words: 'How the phone is held', held: true },
  offline: onOff('No connection'),
  device: {
    usual: usualDevice,
    values: [...Object.keys(devices), ...Object.keys(androids)],
    words: 'Which phone. The Android ones are only for the Android app, and the iPhones for the rest',
  },
  locale: {
    usual: 'auto',
    values: ['auto', ...Object.keys(locales)],
    words: 'Language and region. rtl turns the layout around in English',
  },
  clock: { usual: 'real', values: ['real', 'test'], words: 'test starts at 9:41 each time' },
  zone: { usual: 'auto', values: ['auto', ...Object.keys(timeZones)], words: 'Time zone' },
  hinge: {
    usual: 180,
    range: [0, 180],
    words: 'iPhone Duo only. Its angle: 0 is closed, 120 partly open, 180 open',
    held: true,
  },
  look: { usual: 'flat', values: ['flat', '3d'], words: 'How the phone is drawn', held: true, viewer: true },
  contrast: { usual: 'auto', values: ['auto', 'more'], words: 'Increase Contrast' },
  transparency: { usual: 'auto', values: ['auto', 'reduce'], words: 'Reduce Transparency' },
  glass: { usual: 'clear', values: ['clear', 'tinted'], words: 'The look of Liquid Glass' },
  tint: { usual: 92, range: [0, 100], words: 'How much tinted glass covers, in percent' },
  filter: {
    usual: 'none',
    values: ['none', ...Object.keys(colourFilters)],
    words: 'Greys, or colours as people with a kind of colour blindness see them',
  },
  borders: onOff('Outline each part of the screen'),
  slow: onOff('A slow connection: each request waits 1.5 seconds more'),
  slowmo: onOff('Slow Animations: the app moves at a tenth of its speed, from the first touch on'),
  location: {
    usual: 'browser',
    values: ['browser', 'off', ...Object.keys(places)],
    also: isSpot,
    words:
      'Where the phone says it is, by name or as latitude,longitude. off refuses the app, browser leaves it to the browser. walk and drive move',
  },
  ...options,
};
const each = (part) => Object.fromEntries(Object.entries(list).map(([key, item]) => [key, part(item)]));
export const usual = each((item) => item.usual);
const held = Object.keys(list).filter((key) => list[key].held);

/** What a text means for a setting, or undefined if the setting cannot be that. */
function valueOf({ usual, values, range, also }, text) {
  if (range) return /^\d{1,3}$/.test(text) ? Math.max(range[0], Math.min(range[1], Number(text))) : undefined;
  if (typeof usual === 'boolean') return text === '1' ? true : undefined;
  return values.includes(text) || also?.(text) ? text : undefined;
}
export function readSettings(query) {
  const settings = { ...usual };
  for (const [key, item] of Object.entries(list)) {
    const value = valueOf(item, query.get(key));
    if (value !== undefined) settings[key] = value;
  }
  return settings;
}

/** The settings as an agent's tool takes them. */
export const settingsForAgent = () =>
  Object.fromEntries(
    Object.entries(list)
      .filter(([, item]) => !item.viewer)
      .map(([key, { usual, values, range, also, words }]) => [
        key,
        range
          ? { type: 'integer', minimum: range[0], maximum: range[1], description: words }
          : typeof usual === 'boolean'
            ? { type: 'boolean', description: words }
            : also
              ? { type: 'string', description: `${words}. Names: ${values.join(', ')}` }
              : { type: 'string', enum: values, description: words },
      ]),
  );
export const canBe = (key, value) => list[key].values?.includes(value) || !!list[key].also?.(value);

/** The table of the guide. `test/views.test.js` checks that the guide has it. */
export const settingsTable = () => [
  '| In the address | What it is | Usual | It can be |',
  ...Object.entries(list).map(([key, { usual, values, range, also, words }]) => {
    const say = (value) => '`' + (value === true ? 1 : value === false ? 0 : value) + '`';
    const can = range
      ? `${range[0]} to ${range[1]}`
      : values
          .filter((v) => v !== usual)
          .map(say)
          .join(', ');
    return `| \`${key}\` | ${words} | ${say(usual)} | ${can}${also ? ', or a place such as `53.9169,-122.7494`' : ''} |`;
  }),
];

// TCGer's Android app is on an Android phone and the others on an iPhone.
export const fitsApp = (device, { app }) => isAndroid(device) === (app === 'Android');

// Settings that do nothing in an app, each with the reason. The rest were tried in each app.
const instant = (words) => 'The instant preview ' + words;
const noBars = instant('has the bars and the keyboard of its own engine');
const noHardware = instant('has no camera, Face ID or permissions');
const ignoredByInstant = {
  renderer: instant('is always one picture'),
  slowmo: instant('has no animations'),
  location: instant('does not ask where the phone is'),
  banner: instant('has no notifications'),
  ...Object.fromEntries(['island', 'keys', 'swell', 'tabs', 'rim', 'back'].map((key) => [key, noBars])),
  ...Object.fromEntries(
    ['camera', 'scene', 'face', 'pick', 'ask', 'accuracy', 'pace'].map((key) => [key, noHardware]),
  ),
};
const ignoredByOthers = { ios: 'Only the instant preview can change its iOS' };
const ownSymbols = 'These screens have their symbols and letters inside of them';
const ignoredByCompiled = {
  ...ignoredByOthers,
  symbols: ownSymbols,
  fonts: ownSymbols,
  zone: 'The dates in these TCGer screens are fixed texts',
};
/** The settings that the app of a view does not use, as `{ name: reason }`. */
export const ignoredBy = ({ url = '' } = {}) =>
  ({ instant: ignoredByInstant, 'tcger-ios': ignoredByCompiled })[/(?:^|\/)lab\/([^/]+)\//.exec(url)?.[1]] ||
  ignoredByOthers;

export const usualFor = ({ app }) => (app === 'Android' ? usualAndroid : usualDevice);

// An iPhone starts an app again for another language, clock or time zone, and
// when it gives or takes away the right to know where the phone is.
export function startsAgain(before, after) {
  const knows = ({ location }) => (['browser', 'off'].includes(location) ? location : 'a place');
  return (
    ['locale', 'clock', 'zone', 'ios'].some((key) => before[key] !== after[key]) ||
    knows(before) !== knows(after)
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
  // On your own computer the last commit can be on the phone instead of your files.
  if (row.code === 'commit' || globalThis.appPathWorkspace?.shows?.(row) === 'commit')
    url.searchParams.set('ap-code', 'commit');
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
    ...Object.entries(options).map(
      ([key, option]) =>
        settings[key] !== option.usual && `${option.title}: ${sayOption(option, settings[key])}`,
    ),
    settings.slow && 'Slow connection',
    settings.slowmo && 'Slow Animations',
    settings.offline && 'Offline',
  ]
    .filter(Boolean)
    .join(', ') || 'Usual settings';
