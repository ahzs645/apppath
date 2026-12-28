import * as icons from 'lucide-react';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
const names =
  'Album ArrowLeft ArrowUpRight BookOpen Camera Check ChevronRight CirclePlus Ellipsis Heart House Layers Library Pencil RefreshCw Search Settings SlidersHorizontal X Compass Map Grid2x2 Bookmark LocateFixed Plus Info ChevronDown Ruler Route List Folder Bus Utensils Trees Zap Mountain School Wind Sun Droplet Globe Minus MapPin Download ChartBar Share Navigation Scan Crosshair Circle SquareParking CircleX Trash2 Clock Star Footprints Image Inbox HardDrive CloudRain Building2'.split(
    ' ',
  );
const iconData = Object.fromEntries(
  names.map((name) => [name, renderToStaticMarkup(createElement(icons[name], { size: 72 }))]),
);
import { build } from 'esbuild';
import { resolve } from 'node:path';
import { readFileSync as read, writeFileSync as write, copyFileSync as cp, mkdirSync } from 'node:fs';
const base = 'dist/pages/lab',
  shared = base + '/mobile';
mkdirSync(shared, { recursive: true });
for (const file of ['sql-wasm.js', 'sql-wasm.wasm', 'maplibre-gl.js', 'maplibre-gl.css']) {
  cp(
    'scripts/apps/node_modules/' + (file.startsWith('sql') ? 'sql.js' : 'maplibre-gl') + '/dist/' + file,
    shared + '/' + file,
  );
}
cp('scripts/apps/uikit-boot.js', shared + '/uikit-boot.js');
for (const mode of ['uikit', 'web', 'peach']) {
  const op = mode === 'peach',
    kit = mode === 'uikit';
  await build({
    entryPoints: ['scripts/apps/host.jsx'],
    outfile: shared + '/' + mode + '.js',
    format: 'iife',
    bundle: true,
    jsx: 'automatic',
    minify: true,
    define: {
      global: 'globalThis',
      ICON_DATA: JSON.stringify(iconData),
      PEACH: String(op),
      'process.env.NODE_ENV': '"production"',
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
      : kit
        ? [
            {
              name: 'uikitweb',
              setup(b) {
                b.onResolve({ filter: /^react-native-web$/ }, ({ importer }) => {
                  if (!importer.endsWith('/uikit.jsx')) return { path: resolve('scripts/apps/uikit.jsx') };
                });
              },
            },
          ]
        : [],
  });
  for (const app of ['tcger', 'pgmaps']) {
    const target = base + '/' + app + '-' + mode;
    mkdirSync(target, { recursive: true });
    const tags =
      '<link rel="stylesheet" href="../material.css"><link rel="stylesheet" href="../mobile/glass.css"><script>window.mobileBase=new URL("../' +
      app +
      '-web/",location.href).href</script>' +
      (app === 'pgmaps'
        ? '<script src="../mobile/sql-wasm.js"></script>' +
          '<link rel="stylesheet" href="../mobile/maplibre-gl.css"><script src="../mobile/maplibre-gl.js"></script>'
        : '') +
      (kit
        ? '<div id="status" role="status">Starting UIKitWeb…</div><script type="module" src="../mobile/uikit-boot.js"></script>'
        : '<script src="../mobile/' + mode + '.js"></script>');
    let html =
      '<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
      app +
      ' · Mobile</title><div id="mobile"></div>' +
      tags +
      (kit ? '' : '<script src="bundle.js"></script>');
    if (op) {
      html = read('dist/pages/pgmaps/index.html', 'utf8')
        .replaceAll('./assets/browser-runtime', '../../pgmaps/assets/browser-runtime')
        .replace('"baseUrl":"./"', '"baseUrl":"../../pgmaps/"')
        .replace(/"appBundle":"[^"]+"/, '"appBundle":"../lab/' + app + '-web/bundle.js"')
        .replaceAll('PGMaps Field', app === 'tcger' ? 'TCGer' : 'PGMaps Field');
      html = html.replace(/(<script src="[^"]+browser-runtime[^"]+"><\/script>)/, '$1' + tags);
    }
    if (app === 'tcger')
      html = html.replace(
        /<meta charset="utf-8"[^>]*>/,
        `$&<meta http-equiv="Content-Security-Policy" content="connect-src 'self' data: blob:; form-action 'none'">`,
      );
    write(target + '/index.html', html);
  }
}
cp('scripts/apps/glass.css', shared + '/glass.css');
// Keep notices beside the static application, including dependencies embedded by esbuild.
const included = new Set([
  'react',
  'react-dom',
  'react-native-web',
  'scheduler',
  'lucide-react',
  'sql.js',
  'maplibre-gl',
  'pmtiles',
]);
for (const id of ['tcger', 'pgmaps']) {
  const inputs = JSON.parse(read('dist/' + id + '-web-meta.json')).inputs;
  for (const path of Object.keys(inputs)) {
    const pkg = path.match(/node_modules\/((?:@[^/]+\/)?[^/]+)/)?.[1];
    if (pkg) included.add(pkg);
  }
}
const notices = [read((process.env.MOBILE_SOURCES || '.sources/mobile') + '/pgmaps/LICENSE', 'utf8')];
for (const pkg of [...included].sort()) {
  const root = 'scripts/apps/node_modules/' + pkg;
  for (const name of [
    'LICENSE',
    'LICENSE.txt',
    'LICENSE.md',
    'LICENSE-MIT',
    'LICENSE.MIT',
    'license',
    'license.md',
  ]) {
    try {
      notices.push(pkg + '\n' + read(root + '/' + name, 'utf8'));
      break;
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
    }
  }
}
write(shared + '/NOTICES.txt', notices.join('\n\n'));
