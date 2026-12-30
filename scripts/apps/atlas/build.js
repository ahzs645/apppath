// The recorded maps are in data/. crawl.js makes them from a built site.
import { copyFileSync, cpSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));

export function buildAtlas(site) {
  const out = site + '/lab/atlas';
  mkdirSync(out, { recursive: true });
  for (const file of ['index.html', 'atlas.css', 'atlas.js', 'screen.js'])
    copyFileSync(root + file, out + '/' + file);
  cpSync(root + 'data', out, { recursive: true });
}
