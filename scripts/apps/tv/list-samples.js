// Lists the files of the sample apps, so that the page asks GitHub no questions: npm run tv:samples
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { format } from 'prettier';
import { samples } from './samples.js';

const wanted = (path) =>
  !/\.brandassets\//.test(path) &&
  ((/\.swift$/.test(path) && !/(?:^|\/)Package\.swift$/.test(path)) ||
    /\.xcstrings$|(?:^|\/)(?:en|Base)\.lproj\/[^/]+\.strings$/.test(path) ||
    /(?:^|\/)Resources\/[^/]+\.json$/.test(path) ||
    /\.(?:color|image)set\/(?:Contents\.json|[^/]+\.(?:png|jpe?g|pdf|svg))$/.test(path));
const folder = mkdtempSync(join(tmpdir(), 'apppath-samples-'));
const git = (...args) =>
  execFileSync('git', ['-C', folder, ...args], { encoding: 'utf8', maxBuffer: 2 ** 26 });
const lists = {};
try {
  git('init', '-q', '--bare');
  for (const sample of Object.values(samples)) {
    const folders = [...(sample.tv?.folders ?? []), ...(sample.watch?.folders ?? [])];
    for (const one of [{ ...sample, folders }, ...(sample.packages ?? [])]) {
      const { repo, commit } = one;
      git('fetch', '-q', '--depth=1', '--filter=blob:none', `https://github.com/${repo}.git`, commit);
      lists[`${repo}@${commit}`] = git('ls-tree', '-r', '-z', '--name-only', commit, '--', ...one.folders)
        .split('\0')
        .filter(wanted);
    }
  }
} finally {
  rmSync(folder, { recursive: true });
}
const file = new URL('./samples.json', import.meta.url);
writeFileSync(file, await format(JSON.stringify(lists), { parser: 'json', printWidth: 110 }));
for (const [name, files] of Object.entries(lists)) console.log(name.split('@')[0], files.length, 'files');
