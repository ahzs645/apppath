// The packs of symbols and fonts that a page can use, and the parts of one. See PACKS.md.
import { keep, kept } from './kept.js';

/** Where the packs are from a page in a folder beside this one, such as `lab/tv/`. */
export const packsAt = '../packs/';
/** The pack that a person brought themselves. It stays in the browser. */
export const own = 'own';

const read = (answer) => {
  if (!answer.ok) throw Error('The pack could not be read');
  return answer.blob();
};

/** `{ id: { name, about, licence, has } }`, `has` being `symbols`, `fonts` or both. `at` is the folder. */
export async function listPacks(at = packsAt) {
  const list = await fetch(at + 'packs.json')
    .then((answer) => (answer.ok ? answer.json() : {}))
    .catch(() => ({}));
  for (const [id, { hidden }] of Object.entries(list)) if (hidden) delete list[id];
  const mine = await kept();
  if (mine) {
    const { about, names } = await openPack(mine).catch(() => ({}));
    if (about) list[own] = { ...about, has: kinds(names) };
  }
  return list;
}
const kinds = (names) =>
  [names.includes('symbols') && 'symbols', names.some((name) => name !== 'symbols') && 'fonts'].filter(
    Boolean,
  );

/** Reads a pack from a file. Throws words that can be shown. */
export async function openPack(blob) {
  const plain = await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip')))
    .arrayBuffer()
    .catch(() => undefined);
  const view = plain?.byteLength > 8 && new DataView(plain);
  if (!view || view.getUint32(0) !== 0x4150504b)
    throw Error('This file is not a pack. Make one with npm run packs.');
  const start = 8 + view.getUint32(4, true);
  const { parts, ...about } = JSON.parse(new TextDecoder().decode(new Uint8Array(plain, 8, start - 8)));
  const names = parts.map(({ name }) => name);
  return {
    about,
    names,
    part(name) {
      const found = parts.find((part) => part.name === name);
      return found && new Uint8Array(plain, start + found.at, found.length);
    },
  };
}

/** Keeps a file that a person chose, and says what is in it. */
export async function addPack(blob) {
  const { about, names } = await openPack(blob);
  await keep(blob);
  return { ...about, has: kinds(names) };
}

const opened = new Map();
/** The pack `id`, or nothing when the page has none with this name. */
export function pack(id) {
  if (!opened.has(id)) {
    const from =
      id === own ? kept() : /^[a-z0-9-]+$/.test(id) ? fetch(`${packsAt}${id}.apppack`).then(read) : undefined;
    opened.set(
      id,
      Promise.resolve(from)
        .then((blob) => blob && openPack(blob))
        .catch((error) => (console.error(error), undefined)),
    );
    if (id === own) opened.get(id).finally(() => opened.delete(own));
  }
  return opened.get(id);
}

/**
 * Brings symbols and fonts to an engine. `usual` reads one of AppPath's own fonts by its name, and
 * `changed` is called when something new can be drawn. `waits` hears whether files are on the way.
 */
export function createLook({ engine, watch = false, usual, changed, waits = () => {} }) {
  // The names that the engine asked for, and the pack that each came from.
  const asked = new Map();
  let fonts;
  const nothing = new Uint8Array(0);
  let coming = 0;
  const wait = (more) => waits((coming += more) > 0);
  async function bring(name) {
    const from = fonts;
    asked.set(name, from);
    wait(1);
    // A watch has narrower letters of its own.
    const narrow = { system: 'compact', rounded: 'compact-rounded' }[name];
    const given = (watch && from?.part(narrow)) || from?.part(name);
    const file = given ?? (name === 'system' ? nothing : await usual(name).catch(() => nothing));
    const late = asked.get(name) !== from;
    if (!late) engine.addFont(name, file, !!given && !!from.about.own);
    wait(-1);
    if (!late) changed();
  }
  return {
    /** The fonts that a text on the screen needs. */
    need(names = []) {
      for (const name of names) if (!asked.has(name)) bring(name);
    },
    /** `symbols` and `fonts` are the names of packs, or empty for AppPath's own. */
    async use({ symbols, fonts: wanted }) {
      const [drawn, written] = await Promise.all([symbols, wanted].map((id) => (id ? pack(id) : undefined)));
      const missing = (symbols && !drawn?.names.includes('symbols')) || (wanted && !written);
      engine.setSymbols(drawn?.part('symbols') ?? nothing);
      fonts = written;
      const again = new Set([...asked.keys(), 'system']);
      asked.clear();
      await Promise.all([...again].map(bring));
      return !missing;
    },
  };
}
