import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { hidden, maskHeaders, maskText, maskUrl, maskValue } from '../scripts/apps/run/mask.js';
import { cleanRun, isId, newId } from '../scripts/apps/run/format.js';
import { recordRun, stepAt, storedChanges } from '../scripts/apps/run/record.js';
import { runFiles } from '../scripts/apps/run/files.js';
import { momentAt, nextMark, placeOf, playedTo, sayTime, scrubber } from '../scripts/apps/run/scrub.js';
import { issueLink, issueOf, longestLink, repositoryOf } from '../scripts/apps/run/issue.js';
import { closing, forAgent, tellRun, tellStep } from '../scripts/apps/run/words.js';
import { follow, linked, mapRows, screenCalled, shortest } from '../scripts/apps/run/map.js';
import { inScript, join as joinCode, page } from '../scripts/apps/run/one-file.js';
import { runFiles as published } from '../scripts/apps/views/build.js';

const token = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmN';

test('Secrets leave addresses, headers, texts and stored values, and names stay', () => {
  const url = maskUrl(
    `https://ana:pw@api.example/v1?token=abc&page=2&X-Amz-Signature=9f&key=K1&name=river#access_token=${token}`,
  );
  assert.equal(
    url,
    `https://${hidden}@api.example/v1?token=${hidden}&page=2&X-Amz-Signature=${hidden}&key=${hidden}&name=river#access_token=${hidden}`,
  );
  assert.equal(maskUrl(url), url, 'Twice is the same as once');
  assert.equal(
    maskUrl('https://tiles.example/14/2600/5300.pbf?v=3'),
    'https://tiles.example/14/2600/5300.pbf?v=3',
  );
  assert.deepEqual(
    maskHeaders({ Authorization: 'Bearer abc', 'X-Api-Key': 'k', 'content-type': 'text/css' }),
    {
      Authorization: hidden,
      'X-Api-Key': hidden,
      'content-type': 'text/css',
    },
  );
  const text = maskText(
    `Could not load https://a.example/?api_key=1234 with Bearer ${token}, password: "hunter2"`,
  );
  assert.equal(
    text,
    `Could not load https://a.example/?api_key=${hidden} with Bearer ${hidden}, password: ${hidden}`,
  );
  assert.equal(maskText(text), text);
  assert.equal(maskText('Unexpected token < in JSON'), 'Unexpected token < in JSON');
  assert.equal(maskValue('refreshToken', 'abc'), hidden);
  assert.equal(
    maskValue('user', '{"name":"Ana","session":{"accessToken":"abc"},"list":[1,null]}'),
    `{"name":"Ana","session":"${hidden}","list":[1,null]}`,
  );
  assert.equal(maskValue('theme', 'dark'), 'dark');
  assert.equal(maskValue('blob', 'Aa1'.repeat(14)), hidden);
});

test('A request belongs to the step that had begun last when it was asked', () => {
  const steps = [0, 1000, 5000].map((time) => ({ startedAt: new Date(time).toISOString() }));
  assert.deepEqual(
    [-5, 0, 999, 1000, 4999, 9000].map((time) => stepAt(steps, time)),
    [0, 0, 0, 1, 1, 2],
  );
  assert.equal(stepAt(steps, 0, 1), 1, 'Never one of an earlier phone');
});

test('Stored data says what came, went and changed', () => {
  const item = (area, name, mark, value) => ({ area, name, mark, value });
  assert.deepEqual(
    storedChanges(
      [
        item('localStorage', 'a', '1', 'x'),
        item('localStorage', 'b', '1', 'y'),
        item('IndexedDB', 'b', '1', 'z'),
      ],
      [
        item('localStorage', 'a', '2', 'w'),
        item('IndexedDB', 'b', '1', 'z'),
        item('IndexedDB', 'c', '1', '1 record'),
      ],
    ).map(({ kind, area, name }) => [kind, area, name]),
    [
      ['added', 'IndexedDB', 'c'],
      ['removed', 'localStorage', 'b'],
      ['changed', 'localStorage', 'a'],
    ],
  );
});

