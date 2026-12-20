import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { mkdtempSync, existsSync, renameSync } from 'node:fs';
import { checkout } from '../sources.js';

const op = checkout('openpeach');
if (op.git('rev-parse', 'HEAD') !== op.source.revision) throw Error('Sync OpenPeach first');
await import('./tcger.js');
await import('./pgmaps.js');
// Build into new directories to exclude stale bundles from each release.
const staging = mkdtempSync(resolve('dist', 'pages-build-'));
for (const [id, entry, extra] of [
  ['tcger', 'ios-preview', ['--embedded', 'force']],
  ['pgmaps', 'field-preview', []],
]) {
  execFileSync(
    'bun',
    [
      'packages/cli/src/cli.ts',
      'build',
      resolve('dist', entry),
      '--out',
      resolve(staging, id),
      '--preview-id',
      id,
      '--device',
      'iphone-17-pro',
      ...extra,
    ],
    { cwd: op.cwd, stdio: 'inherit' },
  );
}
const site = resolve('dist/pages');
if (existsSync(site)) renameSync(site, resolve(mkdtempSync(resolve('dist', 'previous-')), 'pages'));
renameSync(staging, site);
await import('./assemble.js');
