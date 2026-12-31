// The apps on the phone. One with a `url` runs in a frame of its own, as it does in
// the viewer. The rest are parts of the phone.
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
  },
  tcger: {
    name: 'TCGer',
    url: '../tcger-ios/',
    swift: 'TCGer',
    uses: ['camera', 'photos', 'notifications'],
    words: 'cards collection binder',
  },
  camera: { name: 'Camera', View: Camera, dark: true, words: 'photo video' },
  photos: { name: 'Photos', View: Photos, words: 'pictures library' },
  clock: { name: 'Clock', View: Clock, dark: true, words: 'alarm timer stopwatch world' },
  notes: { name: 'Notes', View: Notes, words: 'write text' },
  settings: { name: 'Settings', View: Settings, words: 'preferences options' },
  controls: {
    name: 'Controls',
    url: './controls.html',
    uses: ['camera', 'photos', 'location', 'notifications', 'face'],
    words: 'buttons sheets keyboard menus haptics react native swiftui',
  },
  expo: {
    name: 'Expo',
    View: Expo,
    uses: ['camera', 'photos', 'location', 'notifications', 'face'],
    words: 'metro develop server',
  },
};
for (const [id, app] of Object.entries(apps)) app.id = id;
export const homeApps = ['photos', 'clock', 'notes', 'controls', 'expo'];
export const dockApps = ['pgmaps', 'tcger', 'camera', 'settings'];
export const nameOf = (id) => apps[id].full || apps[id].name;
