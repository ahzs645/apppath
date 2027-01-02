// Check the exact Pages directory before publishing. The private screen browser
// has the same entry point as the public one and must never be copied here.
import assert from 'node:assert/strict';
import { plainFiles } from '../widgets/pack.js';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import {
  boardFiles,
  catalogue,
  compareFiles,
  compareNotices,
  githubFiles,
  hasAndroid,
  hasPhone,
  hasInstant,
  launchers,
  runFiles,
  variantFiles,
  viewerFiles,
} from './build.js';
import { flowText, pictureFile, siteFlowRows } from '../board/pack.js';
import inventory from '../pgmaps/inventory.cjs';
import { listPacks } from '../packs/format.js';
import { androidFiles, sharedControls } from '../android-ui/pack.js';
import { composeAsset, composeFiles } from '../compose/assets.js';
import { lock } from '../devices/site.js';

const site = resolve(process.argv[2] || process.env.APPPATH_SITE_OUT || 'dist/pages');
const read = (path) => readFileSync(join(site, path));
const load = (path) => JSON.parse(read(path));
const source = (path) => readFileSync(new URL(path, import.meta.url));
const privateAssets = JSON.parse(source('../research/references.json'));
const fonts = {
  // Parts of Roboto and Noto for TCGer's Android screens.
  'roboto.ttf': '0525202ce1fc0817641fde1d45ec49f31269e79f959ab4213cff3749f096ce68',
  'symbols.ttf': 'c7ec26909dcebc4bba88eed1388e8c92c07c6567c6bcc38345fe3c18afdfdadf',
  'arrows.ttf': 'b139c6579bdb112a0642e2d3cdc9cb3eb7407ec404b432ec3faf5a1e98763480',
  'Inter.woff2': '7daf57df20eaa9ff3c4e4f03c4da09455328b2cfaabcd25977e61e0d210e507d',
  'Inter-Variable.ttf': '29160a80ff49ddcab2c97711247e08b1fab27a484a329ce8b813d820dc559031',
  'JetBrainsMono-Variable.ttf': '48715a42ec242c21e9f02692891e147d022299a52e48d5e413e1a942193ffeda',
};
// What instant/fonts.py makes of Noto Sans SC and KR, JetBrains Mono, Nunito and Source Serif 4.
const packedFonts = {
  'han.ttf.gz': '588f452da1d710c1b4d6949fc70d252f5b6cad4659216a14aff05d286a1651cb',
  'korean.ttf.gz': 'de47e90197fcc99ecf626078ef3c128dd9360afd8c13fd0fa629dba9cab43794',
  'mono.ttf.gz': 'd5c3f93749c97abace4d48fac51afd5c8d01d3271b4fe3b8c8f86f1a276f9c28',
  'rounded.ttf.gz': '79ac91cb50f022ed2d5b3877624907f136a599227095ae8eed7e58612a109cc0',
  'serif.ttf.gz': '5b51e7c36b92c9fcd8670dfe92bb84d662cc690c5efba6ee0d3e28f0901af211',
};
// Apple's symbols and fonts are for the computer that they come from.
for (const [id, { name, local }] of Object.entries(listPacks(join(site, 'lab/packs'))))
  assert(!local, `lab/packs/${id}.apppack has ${name}'s own symbols and must not be published`);
const expected = catalogue({ instant: hasInstant(site), android: hasAndroid(site), phone: hasPhone(site) });
for (const [file, code] of Object.entries(launchers()))
  assert(read('lab/views/' + file).equals(Buffer.from(code)), 'Rebuild the launch controls in ' + file);
assert.deepEqual(load('lab/views/catalogue.json'), expected, 'Reassemble the public catalogue');
assert.match(read('index.html').toString(), /href="\.\/AppPath-Views\.html"/);
// The phone shows the icons that the two apps have themselves.
if (hasPhone(site))
  for (const file of ['icons/pgmaps.png', 'icons/tcger.png'])
    assert.equal(read('lab/phone/' + file).toString('latin1', 1, 4), 'PNG', 'Build the phone again: ' + file);
