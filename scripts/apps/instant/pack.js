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

const here = fileURLToPath(new URL('.', import.meta.url));
export const swiftSource = join(checkout('tcger'), 'mobile-apps/ios/TCGer/TCGer');
const samples = join(here, 'previews/TCGer.swift');

// What the page calls a file, or nothing for a file it does not use.
export function pageName(path) {
  if (resolve(path) === samples) return 'TCGer/AppPathPreviews.swift';
  const name = relative(swiftSource, path);
  if (name.startsWith('..') || !/\.(?:swift|svg)$|(?:set|xcassets)\/Contents\.json$/.test(name))
    return undefined;
  return 'TCGer/' + name.replaceAll('\\', '/');
}
export const swiftFiles = () => [
  samples,
  ...readdirSync(swiftSource, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .filter(pageName)
    .sort(),
];
const texts = (paths) =>
  Object.fromEntries(paths.map((path) => [pageName(path), readFileSync(path, 'utf8')]));
// For the hot reload server: the files as they are on this computer.
// `committed` has the files that the last commit has otherwise. See workspace/code.js.
export function localSource(committed) {
  const sources = texts(swiftFiles());
  for (const [path, file] of committed || []) {
    const name = pageName(join(checkout('tcger'), path));
    if (!name) continue;
    if (file) sources[name] = file.content.toString('utf8');
    else delete sources[name];
  }
  return JSON.stringify({ sources, ...(committed && { committed: true }) });
}
// For the site: where to read TCGer, and AppPath's own samples. TCGer has no
// licence for others to publish it, so none of its source is on the site.
export function sourceList() {
  const git = (...args) => execFileSync('git', ['-C', swiftSource, ...args], { encoding: 'utf8' }).trim();
  const commit = git('rev-parse', 'HEAD');
  const path = git('rev-parse', '--show-prefix').replace(/\/$/, '');
  return JSON.stringify({
    repo: 'ahzs645/TCGer',
    path,
    commit,
    files: swiftFiles()
      .filter((file) => file !== samples)
      .map((file) => pageName(file).slice('TCGer/'.length)),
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
