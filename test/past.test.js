import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { differencesOf, picturesOf } from '../scripts/apps/board/past.js';
import { keepVersion } from '../scripts/apps/history/keep.js';

const view = (light, more) => ({ title: 'One', group: 'Tabs', app: 'TCGer', light, ...more });
const changed = (...words) => ({ kind: 'changed', words, light: { boxes: [[1, 2, 3, 4]], share: 0.1 } });

test('differences between versions, over one step or several', () => {
  const versions = [
    {
      views: { a: view('a3'), b: view('b1'), n: view('n1') },
      since: { screens: { a: changed('Two'), b: changed() } },
    },
    { views: { a: view('a2'), b: view('b2') }, since: { screens: { a: changed('One'), b: changed() } } },
    { views: { a: view('a1'), b: view('b1'), g: view('g1') }, unseen: [] },
  ];
  const all = differencesOf(versions);
  assert.deepEqual(all.get('a').words, ['Two', 'One']);
  assert.equal(all.get('a').boxes.length, 2);
  assert.equal(all.has('b'), false, 'it went back to what it was');
  assert.equal(all.get('n').kind, 'added');
  assert.equal(all.get('g').kind, 'gone');
  assert.equal(differencesOf(versions.slice(0, 1)).size, 0);
  // Without a picture then, nobody knows whether the screen is new.
  assert.equal(differencesOf([versions[0], { views: {}, unseen: ['a', 'b', 'n'] }]).size, 0);
  // In dark mode without dark pictures, the light ones say where.
  assert.equal(differencesOf(versions.slice(0, 2), 'dark').get('a').boxes.length, 1);
});

test('each different picture of a screen once', () => {
  const versions = ['x', 'x', 'y'].map((light, id) => ({ id, views: { a: view(light) } }));
  assert.deepEqual(
    picturesOf([...versions, { views: {} }], 'a').map(({ picture, versions }) => [picture, versions.length]),
    [
      ['x', 2],
      ['y', 1],
    ],
  );
});

test('a kept version stores only the pictures that look different', async () => {
  const [folder, from] = ['kept', 'from'].map((name) => mkdtempSync(join(tmpdir(), 'past-' + name)));
  const rows = ['a', 'b', 'c'].map((id) => ({ id, title: id, group: 'Tabs', app: 'TCGer' }));
  const put = (id, text) => writeFileSync(join(from, id + '.webp'), text);
  const keep = (n, screens, limit) =>
    keepVersion({
      folder,
      from,
      rows,
      limit,
      about: { date: '2026-01-0' + n, commit: String(n).repeat(40), apps: {} },
      compare: async () => ({ screens }),
    });
  const pictures = () => readdirSync(join(folder, 'p')).length;
  try {
    put('a', 'a1');
    put('b', 'b1');
    assert.equal((await keep(1)).id, '2026-01-01-1111111');
    // Taken again: other bytes, the same look.
    put('b', 'b1 again');
    assert.equal((await keep(2, {})).id, undefined, 'nothing changed');
    put('a', 'a2');
    put('c', 'c1');
    const { counts } = await keep(3, { a: changed(), c: { kind: 'added', words: [] } });
    assert.deepEqual(counts, { changed: 1, added: 0, gone: 0 });
    assert.equal(pictures(), 4);
    // The oldest version goes, and the pictures that only it had.
    put('a', 'a3');
    const { index } = await keep(4, { a: changed() }, 2);
    assert.deepEqual(
      index.versions.map(({ id }) => id),
      ['2026-01-04-4444444', '2026-01-03-3333333'],
    );
    assert.equal(pictures(), 4);
  } finally {
    for (const one of [folder, from]) rmSync(one, { recursive: true });
  }
});
