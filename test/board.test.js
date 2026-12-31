import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { packInspections, unpackInspections } from '../scripts/apps/board/pack.js';
import { layoutBoard } from '../scripts/apps/board/layout.js';
import { drawLine, planLine, sharedLine, spreadRails, thickness } from '../scripts/apps/board/arrows.js';
import { firstOf, wayTo } from '../scripts/apps/board/path.js';
import {
  flowOfRecording,
  flowRows,
  format as flowFormat,
  readFlows,
  writeFlow,
} from '../scripts/apps/board/flows.js';
import { maestroFlow, playwrightTest } from '../scripts/apps/views/export-test.js';
import { applyVersion, format, readVersions, requestVersions } from '../scripts/apps/board/versions.js';
import { handOverScreens } from '../scripts/apps/views/source.js';

const files = {
  'TCGer/Views/Home.swift': 'struct Home {\n    let a = 1\n    let b = 1\n}\n',
  'TCGer/Views/Other.swift': 'let a = 1\n',
};
const answer = `Here are two.
=== Screen: instant-home
=== Version: **Large totals**
--- File: \`mobile-apps/ios/TCGer/TCGer/Views/Home.swift\`
\`\`\`swift
<<<<<<< SEARCH
  let a = 1
=======
    let a = 2
>>>>>>> REPLACE
\`\`\`
=== Version: New file ===
--- File: mobile-apps/ios/TCGer/TCGer/Views/New.swift
\`\`\`swift
struct New {}
\`\`\`
`;

test('An agent’s answer becomes versions of the code', () => {
  const { versions, problems } = readVersions(answer);
  assert.deepEqual(problems, []);
  assert.deepEqual(
    versions.map(({ name, screen }) => [name, screen]),
    [
      ['**Large totals**'.replaceAll('*', ''), 'instant-home'],
      ['New file', 'instant-home'],
    ],
  );
  // A lost space at the start of a line does not matter.
  assert.deepEqual(applyVersion(files, versions[0]), {
    'TCGer/Views/Home.swift': 'struct Home {\n    let a = 2\n    let b = 1\n}\n',
  });
  assert.deepEqual(applyVersion(files, versions[1]), { 'TCGer/Views/New.swift': 'struct New {}\n' });
});
test('The form in the request can be read back', () => {
  const { versions, problems } = readVersions(format('instant-home'));
  assert.deepEqual(problems, []);
  assert.equal(versions[0].files[0].edits[0].replace, 'the new lines');
});
test('An edit that does not fit the code says why', () => {
  const read = (find) =>
    readVersions(
      `=== Version: A\n--- File: Views/Home.swift\n<<<<<<< SEARCH\n${find}\n=======\nx\n>>>>>>> REPLACE`,
    ).versions[0];
  assert.throws(() => applyVersion(files, read('let c = 1')), /not in Home\.swift/);
  assert.throws(() => applyVersion(files, read('= 1')), /more than once in Home\.swift/);
  assert.match(readVersions('Sorry, I cannot.').problems[0], /No version was found/);
  assert.match(readVersions('=== Version: A').problems[0], /has no code/);
  assert.match(
    readVersions('=== Version: A\n--- File: a.swift\n<<<<<<< SEARCH\nx').problems[0],
    /without its end/,
  );
});
test('The request names the screen, the code and the form of the answer', () => {
  const text = requestVersions({
    screen: 'instant-home',
    title: 'Home',
    idea: ' Larger totals ',
    count: 2,
    files: [{ name: 'Views/Home.swift', line: 4, href: 'https://github.com/a/b#L4' }],
    picked: 'BINDERS "2"',
    link: 'https://example.com/',
    settings: 'iPhone 17 Pro',
  });
  assert.match(text, /^Write 2 different versions/);
  assert.match(text, /Idea: Larger totals\n/);
  assert.match(text, /Picked on the screen: "BINDERS \\"2\\""/);
  assert.match(text, /- Views\/Home\.swift:4 https:/);
  assert.match(text, /=== Screen: instant-home/);
});
test('Several screens go to an agent in one prompt', () => {
  const rows = ['a', 'b'].map((id) => ({ id, title: id.toUpperCase(), group: 'G', app: 'PGMaps' }));
  const text = handOverScreens(rows, { note: 'Align them', settings: 'Dark', linkOf: ({ id }) => '#' + id });
  assert.match(
    text,
    /^Align them\n\nApp: PGMaps\. 2 screens:\n- "A" \(G, view a\): #a\n- "B" \(G, view b\): #b\n/,
  );
});
test('Screens on the board do not overlap', () => {
  const rows = (n, name) => Array.from({ length: n }, (_, i) => ({ id: name + i }));
  const groups = [3, 1, 40, 7, 2].map((n, i) => ({ title: 'G' + i, rows: rows(n, 'g' + i + '-') }));
  const { frames, titles, width, height } = layoutBoard(groups, [402, 874], [1200, 800]);
  assert.equal(frames.length, 53);
  assert.equal(titles.length, 5);
  for (const [i, a] of frames.entries())
    for (const b of frames.slice(i + 1)) assert(Math.abs(a.x - b.x) > 402 || Math.abs(a.y - b.y) > 874);
  for (const { x, y } of frames) assert(x >= 0 && y > 0 && x + 402 <= width && y + 874 <= height);
  // It is about as wide as the window it is for.
  assert(width / height > 0.8 && width / height < 3, String(width / height));
});

