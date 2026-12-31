// The instant preview's page and the Swift source it draws.
import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkout } from '../checkout.js';
import { isPicture, wanted } from './page/source.js';

const here = fileURLToPath(new URL('.', import.meta.url));
export const swiftSource = join(checkout('tcger'), 'mobile-apps/ios/TCGer/TCGer');
const samples = join(here, 'previews/TCGer.swift');

// What the page calls a file, or nothing for a file it does not use.
export function pageName(path) {
  if (resolve(path) === samples) return 'TCGer/AppPathPreviews.swift';
  const name = relative(swiftSource, path).replaceAll('\\', '/');
  if (name.startsWith('..') || !(wanted(name) || isPicture(name))) return undefined;
  return 'TCGer/' + name;
}
export const swiftFiles = () => [
  samples,
  ...readdirSync(swiftSource, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .filter(pageName)
    .sort(),
];
// A file as the page takes it. A picture is not text, so it is a data address.
export const pageText = (path) =>
  isPicture(pageName(path)) ? 'data:;base64,' + readFileSync(path, 'base64') : readFileSync(path, 'utf8');
const texts = (paths) => Object.fromEntries(paths.map((path) => [pageName(path), pageText(path)]));
// For the hot reload server: the files as they are on this computer.
// `committed` has the files that the last commit has otherwise. See workspace/code.js.
export function localSource(committed) {
  const all = swiftFiles();
  const sources = texts(all.filter((path) => !isPicture(pageName(path))));
  // The page reads a picture when a screen wants it.
  const pictures = new Set(all.map((path) => pageName(path).slice('TCGer/'.length)).filter(isPicture));
  for (const [path, file] of committed || []) {
    const name = pageName(join(checkout('tcger'), path));
    if (!name) continue;
    const picture = name.slice('TCGer/'.length);
    if (isPicture(picture)) pictures[file ? 'add' : 'delete'](picture);
    else if (file) sources[name] = file.content.toString('utf8');
    else delete sources[name];
  }
  return JSON.stringify({
    sources,
    path: 'mobile-apps/ios/TCGer/TCGer/',
    pictures: [...pictures],
    ...(committed && { committed: true }),
  });
}
// For the site: where to read TCGer, and AppPath's own samples. TCGer has no
// licence for others to publish it, so none of its source is on the site.
export function sourceList() {
  const git = (...args) => execFileSync('git', ['-C', swiftSource, ...args], { encoding: 'utf8' }).trim();
  const commit = git('rev-parse', 'HEAD');
  const path = git('rev-parse', '--show-prefix').replace(/\/$/, '');
  const tracked = git('-c', 'core.quotePath=false', 'ls-tree', '-r', '--name-only', 'HEAD', '.').split('\n');
  return JSON.stringify({
    repo: 'ahzs645/TCGer',
    path,
    commit,
    files: swiftFiles()
      .filter((file) => file !== samples)
      .map((file) => pageName(file).slice('TCGer/'.length))
      .filter(wanted),
    pictures: tracked.filter(isPicture),
    own: texts([samples]),
  });
}
// The names of the sample screens, in the order of the file.
export const sampleScreens = () =>
  [...readFileSync(samples, 'utf8').matchAll(/^#Preview\("([^"]+)"\)/gm)].map((match) => match[1]);

export const pageBundle = {
  entryPoints: [join(here, 'page/phone.js')],
  bundle: true,
  minify: true,
  format: 'esm',
  target: 'es2022',
  legalComments: 'none',
};
export async function buildInstant(site) {
  const out = join(site, 'lab/instant');
  if (!existsSync(join(out, 'engine.wasm.gz')))
    return console.log('No instant preview. See instant/build.sh');
  mkdirSync(out, { recursive: true });
  const { build } = await import('esbuild');
  await build({ ...pageBundle, outfile: join(out, 'phone.js') });
  copyFileSync(join(here, 'page/index.html'), join(out, 'index.html'));
  rmSync(join(out, 'source.json.gz'), { force: true });
  writeFileSync(join(out, 'source.json'), sourceList());
  console.log('Instant Swift preview', sampleScreens().length, 'screens');
}
if (process.argv[1] === fileURLToPath(import.meta.url))
  await buildInstant(resolve(process.argv[2] || 'dist/pages'));
