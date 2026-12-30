import assert from 'node:assert/strict';
import test from 'node:test';
import { readFlows } from '../scripts/apps/board/flows.js';
import { joinLinks, readLinks, writeLinks } from '../scripts/apps/board/links.js';

const text = `=== Flow: A
=== Start: maps
Maps -> Layers: tap "Layers"

=== Links
- maps -> saved: tap "Saved"
maps -> explore: note "After a \\"share\\" link"
saved → maps: tap "Menu", then tap "Maps"
`;

test('Links are read beside workflows, and written back the same', () => {
  const { links, problems } = readLinks(text);
  assert.deepEqual(problems, []);
  assert.deepEqual(links[0], { from: 'maps', to: 'saved', steps: [{ do: 'tap', name: 'Saved' }] });
  assert.equal(links[1].note, 'After a "share" link');
  assert.equal(links[2].steps.length, 2);
  assert.deepEqual(readLinks(writeLinks(links)).links, links);
  const { flows, problems: none } = readFlows(text);
  assert.deepEqual([flows.length, flows[0].links.length, none], [1, 1, []]);
});
test('A line that is not a link says so', () => {
  const { links, problems } = readLinks('=== Links\nmaps -> maps: tap "A"\nmaps -> saved: jump\nhello');
  assert.deepEqual(links, []);
  assert.equal(problems.length, 3);
});
test('Links join the arrows of a view, once, and only within an app', () => {
  const rows = [
    { id: 'maps', app: 'P', links: [{ from: 'maps', to: 'saved', steps: [], label: 'Old' }] },
    { id: 'saved', app: 'P' },
    { id: 'home', app: 'T' },
  ];
  const { links } = readLinks(
    '=== Links\nmaps -> saved: tap "Saved"\nsaved -> maps: tap "Maps"\nmaps -> home: tap "X"',
  );
  for (const _ of [1, 2])
    assert.deepEqual(
      joinLinks(rows, links).map(({ to }) => to),
      ['home'],
    );
  assert.deepEqual(
    rows[0].links.map(({ label }) => label),
    ['Old', 'Tap “Saved”'],
  );
  assert.equal(rows[1].links.length, 1);
  joinLinks(rows, []);
  assert.equal(rows[0].links.length, 1);
  assert.equal(rows[1].links, undefined);
});