const flow = `=== Flow: Add a binder
=== Start: uikit-home
1. Home -> Binders: tap "Collections"
- Binders → New binder: tap "New Binder" #2, then scroll down 200
New binder -> Named: type "Name" = "A, then \\"B\\"", then press Return
New binder -> Binders: tap "Cancel"
Binders -> Map: tap at 50% 25.5%
Map -> Moved: do {"do":"drag","at":[10,10],"path":[[50,50,100]]}
`;
test('A workflow is read, can be written again and gives the way to each screen', () => {
  const { flows, problems } = readFlows(flow);
  assert.deepEqual(problems, []);
  const [{ screens, links, start }] = flows;
  assert.equal(start, 'uikit-home');
  assert.deepEqual(
    screens.map(({ name, depth, parent }) => [name, depth, parent]),
    [
      ['Home', 0, undefined],
      ['Binders', 1, 'Home'],
      ['New binder', 2, 'Binders'],
      ['Map', 2, 'Binders'],
      ['Named', 3, 'New binder'],
      ['Moved', 3, 'Map'],
    ],
  );
  assert.deepEqual(screens[4].steps, [
    { do: 'tap', name: 'Collections' },
    { do: 'tap', name: 'New Binder', nth: 1 },
    { do: 'scroll', at: [50, 55], by: [0, 200] },
    { do: 'type', name: 'Name', text: 'A, then "B"' },
    { do: 'key', key: 'Enter' },
  ]);
  assert.equal(links.length, 6);
  assert.deepEqual(readFlows(writeFlow(flows[0])).flows[0], flows[0]);
});
test('A workflow with faults says what they are', () => {
  const says = (text, pattern) => assert.match(readFlows(text).problems.join(' '), pattern);
  says('Hello', /No workflow was found/);
  says('=== Flow: A\nX -> Y: tap "B"', /does not say which view/);
  says('=== Flow: A\n=== Start: maps\nX -> Y: fetch("https://x")', /not in a form/);
  says('=== Flow: A\n=== Start: maps\nX -> Y: tap "B"\nZ -> Q: tap "C"', /nothing leads to “Z”/);
  assert.deepEqual(readFlows(flowFormat('maps')).problems, []);
});
test('The screens of a workflow become views with arrows', () => {
  const views = [{ id: 'uikit-home', app: 'TCGer', url: 'lab/tcger-ios/?ap-view=uikit-home' }];
  const rows = flowRows(readFlows(flow).flows, views);
  assert.equal(rows[0].id, 'flow-tcger-add-a-binder-home');
  assert.equal(new Set(rows.map(({ id }) => id)).size, 6);
  assert.equal(rows[2].parentId, rows[1].id);
  assert.equal(rows[2].links[1].label, 'Tap “Cancel”');
  const { frames } = layoutBoard([{ title: 'F', rows }], [402, 874], [1200, 800]);
  const at = new Map(frames.map(({ row, x, y }) => [row.id, { x, y }]));
  // What a screen leads to is below it.
  for (const row of rows.slice(1)) assert(at.get(row.id).y > at.get(row.parentId).y + 874);
  for (const [i, a] of frames.entries())
    for (const b of frames.slice(i + 1)) assert(Math.abs(a.x - b.x) > 402 || Math.abs(a.y - b.y) > 874);
});
test('A check is a step that belongs to the screen before it', () => {
  const steps = readFlows(`${flow}Named -> Done: tap "Save", then see "A, then \\"B\\""`).flows[0].links.at(
    -1,
  ).steps;
  assert.deepEqual(steps.at(-1), { do: 'see', text: 'A, then "B"' });
  const text = flowOfRecording(
    [
      { do: 'tap', kind: 'button', name: 'Save', at: [1, 1] },
      { do: 'see', text: 'Total $12.50' },
    ],
    { name: 'Mine', start: 'maps', first: 'Maps' },
  );
  assert.match(text, /^Maps -> Save: tap "Save", then see "Total \$12\.50"$/m);
  const typed = flowOfRecording(
    [
      { do: 'type', name: 'Search', text: 'flame' },
      { do: 'see', text: 'Flame' },
    ],
    { name: 'Mine', start: 'maps', first: 'Maps' },
  );
  assert.match(typed, /^Maps -> Typed flame: /m);
  const row = { id: 'uikit-home', app: 'TCGer', title: 'Home' };
  const { steps: saved } = readFlows(text).flows[0].links[0];
  assert.match(
    playwrightTest({ row, steps: saved, site: 'https://x.test/' }),
    /Total\\s\+\\\$12\\\.50\/i.*toBeVisible/s,
  );
  assert.match(maestroFlow({ row, steps: saved }), /- assertVisible:\n {4}text: /);
});
test('A recording becomes a workflow', () => {
  const text = flowOfRecording(
    [
      { do: 'scroll', at: [50, 50], by: [0, 300], wait: 1 },
      { do: 'tap', kind: 'button', name: 'Open: it', at: [1, 1], wait: 5 },
      { do: 'type', name: 'Password', secret: true },
      { do: 'type', name: 'Name', text: 'Tide' },
    ],
    { name: 'Mine', start: 'maps', first: 'Maps' },
  );
  const { flows, problems } = readFlows(text);
  assert.deepEqual(problems, []);
  assert.deepEqual(
    flows[0].screens.map(({ name }) => name),
    ['Maps', 'Open it', 'Typed Tide'],
  );
  assert.doesNotMatch(text, /Password/);
});
test('The workflows of the site can be read', async () => {
  const { flowText } = await import('../scripts/apps/board/pack.js');
  const { flows, problems } = readFlows(flowText());
  assert.deepEqual(problems, []);
  assert(flows.length >= 3);
});

