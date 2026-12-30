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
const load = (path) => JSON.parse(readFileSync(join(here, '../atlas', path), 'utf8'));

// The map of one app as a workflow. The board shows one phone, so only the
// first window counts. States such as "Search, taller" stay out: they would
// double the screens and lead nowhere new. If a screen is only reached through
// a state, its arrow has both taps.
export function mapFlow(map, { start, name = 'App map', window } = {}) {
  const inWindow = (screen) => !window || !screen.window || screen.window === window;
  // The crawler could not go this way again, so the board could not either.
  const known = new Map(map.screens.map((screen) => [screen.id, screen]));
  const usable = map.screens.filter((screen) => inWindow(screen) && !screen.outside && !screen.unsure);
  const titles = new Map();
  for (const { id, title } of usable.filter(({ state }) => !state)) {
    const plain = title
      .replaceAll(/[:\n]|->|→/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 48)
      .trim();
    let unique = plain;
    for (let n = 2; [...titles.values()].includes(unique); n++) unique = plain + ' ' + n;
    titles.set(id, unique);
  }
  const step = ({ name, nth }) => ({ do: 'tap', name, ...(nth && { nth }) });
  const good = map.links.filter(({ doubt, code }) => !doubt && !code);
  const links = [];
  const add = (from, to, steps) => {
    if (from !== to && titles.has(from) && titles.has(to)) links.push({ from, to, steps });
  };
  for (const link of good) {
    const [from, to] = [known.get(link.from), known.get(link.to)];
    if (!from || !to || from.state) continue;
    add(from.id, to.state ? to.of : to.id, [step(link)]);
  }
  for (const link of good) {
    const from = known.get(link.from);
    const into = from?.state && good.find((one) => one.to === from.id && one.from === from.of);
    // The way through a state only matters if there is no other.
    if (into && !links.some((one) => one.to === link.to)) add(from.of, link.to, [step(into), step(link)]);
  }
  const first = map.windows?.find(({ id }) => id === window)?.first || map.screens[0].id;
  return writeFlow({
    name,
    start,
    // A workflow starts at the screen of its first arrow.
    links: links
      .sort((a, b) => Number(b.from === first) - Number(a.from === first))
      .map(({ from, to, steps }) => ({ from: titles.get(from), to: titles.get(to), steps })),
  });
}
// Every app that the crawler mapped and that the board has a view of.
const mapFlows = () =>
  readdirSync(join(here, '../atlas/apps'))
    .filter((file) => file.endsWith('.json') && existsSync(join(here, '../atlas/data', file)))
    .map((file) => [load('apps/' + file), load('data/' + file)])
    .filter(([{ board }]) => board)
    .map(([{ board, workflow, windows }, map]) =>
      mapFlow(map, { start: board, name: workflow, window: windows?.[0].id }),
    );
export const flowText = () =>
  [
    ...readdirSync(join(here, 'flows'))
      .filter((name) => name.endsWith('.txt'))
      .sort()
      .map((name) => readFileSync(join(here, 'flows', name), 'utf8')),
    ...mapFlows(),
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
