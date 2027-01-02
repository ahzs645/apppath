// Puts the free packs on the site, as `lab/packs/`.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { listPacks } from './format.js';

const here = fileURLToPath(new URL('.', import.meta.url));
// The licences that come with each of them.
const notices = [
  ['Lucide', '../../../node_modules/lucide-react/LICENSE'],
  ['Phosphor', '../licenses/phosphor.txt'],
  ['Material Symbols', '../android-ui/web/licenses/Apache-2.0.txt'],
];

export function publishPacks(site) {
  const out = site + '/lab/packs';
  mkdirSync(out, { recursive: true });
  // The viewer's files are not bundled.
  for (const file of ['pack.js', 'kept.js']) copyFileSync(here + file, out + '/' + file);
  const packs = listPacks(here + 'free');
  for (const [id, { name, local }] of Object.entries(packs)) {
    if (local) throw new Error(`The pack ${name} is for one computer only, so it cannot be on the site.`);
    copyFileSync(`${here}free/${id}.apppack`, `${out}/${id}.apppack`);
  }
  writeFileSync(out + '/packs.json', JSON.stringify(packs));
  writeFileSync(
    out + '/NOTICES.txt',
    notices.map(([name, file]) => name + '\n\n' + readFileSync(here + file, 'utf8')).join('\n\n\n'),
  );
}