for (const [publicFile, original] of [
  ['AppPath-Views.html', 'index.html'],
  ...viewerFiles.map((file) => ['lab/views/' + file, file]),
  ...composeFiles.map((file) => ['lab/compose/' + file, '../compose/' + composeAsset(file)]),
  ...variantFiles.map((file) => ['lab/variants/' + file, '../variants/' + file]),
  ...boardFiles.map((file) => ['lab/board/' + file, '../board/' + file]),
  ...runFiles.map((file) => ['lab/run/' + file, '../run/' + file]),
  ['lab/run/atlas-loop-LICENSE.txt', '../licenses/atlas-loop.txt'],
  ...compareFiles.map((file) => ['lab/compare/' + file, '../compare/' + file]),
  ['lab/instant/page/source.js', '../instant/page/source.js'],
  ['lab/atlas/screen.js', '../atlas/screen.js'],
  ['lab/pgmaps/ride-support.js', '../pgmaps/ride-support.js'],
  ['lab/mobile/uikit-boot.js', '../uikit-boot.js'],
  ['lab/tcger-ios/index.html', '../ios/index.html'],
  ...(hasInstant(site)
    ? [
        ['lab/instant/index.html', '../instant/page/index.html'],
        ...githubFiles.map((file) => ['lab/github/' + file, '../github/' + file]),
        ...plainFiles.map((file) => ['lab/widgets/' + file, '../widgets/' + file]),
      ]
    : []),
  ...(hasAndroid(site)
    ? [
        ...androidFiles.map((file) => ['lab/tcger-android/' + file, '../android-ui/web/' + file]),
        ...sharedControls.map((file) => ['lab/controls/' + file, '../controls/' + file]),
      ]
    : []),
  ...[
    'index.html',
    'support.js',
    'projects.json',
    'probes.json',
    'wasm.json',
    'linux.json',
    'additional.json',
    'release-imports.json',
  ].map((file) => ['lab/support/' + file, '../../lab/support/' + file]),
  ...['catalogue', 'pages', 'projects'].map((file) => [
    'lab/pgmaps-pages/' + file + '.json',
    '../pgmaps/' + file + '.json',
  ]),
])
  assert(read(publicFile).equals(source(original)), 'Unexpected contents in ' + publicFile);
assert.equal(read('lab/compare/NOTICES.txt').toString(), compareNotices(), 'Rebuild the notices');
for (const file of [
  'lab/mobile/Inter.woff2',
  'lab/mobile/device.js',
  'lab/mobile/device.css',
  'lab/mobile/uikit/AppPathUIKit.wasm.gz',
  'lab/tcger-ios/TCGerIOS.wasm.gz',
  'lab/pgmaps-web/bundle.js',
  'lab/views/workspace-pack.js',
  'lab/views/open-panel.js',
  'lab/views/open-library.js',
  ...new Set(expected.map((row) => row.url.split('?')[0] + 'index.html')),
])
  assert(lstatSync(join(site, file)).size > 0, 'Empty ' + file);
// The 3D models: the ones that the phones and the watches use, as Devicer made them.
assert.deepEqual(readdirSync(join(site, 'lab/devices')).sort(), Object.keys(lock).sort());
for (const [name, digest] of Object.entries(lock))
  assert.equal(
    createHash('sha256')
      .update(read('lab/devices/' + name))
      .digest('hex'),
    digest,
    'Publish the models again: ' + name,
  );
const pages = inventory.all.map(([id]) => id + '.png').sort();
assert.deepEqual(
  readdirSync(join(site, 'lab/pgmaps-pages/views')).sort(),
  pages,
  'Check the PGMaps guide images',
);

// What a run says of the site it was made on.
const built = load('lab/run/site.json');
assert(
  Object.keys(built).every((key) => ['commit', 'changed'].includes(key)) &&
    (!built.commit || /^[0-9a-f]{40}$/.test(built.commit)),
  'Unexpected contents in lab/run/site.json',
);

// The board's pictures: each one is of a public view and is what its code says.
const pictures = load('lab/pictures/list.json');
assert.equal(read('lab/board/flows.txt').toString(), flowText(), 'Rebuild the workflows');
const viewed = new Set([...expected, ...siteFlowRows(expected)].map(({ id }) => id));
const pictured = ['light', 'dark'].flatMap((scheme) =>
  Object.entries(pictures[scheme] || {}).map(([id, code]) => {
    assert(viewed.has(id), 'A picture of no public view ' + id);
    const bytes = read('lab/pictures/' + pictureFile(id, scheme));
    assert.equal(bytes.toString('latin1', 8, 12), 'WEBP');
    assert.equal(
      createHash('sha256').update(bytes).digest('hex').slice(0, 10),
      code,
      'Repack the picture of ' + id,
    );
    return pictureFile(id, scheme);
  }),
);
assert.deepEqual(
  readdirSync(join(site, 'lab/pictures')).sort(),
  [...pictured, 'list.json', 'inspections.json'].sort(),
);
const measured = load('lab/pictures/inspections.json');
assert(
  Object.keys(measured.screens).every((id) => viewed.has(id)),
  'Measurements of no public view',
);