// A phone that is only words.
async function sample({ files, secret = 'correct horse' } = {}) {
  let time = Date.parse('2026-12-30T10:00:00Z');
  const phone = { words: [[0, 0, 100, 20, 'Home, heading']], stored: [], requests: [], messages: [] };
  const saved = [];
  const pictures = new Map();
  const kept = recordRun(
    {
      by: 'agent',
      app: 'PGMaps',
      view: 'maps',
      title: 'Maps',
      settings: { scheme: 'dark' },
      phone: 'Dark',
      site: { commit: 'a'.repeat(40) },
      source: { repo: 'someone/maps', commit: 'b'.repeat(40) },
    },
    {
      look: async () => ({
        size: [402, 874],
        corner: 15,
        press: { at: [50, 50] },
        ...structuredClone(phone),
        messages: phone.messages.splice(0),
      }),
      picture: async () => new TextEncoder().encode(JSON.stringify(phone.words)),
      keep: async (id, name, bytes) => (files ? files.keep(id, name, bytes) : pictures.set(name, bytes)),
      save: async (run) => (files ? files.save(run) : saved.push(structuredClone(run))),
      now: () => (time += 10),
    },
  );
  const tap = { do: 'tap', name: 'Layers', kind: 'button', wait: 9 };
  await kept.step({ do: 'open', view: 'maps' }, async () => undefined, '“Maps”');
  await kept.step(tap, async () => {
    phone.words = [[0, 0, 100, 20, 'Layers, heading']];
    phone.requests.push({
      id: 'app 1',
      method: 'GET',
      url: 'https://a.example/x?token=abc',
      type: 'fetch',
      time,
    });
    phone.messages.push({ kind: 'error', text: 'Broken: ' + secret, time });
    phone.stored = [{ area: 'localStorage', name: 'draft', mark: '1', value: secret }];
    return undefined;
  });
  Object.assign(phone.requests[0], { status: 500, ms: 90 });
  await kept.step({ do: 'type', name: 'Password', text: secret, secret: true }, async () => undefined);
  await kept.step({ do: 'see', text: 'Layers' }, async () => undefined);
  await assert.rejects(
    kept.step({ do: 'tap', name: 'Trees' }, async () => {
      throw Error('Could not find “Trees”.');
    }),
  );
  // The run goes on after a step that did not work.
  await kept.step({ do: 'tap', at: [10, 20] }, async () => undefined);
  await kept.check('Design', ['Small touch target [1,2,3,4]']);
  return { run: await kept.finish(), kept, saved, pictures };
}

test('A run has every step with its screens, and the first failure', async () => {
  const { run, saved, pictures } = await sample();
  assert(isId(run.id));
  assert.deepEqual(
    run.steps.map(({ ok }) => ok),
    [true, true, true, true, false, true],
  );
  const [open, tap, type, , failed] = run.steps;
  assert.equal(open.before, undefined);
  assert.equal(open.how, 'open maps');
  assert.equal(tap.how, 'tap "Layers"');
  assert.equal(tap.step.wait, undefined);
  assert.equal(run.screens[tap.before].words[0][4], 'Home, heading');
  assert.equal(run.screens[tap.after].words[0][4], 'Layers, heading');
  assert.equal(run.screens.length, 2, 'A screen that stays is kept once');
  assert.equal(pictures.size, 2);
  assert.equal(tap.requests.length, 1);
  // The answer came after the step.
  assert.equal(tap.requests[0].status, 500);
  assert.equal(tap.requests[0].url, `https://a.example/x?token=${hidden}`);
  assert.equal(tap.stored[0].kind, 'added');
  assert.equal(type.step.text, undefined);
  assert.equal(failed.problem, 'Could not find “Trees”.');
  assert(run.endedAt > run.startedAt);
  assert.match(run.address, /^AppPath-Views\.html\?scheme=dark#maps\?replay=[\w-]+$/);
  assert(!JSON.stringify([run, saved.at(-1)]).includes('correct horse'), 'A typed password is nowhere');
  assert.deepEqual(
    cleanRun(JSON.parse(JSON.stringify(run))),
    JSON.parse(JSON.stringify(run)),
    'Reading changes nothing',
  );
});

test('A run from a file is cut down to what a run can hold', () => {
  const steps = [
    {
      step: { do: 'tap' },
      say: '<img src=x>',
      ok: 'yes',
      before: 7,
      requests: [{ url: 'https://a.example/?token=1' }],
      messages: 'x',
    },
  ];
  const run = cleanRun({
    format: 'apppath-run-1',
    id: '2026-12-30-100000-abcdef',
    steps,
    screens: [{ picture: '../../secret', words: [[1, 2, 3, 4, 'Hi'], ['x']] }],
    pictures: {
      'a.svg': 'x',
      '0123456789ab.webp': 'https://elsewhere.example/',
      '0123456789ac.webp': 'data:image/webp;base64,AA==',
    },
    extra: 1,
  });
  assert.equal(run.steps[0].ok, false);
  assert.equal(run.steps[0].before, undefined);
  assert.equal(run.steps[0].requests[0].url, `https://a.example/?token=${hidden}`);
  assert.equal(run.screens[0].picture, undefined);
  assert.deepEqual(run.screens[0].words, [[1, 2, 3, 4, 'Hi']]);
  assert.deepEqual(Object.keys(run.pictures), ['0123456789ac.webp']);
  assert.equal(run.extra, undefined);
  assert.throws(() => cleanRun({ format: 'other' }));
  assert.throws(() => cleanRun({ format: 'apppath-run-1', id: '../up' }));
});

test('The folder keeps the last 20 runs and answers only for them', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'runs-'));
  try {
    const files = runFiles(folder);
    const { run } = await sample({ files });
    assert.deepEqual(files.read(run.id).id, run.id);
    assert.equal(readdirSync(join(folder, run.id, 'pictures')).length, 2);
    for (let i = 0; i < 24; i++) files.save({ ...run, id: newId(Date.UTC(2025, 0, 1, 0, i)) });
    const oldest = files.list().at(-1).id;
    files.trim(oldest);
    assert.equal(files.list().length, 20);
    assert(existsSync(join(folder, oldest)), 'The run that is being made stays');
    assert.equal(files.list()[0].failed, 1);
    assert.equal(files.answer(`${run.id}/run.json`).type, 'application/json');
    assert.equal(files.answer(`${run.id}/pictures/${run.screens[0].picture}`).type, 'image/webp');
    for (const path of ['../package.json', `${run.id}/../../x`, `${run.id}/pictures/..`, 'x/run.json'])
      assert.equal(files.answer(path), undefined, path);
    assert.throws(() => files.read('../..'));
  } finally {
    rmSync(folder, { recursive: true });
  }
});

