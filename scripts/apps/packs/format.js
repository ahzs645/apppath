// A pack in one file: symbols, fonts or both, which the phones, the watch and the TV can use in
// the place of the built-in ones. See PACKS.md.
//   APPK, length of the list (u32), the list as JSON, then the parts one after the other.
// The whole file is packed with gzip. The symbols are in the form of crates/symbols/src/pack.rs.
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';

const unit = 4096;
const letters = { M: 0, L: 1, Q: 2, C: 3, Z: 4 };

/** `M1 2L3 4Z` as letters, each with its numbers. */
export const steps = (path) =>
  [...path.matchAll(/([MLQCZ])([^MLQCZ]*)/g)].map(([, letter, rest]) => [
    letter,
    rest.trim()
      ? rest
          .trim()
          .split(/[\s,]+/)
          .map(Number)
      : [],
  ]);

/**
 * `symbols` is a list of `{ name, also, frames, shapes, parts, mode }` with one frame (width, height,
 * baseline, and the box that a resizable symbol fills) and one list of paths for each drawing, all in units of the point size.
 * `parts` are the layers as outlines.swift has them; without them every
 * path is a layer that is drawn.
 */
export function packSymbols(symbols, { complete = false, boxed = false } = {}) {
  const drawings = symbols[0].frames.length;
  const colors = new Map();
  const color = (name) => {
    if (!name) return 255;
    if (!colors.has(name)) colors.set(name, colors.size);
    if (colors.size > 255) throw new Error('There are too many colours.');
    return colors.get(name);
  };
  const numbers = (values) => {
    const out = Buffer.alloc(values.length * 2);
    values.forEach((value, at) => {
      const whole = Math.round(value * unit);
      if (!Number.isFinite(whole) || Math.abs(whole) > 32767)
        throw new Error('A number is too large: ' + value);
      out.writeInt16LE(whole, at * 2);
    });
    return out;
  };
  const rows = [];
  const bodies = [];
  let length = 0;
  for (const { name, also = [], frames, shapes, mode = 1, parts } of symbols) {
    const out = [numbers(frames.flat()), Buffer.of(mode)];
    const shape = (at) => {
      const same = shapes.map((drawing) => steps(drawing[at]));
      for (const [step, [letter, first]] of same[0].entries()) {
        const all = same.map((drawing) => drawing[step]);
        if (all.some((other) => other?.[0] !== letter))
          throw new Error(name + ' has other parts in another weight.');
        out.push(
          Buffer.of(letters[letter]),
          numbers(first.flatMap((_, n) => all.map(([, values]) => values[n]))),
        );
      }
    };
    const layers = (list) => {
      for (const [mono, levels, colored, level, paint, inside] of list) {
        const group = Array.isArray(inside);
        out.push(Buffer.of(group ? 6 : 5, mono | (levels << 2) | (colored << 4), level, color(paint)));
        if (group) layers(inside);
        else shape(inside);
        if (group) out.push(Buffer.of(7));
      }
    };
    layers(parts ?? shapes[0].map((_, at) => [2, 2, 2, 0, '', at]));
    const body = Buffer.concat(out);
    for (const key of [name, ...also]) rows.push({ key: Buffer.from(key), at: length, length: body.length });
    bodies.push(body);
    length += body.length;
  }
  rows.sort((a, b) => Buffer.compare(a.key, b.key));
  const table = Buffer.concat([
    Buffer.of(colors.size),
    ...[...colors.keys()].map((name) => Buffer.concat([Buffer.of(name.length), Buffer.from(name)])),
  ]);
  const start = 12 + table.length + rows.reduce((sum, { key }) => sum + 9 + key.length, 0);
  const head = Buffer.alloc(12);
  head.write('APSP', 'latin1');
  head.set([1, (complete ? 1 : 0) + (boxed ? 2 : 0), drawings, 0], 4);
  head.writeUInt32LE(rows.length, 8);
  const index = rows.map(({ key, at, length }) => {
    const row = Buffer.alloc(key.length + 9);
    row[0] = key.length;
    key.copy(row, 1);
    row.writeUInt32LE(start + at, key.length + 1);
    row.writeUInt32LE(length, key.length + 5);
    return row;
  });
  return Buffer.concat([head, table, ...index, ...bodies]);
}

/** `parts` has the bytes of `symbols` and of each font by its name. */
export function writePack(file, about, parts) {
  let at = 0;
  const list = Object.entries(parts).map(([name, bytes]) => {
    const part = { name, at, length: bytes.length };
    at += bytes.length;
    return part;
  });
  const text = Buffer.from(JSON.stringify({ ...about, parts: list }));
  const head = Buffer.alloc(8);
  head.write('APPK', 'latin1');
  head.writeUInt32LE(text.length, 4);
  writeFileSync(file, gzipSync(Buffer.concat([head, text, ...Object.values(parts)])));
}

const read = new Map();
/** `{ id: { name, about, licence, has } }` of the packs in a folder. */
export function listPacks(folder) {
  const found = {};
  for (const name of existsSync(folder) ? readdirSync(folder).sort() : []) {
    if (!name.endsWith('.apppack')) continue;
    const file = folder + '/' + name;
    const key = file + statSync(file).mtimeMs;
    if (!read.has(key)) {
      const { parts, ...about } = aboutPack(file);
      const has = [
        parts.some((part) => part.name === 'symbols') && 'symbols',
        parts.some((part) => part.name !== 'symbols') && 'fonts',
      ].filter(Boolean);
      read.set(key, { ...about, has });
    }
    found[name.slice(0, -8)] = read.get(key);
  }
  return found;
}

/** What a pack says about itself. */
export function aboutPack(file) {
  const bytes = gunzipSync(readFileSync(file));
  if (bytes.toString('latin1', 0, 4) !== 'APPK') throw new Error(file + ' is not a pack.');
  return JSON.parse(bytes.toString('utf8', 8, 8 + bytes.readUInt32LE(4)));
}
