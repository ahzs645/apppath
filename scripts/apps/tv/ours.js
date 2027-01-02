// AppPath's own apps for a TV: the Home Screen and Settings. They speak to the page with links.
import home from './Home.swift';
import settings from './Settings.swift';
import { samples } from './samples.js';

const trails = { name: 'Trails', icon: ['figure.hiking', '3ddc84', '147a35'] };
export const ours = {
  home: { name: 'Home Screen, by AppPath', tv: {} },
  settings: {
    name: 'Settings, by AppPath',
    title: 'Settings',
    tv: {},
    icon: ['gearshape.fill', '9a9aa0', '6e6e75'],
  },
};
/** What the Home Screen shows, in its order. */
export const onHome = Object.entries({ settings: ours.settings, trails, ...samples }).filter(
  ([id, one]) => one.icon && (id === 'trails' || one.tv),
);

/** The files of one, and what its app cannot ask the TV. */
export function readOurs(id, { settings: chosen, locale = '', from }) {
  const words =
    id === 'home'
      ? [
          ...onHome.map(([id, { name, title = name, icon }]) => 'app=' + [id, title, ...icon].join('|')),
          ...(from ? ['from=' + from] : []),
        ]
      : Object.entries({ ...chosen, locale }).map((pair) => pair.join('='));
  const open = id === 'home' ? 'Home.swift' : 'Settings.swift';
  return { files: { [open]: id === 'home' ? home : settings }, open, arguments: words };
}
