import assert from 'node:assert/strict';
import test from 'node:test';
import { layoutBoard } from '../scripts/apps/board/layout.js';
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
