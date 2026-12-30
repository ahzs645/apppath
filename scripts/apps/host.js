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
const iconData = Object.fromEntries(
  iconNames.map((name) => [name, renderToStaticMarkup(createElement(icons[name], { size: 72 }))]),
);
import { build } from 'esbuild';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { buildAtlas } from './atlas/build.js';
import { buildPlayground } from './playground/build.js';
import { readFileSync as read, writeFileSync as write, copyFileSync as cp, mkdirSync } from 'node:fs';
const base = process.env.APPPATH_HOST_OUT || 'dist/pages/lab',
  shared = base + '/mobile';
mkdirSync(shared, { recursive: true });
for (const file of ['sql-wasm.js', 'sql-wasm.wasm', 'maplibre-gl.js', 'maplibre-gl.css']) {
  cp(
    'scripts/apps/node_modules/' + (file.startsWith('sql') ? 'sql.js' : 'maplibre-gl') + '/dist/' + file,
    shared + '/' + file,
  );
}
// Canvas mode loads these only when someone chooses it.
await build({
  entryPoints:{skia:'scripts/apps/skia/screen.js'},
  bundle:true,
  target:'es2022',
  format:'esm',
  minify:true,
  external:['node:fs'],
  outdir:shared,
});
cp('scripts/apps/node_modules/canvaskit-wasm/bin/canvaskit.wasm',shared+'/canvaskit.wasm');
cp('scripts/apps/uikit-boot.js', shared + '/uikit-boot.js');
cp('scripts/apps/node_modules/@fontsource-variable/inter/files/inter-latin-standard-normal.woff2',shared+'/Inter.woff2');
await build({
  entryPoints:['scripts/apps/controls/device.js'],
  bundle:true,
  target:'es2022',
  format:'iife',
  globalName:'AppPathDevice',
  minify:true,
  outfile: shared+'/device.js',
});
write(shared+'/device.css',['controls/typography','controls/material','controls/device','controls/keyboard','controls/inset','controls/presentation','controls/pg-lists','controls/glass-optics']
  .map(name=>read('scripts/apps/'+name+'.css','utf8')).join('\n'));
// The route planner and the terrain viewer read different portions of
// each hill. Ship the full set of indexed geodata for both experiences.
const pgSource = resolve(process.env.MOBILE_SOURCES || '.sources/mobile', 'pgmaps');
const hillSource = resolve(pgSource, 'vendor/hart-ski-hill');
const hillIndex = JSON.parse(read(resolve(pgSource, 'apps/mobile/src/ski/packages.json'), 'utf8'));
const skiAssets = {};
for (const [id, folder] of Object.entries({ hart: 'hart-highlands', revelstoke: 'revelstoke' })) {
  const files = (skiAssets[id] = {});
  const dest = base + '/pgmaps-web/assets/hills/' + folder;
  mkdirSync(dest, { recursive: true });
  for (const name of Object.keys(hillIndex.packages[folder])) {
    if (!/^[a-z0-9_-]+\.(json|geojson|bin)$/i.test(name)) throw Error('Review hill data name ' + name);
    const bytes = read(resolve(hillSource, 'public/hills', folder, name));
    if (createHash('sha256').update(bytes).digest('hex') !== hillIndex.packages[folder][name].sha256)
      throw Error('Mismatched PGMaps hill input ' + folder + '/' + name);
    write(dest + '/' + name, bytes);
    files[name] = './assets/hills/' + folder + '/' + name;
  }
}
for (const name of ['NOTICE.md', 'LICENSE'])
  cp(resolve(hillSource, name), base + '/pgmaps-web/assets/hills/' + name);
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
      SKI_ASSETS: JSON.stringify(skiAssets),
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
        ? '<link rel="stylesheet" href="../mobile/device.css"><div id="status" role="status">Starting UIKitWeb…</div><script src="../mobile/device.js"></script><script type="module" src="../mobile/uikit-boot.js"></script>'
        : '<script src="../mobile/' + mode + '.js"></script>');
    let html =
      '<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
      app +
      ' · Mobile</title><div id="mobile"></div>' +
      tags +
      (kit ? '' : '<script src="bundle.js"></script>');
    if (op) {
      html = read((process.env.APPPATH_SITE_OUT || 'dist/pages')+'/pgmaps/index.html', 'utf8')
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
const playground = await buildPlayground(resolve(base, '..'), iconData);
buildAtlas(resolve(base, '..'));
write(shared + '/glass.css', read('scripts/apps/glass.css','utf8') + '\n' + read('scripts/apps/controls/controls.css','utf8'));
// Keep notices beside the static application, including dependencies embedded by esbuild.
const included = new Set([
  '@fontsource-variable/inter',
  'react',
  'react-dom',
  'react-native-web',
  'scheduler',
  'lucide-react',
  'sql.js',
  'canvaskit-wasm',
  'maplibre-gl',
  'pmtiles',
  ...playground,
]);
for (const id of ['tcger', 'pgmaps']) {
  const inputs = JSON.parse(read('dist/' + id + '-web-meta.json')).inputs;
  for (const path of Object.keys(inputs)) {
    const pkg = path.match(/node_modules\/((?:@[^/]+\/)?[^/]+)/)?.[1];
    if (pkg) included.add(pkg);
  }
}
const notices = [read((process.env.MOBILE_SOURCES || '.sources/mobile') + '/pgmaps/LICENSE', 'utf8')];
// Releases without a license file in the npm archive. Keep their notices
// available offline and recheck the upstream source on version changes.
const noticeVersions = {
  // License header in the npm package's src/gsap-core.js
  gsap: '3.15.1',
  // https://github.com/bjornharrtell/jsts/tree/45f577525351960771b5ab638ddab6ec32fa8aa0
  jsts: '2.12.1',
  // https://github.com/Esri/lerc/tree/33910e56d2d46e402b6233492eabb6c4fe0b3c5e
  lerc: '3.0.0',
  // https://github.com/protomaps/PMTiles/blob/3b10e67edb65c6b04549f74c0279cef8328d859c/LICENSE
  pmtiles: '4.5.0',
  // MIT per package.json, plus licenses of both linked WebAssembly dependencies.
  // https://github.com/httptoolkit/xz-decompress/tree/02e7ec3ee164de24cd3d1baf76911dd0be68a7c0
  'xz-decompress': '0.2.3',
};
for (const pkg of [...included].sort()) {
  const root = 'scripts/apps/node_modules/' + pkg;
  const count = notices.length;
  for (const name of [
    'LICENSE',
    'LICENSE.txt',
    'LICENSE.md',
    'LICENSE.markdown',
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
  if (notices.length === count && Object.hasOwn(noticeVersions, pkg)) {
    const { version } = JSON.parse(read(root + '/package.json', 'utf8'));
    if (version !== noticeVersions[pkg]) throw Error('Check the upstream license for ' + pkg + '@' + version);
    notices.push(pkg + '\n' + read('scripts/apps/licenses/' + pkg + '-' + version + '.txt', 'utf8'));
  }
}
write(shared + '/NOTICES.txt', notices.join('\n\n'));
