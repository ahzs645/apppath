// Settings for the pages around each app: the React Native host, and the
// device layer with its styles. The site build and the hot reload server
// share them.
import * as icons from 'lucide-react';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
const names =
  'Album ArrowLeft ArrowUpRight BookOpen Camera Check ChevronRight CirclePlus Ellipsis Heart House Layers Library Pencil RefreshCw Search Settings SlidersHorizontal X Compass Map Grid2x2 Bookmark LocateFixed Plus Info ChevronDown Ruler Route List Folder Bus Utensils Trees Zap Mountain School Wind Sun Droplet Globe Minus MapPin Download ChartBar Share Navigation Scan Crosshair Circle SquareParking CircleX Trash2 Clock Star Footprints Image Inbox HardDrive CloudRain Building2'.split(
    ' ',
  );
import { symbols } from './symbols.js';
const iconNames = [...new Set([...names, ...Object.values(symbols)])];
for (const name of iconNames) if (!icons[name]) throw Error('Missing Lucide icon ' + name);
export const iconData = Object.fromEntries(
  iconNames.map((name) => [name, renderToStaticMarkup(createElement(icons[name], { size: 72 }))]),
);
import { readFileSync as read } from 'node:fs';
import { resolve } from 'node:path';

// Parts which React Native Web draws like Android, or not at all. Its own
// lists use them too, so its files are replaced and not only its exports.
const iosControls = {
  name: 'ios-controls',
  setup(b) {
    b.onResolve({ filter: /\/(ActivityIndicator|Button|RefreshControl|Switch)$/ }, ({ path, importer }) => {
      if (/[\\/]react-native-web[\\/]/.test(importer))
        return { path: resolve('scripts/apps/controls/native', path.split('/').at(-1) + '.jsx') };
    });
  },
};
const uikitWeb = {
  name: 'uikitweb',
  setup(b) {
    b.onResolve({ filter: /^react-native-web$/ }, ({ importer }) => {
      if (!importer.endsWith('/uikit.jsx')) return { path: resolve('scripts/apps/uikit.jsx') };
    });
  },
};

export function hostBundle(mode, { development = false } = {}) {
  const op = mode === 'peach',
    kit = mode === 'uikit';
  return {
    entryPoints: ['scripts/apps/host.jsx'],
    format: 'iife',
    bundle: true,
    jsx: 'automatic',
    minify: !development,
    define: {
      global: 'globalThis',
      ICON_DATA: JSON.stringify(iconData),
      PEACH: String(op),
      'process.env.NODE_ENV': development ? '"development"' : '"production"',
    },
    plugins: op
      ? [
          {
            name: 'peach',
            setup(b) {
              b.onResolve(
                { filter: /^(react|react\/jsx-runtime|react-native-web|react-dom|react-dom\/client)$/ },
                ({ path }) => ({ path, namespace: 'op' }),
              );
              b.onLoad({ filter: /.*/, namespace: 'op' }, ({ path }) => ({
                contents:
                  'module.exports=globalThis.__OPENPEACH_HOST_MODULES__[' +
                  JSON.stringify(path === 'react-native-web' ? 'react-native' : path) +
                  ']||{}',
              }));
            },
          },
        ]
      : [iosControls, ...(kit ? [uikitWeb] : [])],
  };
}

export const deviceBundle = {
  entryPoints: ['scripts/apps/controls/device.js'],
  bundle: true,
  target: 'es2022',
  format: 'iife',
  globalName: 'AppPathDevice',
  // The sheets of the system bring their style with them. See system/sheet.js.
  loader: { '.css': 'text' },
  minify: true,
};
const styles = [
  'controls/typography',
  'controls/material',
  'controls/device',
  'controls/keyboard',
  'controls/inset',
  'controls/presentation',
  'controls/pg-lists',
  'controls/glass-optics',
];
export const deviceStyles = () =>
  styles.map((name) => read('scripts/apps/' + name + '.css', 'utf8')).join('\n');
export const glassStyles = () =>
  read('scripts/apps/glass.css', 'utf8') + '\n' + read('scripts/apps/controls/controls.css', 'utf8');
