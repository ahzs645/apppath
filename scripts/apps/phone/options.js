// Choices about the phone itself: its home screen, its open apps, its search and its
// lock screen. They are in Settings, in the same form as the ones of views/options.js.
const onOff = (title, usual = true, note) => ({ title, usual, note });
export const phoneOptions = {
  widgets: { group: 'Home Screen', ...onOff('Widgets') },
  labels: { group: 'Home Screen', ...onOff('Names under the icons') },
  badges: { group: 'Home Screen', ...onOff('Badges with the number of notices') },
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
  unlock: { group: 'Lock Screen', ...onOff('Open with Face ID') },
};
export const usualPhone = Object.fromEntries(
  Object.entries(phoneOptions).map(([key, { usual }]) => [key, usual]),
);
export const phoneGroups = [...new Set(Object.values(phoneOptions).map(({ group }) => group))];