test('The way from one screen to another is the shortest one', () => {
  const views = [{ id: 'uikit-home', app: 'TCGer', url: 'lab/tcger-ios/?ap-view=uikit-home' }];
  const rows = flowRows(readFlows(flow).flows, views);
  const id = (name) => rows.find(({ title }) => title === name).id;
  const names = (way) => way?.map(({ to }) => rows.find((row) => row.id === to).title);
  assert.deepEqual(names(wayTo(rows, id('Home'), id('Moved'))), ['Binders', 'Map', 'Moved']);
  assert.deepEqual(names(wayTo(rows, id('New binder'), id('Map'))), ['Binders', 'Map']);
  assert.deepEqual(wayTo(rows, id('Home'), id('Home')), []);
  assert.equal(wayTo(rows, id('Moved'), id('Home')), undefined);
  assert.equal(firstOf(rows, rows.at(-1)).title, 'Home');
});
test('A line leaves beside its control, on the nearer side, and does not cross a screen', () => {
  const size = [402, 874];
  const [from, between, to] = [0, 1300, 2600].map((y) => ({ x: 600, y }));
  const frames = [from, between, to];
  const { points, start, box, tag } = planLine(from, to, size, { start: [80, 25, 20, 10], frames });
  assert(start[0] > 600 + 402 * 0.8 && start[0] <= 1002 && Math.abs(start[1] - 218.5) < 1);
  assert.deepEqual(box.map(Math.round), [881, 175, 80, 87]);
  assert(crosses(points.slice(1), frames, size) === 0, JSON.stringify(points));
  // It ends at the middle of the top edge, from straight above, and its name is there.
  assert.deepEqual(points.at(-1), [801, 2600]);
  assert(points.at(-2)[0] === 801 && points.at(-2)[1] <= 2525);
  assert.deepEqual(tag, [801, 2600]);
  assert(planLine(from, to, size, { start: [20, 25, 20, 10] }).start[0] < 700);
});
// How many screens the pieces of a line go through.
const crosses = (points, frames, [width, height]) =>
  points.slice(1).reduce((sum, b, i) => {
    const a = points[i];
    return (
      sum +
      frames.filter(
        ({ x, y }) =>
          Math.min(a[0], b[0]) < x + width &&
          Math.max(a[0], b[0]) > x &&
          Math.min(a[1], b[1]) < y + height &&
          Math.max(a[1], b[1]) > y,
      ).length
    );
  }, 0);
