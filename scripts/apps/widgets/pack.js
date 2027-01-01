// The files that draw widgets, and the list of TCGer's. None of TCGer's source is on the
// site: the phone reads it from TCGer's own repository, as the instant preview does.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkout } from '../checkout.js';

const here = fileURLToPath(new URL('.', import.meta.url));
const path = 'mobile-apps/ios/TCGer/TCGerWidgets';
export const widgetSource = () => join(checkout('tcger'), path);
// The page for a repository's app looks for widgets too, without a build.
export const plainFiles = ['find.js', 'swift.js'];
const isSwift = (name) => name.endsWith('.swift');

const git = (...args) =>
  execFileSync('git', ['-C', checkout('tcger'), '-c', 'core.quotePath=false', ...args], {
    encoding: 'utf8',
  }).trim();

/** For the site: where to read them. */
export function widgetList() {
  return JSON.stringify({
    repo: 'ahzs645/TCGer',
    path,
    commit: git('rev-parse', 'HEAD'),
    files: git('ls-tree', '-r', '--name-only', 'HEAD:' + path)
      .split('\n')
      .filter(isSwift),
  });
}
/** For the hot reload server and the tests: the files as they are on this computer. */
export function localWidgets() {
  const folder = widgetSource();
  // A checkout from before widgets has the folder only in its history.
  const here = existsSync(folder);
  const names = here
    ? readdirSync(folder, { recursive: true }).filter(isSwift).sort()
    : JSON.parse(widgetList()).files;
  const read = (name) =>
    here ? readFileSync(join(folder, name), 'utf8') : git('show', `HEAD:${path}/${name}`);
  return JSON.stringify({
    sources: Object.fromEntries(names.map((name) => ['TCGer/' + name.replaceAll('\\', '/'), read(name)])),
  });
}

export const workerBundle = {
  entryPoints: [join(here, 'worker.js')],
  bundle: true,
  minify: true,
  format: 'esm',
  target: 'es2022',
  legalComments: 'none',
};
export async function buildWidgets(site) {
  // They are drawn by the engine of the instant preview.
  if (!existsSync(join(site, 'lab/instant/engine.wasm.gz'))) return;
  const out = join(site, 'lab/widgets');
  mkdirSync(out, { recursive: true });
  const { build } = await import('esbuild');
  await build({ ...workerBundle, outfile: join(out, 'worker.js') });
  for (const name of plainFiles) copyFileSync(join(here, name), join(out, name));
  writeFileSync(join(out, 'source.json'), widgetList());
}
