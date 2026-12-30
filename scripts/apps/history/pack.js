// Puts the kept versions into the site. The file for the next comparison goes
// along, because the next version may be made on another computer.
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const historyFolder = fileURLToPath(new URL('../../../.sources/history', import.meta.url));

export function packHistory(site, from = historyFolder) {
  const out = join(site, 'lab/history');
  rmSync(out, { recursive: true, force: true });
  mkdirSync(join(out, 'p'), { recursive: true });
  if (existsSync(join(from, 'index.json'))) cpSync(from, out, { recursive: true });
  else writeFileSync(join(out, 'index.json'), JSON.stringify({ version: 1, versions: [] }) + '\n');
}
