// What the phone remembers between visits: permissions, notes, alarms, the wallpaper
// and the notices that nobody has read. It stays in this browser.
import { useSyncExternalStore } from 'react';
import { usualPhone } from './options.js';

const key = 'apppath-phone';
const fresh = () => ({
  ...usualPhone,
  wallpaper: 'dusk',
  permissions: {},
  quiet: false,
  notices: [],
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
});
function read() {
  try {
    return { ...fresh(), ...JSON.parse(localStorage.getItem(key)) };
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
