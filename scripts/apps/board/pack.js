// Puts the pictures into the site with a list of them. They stay out of the
// source branch: shoot.js makes them, or copies the published ones.
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const pictureFolder = '.sources/pictures';
export const pictureFile = (id, scheme) => id + (scheme === 'dark' ? '.dark' : '') + '.webp';

const programs = [
  'lab/mobile/uikit.js',
  'lab/mobile/uikit/AppPathUIKit.wasm.gz',
  'lab/pgmaps-web/bundle.js',
  'lab/tcger-ios/TCGerIOS.wasm.gz',
  'lab/instant/engine.wasm.gz',
  'lab/instant/source.json',
  'lab/tcger-android/app.wasm.gz',
];

// Each picture has a short code for what is in it. A browser keeps its copy
// for as long as the code stays the same.
export function packPictures(site, rows, from = pictureFolder) {
  const out = join(site, 'lab/pictures');
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const list = {};
  let bytes = 0;
  for (const { id } of rows)
    for (const scheme of ['light', 'dark']) {
      const name = pictureFile(id, scheme);
      if (!existsSync(join(from, name))) continue;
      const picture = readFileSync(join(from, name));
      bytes += picture.length;
      (list[scheme] ||= {})[id] = createHash('sha256').update(picture).digest('hex').slice(0, 10);
      copyFileSync(join(from, name), join(out, name));
    }
  // Pictures that a browser took itself are of this build.
  const build = createHash('sha256');
  for (const name of programs) if (existsSync(join(site, name))) build.update(readFileSync(join(site, name)));
  list.build = build.digest('hex').slice(0, 10);
  writeFileSync(join(out, 'list.json'), JSON.stringify(list) + '\n');
  const count = Object.keys(list.light || {}).length;
  console.log('Pictures for', count, 'of', rows.length, 'views,', (bytes / 1e6).toFixed(1), 'MB');
}