test('A line back or beside keeps to the gaps, and its head points where it ends', () => {
  const size = [402, 874];
  const row = [0, 522, 1044].map((x) => ({ x, y: 1184 }));
  const home = { x: 522, y: 0 };
  const frames = [home, ...row];
  // Past the screen in between, and in from above.
  const along = planLine(row[0], row[2], size, { start: [90, 90, 10, 5], frames });
  assert.equal(crosses(along.points.slice(1), frames, size), 0);
  assert.deepEqual(along.points.at(-1), [1245, 1184]);
  assert.equal(drawLine(along).tip.turn, 90);
  // Back up, into the nearer side.
  const back = planLine(row[0], home, size, { start: [10, 95, 10, 5], frames });
  assert.equal(crosses(back.points.slice(1), frames, size), 0);
  assert.deepEqual(back.points.at(-1), [522, 437]);
  assert.equal(drawLine(back).tip.turn, 0);
  assert.deepEqual(back.tag[1], 1184);
  // Two that would lie on each other get a height each, unless they come together.
  const pair = () =>
    [row[1], row[2]].map((to) => planLine(row[0], to, size, { start: [90, 50, 5, 5], frames }));
  const heights = (plans) => {
    spreadRails(plans, frames, size);
    return new Set(plans.map(({ rails }) => rails.at(-1).to[1])).size;
  };
  assert.equal(heights(pair()), 2);
  assert.equal(heights(pair().map((plan) => ({ ...plan, into: 'one' }))), 1);
  // Under the phones a line starts at the edge.
  assert(drawLine(along, true).d.endsWith('L402 1970.6'), drawLine(along, true).d);
  // Without a tree it goes below the names and into the side.
  const [a, b] = [0, 494].map((x) => ({ x, y: 190, close: true }));
  const close = planLine(a, b, size, { frames: [a, b] });
  assert.deepEqual(close.points.at(-1), [494, 627]);
  assert.equal(close.tag[1], 190 + 874 + 125);
});

test('the ways on from one screen share a line that gets thinner after each screen', () => {
  const size = [400, 860];
  const from = { x: 1000, y: 0 };
  const near = [600, 1400, 1900].map((x) => ({ x, y: 1130 }));
  const { parts, counts } = sharedLine(from, near, size, -45);
  assert.equal(parts.filter(({ last }) => last).length, 3);
  assert.equal(parts.find(({ first }) => first).n, 3);
  // To the right there are two screens, and after the first of them one.
  assert(parts.some(({ d, n }) => d.startsWith('M1200 1037') && d.endsWith('L1600 1055') && n === 2));
  assert(parts.some(({ d, n }) => d === 'M1600 1055L2082 1055' && n === 1));
  // Each branch has its own head, which points down at the middle of its screen.
  assert.deepEqual(
    parts.filter(({ last }) => last).map(({ tip }) => [tip.x, tip.y, tip.turn]),
    [800, 1600, 2100].map((x) => [x, 1130, 90]),
  );
  assert.deepEqual(counts, []);
  // Rows further down are reached along the edge. The line there carries what is left.
  const far = [2260, 3390].flatMap((y) => [0, 500].map((x) => ({ x, y })));
  const long = sharedLine(from, [...near, ...far], size, -45);
  assert.deepEqual(
    long.counts.map(({ y, n }) => [y, n]),
    [
      [2185, 2],
      [3315, 2],
    ],
  );
  assert.deepEqual(
    long.parts.filter(({ d }) => /L-45 \d+$/.test(d)).map(({ n }) => n),
    [4, 2],
  );
  assert(thickness(1) === 1 && thickness(34) > thickness(6) && thickness(500) === 4);
});

test('measurements that were pulled from the site are the ones that were packed', (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'apppath-pack-'));
  t.after(() => rmSync(folder, { recursive: true }));
  const file = join(folder, 'inspections.json');
  const all = {
    home: { parts: [['Card', 'Card.swift', 4, [0, 10, 20, 30]]], controls: [], light: { findings: [] } },
    list: {
      parts: [
        ['Row', 'Row.swift', 2, [1, 2, 3, 4]],
        ['Card', 'Card.swift', 4, [5, 6, 7, 8]],
      ],
    },
    plain: { controls: [] },
  };
  writeFileSync(file, JSON.stringify(all));
  packInspections([{ id: 'home' }, { id: 'list' }, { id: 'plain' }, { id: 'none' }], folder, folder);
  assert.deepEqual(unpackInspections(JSON.parse(readFileSync(file, 'utf8'))), all);
});
