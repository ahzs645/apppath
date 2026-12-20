// Render local Swift sources in Swiftboard, leaving all remote requests blocked.
// Optional PGMaps transit frames come from the upstream OpenPeach test in NATIVE-CHECKS.md.
import { chromium } from 'playwright-core';
import { chromePath } from '../src/runtimes/web.js';
import { bundle } from '../src/html.js';
import { makeReview } from '../src/reviews.js';
import { checkout } from './sources.js';
import { readFile, writeFile, mkdir, stat, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

const tc = checkout('tcger'),
  pg = checkout('pgmaps'),
  board = checkout('swiftboard');
for (const { git, source } of [tc, pg, board]) {
  if (git('rev-parse', 'HEAD') !== source.revision) throw Error('Sync ' + source.name + ' first');
}
const wasm = await readFile(process.env.SWIFTBOARD_WASM || '.runtimes/swiftboard/web/swiftboard.wasm');
if (
  createHash('sha256').update(wasm).digest('hex') !==
  'cfdd45566fcedfcc9caab5e4ac6d94156dd492bbb4353a929f5acf4da3d01d2c'
)
  throw Error('Verify the new Swiftboard engine before repeating the recorded checks.');
const root = join(tc.cwd, 'mobile-apps/ios/TCGer/TCGer');
const view = (name) => readFile(join(root, 'Views', name + '.swift'), 'utf8');
const dashboard = await view('DashboardView');
const empty = dashboard.slice(dashboard.indexOf('private struct EmptyStateView'));
const spacing = (await view('Components/AppDesignSystem')).split('enum AppRadius')[0];
const samples = [
  [
    'setup',
    'Initial setup',
    'Create Admin Account',
    (await view('InitialSetupView')) +
      '\n#Preview { InitialSetupView(isSubmitting: .constant(false), onCreateAdmin: {_,_,_ in}, onRefreshStatus: {}, onChangeServer: {}) }',
  ],
  ['empty', 'Dashboard empty state', 'No Binders Yet', empty + '\n#Preview { EmptyStateView() }'],
  [
    'error',
    'Error state',
    'Try Again',
    (await view('Components/ErrorView')) +
      '\n#Preview { ErrorView(title: "Error Loading Data", message: "Preview is offline", retryAction: {}) }',
  ],
  [
    'binders',
    'Empty collections',
    'Create Binder',
    spacing + '\n' + (await view('Components/EmptyCollectionsView')),
  ],
];
const results = [];
const pages = [];
const frames = new Map(),
  steps = [];
const browser = await chromium.launch({ executablePath: chromePath() });
try {
  const tab = await browser.newPage({ viewport: { width: 393, height: 852 } });
  await tab.route('**/*', (r) => {
    const asset = r.request().url().split('/').pop();
    if (!asset)
      return r.fulfill({
        contentType: 'text/html',
        body: '<style>body{margin:0}</style><canvas width="393" height="852"></canvas>',
      });
    if (asset === 'swiftboard.wasm') return r.fulfill({ body: wasm, contentType: 'application/wasm' });
    if (['engine.js', 'icons.js'].includes(asset))
      return r.fulfill({ path: join(board.cwd, 'web', asset), contentType: 'application/javascript' });
    return r.abort();
  });
  await tab.goto('http://localhost/');
  for (const [id, title, expected, src] of samples) {
    const output = await tab.evaluate(async (src) => {
      const { loadEngine, paint } = await import('/engine.js');
      const { Runtime } = await loadEngine('/swiftboard.wasm');
      const rt = new Runtime();
      try {
        const c = rt.setSource(src);
        if (!c.ok) return { error: c.error };
        rt.config(393, 852, 54, 34, false, '');
        const r = rt.render();
        if (r.error || r.errors?.length) return { error: r.error || r.errors[0] };
        const ctx = document.querySelector('canvas').getContext('2d');
        ctx.fillStyle = 'white';
        ctx.fillRect(0, 0, 393, 852);
        paint(ctx, r.ops, 1);
        return { labels: r.ops.filter((op) => op[0] === 'T').map((op) => op.at(-1)) };
      } finally {
        rt.destroy();
      }
    }, src);
    const text = output.labels?.join(' ') || '';
    const present = text.includes(expected) && !text.includes('<Function>');
    results.push({ id, expected, present, ...output });
    if (output.error) continue;
    frames.set(id, { bytes: await tab.screenshot(), date: new Date().toISOString() });
    steps.push({
      id,
      title: (present ? '' : 'Failed · ') + title,
      via: present ? 'Preview fixture' : 'Missing ' + expected,
    });
  }
  const sources = async (dir) =>
    (
      await Promise.all(
        (await readdir(dir, { recursive: true }))
          .filter((n) => n.endsWith('.swift'))
          .sort()
          .map((n) => readFile(join(dir, n), 'utf8')),
      )
    ).join('\n');
  for (const [id, dir] of [
    ['tcger-project', root],
    ['pgmaps-modules', join(pg.cwd, 'apps/mobile/modules')],
  ]) {
    const meta = await tab.evaluate(
      async (source) => {
        const { loadEngine } = await import('/engine.js');
        const { Runtime } = await loadEngine('/swiftboard.wasm');
        const rt = new Runtime();
        try {
          const { ok, error } = rt.setSource(source);
          return { parsed: ok, error };
        } finally {
          rt.destroy();
        }
      },
      await sources(dir),
    );
    results.push({ id, ...meta });
  }
} finally {
  await browser.close();
}
await mkdir('dist', { recursive: true });
await writeFile('dist/source-checks.json', JSON.stringify(results, null, 2) + '\n');
pages.push(
  await makeReview({
    spec: {
      id: 'tcger-swift',
      project: 'tcger',
      app: 'TCGer SwiftUI',
      platform: 'ios',
      sourceRevision: tc.source.revision,
      runtime: 'Swiftboard · isolated views',
      device: '393 × 852',
      title: 'SwiftUI component checks',
      fixture: true,
      steps,
    },
    frames,
  }),
);
const preview = 'dist/empty-binder/preview.png';
const image = await stat(preview).catch(() => null);
if (image) {
  pages.push(
    await makeReview({
      spec: {
        id: 'tcger-openpeach',
        project: 'tcger',
        app: 'OpenPeach Swift',
        platform: 'ios',
        sourceRevision: tc.source.revision,
        runtime: 'OpenPeach · SwiftWasm',
        device: 'iPhone 17 Pro',
        title: 'TCGer · compiled SwiftUI',
        fixture: true,
        steps: [{ id: 'dashboard', title: 'No Binders Yet', via: 'Missing folder symbol' }],
      },
      frames: new Map([['dashboard', { bytes: await readFile(preview), date: image.mtime.toISOString() }]]),
    }),
  );
}
const transit = join(pg.cwd, 'apps/mobile/dist/openpeach');
if (await stat(transit).catch(() => false)) {
  const frames = new Map(),
    steps = [];
  for (const [id, title, via] of [
    ['unfiltered', 'All stops · baseline', '52 stops · test data'],
    ['filtered', 'Filtered stops', '28 stops · zoom 13.75'],
    ['local', 'Downtown loop', '32 stops · zoom 14'],
    ['bays', 'Exchange bays', '18 stops · zoom 15'],
    ['city', 'Prince George', 'Zoom 10.5'],
    ['north', 'Hart', 'Zoom 12'],
    ['south', 'College Heights', 'Zoom 12'],
  ]) {
    const path = join(transit, id + '.png');
    frames.set(id, { bytes: await readFile(path), date: (await stat(path)).mtime.toISOString() });
    steps.push({ id, title, via });
  }
  pages.push(
    await makeReview({
      spec: {
        id: 'pgmaps-transit',
        project: 'pgmaps',
        app: 'PGMaps layers',
        platform: 'ios',
        sourceRevision: pg.source.revision,
        runtime: 'OpenPeach a157ddf · React Native layers',
        device: 'iPhone 17 Pro',
        title: 'Transit layers without native basemap',
        fixture: true,
        steps,
      },
      frames,
    }),
  );
}
await writeFile('dist/source-previews.html', (await bundle())(pages));
console.log(
  'Saved dist/source-previews.html and dist/source-checks.json',
  results.map(({ id, present, parsed }) => [id, present ?? parsed]),
);
if (results.some((r) => r.present === false || r.parsed === false)) process.exitCode = 1;
