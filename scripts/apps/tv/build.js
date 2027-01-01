// The page with a TV and a watch, for the site.
import { build } from 'esbuild';
import { copyFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
export async function buildTv(site) {
  const out = site + '/lab/tv';
  mkdirSync(out, { recursive: true });
  for (const file of ['index.html', 'tv.css']) copyFileSync(here + file, out + '/' + file);
  await build({
    entryPoints: [here + 'page.js'],
    outfile: out + '/tv.js',
    bundle: true,
    minify: true,
    format: 'esm',
    target: 'es2022',
    loader: { '.swift': 'text' },
  });
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await buildTv(process.argv[2] || 'dist/pages');
