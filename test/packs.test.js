import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { openSymbols } from '../scripts/apps/packs/draw.js';
import { listPacks, packSymbols, writePack } from '../scripts/apps/packs/format.js';
import { openPack } from '../scripts/apps/packs/pack.js';
import { namesFor } from '../scripts/apps/packs/web.js';
import { shapesOf } from '../scripts/apps/packs/svg.js';

const square = (side) => `M0 0L${side} 0L${side} ${side}L0 ${side}Z`;
const frame = (side) => [side, side, 0, 0, 0, side, side];
const symbols = [
  {
    name: 'box',
    also: ['old.box'],
    frames: [frame(0.5), frame(1), frame(2)],
    shapes: [[square(0.5)], [square(1)], [square(2)]],
  },
  {
    name: 'badge',
    frames: [frame(1), frame(1), frame(1)],
    shapes: Array(3).fill([square(1), square(0.5), square(0.25)]),
    // The second is cut out of the first, and the third has a colour of its own.
    parts: [
      [2, 2, 2, 1, '', 0],
      [1, 1, 1, 0, '', 1],
      [2, 2, 2, 0, 'systemGreenColor@50', 2],
    ],
  },
];

test('A symbol has its names, its weights and the ways to paint it', () => {
  const found = openSymbols(new Uint8Array(packSymbols(symbols, { complete: true })));
  assert.deepEqual(found.names(), ['badge', 'box', 'old.box']);
  assert(found.complete && !found.has('circle'));
  assert.match(found.svg('box'), /viewBox="0 0 100 100".*d="M0 0L100 0L100 100L0 100Z" fill="currentColor"/);
  // Medium is a little of black.
  assert.match(found.svg('old.box', { weight: 500 }), /L118 0/);
  assert.equal(found.svg('circle'), undefined);

  const plain = found.svg('badge', { color: 'red' });
  assert.equal(plain.match(/fill="red"/g).length, 2);
  assert.match(plain, /<mask id="m0".*fill="#000".*<\/mask>/);
  assert.match(found.svg('badge', { type: 'hierarchical' }), /opacity="0.5"/);
  assert.match(
    found.svg('badge', { type: 'palette', paints: ['red', 'blue'] }),
    /fill="blue"[^>]*mask.*fill="red"/,
  );
  assert.match(found.svg('badge', { type: 'multicolor' }), /fill="#34c759" opacity="0.5"/);
});

test('A pack file is read again, and a wrong one says so', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'packs-'));
  try {
    const about = { name: 'Mine', licence: 'MIT' };
    writePack(join(folder, 'mine.apppack'), about, {
      symbols: packSymbols(symbols),
      system: Buffer.from('font'),
    });
    assert.deepEqual(listPacks(folder), { mine: { ...about, has: ['symbols', 'fonts'] } });
    const pack = await openPack(new Blob([readFileSync(join(folder, 'mine.apppack'))]));
    assert.equal(pack.about.name, 'Mine');
    assert.equal(Buffer.from(pack.part('system')).toString(), 'font');
    assert(openSymbols(pack.part('symbols')).has('old.box'));
    assert.equal(pack.part('mono'), undefined);
    await assert.rejects(openPack(new Blob(['no'])), /not a pack/);
  } finally {
    rmSync(folder, { recursive: true });
  }
});

test('A folder of SVG files becomes a pack', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'packs-'));
  try {
    mkdirSync(join(folder, 'icons'));
    const svg = (inside) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">${inside}</svg>`;
    writeFileSync(
      join(folder, 'icons/love.svg'),
      svg('<circle cx="5" cy="5" r="4" fill="none" stroke="#000"/>'),
    );
    writeFileSync(join(folder, 'icons/love-fill.svg'), svg('<path d="M1 1h8v8z"/>'));
    writeFileSync(join(folder, 'names'), '# a note\nheart love\nstar none\n');
    const out = join(folder, 'mine.apppack');
    const said = execFileSync(
      process.execPath,
      [
        'scripts/apps/packs/make.js',
        join(folder, 'icons'),
        '--names',
        join(folder, 'names'),
        '--name',
        'Mine',
        '--out',
        out,
      ],
      { encoding: 'utf8' },
    );
    assert.match(said, /star: there is no none\.svg/);
    const pack = openSymbols((await openPack(new Blob([readFileSync(out)]))).part('symbols'));
    assert.deepEqual(pack.names(), ['heart', 'heart.fill']);
  } finally {
    rmSync(folder, { recursive: true });
  }
});

test('Lines of an SVG get their width, and shapes keep their place', () => {
  const edges = (path) => {
    const values = path.match(/-?[\d.]+/g).map(Number);
    const of = (n) => values.filter((_, i) => i % 2 === n);
    return [Math.min(...of(0)), Math.min(...of(1)), Math.max(...of(0)), Math.max(...of(1))].map(
      (v) => Math.round(v * 100) / 100,
    );
  };
  const shapes = (inside) =>
    shapesOf(`<svg viewBox="0 0 100 100" fill="none" stroke="#000" stroke-width="10">${inside}</svg>`);
  assert.deepEqual(edges(shapes('<path d="M20 50H80"/>').join('')), [0.2, 0.45, 0.8, 0.55]);
  assert.deepEqual(
    edges(shapes('<rect x="10" y="20" width="30" height="40" fill="#000" stroke="none"/>').join('')),
    [0.1, 0.2, 0.4, 0.6],
  );
  assert.deepEqual(
    edges(shapes('<path d="M20 50H80" stroke-linecap="round"/>').join('')),
    [0.15, 0.45, 0.85, 0.55],
  );
  // A hole that the picture makes with `evenodd` runs the other way round.
  const hole = '<path fill-rule="evenodd" fill="#000" stroke="none" d="M0 0H90V90H0ZM30 30H60V60H30Z"/>';
  assert.match(shapes(hole)[0], /M0\.3 0\.6L0\.6 0\.6L0\.6 0\.3L0\.3 0\.3Z$/);
});

test('A name that is not there takes the nearest one', () => {
  assert.deepEqual([...namesFor('bell.badge.fill')], ['bell.badge.fill', 'bell.badge', 'bell.fill', 'bell']);
  assert.deepEqual([...namesFor('bell')], ['bell']);
});

test('The packs for everybody are free, and have the names that are listed', async () => {
  const packs = listPacks('scripts/apps/packs/free');
  assert.deepEqual(Object.keys(packs), ['lucide', 'material', 'usual']);
  for (const [id, { licence, local }] of Object.entries(packs)) {
    assert(licence && !local, id);
    const pack = await openPack(new Blob([readFileSync(`scripts/apps/packs/free/${id}.apppack`)]));
    const found = openSymbols(pack.part('symbols'));
    if (id === 'usual') assert.equal(found.names().length, 1707);
    else
      for (const line of readFileSync(`scripts/apps/packs/free/${id}.txt`, 'utf8').split('\n')) {
        const [name] = line.replace(/#.*/, '').trim().split(/\s+/);
        assert(!name || found.has(name), `${id} has no ${name}. Make it again, see PACKS.md.`);
      }
  }
});
