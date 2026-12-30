import { build } from 'esbuild';
import { resolve, dirname } from 'node:path';
import { writeFileSync as write, mkdirSync } from 'node:fs';
import { appBundle } from './bundle.js';
import { traceSources } from './source-lines.js';
// Keep the release snapshot separate. The website and chapter guide
// continue to use the current pinned catalogue.
const snapshot = process.argv.includes('--store');
for (const id of snapshot
  ? ['pgmaps-store']
  : process.argv.includes('--pgmaps')
    ? ['pgmaps-web']
    : ['tcger-web', 'pgmaps-web']) {
  const bundle = appBundle(id, { snapshot }),
    { repo, root } = bundle;
  const out = resolve(process.env.APPPATH_BUNDLE_OUT || (snapshot ? 'dist/new/store' : 'dist/pages/lab'), id);
  const lines = traceSources(bundle);
  mkdirSync(out, { recursive: true });
  const result = await build({ ...bundle.options, outfile: out + '/bundle.js' }).catch((e) => {
    throw Error(JSON.stringify(e.errors.map((m) => [m.text, m.location?.file]).slice(0, 15)));
  });
  const pathsUsed = Object.keys(result.metafile.inputs).filter((x) => resolve(x).startsWith(repo + '/'));
  if (!pathsUsed.some((p) => resolve(p) === root + '/src/App.tsx')) throw Error('Missing root');
  console.log(id, pathsUsed.length, 'upstream modules');
  for (const file of result.outputFiles) {
    mkdirSync(dirname(file.path), { recursive: true });
    write(file.path, file.path.endsWith('.js') ? lines.shorten(file.text) : file.contents);
  }
  write('dist/' + id + '-meta.json', JSON.stringify(result.metafile));
}
