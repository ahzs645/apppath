// The recorded maps are in data/. crawl.js makes them from a built site.
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { appIds } from './settings.js';

const root = fileURLToPath(new URL('.', import.meta.url));

export function buildAtlas(site) {
  const out = site + '/lab/atlas';
  // Pictures of screens that are gone go too.
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  for (const file of ['index.html', 'atlas.css', 'atlas.js', 'plan.js', 'screen.js', 'steer.js'])
    copyFileSync(root + file, out + '/' + file);
  cpSync(root + 'data', out, { recursive: true });
  // The list of maps for the page, TCGer first as on the rest of the site.
  const maps = appIds()
    .filter((id) => existsSync(root + 'data/' + id + '.json'))
    .map((id) => ({ id, title: JSON.parse(readFileSync(root + 'data/' + id + '.json', 'utf8')).title }))
    .sort((a, b) => Number(b.id === 'tcger') - Number(a.id === 'tcger'));
  writeFileSync(out + '/apps.json', JSON.stringify(maps) + '\n');
}
