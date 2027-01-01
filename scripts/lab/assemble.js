import { cpSync, mkdirSync, existsSync, copyFileSync, writeFileSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { buildInstant } from '../apps/instant/pack.js';
import { buildWidgets } from '../apps/widgets/pack.js';
import { buildTv } from '../apps/tv/build.js';
import { packAndroid } from '../apps/android-ui/pack.js';
import { buildViews } from '../apps/views/build.js';
const site = process.env.APPPATH_SITE_OUT || 'dist/pages',
  lab = site + '/lab';
const revision = readFileSync('scripts/pages/revision.txt', 'utf8').trim();
if (!/^[a-f0-9]{40}$/.test(revision)) throw Error('Invalid site revision');
if (!existsSync(site + '/tcger/manifest.json')) {
  mkdirSync(site, { recursive: true });
  execFileSync('git', ['archive', '--format=tar', '-o', 'dist/base-site.tar', revision]);
  execFileSync('tar', ['xf', 'dist/base-site.tar', '-C', site]);
}
const source = '.runtimes/glass';
if (
  execFileSync('git', ['-C', source, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim() !==
  '07ef7a2ca5e1d361a41dc14a076f9f8a2b6ec0bc'
)
  throw Error('Check gallery revision');
mkdirSync(lab + '/references', { recursive: true });
for (const file of ['index.html', 'lab.js', 'material.css', 'material.js'])
  copyFileSync('scripts/lab/' + file, lab + '/' + file);
for (const file of [
  'glass-variants',
  'glass-container',
  'background-contrast',
  'light-dark',
  'coretext-lettering',
  'catalog',
])
  copyFileSync(source + '/Documentation/Images/' + file + '.png', lab + '/references/' + file + '.png');
copyFileSync(source + '/LICENSE', lab + '/references/LICENSE.txt');
const modes = ['dom', 'canvas', 'uikit', 'cross', 'paint', 'objc', 'gallery', 'wasmany'].filter((k) =>
  existsSync(lab + '/' + k + '/index.html'),
);
writeFileSync(lab + '/available.js', 'export default ' + JSON.stringify(modes) + ';\n');
const page = readFileSync('scripts/pages/index.html', 'utf8');
const hasKit = existsSync(lab + '/mobile/uikit/AppPathUIKit.wasm.gz');
cpSync('scripts/lab/support', lab + '/support', { recursive: true });
const guide = lab + '/pgmaps-pages';
mkdirSync(guide, { recursive: true });
for (const file of ['index.html', 'pages.json', 'catalogue.json', 'projects.json'])
  copyFileSync('scripts/apps/pgmaps/' + file, guide + '/' + file);
if (!process.env.APPPATH_SITE_OUT && existsSync('dist/pgmaps-views'))
  cpSync('dist/pgmaps-views', guide + '/views', { recursive: true });
await buildInstant(site);
await buildWidgets(site);
await buildTv(site);
packAndroid(site);
if (hasKit) await buildViews(site);
const legacy = page.replace(
  '<nav>',
  '<nav><a class="link" href="./">Mobile apps</a><a class="link" href="./lab/">Renderer lab</a>',
);
writeFileSync(site + '/legacy.html', legacy);
if (hasKit && existsSync(lab + '/tcger-ios/TCGerIOS.wasm.gz'))
  copyFileSync('scripts/apps/home.html', site + '/index.html');
else writeFileSync(site + '/index.html', legacy);
console.log('Lab renderers:', modes.join(', '));
// Keep the gallery index tied to the upstream switch and its human-readable labels.
const swift = source + '/LiquidGlassGallery';
const catalog = readFileSync(swift + '/ExampleCatalog.swift', 'utf8');
const screens = readFileSync(swift + '/Examples/ExampleScreen.swift', 'utf8');
const entries = [
  ...screens
    .replace(/\n\s+SystemDemoLauncher/g, ' SystemDemoLauncher')
    .matchAll(/case \.(\w+):.*?\b(\w+Example)\(\)/g),
].map(([, id, name]) => {
  const title = catalog.match(new RegExp('case \\.' + id + ': "([^"]+)"'))?.[1];
  if (!title || !existsSync(swift + '/Examples/' + name + '.swift')) throw Error('Unmatched example ' + id);
  return { title, id, name };
});
if (entries.length !== 33) throw Error('Check Liquid Glass catalog');
const file = existsSync('dist/gallery/results.tsv') ? 'dist/gallery/results.tsv' : 'scripts/lab/results.tsv';
if (existsSync(file) && readFileSync(file, 'utf8').trim().split('\n').length === 33) {
  const results = new Map(
    readFileSync(file, 'utf8')
      .trim()
      .split('\n')
      .map((line) => line.split('\t')),
  );
  if (results.size !== 33) throw Error('Gallery check incomplete');
  for (const row of entries) {
    row.result = results.get(row.name);
    if (!row.result) throw Error('Missing result for ' + row.name);
  }
}
writeFileSync(lab + '/catalog.js', 'export default ' + JSON.stringify(entries) + ';\n');

const apps = [
  ...(hasKit ? ['tcger-ios', 'pgmaps-uikit', 'tcger-uikit'] : []),
  'tcger-web',
  'pgmaps-web',
  'tcger-peach',
  'pgmaps-peach',
].filter((k) => existsSync(lab + '/' + k + '/index.html'));
writeFileSync(lab + '/apps.js', 'export default ' + JSON.stringify(apps) + ';\n');
if (modes.includes('gallery')) {
  const file = lab + '/gallery/index.html';
  const html = readFileSync(file, 'utf8');
  if (!html.includes('../material.js'))
    writeFileSync(
      file,
      html.replace(
        '</head>',
        '<link rel="stylesheet" href="../material.css"><script defer src="../material.js"></script></head>',
      ),
    );
}
