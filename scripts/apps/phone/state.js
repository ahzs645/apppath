// What the phone remembers between visits: permissions, notes, alarms, the wallpaper,
// the widgets, TCGer's binders and the notices that nobody has read. It stays in this browser.
import { useSyncExternalStore } from 'react';
import { usualPhone } from './options.js';
import { fromName, usualPapers } from './paper.js';

/** Icons and widgets as they are, dark, like clear glass, or in one colour. */
// `from` is where the colour comes from: the case, the wallpaper, or your own choice.
export const usualLook = { style: 'default', mode: 'auto', hue: 210, strength: 55, from: 'wallpaper' };

const key = 'apppath-phone';
// The widgets on the home screen, in order, the folders and apps between them, and the
// dock. Apps that are in neither list come after the first.
export const usualWidgets = () => ({
  home: [
    { id: 'clock', kind: 'clock', size: 'systemSmall', chosen: {} },
    { id: 'photos', kind: 'photos', size: 'systemSmall', chosen: {} },
  ],
  dock: ['pgmaps', 'camera', 'settings'].map((app) => ({ id: 'app-' + app, app })),
  // Apps without an icon. The App Library and Search still have them.
  removed: [],
  lockWidgets: [],
  controls: [],
});
const fresh = () => ({
  ...usualPhone,
  // The wallpapers, and the name of the one in use. See paper.js.
  papers: usualPapers(),
  paper: 'first',
  look: usualLook,
  dim: false,
  volume: 8,
  bright: 100,
  silent: false,
  large: false,
  permissions: {},
  quiet: false,
  notices: [],
  ...usualWidgets(),
  // The apps that open together in Split View, as [left, right].
  pairs: [],
  notes: [
    {
      id: 'welcome',
      text: 'Welcome to this phone\nIt runs in your browser.\n\nSwipe up from the bottom to go home, and hold there to see the open apps. Pull down from the top right for Control Centre and from the top left for your notices. Pull the home screen down to search.',
      changed: Date.now(),
    },
  ],
  cities: ['America/Vancouver', 'America/Toronto', 'Europe/London', 'Asia/Tokyo'],
  alarms: [{ id: 'morning', time: '07:30', label: 'Alarm', on: false }],
  expo: '',
  // The binders of TCGer, once you changed them, and which app you used when.
  tcger: undefined,
  uses: [],
});
function read() {
  try {
    const { wallpaper, ...saved } = JSON.parse(localStorage.getItem(key)) || {};
    // There was one wallpaper, by its name, before there were several.
    return { ...fresh(), ...(wallpaper && { papers: fromName(wallpaper) }), ...saved };
  } catch {
    return fresh();
  }
}
let state = read();
const listeners = new Set();
export const get = () => state;
export function set(changes) {
  state = { ...state, ...(typeof changes === 'function' ? changes(state) : changes) };
  try {
    localStorage.setItem(key, JSON.stringify(state));
  } catch {
    // Storage can be off or full. The phone then forgets when it closes.
  }
  listeners.forEach((listener) => listener());
}
// Another phone on this site can change them too.
addEventListener('storage', (event) => {
  if (event.key !== key) return;
  state = read();
  listeners.forEach((listener) => listener());
});
export const reset = () => set(fresh());
export const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
export const useStore = () => useSyncExternalStore(subscribe, get);

export const permissionOf = (app, kind) => state.permissions[app]?.[kind];
export const allow = (app, kind, answer) =>
  set(({ permissions }) => ({
    permissions: { ...permissions, [app]: { ...permissions[app], [kind]: answer } },
  }));
