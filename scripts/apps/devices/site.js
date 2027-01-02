// Puts the 3D models on the site, and says what esbuild needs to build Devicer's code.
//   npm run lock:devices   after a change of vendor/devicer
// The lock is for check-site.js, which runs without the submodule.
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const read = (path) => JSON.parse(readFileSync(at(path), 'utf8'));
const devicer = '../../../vendor/devicer/';

/** The models on the site, by the name of their file, with the SHA-256 of each. */
export const lock = read('lock.json');
export const used = () => [...new Set(Object.values(read('models.json')))].sort();

/** The same three.js for Devicer and for AppPath, wherever the packages are. */
export const withDevicer = {
  alias: {
    three: at('../node_modules/three'),
    'three/addons': at('../node_modules/three/examples/jsm'),
  },
};
export const has = () => existsSync(at(devicer + 'catalog.json'));
function need() {
  if (!has()) throw Error('The 3D models are missing. Run: git submodule update --init vendor/devicer');
}

/** What the lock has to say for the models that vendor/devicer has now. */
export function lockOf() {
  need();
  const { standard, devices } = read(devicer + 'catalog.json');
  if (standard !== 1) throw Error('Devicer has a new standard. Read its STANDARD.md');
  return Object.fromEntries(
    used().map((id) => {
      const row = devices.find((device) => device.id === id);
      if (!row) throw Error('Devicer has no model ' + id);
      return [id + '.glb', row.sha256];
    }),
  );
}

export function publishModels(site) {
  need();
  const out = site + '/lab/devices/';
  mkdirSync(out, { recursive: true });
  for (const name of readdirSync(out)) if (!lock[name]) rmSync(out + name);
  for (const [name, digest] of Object.entries(lock)) {
    const file = at(devicer + 'models/' + name);
    if (createHash('sha256').update(readFileSync(file)).digest('hex') !== digest)
      throw Error(`${name} is not the locked one. Run: npm run lock:devices`);
    copyFileSync(file, out + name);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(at('lock.json'), JSON.stringify(lockOf(), null, 2) + '\n');
  console.log('Locked', used().length, 'models');
}
