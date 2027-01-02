// Makes a pack of symbols and fonts. See PACKS.md.
//   npm run packs -- apple                              from this Mac, only for this Mac
//   npm run packs -- ./my-icons --name "My icons"       from SVG files named like the symbols
//   npm run packs -- ./my-icons --font Inter.ttf --names names.txt
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { packSymbols, writePack } from './format.js';
import { shapesOf } from './svg.js';

const here = new URL('.', import.meta.url).pathname;
// Git leaves this folder out, and `npm run check:site` looks for packs that must not be published.
export const localPacks = new URL('../../../.runtimes/packs/', import.meta.url).pathname;

const run = (command, ...args) => execFileSync(command, args, { encoding: 'utf8', maxBuffer: 1 << 28 });

/** Apple's symbols and fonts as this Mac has them. Its licence does not let anybody pass them on. */
export function applePack(file = join(localPacks, 'apple.apppack')) {
  if (process.platform !== 'darwin') throw new Error('Apple’s symbols and fonts can only be read on a Mac.');
  const glyphs = '/System/Library/CoreServices/CoreGlyphs.bundle/Contents/Resources/';
  const read = (name) => JSON.parse(run('plutil', '-convert', 'json', '-o', '-', glyphs + name));
  const names = Object.keys(read('name_availability.plist').symbols).sort();
  const also = {};
  for (const [old, name] of Object.entries(read('name_aliases.strings'))) (also[name] ??= []).push(old);

  const work = mkdtempSync(join(tmpdir(), 'apppath-pack-'));
  let symbols;
  try {
    writeFileSync(join(work, 'names'), names.join('\n'));
    run('swiftc', '-O', join(here, 'outlines.swift'), '-o', join(work, 'outlines'));
    console.log('Reading ' + names.length + ' symbols. This takes about three minutes.');
    run(join(work, 'outlines'), join(work, 'names'), join(work, 'out'));
    const known = new Set(names);
    symbols = readFileSync(join(work, 'out'), 'utf8')
      .trim()
      .split('\n')
      .map((line) => appleSymbol(JSON.parse(line)))
      .map((symbol) => ({ ...symbol, also: (also[symbol.name] ?? []).filter((old) => !known.has(old)) }));
  } finally {
    rmSync(work, { recursive: true });
  }

  const fonts = {
    system: 'SFNS.ttf',
    rounded: 'SFNSRounded.ttf',
    mono: 'SFNSMono.ttf',
    serif: 'NewYork.ttf',
    compact: 'SFCompact.ttf',
    'compact-rounded': 'SFCompactRounded.ttf',
  };
  const parts = { symbols: packSymbols(symbols, { complete: true }) };
  for (const [name, font] of Object.entries(fonts)) {
    const path = '/System/Library/Fonts/' + font;
    if (existsSync(path)) parts[name] = readFileSync(path);
    else console.log('This Mac has no ' + font + '.');
  }
  mkdirSync(localPacks, { recursive: true });
  const about = {
    name: 'Apple',
    about:
      'SF Symbols and San Francisco, read from this Mac (macOS ' +
      run('sw_vers', '-productVersion').trim() +
      ').',
    licence: 'Apple’s. For this computer only: do not publish it or send it to anybody.',
    local: true,
    own: true,
  };
  writePack(file, about, parts);
  return { file, symbols: symbols.length };
}

/** One symbol from the numbers of outlines.swift, which are for a size of 1000. */
export function appleSymbol({ name, mode, parts, frames, shapes }) {
  const small = (path) => path.replace(/-?\d+(\.\d+)?/g, (number) => Number(number) / 1000 + ' ');
  return {
    name,
    mode,
    parts,
    frames: frames.map((numbers) => numbers.map((value) => value / 1000)),
    shapes: shapes.map((drawing) => drawing.map(small)),
  };
}

/** SVG files with the names of the symbols, such as `heart.fill.svg`, or a list `heart.fill favorite`. */
export function folderPack({ folder, name, names, fonts = {}, licence = '', file }) {
  const files = new Set(readdirSync(folder).filter((entry) => entry.endsWith('.svg')));
  const wanted = new Map(
    names
      ? readFileSync(names, 'utf8')
          .split('\n')
          .map((line) => line.replace(/#.*/, '').trim().split(/\s+/))
          .filter(([symbol, icon]) => symbol && icon)
      : [...files].map((entry) => [entry.slice(0, -4), entry.slice(0, -4)]),
  );
  // A filled symbol takes the filled icon, when the set has one that is named like that.
  if (names)
    for (const [symbol, icon] of [...wanted])
      if (!wanted.has(symbol + '.fill') && files.has(icon + '-fill.svg'))
        wanted.set(symbol + '.fill', icon + '-fill');
  const symbols = [];
  for (const [symbol, icon] of wanted) {
    if (!files.has(icon + '.svg')) {
      console.log(symbol + ': there is no ' + icon + '.svg');
      continue;
    }
    try {
      const shapes = [shapesOf(readFileSync(join(folder, icon + '.svg'), 'utf8'))];
      symbols.push({ name: symbol, frames: [[1, 1, 0, 0, 0, 1, 1]], shapes });
    } catch (error) {
      console.log(symbol + ': ' + error.message);
    }
  }
  if (!symbols.length && !Object.keys(fonts).length) throw new Error('There is nothing to put in the pack.');
  const parts = symbols.length ? { symbols: packSymbols(symbols, { boxed: true }) } : {};
  for (const [kind, font] of Object.entries(fonts)) parts[kind] = readFileSync(font);
  writePack(file, { name, about: symbols.length + ' symbols', licence }, parts);
  return { file, symbols: symbols.length };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      name: { type: 'string' },
      names: { type: 'string' },
      licence: { type: 'string' },
      font: { type: 'string' },
      rounded: { type: 'string' },
      mono: { type: 'string' },
      serif: { type: 'string' },
      out: { type: 'string' },
    },
  });
  const [from] = positionals;
  if (!from) {
    console.log('npm run packs -- apple\nnpm run packs -- <folder with SVG files> --name "My icons"');
    process.exit(1);
  }
  let made;
  if (from === 'apple') made = applePack(values.out);
  else {
    if (!statSync(from, { throwIfNoEntry: false })?.isDirectory())
      throw new Error('There is no folder ' + from);
    const name = values.name ?? basename(from);
    const fonts = Object.fromEntries(
      [
        ['system', values.font],
        ['rounded', values.rounded],
        ['mono', values.mono],
        ['serif', values.serif],
      ].filter(([, font]) => font),
    );
    mkdirSync(localPacks, { recursive: true });
    const id = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    made = folderPack({
      folder: from,
      name,
      names: values.names,
      licence: values.licence,
      fonts,
      file: values.out ?? join(localPacks, id + '.apppack'),
    });
  }
  console.log(
    made.file + ': ' + made.symbols + ' symbols, ' + (statSync(made.file).size / 1e6).toFixed(1) + ' MB',
  );
  console.log('Choose it under Symbols and fonts.');
}
