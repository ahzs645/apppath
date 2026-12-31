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
const load = (path) => JSON.parse(readFileSync(join(here, '../atlas', path), 'utf8'));

// The map of one app as a workflow. The board shows one phone, so only the
// first window counts. States such as "Search, taller" stay out: they would
// double the screens and lead nowhere new. If a screen is only reached through
// a state, its arrow has both taps.
const appMap = 'App map';
// A workflow stops at 80 screens (flows.js). The nearest ones to the start are kept.
const mostScreens = 79;
function titlesOf(map, window) {
  // Where the crawler could not go again, the board could not go either.
  const all = map.screens.filter(
    (screen) =>
      (!window || !screen.window || screen.window === window) &&
      !screen.outside &&
      !screen.unsure &&
      !screen.state,
  );
  const steps = ({ path = [] }) => path.length;
  const near = new Set(all.toSorted((a, b) => steps(a) - steps(b)).slice(0, mostScreens));
  const usable = all.filter((screen) => near.has(screen));
  const titles = new Map();
  for (const { id, title } of usable) {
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
  return titles;
}
export function mapFlow(map, { start, name = appMap, window } = {}) {
  const known = new Map(map.screens.map((screen) => [screen.id, screen]));
  const titles = titlesOf(map, window);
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
const maps = () =>
  readdirSync(join(here, '../atlas/apps'))
    .filter((file) => file.endsWith('.json') && existsSync(join(here, '../atlas/data', file)))
    .map((file) => [load('apps/' + file), load('data/' + file)])
    .filter(([{ board }]) => board)
    .map(([{ board, workflow, windows }, map]) => [
      map,
      { start: board, name: workflow, window: windows?.[0].id },
    ]);
// The crawler's own picture of a screen, until shoot.js took a larger one.
function crawled(rows) {
  const found = new Map();
  for (const [map, { start, name = appMap, window }] of maps()) {
    const titles = titlesOf(map, window);
    for (const { id, picture } of map.screens) {
      const row = rows.find(
        ({ view, group, title }) =>
          view?.id === start && group === 'Workflow: ' + name && title === titles.get(id),
      );
      if (row && picture) found.set(row.id, join(here, '../atlas/data', picture));
    }
  }
  return found;
}
// What was made with AppPath for its own two apps is in a workspace for each.
// Notes and versions in them stay off the site.
const shared = join(here, '../../../workspaces');
const sharedTexts = (app) => {
  const at = (...names) => join(shared, app, ...names);
  const text = (name) => (existsSync(at(name)) ? readFileSync(at(name), 'utf8') : '');
  const written = existsSync(at('flows')) ? readdirSync(at('flows')).sort() : [];
  return [
    ...written.filter((name) => name.endsWith('.txt')).map((name) => text(join('flows', name))),
    // One with a file is a copy of the text above.
    ...JSON.parse(text('flows.json') || '[]')
      .filter((flow) => !flow.file)
      .map((flow) => flow.text),
    text('links.txt'),
  ].filter(Boolean);
};
export const flowText = () =>
  [...['tcger', 'pgmaps'].flatMap(sharedTexts), ...maps().map(([map, about]) => mapFlow(map, about))].join(
    '\n',
  );
export const siteFlowRows = (rows, text = flowText()) => flowRows(readFlows(text).flows, rows);

// What was measured on each screen, with every component named once.
export function packInspections(rows, from, out) {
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

// The other way, to go on from what the site has: shoot.js reads its own files.
export function unpackInspections({ parts, screens }) {
  return Object.fromEntries(
    Object.entries(screens).map(([id, { parts: found, ...rest }]) => [
      id,
      { ...(found && { parts: found.map(([part, ...box]) => [...parts[part], box]) }), ...rest },
    ]),
  );
}

export function packPictures(site, rows, from = pictureFolder) {
  const out = join(site, 'lab/pictures');
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const list = {};
  const spare = crawled(rows);
  let bytes = 0;
  for (const { id } of rows)
    for (const scheme of ['light', 'dark']) {
      const name = pictureFile(id, scheme);
      const file = existsSync(join(from, name)) ? join(from, name) : scheme === 'light' && spare.get(id);
      if (!file) continue;
      const picture = readFileSync(file);
      bytes += picture.length;
      (list[scheme] ||= {})[id] = createHash('sha256').update(picture).digest('hex').slice(0, 10);
      copyFileSync(file, join(out, name));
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
