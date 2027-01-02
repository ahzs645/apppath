import { build, transform } from 'esbuild';
import { resolve } from 'node:path';
import { deviceBundle, deviceStyles, glassStyles, hostBundle, iconData } from './host-bundle.js';
import { buildAtlas } from './atlas/build.js';
import { buildPlayground } from './playground/build.js';
import { buildPhone } from './phone/build.js';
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
const guard = (await transform(read('scripts/apps/start-guard.js', 'utf8'), { minify: true })).code.trim();
cp('scripts/apps/uikit-boot.js', shared + '/uikit-boot.js');
cp('scripts/apps/node_modules/@fontsource-variable/inter/files/inter-latin-standard-normal.woff2',shared+'/Inter.woff2');
await build({ ...deviceBundle, outfile: shared + '/device.js' });
write(shared + '/device.css', deviceStyles());
for (const mode of ['uikit', 'web', 'peach']) {
  const op = mode === 'peach',
    kit = mode === 'uikit';
  await build({ ...hostBundle(mode), outfile: shared + '/' + mode + '.js' });
  for (const app of ['tcger', 'pgmaps']) {
    const target = base + '/' + app + '-' + mode;
    mkdirSync(target, { recursive: true });
    const tags =
      // Before every file that can fail to arrive.
      (kit ? '<div id="status" role="status">Starting…</div><script>' + guard + '</script>' : '') +
      // The phone's settings wrap matchMedia, fetch and Worker, so they come first.
      (kit ? '<script src="../mobile/device.js"></script>' : '') +
      '<link rel="stylesheet" href="../material.css"><link rel="stylesheet" href="../mobile/glass.css"><script>window.mobileBase=new URL("../' +
      app +
      '-web/",location.href).href</script>' +
      (app === 'pgmaps'
        ? '<script src="../mobile/sql-wasm.js"></script>' +
          '<link rel="stylesheet" href="../mobile/maplibre-gl.css"><script src="../mobile/maplibre-gl.js"></script>'
        : '') +
      (kit
        ? '<link rel="stylesheet" href="../mobile/device.css"><script type="module" src="../mobile/uikit-boot.js"></script>'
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
await buildPhone(resolve(base, '..'), iconData);
buildAtlas(resolve(base, '..'));
write(shared + '/glass.css', glassStyles());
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
const pgSource = (process.env.MOBILE_SOURCES || '.sources/mobile') + '/pgmaps/';
const notices = [
  read(pgSource + 'LICENSE', 'utf8'),
  // The ride is part of PGMaps' own bundle.
  ...['LICENSE', 'NOTICE.md'].map(
    (name) => 'hart-ski-hill\n' + read(pgSource + 'vendor/hart-ski-hill/' + name, 'utf8'),
  ),
];
// Not packages: what the page for comparing versions and the phone's buttons are made after.
for (const name of ['screenmap', 'screen-atlas', 'duo'])
  notices.push(name + '\n' + read('scripts/apps/licenses/' + name + '.txt', 'utf8'));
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
