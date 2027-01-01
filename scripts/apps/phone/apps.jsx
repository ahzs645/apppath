// The apps on the phone. One with a `url` runs in a frame of its own, as it does in
// the viewer. The rest are parts of the phone. `group` is its place in the App Library.
import { Camera } from './apps/camera.jsx';
import { Clock } from './apps/clock.jsx';
import { Expo } from './apps/expo.jsx';
import { Notes } from './apps/notes.jsx';
import { Photos } from './apps/photos.jsx';
import { Settings } from './apps/settings.jsx';

export const apps = {
  pgmaps: {
    name: 'PGMaps',
    full: 'PGMaps Field',
    url: '../pgmaps-uikit/?page=explore',
    swift: 'PGMaps',
    uses: ['location', 'camera', 'photos', 'notifications', 'face'],
    words: 'map trails transit campus',
    group: 'Travel',
  },
  tcger: {
    name: 'TCGer',
    url: '../tcger-ios/',
    swift: 'TCGer',
    uses: ['camera', 'photos', 'notifications'],
    words: 'cards collection binder',
    group: 'Entertainment',
    tint: '#007aff',
  },
  camera: { name: 'Camera', View: Camera, dark: true, words: 'photo video', group: 'Utilities' },
  photos: { name: 'Photos', View: Photos, words: 'pictures library', group: 'Creativity', tint: '#007aff' },
  clock: {
    name: 'Clock',
    View: Clock,
    dark: true,
    words: 'alarm timer stopwatch world',
    group: 'Utilities',
    tint: '#d97a00',
  },
  notes: { name: 'Notes', View: Notes, words: 'write text', group: 'Creativity', tint: '#a87900' },
  settings: { name: 'Settings', View: Settings, words: 'preferences options', group: 'Utilities' },
  controls: {
    name: 'Controls',
    url: './controls.html',
    uses: ['camera', 'photos', 'location', 'notifications', 'face'],
    words: 'buttons sheets keyboard menus haptics react native swiftui',
    group: 'Utilities',
  },
  expo: {
    name: 'Expo',
    View: Expo,
    uses: ['camera', 'photos', 'location', 'notifications', 'face'],
    words: 'metro develop server',
    group: 'Utilities',
  },
};
for (const [id, app] of Object.entries(apps)) app.id = id;
// An icon in the dock has no room to become a widget, so TCGer's is on the page.
export const homeApps = ['photos', 'tcger', 'clock', 'notes', 'controls', 'expo'];
export const dockApps = ['pgmaps', 'camera', 'settings'];
export const nameOf = (id) => apps[id].full || apps[id].name;
