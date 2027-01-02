// Puts the built Android app into the site. The two WebAssembly files are sent
// compressed, because GitHub Pages does not compress them itself.
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';

const root = dirname(fileURLToPath(import.meta.url));
export const androidFiles = ['index.html', 'phone.js', 'phone.css', 'look.js', 'notice.js'];
// The iPhone's own settings, which work for this phone too.
export const sharedControls = ['settings.js', 'locale.js', 'location.js', 'network.js', 'colours.js'];
const programs = ['app.wasm', 'skiko.wasm'];

export function packAndroid(site, { built = join(root, 'dist') } = {}) {
  const out = join(site, 'lab/tcger-android');
  if (existsSync(join(built, 'app.wasm'))) {
    mkdirSync(out, { recursive: true });
    cpSync(built, out, { recursive: true, filter: (path) => !path.endsWith('.wasm') });
    for (const name of programs)
      writeFileSync(join(out, name + '.gz'), gzipSync(readFileSync(join(built, name)), { level: 9 }));
  }
  if (!existsSync(join(out, 'app.wasm.gz'))) return false;
  // These can change without a new build.
  for (const name of androidFiles) copyFileSync(join(root, 'web', name), join(out, name));
  mkdirSync(join(site, 'lab/controls'), { recursive: true });
  for (const name of sharedControls)
    copyFileSync(join(root, '../controls', name), join(site, 'lab/controls', name));
  cpSync(join(root, 'web/licenses'), join(out, 'licenses'), { recursive: true });
  return true;
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href)
  if (!packAndroid(process.env.APPPATH_SITE_OUT || 'dist/pages'))
    throw Error('Run npm run build:android first');
