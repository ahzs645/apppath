// AppPath's own symbols, which the engine for Swift has inside of it, as a pack for the other phones.
//   node scripts/apps/packs/usual.js
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { packSymbols, writePack } from './format.js';

const from = new URL('../../../.runtimes/swiftpeek/crates/symbols/data/symbols.bin', import.meta.url);
const counts = [2, 2, 4, 6, 0];

/** `[{ name, frames, shapes }]` from the engine's file. `xtask/src/symbols.rs` says how it is made. */
export function readUsual(data) {
  if (data.toString('latin1', 0, 4) !== 'SPSY') throw new Error('This is not the engine’s file of symbols.');
  const glyphs = data.readUInt16LE(6);
  let at = 10 + glyphs * 8;
  const rows = [];
  for (let n = data.readUInt16LE(8); n; n--) {
    const end = at + 1 + data[at];
    rows.push([data.toString('utf8', at + 1, end), data.readUInt16LE(end)]);
    at = end + 5;
  }
  const shape = (glyph) => {
    let from = at + data.readUInt32LE(10 + glyph * 8);
    const end = from + data.readUInt32LE(14 + glyph * 8);
    let path = '';
    while (from < end) {
      const op = data[from++];
      path += 'MLQCZ'[op];
      for (let i = 0; i < counts[op]; i++, from += 2) path += data.readInt16LE(from) / 4096 + ' ';
    }
    return path;
  };
  const byGlyph = new Map();
  for (const [name, glyph] of rows) {
    const same = byGlyph.get(glyph);
    if (same) same.also.push(name);
    else byGlyph.set(glyph, { name, also: [], frames: [[1, 1, 0, 0, 0, 1, 1]], shapes: [[shape(glyph)]] });
  }
  return [...byGlyph.values()];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const symbols = readUsual(readFileSync(from));
  const file = fileURLToPath(new URL('./free/usual.apppack', import.meta.url));
  const about = { name: 'AppPath’s own', licence: 'Phosphor, MIT, and Lucide, ISC', hidden: true };
  writePack(file, about, { symbols: packSymbols(symbols, { boxed: true }) });
  console.log(
    symbols.length +
      ' drawings for ' +
      symbols.reduce((sum, { also }) => sum + 1 + also.length, 0) +
      ' names',
  );
}
