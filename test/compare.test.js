import assert from 'node:assert/strict';
import test from 'node:test';
import { readChanges } from '../scripts/apps/board/changes.js';
import { readName } from '../scripts/apps/compare/github.js';
import { createTrail, describeChanges, marksOf, thingsOf } from '../scripts/apps/compare/words.js';

const thing = (role, label, y, more) => ({
  role,
  label,
  value: '',
  file: 'A.swift',
  box: [20, y, 200, 40],
  ...more,
});
const said = (before, after) => describeChanges(before, after).map(({ text }) => text);

test('names of versions of TCGer, and nothing else', () => {
  const repo = 'ahzs645/TCGer';
  for (const [text, name] of [
    [' main ', 'main'],
    ['v1.2.0', 'v1.2.0'],
    ['feature/new-tabs', 'feature/new-tabs'],
    ['refs/tags/v1', 'v1'],
    ['4a67a93', '4a67a93'],
    ['https://github.com/ahzs645/TCGer/tree/feature/new-tabs', 'feature/new-tabs'],
    ['https://github.com/ahzs645/TCGer/commit/4a67a93', '4a67a93'],
    ['https://github.com/ahzs645/TCGer/releases/tag/v1.2.0', 'v1.2.0'],
  ])
    assert.equal(readName(text, repo), name);
  for (const text of [
    '',
    'someone:main',
    'main...other',
    '../main',
    'a/../b',
    '-main',
    'main?x=1',
    'a%2fb',
    'main lock',
    'x.lock',
    'a'.repeat(201),
    'https://github.com/someone/TCGer/tree/main',
    'https://github.com.example.com/ahzs645/TCGer/tree/main',
    'https://github.com/ahzs645/TCGer',
  ])
    assert.throws(() => readName(text, repo), undefined, text);
});

test('changes in words', () => {
  const rows = [thing('button', 'Add', 100), thing('text', 'Binders', 160), thing('text', 'Trades', 220)];
  assert.deepEqual(said(rows, rows), []);
  // The line of the source does not matter, and what is under a new row moves together.
  const lower = rows.slice(1).map((row) => ({ ...row, box: [20, row.box[1] + 60, 200, 40] }));
  assert.deepEqual(said(rows, [rows[0], thing('link', 'Scan', 160), ...lower]), [
    'New link “Scan”',
    '2 things moved 60 points down, from “Binders” to “Trades”',
  ]);
  assert.deepEqual(said(rows, [thing('button', 'Add card', 100), rows[1]]), [
    'The text “Trades” is gone',
    'The button changed from “Add” to “Add card”',
  ]);
  assert.deepEqual(
    said([thing('toggle', 'Show', 100, { value: 'Off' })], [thing('toggle', 'Show', 100, { value: 'On' })]),
    ['The switch “Show” changed from “Off” to “On”'],
  );
  assert.deepEqual(said([], [thing('button', 'Reset', 2000, { below: true })]), [
    'New button “Reset”, further down the screen',
  ]);
  // Two switches of one list are not the same one.
  assert.deepEqual(said([thing('switch', 'Show Prices, on', 700)], [thing('switch', 'Show Scan, on', 200)]), [
    'New switch “Show Scan, on”',
    'The switch “Show Prices, on” is gone',
  ]);
});

test('the parts of a screen that a person sees', () => {
  const frame = [0, 0, 100, 40];
  const tree = [
    {
      role: 'stack',
      frame,
      children: [
        {
          role: 'button',
          label: ' Add\n card ',
          frame,
          source: 'A.swift:12',
          children: [{ role: 'text', label: 'Add', frame }],
        },
        { role: 'text', label: 'Hidden', frame, accessibilityHidden: true },
        { role: 'text', label: 'Low', frame, offscreen: true },
      ],
    },
  ];
  assert.deepEqual(
    thingsOf(tree).map(({ role, label, file, below }) => [role, label, file, below]),
    [
      ['button', 'Add card', 'A.swift', false],
      ['text', 'Low', undefined, true],
    ],
  );
});

test('marks come from the words, and from the pictures where words are missing', () => {
  const words = describeChanges([thing('text', 'Old', 100)], [thing('text', 'New', 100)]);
  const marks = marksOf(
    [
      { kind: 'changed', box: [22, 104, 40, 20] },
      { kind: 'changed', box: [300, 500, 30, 30] },
    ],
    words,
  );
  assert.deepEqual(marks.at(-1), { kind: 'changed', box: [300, 500, 30, 30], from: [300, 500, 30, 30] });
  assert(!marks.some(({ box }) => box?.[1] === 104));
});

test('the changed files that lead to a screen', () => {
  const files = {
    'TCGer/Home.swift': 'struct HomeView { let row = CardRow() }',
    'TCGer/CardRow.swift': 'struct CardRow { let price = PriceTag() }',
    'TCGer/PriceTag.swift': 'struct PriceTag {}',
    'TCGer/Other.swift': 'struct OtherView {}',
  };
  const how = (names) =>
    createTrail(
      files,
      files,
      names.map((name) => ({ name })),
    )(new Set(['TCGer/Home.swift'])).map((row) => [row.name, row.how]);
  assert.deepEqual(how(['Other.swift', 'CardRow.swift', 'Home.swift']), [
    ['Home.swift', 'draws'],
    ['CardRow.swift', 'used'],
  ]);
  assert.deepEqual(how(['PriceTag.swift']), [['PriceTag.swift', 'used']]);
  assert.deepEqual(how(['Other.swift']), [['Other.swift', 'maybe']]);
});

test('changes.json for the board', () => {
  const file = {
    version: 1,
    screens: {
      home: {
        kind: 'changed',
        words: ['New button “Add”', 4],
        light: {
          share: 0.01,
          boxes: [
            [1, 2, 3, 4],
            ['x', 2, 3, 4],
            [1, 2],
          ],
        },
        dark: { share: 0.02, boxes: [] },
      },
      sets: { kind: 'added' },
      other: { kind: 'broken' },
    },
  };
  const read = readChanges(JSON.stringify(file));
  assert.deepEqual(
    [...read],
    [
      ['home', { kind: 'changed', boxes: [[1, 2, 3, 4]], share: 0.01, words: ['New button “Add”'] }],
      ['sets', { kind: 'added', boxes: [], share: 0, words: [] }],
    ],
  );
  assert.equal(readChanges(file, 'dark').get('home').share, 0.02);
  for (const wrong of ['', '{', 'null', '[]', '{"version":2,"screens":{}}', undefined])
    assert.equal(readChanges(wrong).size, 0);
});
