// Puts the pictures into the site with a list of them. They stay out of the
// source branch: shoot.js makes them, or copies the published ones.
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { flowRows, readFlows, writeFlow } from './flows.js';

export const pictureFolder = fileURLToPath(new URL('../../../.sources/pictures', import.meta.url));
export const pictureFile = (id, scheme) => id + (scheme === 'dark' ? '.dark' : '') + '.webp';

// The commits of the apps that a version of AppPath is built from.
export function pinsOf(setup) {
  const pins = {};
  for (const [, repo, commit] of setup.matchAll(/ahzs645\/(TCGer|PGMaps) ([0-9a-f]{40})/g))
    pins[repo] = commit;
  return pins;
}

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
// The workflows of the site: those in the flows folder, and the map that the
// crawler made of each app.
const here = fileURLToPath(new URL('.', import.meta.url));
// The crawler names a screen after the control that led to it.
const better = { 'Folder BINDERS 2': 'Collections' };
function mapFlow(name, start) {
  const { screens, links } = JSON.parse(readFileSync(join(here, '../atlas/data', name + '.json'), 'utf8'));
  const titles = new Map();
  for (const { id, title } of screens) {
    const plain = (better[title] || title)
      .replaceAll(/[:\n]|->|→/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 48);
    let unique = plain;
    for (let n = 2; [...titles.values()].includes(unique); n++) unique = plain + ' ' + n;
    titles.set(id, unique);
  }
  return writeFlow({
    name: 'App map',
    start,
    links: links
      .filter(({ from, to }) => from !== to)
      .map(({ from, to, name: control, nth }) => ({
        from: titles.get(from),
        to: titles.get(to),
        steps: [{ do: 'tap', name: control, ...(nth && { nth }) }],
      })),
  });
}
export const flowText = () =>
  [
    ...readdirSync(join(here, 'flows'))
      .filter((name) => name.endsWith('.txt'))
      .sort()
      .map((name) => readFileSync(join(here, 'flows', name), 'utf8')),
    mapFlow('tcger', 'uikit-home'),
    mapFlow('pgmaps', 'maps'),
  ].join('\n');
export const siteFlowRows = (rows, text = flowText()) => flowRows(readFlows(text).flows, rows);

// What was measured on each screen, with every component named once.
function packInspections(rows, from, out) {
  const file = join(from, 'inspections.json');
  const all = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  const parts = [];
  const known = new Map();
  const screens = {};
  for (const { id } of rows) {
    if (!all[id]) continue;
    const { parts: found, ...rest } = all[id];
    screens[id] = {
      ...rest,
      ...(found && {
        parts: found.map(([name, path, line, box]) => {
          const key = path + ':' + line;
          if (!known.has(key)) known.set(key, parts.push([name, path, line]) - 1);
          return [known.get(key), ...box];
        }),
      }),
    };
  }
  writeFileSync(join(out, 'inspections.json'), JSON.stringify({ parts, screens }) + '\n');
}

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
  const starts = join(from, 'starts.json');
  if (existsSync(starts)) {
    const all = JSON.parse(readFileSync(starts, 'utf8'));
    list.starts = Object.fromEntries(rows.flatMap(({ id }) => (all[id] ? [[id, all[id]]] : [])));
  }
  packInspections(rows, from, out);
  // Pictures that a browser took itself are of this build.
  const build = createHash('sha256');
  for (const name of programs) if (existsSync(join(site, name))) build.update(readFileSync(join(site, name)));
  list.build = build.digest('hex').slice(0, 10);
  writeFileSync(join(out, 'list.json'), JSON.stringify(list) + '\n');
  const count = Object.keys(list.light || {}).length;
  console.log('Pictures for', count, 'of', rows.length, 'views,', (bytes / 1e6).toFixed(1), 'MB');
}