// The kept versions: every picture is what its name says, and is used.
const { versions } = load('lab/history/index.json');
const older = new Set();
for (const { id } of versions)
  for (const view of Object.values(load(`lab/history/${id}.json`).views))
    for (const name of [view.light, view.dark]) if (name) older.add(name + '.webp');
assert.deepEqual(readdirSync(join(site, 'lab/history/p')).sort(), [...older].sort());
for (const name of older) {
  const bytes = read('lab/history/p/' + name);
  assert.equal(bytes.toString('latin1', 8, 12), 'WEBP');
  assert.equal(createHash('sha256').update(bytes).digest('hex').slice(0, 16) + '.webp', name);
}
assert.deepEqual(
  readdirSync(join(site, 'lab/history')).sort(),
  [
    'index.json',
    'p',
    ...(versions.length ? ['measured.json'] : []),
    ...versions.map(({ id }) => id + '.json'),
  ].sort(),
);

// A script that asks for a file that is not on the site stops its whole page.
function checkImports(file) {
  const wanted = /^(?:import|export)\b[^'"`;]*?['"](\.{1,2}\/[^'"]+)['"]/gm;
  for (const [, name] of read(file).toString().matchAll(wanted))
    assert(
      existsSync(join(site, file, '..', name.split('?')[0])),
      `${file} needs ${name}, which is not on the site`,
    );
}

let files = 0;
function check(folder = '') {
  for (const name of readdirSync(join(site, folder))) {
    if (!folder && name === '.git') continue;
    const file = join(folder, name);
    assert(
      !/(?:\.(?:har|jsonl|log|sqlite|p12|pem|key|trace|map)|^\.env(?:\..*)?)$/i.test(name) &&
        !/^(?:research|walk|private|store-ios|AppPath-(?:lab|Glass|results)|TCGer-(?:SF|Store)|PGMaps-guide)(?:\.|$)/i.test(
          name,
        ),
      'Private or debug asset ' + file,
    );
    const stat = lstatSync(join(site, file));
    if (stat.isDirectory()) {
      check(file);
      continue;
    }
    assert(stat.isFile(), 'Expected a regular file ' + file);
    const bytes = read(file);
    const digest = createHash('sha256').update(bytes).digest('hex');
    assert(!privateAssets[digest], 'Private reference found in ' + file);
    if (
      /\.(?:ttf|otf|ttc|woff2?)$/i.test(name) ||
      ['wOF2', 'wOFF', 'OTTO', 'ttcf'].includes(bytes.toString('ascii', 0, 4))
    )
      assert.equal(digest, fonts[name], 'Unreviewed font in ' + file);
    if (/\.(?:ttf|otf|ttc|woff2?)\.gz$/i.test(name))
      assert.equal(
        createHash('sha256').update(gunzipSync(bytes)).digest('hex'),
        packedFonts[name],
        'Unreviewed font in ' + file,
      );
    if (/\.m?js$/.test(name)) checkImports(file);
    if (/\.(?:html|js|css|json)$/i.test(name)) {
      // The original journey comparison embeds the open-source Mona Sans.
      const text = bytes.toString();
      for (const match of text.matchAll(/d09GMg[A-Za-z0-9+/=]{64,}/g)) {
        const face = createHash('sha256').update(Buffer.from(match[0], 'base64')).digest('hex');
        assert.equal(
          face,
          '62e40f6e14e5bbb97132b4513a4d97319ab6aaa46996cf46c7a9f357edadb662',
          'Unreviewed embedded font in ' + file,
        );
      }
      assert(
        !/APPPATH_PRIVATE_REFERENCE|bytes\('d09GMg|(?:graded|boot|variant)\.woff2|AppPath-views\.jsonl|\/dist\/new\/reference/.test(
          text,
        ),
        'Unexpected reference asset in ' + file,
      );
    }
    files++;
  }
}
check();
console.log(
  'Verified',
  files,
  'public files,',
  expected.length,
  'destinations and',
  pages.length,
  'guide images.',
);
