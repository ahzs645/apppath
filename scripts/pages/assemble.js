import { readFileSync as read, writeFileSync as write, copyFileSync as copy, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { acceptEmbeddedFrames } from './frame.js';
import { checkout } from '../sources.js';

import { bundle } from '../../src/html.js';
import { listReviews } from '../../src/reviews.js';
const dir = 'dist/pages';
const digest = (b) => createHash('sha256').update(b).digest('hex');
for (const key of ['tcger', 'pgmaps']) {
  const root = join(dir, key),
    path = join(root, 'manifest.json');
  const manifest = JSON.parse(read(path, 'utf8'));
  if (manifest.previewId !== key) throw Error('Mismatched preview ' + key);
  for (const file of manifest.files) {
    const bytes = read(join(root, file.path));
    if (bytes.length !== file.bytes || digest(bytes) !== file.sha256)
      throw Error('Asset verification failed for ' + file.path);
  }
  const doc = join(root, manifest.entryHtml);
  let html = read(doc, 'utf8');
  if (!html.includes('id="apppath-fit"')) {
    const fit = read('scripts/pages/embed.css', 'utf8');
    html = html.replace(
      '</head>',
      '<style id="apppath-fit">' +
        fit +
        '</style><script>if(new URLSearchParams(location.search).has("embed"))document.documentElement.classList.add("embed")</script></head>',
    );
    if (key === 'tcger') {
      const needle =
        "presentBrowserResult(browserRuntime.getSnapshot());\n            updateTargetUI('swiftui-static'";
      if (!html.includes(needle)) throw Error('Check OpenPeach Swift boot hook');
      html = html.replace(
        needle,
        '(' + acceptEmbeddedFrames.toString() + ')(browserRuntime.commitApplier);\n            ' + needle,
      );
    }
    write(doc, html);
    const record = manifest.files.find((f) => f.path === manifest.entryHtml);
    record.sha256 = digest(html);
    record.bytes = Buffer.byteLength(html);
    write(path, JSON.stringify(manifest, null, 2) + '\n');
  }
}
const op = checkout('openpeach');
if (op.git('rev-parse', 'HEAD') !== op.source.revision) throw Error('Check OpenPeach source pin');
mkdirSync(join(dir, 'licenses'), { recursive: true });
const swift =
  process.env.SWIFT_LICENSE ||
  resolve(execFileSync('which', ['swift'], { encoding: 'utf8' }).trim(), '../../share/swift/LICENSE.txt');
for (const [id, source] of Object.entries({
  OpenPeach: op.cwd + '/LICENSE',
  PGMaps: '.sources/pgmaps/LICENSE',
  fonts: op.cwd + '/packages/core/assets/fonts/LICENSE.txt',
  Swift: swift,
  CanvasKit: op.cwd + '/node_modules/canvaskit-wasm/LICENSE',
  React: op.cwd + '/node_modules/react/LICENSE',
  Reconciler: op.cwd + '/node_modules/react-reconciler/LICENSE',
  JourneyReview: 'examples/LICENSE',
  'base64-js': '.sources/pgmaps/apps/mobile/node_modules/base64-js/LICENSE',
  fflate: '.sources/pgmaps/apps/mobile/node_modules/fflate/LICENSE',
  'turf-helpers': '.sources/pgmaps/apps/mobile/node_modules/@turf/area/node_modules/@turf/helpers/LICENSE',
}))
  copy(source, join(dir, 'licenses', id + '.txt'));
// The public build must never include the user's local capture sessions.
const render = await bundle();
write(join(dir, 'compare.html'), render(await listReviews('showcase')));
copy('scripts/pages/index.html', join(dir, 'index.html'));
write(join(dir, '.nojekyll'), '');
console.log('Verified both OpenPeach exports and prepared the Pages site.');