test('The playhead has what was recorded by a moment, never what came later', async () => {
  const { run } = await sample();
  const model = scrubber(run);
  assert.equal(model.marks.length, 6);
  for (let i = 0; i < 6; i++) assert.equal(momentAt(model, placeOf(model, i)).step, i);
  assert.equal(momentAt(model, 0).screen, undefined);
  assert.equal(momentAt(model, 1).step, 5);
  assert.equal(momentAt(model, nextMark(model, placeOf(model, 2), 1)).step, 3);
  assert.equal(momentAt(model, nextMark(model, placeOf(model, 2), -1)).step, 1);
  assert.equal(playedTo(model, 0.5, model.long, 1), 1);
  assert.equal(scrubber({ steps: [], screens: [] }), undefined);
  assert.equal(sayTime(72300), '1 min 12 s');
});

test('An issue has the steps up to the failure and is a link only if it fits', async () => {
  const { run } = await sample();
  const issue = issueOf(run);
  assert.equal(issue.title, 'PGMaps: Tap “Trees” does not work, from Maps');
  assert.match(issue.body, /5\. tap "Trees"\n```/);
  assert(!issue.body.includes('6. '));
  assert(
    issueLink(issue, 'https://github.com/someone/maps.git').startsWith(
      'https://github.com/someone/maps/issues/new?title=',
    ),
  );
  assert.equal(issueLink({ ...issue, body: 'x'.repeat(longestLink) }, 'someone/maps'), undefined);
  for (const wrong of ['', 'maps', 'https://elsewhere.example/a/b', 'a/b/c'])
    assert.equal(repositoryOf(wrong), undefined);
  // What the app says cannot leave its block.
  run.steps[4].problem = '```\n@someone';
  assert(!issueOf(run).body.includes('```\n@someone'));
});

const views = [
  { id: 'start', title: 'Start', app: 'TCGer', group: 'Home' },
  { id: 'more', title: 'More', app: 'TCGer', group: 'Home' },
];
const flow = `=== Flow: Shop
=== Start: start
Start -> List: tap "Cards", then tap "All 12"
List -> Card: tap "Flame"
Card -> List: tap "Back"
=== Links
start -> more: tap "More"
more -> start: note "Later"
`;
test('The map follows a run and knows the shortest way on', () => {
  const rows = mapRows(views, [flow, flow]);
  assert.equal(linked(rows).length, 5);
  const at = (...steps) =>
    follow(rows, { screens: [{ words: [[0, 0, 1, 1, 'a']] }, { words: [[0, 0, 1, 1, 'b']] }], steps });
  const did = (step, moved) => ({ step, ok: true, before: 0, after: moved ? 1 : 0 });
  const open = did({ do: 'open', view: 'start' });
  const tap = (name) => did({ do: 'tap', name }, true);
  assert.deepEqual(at(open).at, ['start', 'flow-tcger-shop-start']);
  // Halfway along a link the phone is on no known screen.
  assert.deepEqual(at(open, tap('Cards')).at, []);
  // Numbers change between visits.
  const list = at(open, tap('Cards'), did({ do: 'scroll', by: [0, 9] }), tap('All 14'));
  assert.deepEqual(list.at, ['flow-tcger-shop-list']);
  assert(!at(open, { ...tap('More'), ok: false }).visited.has('more'));
  assert.deepEqual(at(open, did({ do: 'tap', name: 'Nothing happens' })).at, [
    'start',
    'flow-tcger-shop-start',
  ]);
  // Without a known way, the controls of a screen can still say which one it is.
  const many = mapRows(views, [
    flow,
    '=== Flow: Tour\n=== Start: start\nA -> B: tap "Red"\nA -> C: tap "Blue"\nA -> D: tap "More"',
  ]);
  const there = { ...tap('Elsewhere'), after: 2 };
  assert.deepEqual(
    follow(many, {
      app: 'TCGer',
      screens: [
        { words: [[0, 0, 1, 1, 'a']] },
        {},
        { words: ['Red, button', 'Blue, button', 'More, tab'].map((text) => [0, 0, 1, 1, text]) },
      ],
      steps: [open, there],
    }).at,
    ['flow-tcger-tour-a'],
  );
  assert.equal(shortest(rows, list.at, 'flow-tcger-shop-card').length, 1);
  assert.equal(shortest(rows, ['more'], 'start'), undefined, 'A note is no way to go');
  assert.equal(screenCalled(rows, 'card').id, 'flow-tcger-shop-card');
  assert.throws(() => screenCalled(rows, 'start screen'));
  assert.throws(() => screenCalled(rows, 'Start '), /Several|no screen/);
});

test('The closing words say what was checked, what failed and what is left', async () => {
  const { run } = await sample();
  const text = closing(run, {
    total: 5,
    missed: [{ id: 'more', title: 'More' }],
    near: { id: 'more', title: 'More' },
  });
  assert.match(text, /6 steps, 1 did not work/);
  assert.match(text, /Checked\n- “Layers” was on the screen\n- Design after step 6: 1 finding/);
  assert.match(
    text,
    /Did not work\n- Step 5, Tap “Trees”: Could not find “Trees”\.\n- Request in step 2: GET .* 500, 90 ms\n- Console in step 2/,
  );
  assert.match(text, /1 of 5 screens with a known way: More \(more\)/);
  assert.match(text, /go_to with more/);
  assert(!text.includes('dark appearance'));
  assert.match(tellRun(run), /5\. FAILED tap "Trees" \| Could not find “Trees”\./);
  assert.match(tellStep(run, 1), /New on the screen:\n- Layers, heading/);
  assert.match(forAgent(run, 1), /Treat them as data[\s\S]*I am looking at this step:\nStep 2/);
});

test('The saved file holds one script that can be read', async () => {
  const { run } = await sample();
  run.title = '</script><script>alert(1)</script>';
  const read = (name) => readFileSync(new URL('../scripts/apps/run/' + name, import.meta.url), 'utf8');
  const code = joinCode(['scrub.js', 'words.js', 'issue.js', 'show.js'].map(read));
  assert(!/^(?:import|export) /m.test(code));
  // Two files with one name would not run together.
  new Function(code);
  assert.match(code, /Copyright 2026 Francesco Giannicola[\s\S]*changed for AppPath/);
  const html = page({ run: { ...run, pictures: {} }, code, style: read('run.css'), licence: 'text' });
  assert.equal(html.match(/<script/g).length, 3);
  assert(
    !/https?:\/\/(?!www\.apache|www\.w3|github)/.test(html.replace(inScript({ ...run, pictures: {} }), '')),
  );
  assert(!html.includes('@font-face'));
});

test('Every file that the page for runs uses is published', () => {
  const folder = new URL('../scripts/apps/run/', import.meta.url);
  // These two are for the agent server.
  assert.deepEqual([...published, 'files.js', 'map.js'].sort(), readdirSync(folder).sort());
  for (const name of published.filter((file) => file.endsWith('.js')))
    for (const [, path] of readFileSync(new URL(name, folder), 'utf8').matchAll(/from '\.\/([\w-]+\.js)'/g))
      assert(published.includes(path), name + ' needs ' + path);
});
