// Choices about the phone itself: its home screen, its open apps, its search and its
// lock screen. They are in Settings, in the same form as the ones of views/options.js.
const onOff = (title, usual = true, note) => ({ title, usual, note });
/** What a tinted home screen can take its colour from. A page cannot see the real case. */
export const caseColours = {
  black: '#2b2c30',
  white: '#e9e7e2',
  blue: '#4a78a8',
  green: '#5f7f62',
  orange: '#e0662d',
  pink: '#e39aa6',
  purple: '#8d7fb8',
  yellow: '#e6c65a',
};
export const phoneOptions = {
  widgets: { group: 'Home Screen', ...onOff('Widgets') },
  labels: { group: 'Home Screen', ...onOff('Names under the icons') },
  badges: { group: 'Home Screen', ...onOff('Badges with the number of notices') },
  learn: {
    group: 'Home Screen',
    ...onOff(
      'Learn which apps you use when',
      true,
      'For stacks that turn by themselves and for suggestions. It stays in this browser.',
    ),
  },
  case: {
    group: 'Home Screen',
    title: 'Colour of the case',
    usual: 'blue',
    values: Object.keys(caseColours),
    labels: Object.fromEntries(Object.keys(caseColours).map((id) => [id, id[0].toUpperCase() + id.slice(1)])),
  },
  hold: {
    group: 'Home Screen',
    title: 'Hold an icon for its menu',
    usual: 420,
    range: [200, 990],
    unit: 'ms',
  },
  gestures: {
    group: 'Opening and switching apps',
    ...onOff('Swipe up from the bottom', true, 'Off, the bar at the bottom is a button that goes home.'),
  },
  speed: {
    group: 'Opening and switching apps',
    title: 'Speed of the animation',
    usual: 100,
    range: [25, 300],
    unit: '%',
  },
  cards: {
    group: 'Opening and switching apps',
    title: 'Size of the cards',
    usual: 70,
    range: [45, 85],
    unit: '%',
  },
  keep: {
    group: 'Opening and switching apps',
    title: 'Apps that stay open',
    usual: (navigator.deviceMemory ?? 4) >= 8 ? 6 : 3,
    range: [1, 8],
    unit: 'apps',
    note: 'PGMaps takes about 240 MB while it is open, and TCGer about 35 MB.',
  },
  pull: { group: 'Search', ...onOff('Pull the home screen down to search') },
  suggest: { group: 'Search', ...onOff('Suggest apps before you write') },
  screens: { group: 'Search', ...onOff('Find screens inside PGMaps and TCGer') },
  lock: { group: 'Lock Screen', ...onOff('Start on the lock screen', false) },
  always: {
    group: 'Lock Screen',
    ...onOff(
      'Always On display',
      true,
      'On the iPhones that have it. Off, they turn black as the others do.',
    ),
  },
  unlock: { group: 'Lock Screen', ...onOff('Open with Face ID') },
  action: {
    group: 'Buttons',
    title: 'Action button',
    usual: 'silent',
    values: ['silent', 'torch', 'camera', 'shot', 'search', 'none'],
    labels: {
      silent: 'Silent Mode',
      torch: 'Torch',
      camera: 'Camera',
      shot: 'Screenshot',
      search: 'Search',
      none: 'Nothing',
    },
  },
  assist: {
    group: 'Buttons',
    ...onOff(
      'Buttons on the screen',
      false,
      'A round button that stays on top, with the volume, a screenshot, sleep and power. For a phone without a case round it.',
    ),
  },
};
export const usualPhone = Object.fromEntries(
  Object.entries(phoneOptions).map(([key, { usual }]) => [key, usual]),
);
export const phoneGroups = [...new Set(Object.values(phoneOptions).map(({ group }) => group))];
