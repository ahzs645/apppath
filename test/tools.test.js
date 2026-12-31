import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { clean, resolveQuery } from '../scripts/apps/controls/settings.js';
import { components } from '../scripts/apps/hot/refresh-calls.js';
import { originalLine } from '../scripts/apps/source-lines.js';
import { maestroFlow, playwrightTest } from '../scripts/apps/views/export-test.js';
import { cleanSteps, packSteps, sayStep, unpackSteps } from '../scripts/apps/views/recorder.js';
import {
  fitsApp,
  phoneAddress,
  phoneSize,
  list,
  canBe,
  readSettings,
  settingsForAgent,
  settingsTable,
  startsAgain,
  usual,
  usualFor,
  writeSettings,
} from '../scripts/apps/views/settings.js';
import { installTimeZone } from '../scripts/apps/controls/locale.js';
import { androids, deviceOf, devices, families, safeArea, screenOf } from '../scripts/apps/views/devices.js';
import { mostOf, roomOf } from '../scripts/apps/views/compose-checks.js';
import { readKotlin } from '../scripts/apps/views/component-index.js';
import { placeOf, sayMark } from '../scripts/apps/views/draw.js';
import { curlOf, matches } from '../scripts/apps/views/network-panel.js';
import { findKey, keys, keysTable } from '../scripts/apps/views/keys.js';
import { filmAt, filmTime } from '../scripts/apps/views/fold-picture.js';
import { foldShape, placeFold, postureOf } from '../scripts/apps/views/fold.js';
import { findWords } from '../scripts/apps/views/source.js';

const row = { id: 'maps', title: 'Maps', app: 'PGMaps', url: 'lab/pgmaps-uikit/?page=maps' };
const steps = [
  { do: 'scroll', at: [50, 50], by: [0, 1200], to: [0, 1200], wait: 200 },
  { do: 'tap', kind: 'tab', name: 'Saved', at: [60, 94], wait: 900 },
  { do: 'tap', kind: 'button', name: 'Explorer. 2,365 results (all)', nth: 1, at: [40, 9], wait: 900 },
  { do: 'type', kind: 'field', name: 'Search', text: 'river "bank"', wait: 100 },
  { do: 'type', kind: 'field', name: 'Password', secret: true, wait: 100 },
  {
    do: 'drag',
    at: [50, 40],
    path: [
      [50, 60, 80],
      [50, 80, 160],
    ],
    wait: 300,
  },
];

test('The guide and the agent have every setting of the one list', () => {
  const cells = (row) =>
    row
      .split(/(?<!\\)\|/)
      .map((cell) => cell.trim())
      .join('|');
  const guide = readFileSync('scripts/apps/TOOLS.md', 'utf8').split('\n').map(cells);
  for (const row of settingsTable()) assert(guide.includes(cells(row)), `TOOLS.md needs: ${row}`);
  const agent = settingsForAgent();
  assert.deepEqual(
    Object.keys(list).filter((key) => !agent[key]),
    ['look'],
  );
  for (const [key, { usual, values }] of Object.entries(list))
    if (values) assert(values.includes(usual), key);
  assert(canBe('location', '53.9169,-122.7494') && canBe('location', 'off') && !canBe('location', 'Mars'));
  assert.equal(readSettings(new URLSearchParams('hinge=999&tint=abc')).hinge, 180);
});
test('A link holds only settings that differ, and ignores unknown values', () => {
  const settings = readSettings(
    new URLSearchParams('scheme=dark&text=HUGE&turn=landscape&offline=1&motion=x'),
  );
  assert.deepEqual(settings, { ...usual, scheme: 'dark', turn: 'landscape', offline: true });
  const query = new URLSearchParams('text=XL&other=1');
  writeSettings(query, settings);
  assert.equal(query.toString(), 'other=1&scheme=dark&turn=landscape&offline=1');
  const address = new URL(phoneAddress(row, settings, 'skia', 'https://site.example/'));
  assert.equal(address.search, '?page=maps&ap-renderer=skia&ap-scheme=dark&ap-offline=1');
  // The phone and the viewer agree on what is usual. How the phone is held
  // stays with the viewer.
  const { turn, hinge, look, ...inside } = usual;
  assert.deepEqual(clean({ scheme: 'pink', text: '__proto__', motion: 1, offline: 'yes' }), inside);
  assert.deepEqual(
    clean({ location: '91,0', zone: 'Mars', filter: 'constructor', device: 'toString', tint: 101 }),
    inside,
  );
  const duo = readSettings(new URLSearchParams('device=duo&hinge=400&location=53.9,-122.7&slow=1'));
  assert.deepEqual([duo.hinge, duo.location, duo.slow], [180, '53.9,-122.7', true]);
  assert(!phoneAddress(row, { ...duo, hinge: 20 }, 'page', 'https://site.example/').includes('hinge'));
  const other = readSettings(new URLSearchParams('device=se&locale=ar&clock=test'));
  assert.deepEqual([other.device, other.locale, other.clock], ['se', 'ar', 'test']);
  assert.equal(readSettings(new URLSearchParams('look=3d')).look, '3d');
  assert.equal(readSettings(new URLSearchParams('device=ipad&locale=xx')).device, usual.device);
});

test('An app starts again when an iPhone would start it again', () => {
  const again = (a, b) => startsAgain({ ...usual, ...a }, { ...usual, ...b });
  assert(again({}, { locale: 'ar' }) && again({}, { zone: 'UTC' }) && again({}, { location: 'unbc' }));
  assert(again({ location: 'unbc' }, { location: 'off' }));
  assert(!again({ location: 'unbc' }, { location: '1,2' }) && !again({}, { device: 'duo', hinge: 0 }));
});

test('Every iPhone is in the list once, with sizes and insets that fit', () => {
  assert.deepEqual(families.flatMap(([, ids]) => ids).sort(), Object.keys(devices).sort());
  for (const [id, device] of Object.entries(devices))
    for (const hinge of device.screens ? [0, 180] : [180])
      for (const turn of ['portrait', 'landscape']) {
        const [width, height] = phoneSize({ device: id, turn, hinge });
        const area = safeArea(device, width, height);
        for (const inset of Object.values(area)) assert(inset >= 0 && inset < 100, id);
        assert(Math.max(width, height) > 660 && Math.min(width, height) >= 375, id);
      }
  assert.deepEqual(phoneSize({ device: 'duo', turn: 'portrait', hinge: 0 }), [466, 678]);
  assert.deepEqual(phoneSize({ device: 'duo', turn: 'portrait', hinge: 180 }), [951, 669]);
  assert.equal(screenOf(devices.duo, 669, 951).rail, false);
  assert.equal(screenOf(devices.duo, 678, 466).turned, true);
});

test('Android phones are only for the Android app', () => {
  const [app, other] = [{ app: 'Android' }, { app: 'TCGer' }];
  for (const id of Object.keys(androids)) {
    assert(fitsApp(id, app) && !fitsApp(id, other) && !Object.hasOwn(devices, id));
    assert.equal(readSettings(new URLSearchParams({ device: id })).device, id);
    assert.deepEqual(phoneSize({ device: id, turn: 'portrait' }), deviceOf(id).size);
  }
  assert(fitsApp(usualFor(app), app) && fitsApp(usualFor(other), other));
});

test('An Android control has the room that its neighbours leave', () => {
  const button = (x, y = 0) => ({ box: [x, y, 24, 24], touch: [x - 12, y - 12, 48, 48] });
  const one = button(100);
  assert.deepEqual(roomOf(one, []), [48, 48]);
  assert.deepEqual(roomOf(one, [button(128)]), [38, 48]);
  assert.deepEqual(roomOf(one, [button(100, 30), button(300)]), [48, 39]);
  // A row that it is in takes nothing.
  assert.deepEqual(roomOf(one, [{ box: [0, -20, 400, 64] }]), [48, 48]);
});

test('The colour behind a text is the one that is there most', () => {
  const data = Uint8ClampedArray.from(
    [...Array(6)].flatMap((_, i) => (i < 4 ? [250, 248, 255, 255] : [20, 20, 20, 255])),
  );
  assert.deepEqual(mostOf(data), { colour: [250, 248, 255, 1], share: 4 / 6 });
});

test('Composables are found in Kotlin with the ones that they use', () => {
  const code = [
    '@Composable',
    'fun BinderRow(',
    '    name: String,',
    ') {',
    '    Cover(name)',
    '}',
    '',
    '@Composable private fun Cover(name: String) { Text(name) }',
    'fun Binder(name: String) = 1',
    'fun Other() {',
    '    Cover("")',
    '}',
  ].join('\n');
  assert.deepEqual(
    readKotlin(code).map(([name, from, to]) => [name, from, to]),
    [
      ['BinderRow', 2, 6],
      ['Cover', 8, 8],
    ],
  );
});

test('A folding phone turns one half round the hinge', () => {
  const { duo } = devices;
  const box = (points) => {
    const xs = points.map(([x]) => x),
      ys = points.map(([, y]) => y);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map((n) => Math.round(n) + 0);
  };
  assert.deepEqual(box(foldShape(duo, 180).screen), [0, 0, 951, 669]);
  assert.deepEqual(box(foldShape(duo, 0).screen), [0, 0, 466, 678]);
  assert.deepEqual(box(foldShape(duo, 180, true).screen), [0, 0, 669, 951]);
  assert.deepEqual(box(foldShape(duo, 0, true).screen), [0, 0, 678, 466]);
  let last = Infinity;
  for (let angle = 180; angle >= 0; angle -= 2) {
    const shape = foldShape(duo, angle);
    // The half with the rear camera never moves.
    assert.deepEqual(box(shape.half), [0, -355, 497, 355]);
    // The phone stays in the middle and moves there without a jump.
    const { x, scale } = placeFold(shape, 1200, 900);
    const hinge = x - (shape.at[0] + shape.size[0] / 2) * scale;
    if (last !== Infinity) assert(Math.abs(hinge - last) < 25, 'A jump at ' + angle);
    last = hinge;
    for (const [px, py] of shape.screen) assert(Number.isFinite(px + py));
    if (shape.onCover) assert.equal(shape.screen.length, foldShape(duo, 0).screen.length);
  }
  assert.deepEqual([0, 84, 85, 120, 170, 171].map(postureOf), [
    'closed',
    'closed',
    'partial',
    'partial',
    'partial',
    'open',
  ]);
});

test('The time zone reaches Date and Intl', () => {
  const run = (zone, work) => {
    // Its own Date, as a page has.
    const view = runInNewContext('({ Date, Intl })');
    installTimeZone(view, zone);
    return work(view);
  };
  run('America/St_Johns', ({ Date, Intl }) => {
    const date = new Date('2026-07-01T00:15:00Z');
    assert.deepEqual([date.getDate(), date.getHours(), date.getMinutes()], [30, 21, 45]);
    assert.equal(date.getTimezoneOffset(), 150);
    assert.match(String(date), /^Tue Jun 30 2026 21:45:00 GMT-0230 \(Newfoundland Daylight Time\)$/);
    assert.equal(new Intl.DateTimeFormat().resolvedOptions().timeZone, 'America/St_Johns');
    assert.equal(date.toLocaleTimeString('en-GB'), '21:45:00');
    assert.equal(new Date(2026, 0, 5, 9, 41).toISOString(), '2026-01-05T13:11:00.000Z');
    assert.equal(new Date('2026-06-09T09:41:00').toISOString(), '2026-06-09T12:11:00.000Z');
    assert.equal(new Date('2026-06-09').toISOString(), '2026-06-09T00:00:00.000Z');
    assert.equal(new Date('nonsense').getHours(), NaN);
    assert(new Date() instanceof Date && Math.abs(Date.now() - new Date()) < 1000);
  });
  run('America/Vancouver', ({ Date }) => {
    // Midnight to midnight over the change to summer time is 23 hours.
    const day = new Date(2026, 2, 8);
    const start = day.getTime();
    day.setDate(9);
    assert.equal((day - start) / 3600000, 23);
    assert.equal(day.getHours(), 0);
    day.setHours(9, 41);
    assert.equal(day.toISOString(), '2026-03-09T16:41:00.000Z');
  });
  run('Asia/Kathmandu', ({ Date }) => assert.equal(new Date(0).getMinutes(), 30));
});

test('Media queries take the chosen values and keep the rest', () => {
  const state = { scheme: 'dark', motion: 'reduce' };
  const yes = '(min-width: 0px)';
  const no = '(min-width: 999999px)';
  assert.equal(
    resolveQuery('(prefers-color-scheme: dark) and (max-width: 500px)', state),
    yes + ' and (max-width: 500px)',
  );
  assert.equal(resolveQuery('(prefers-color-scheme:light)', state), no);
  assert.equal(resolveQuery('(prefers-reduced-motion)', state), yes);
  assert.equal(resolveQuery('(prefers-reduced-motion: no-preference)', state), no);
  const more = { contrast: 'more', transparency: 'reduce' };
  assert.equal(resolveQuery('(prefers-contrast: more)', more), yes);
  assert.equal(resolveQuery('(prefers-contrast:no-preference)', more), no);
  assert.equal(
    resolveQuery('(prefers-reduced-transparency: reduce), (forced-colors: active)', more),
    yes + ', (forced-colors: active)',
  );
  const untouched = '(prefers-color-scheme: dark)';
  assert.equal(resolveQuery(untouched, { scheme: 'auto', motion: 'auto' }), untouched);
});

test('A recording survives its link and a hostile link is cut down', async () => {
  assert.deepEqual(await unpackSteps(await packSteps(cleanSteps(steps))), cleanSteps(steps));
  assert.deepEqual(await unpackSteps('not a recording'), []);
  const odd = cleanSteps([
    { do: 'eval', at: [1, 1] },
    { do: 'tap' },
    { do: 'tap', at: ['x', 900], name: 'a'.repeat(500), kind: {}, extra: 'no' },
    null,
    { do: 'key', key: 'F4' },
  ]);
  assert.equal(odd.length, 2);
  assert.deepEqual(odd[0].at, [0, 100]);
  assert.equal(odd[0].name.length, 90);
  assert(!('extra' in odd[0]));
  assert.equal(odd[1].key, 'Escape');
  assert.equal(cleanSteps(Array(5000).fill(steps[1])).length, 200);
  assert.deepEqual(steps.map(sayStep).slice(1), [
    'Tap “Saved”',
    'Tap “Explorer. 2,365 results (all)”',
    'Type “river "bank"”',
    'Type a password (not saved)',
    'Drag',
  ]);
});

test('Exported tests accept changed counts and never hold a password', () => {
  const spec = playwrightTest({ row, steps, settings: 'scheme=dark', site: 'https://site.example/' });
  assert.match(spec, /AppPath-Views\.html\?scheme=dark#maps/);
  assert.match(spec, /process\.env\.TEST_PASSWORD/);
  const source = spec.match(/name: \/(\^.*Explorer.*?\$)\/ \}/)[1];
  assert.match('Explorer. 971 results (all)', new RegExp(source));
  assert.doesNotMatch('Explorer. many results (all)', new RegExp(source));
  const flow = maestroFlow({ row, steps });
  assert.match(flow, /^appId: com\.ahmadjalil\.pgmaps$/m);
  assert.match(flow, /- inputText: "river \\"bank\\""/);
  assert.match(flow, /- inputText: \$\{PASSWORD\}/);
  assert.match(flow, /index: 1/);
  assert.equal(flow.match(/- swipe:/g).length, 3);
});

test('Swift code is found by whole words and by its neighbours', () => {
  const index = {
    files: ['A.swift', 'B.swift', 'C.swift'],
    words: {
      Settings: [
        [0, 3],
        [1, 9],
      ],
      Set: [[2, 1]],
      Theme: [[1, 12]],
      '\\(count) cards': [[1, 20]],
    },
  };
  assert.deepEqual(findWords('Settings', ['Settings', 'Theme'], index), ['B.swift:9', 'A.swift:3']);
  assert.deepEqual(findWords('Pokémon 5 cards', ['Pokémon 5 cards'], index), ['B.swift:20']);
  assert.deepEqual(findWords('Unknown', ['Unknown'], index), []);
  const real = JSON.parse(readFileSync('scripts/apps/views/swift-words.json', 'utf8'));
  assert.match(
    findWords('Recent Binders', ['Recent Binders', 'Overview'], real)[0],
    /DashboardView\.swift:\d+$/,
  );
});

test('A line that a loader moved leads back to the original', () => {
  const original = ['import a', '', 'function A() {', '  return <Text>Hello</Text>', '}'];
  const changed = ['import a', 'import added', '', 'function A() {', '  return <Text>Hello</Text>', '}'];
  assert.equal(originalLine(original, changed, 5), 4);
  assert.equal(originalLine(original, original, 4), 4);
});

test('Hot reload knows which components call which hooks', () => {
  const [counter, hook, plain] = components(`
export function Counter() {
  const [n, setN] = useState(fn(1, [2]));
  const value = useThing(n);
  useEffect(() => {}, [n]);
  return n;
}
const useThing = (n) => useMemo(() => n, [n]);
export const Plain = memo(() => <Text/>);
const lower = 1;
`);
  assert.equal(counter.hooks, 'useState(fn(1, [2]))\nuseThing\nuseEffect');
  assert.deepEqual(counter.custom, ['useThing']);
  assert.equal(hook.name, 'useThing');
  assert.equal(plain.hooks, '');
});

test('The deployment can check the site without npm packages', () => {
  const seen = new Set();
  const read = (url) => {
    if (seen.has(url.href)) return;
    seen.add(url.href);
    if (!/\.[cm]?js$/.test(url.pathname)) return;
    for (const [, name] of readFileSync(url, 'utf8').matchAll(
      /^(?:import|export|\})[^;]*?from '([^']+)'/gm,
    )) {
      assert.match(name, /^(?:node:|\.)/, url.pathname + ' loads ' + name);
      if (name[0] === '.') read(new URL(name, url));
    }
  };
  read(new URL('../scripts/apps/views/check-site.js', import.meta.url));
  assert(seen.size > 4);
});

test('A mark says where it is, what it is about and what should change', () => {
  const box = {
    kind: 'box',
    path: [
      [60, 90],
      [10, 40],
    ],
    said: 'Larger',
    label: 'Title',
    exact: true,
    places: ['a.tsx:3'],
  };
  assert.deepEqual(placeOf(box), { spot: [35, 65], box: [10, 40, 50, 50] });
  assert.equal(sayMark(box), 'Box at 10, 40, 50 × 50 pt, on “Title”: Larger\n   Code: a.tsx:3');
  // An arrow is about its tip.
  const arrow = {
    kind: 'arrow',
    path: [
      [0, 0],
      [100, 200],
    ],
  };
  assert.deepEqual(placeOf(arrow).spot, [100, 200]);
  assert.equal(sayMark(arrow), 'Arrow to 100, 200 pt: Look at this.');
});

test('A request is found by its words and copied for a terminal', () => {
  const request = {
    method: 'POST',
    url: 'https://example.com/a/b?key=1234&q=x',
    status: 404,
    asked: { 'content-type': 'text/plain' },
    sent: "it's",
  };
  assert(matches(request, 'example 404', true));
  assert(matches(request, 'post -fonts'));
  assert(!matches(request, 'post -example'));
  assert(!matches({ ...request, status: 200 }, '', true));
  assert.equal(
    curlOf(request),
    [
      "curl -X POST 'https://example.com/a/b?key=[hidden]&q=x' \\",
      "  -H 'content-type: text/plain' \\",
      "  --data-raw 'it'\\''s'",
    ].join('\n'),
  );
});

test('The guide has every key of the one list, and no key does two things', () => {
  const cells = (row) =>
    row
      .split('|')
      .map((cell) => cell.trim())
      .join('|');
  const guide = readFileSync('VIEWS.md', 'utf8').split('\n').map(cells);
  for (const row of keysTable()) assert(guide.includes(cells(row)), `VIEWS.md needs: ${row}`);
  const all = keys.flatMap((item) => item.keys);
  assert.equal(new Set(all).size, all.length);
  assert.equal(findKey('3').act, 'tab');
  assert.equal(findKey('f', false), undefined);
});

test('The film of the fold goes from open to closed and back, and rests at each end', () => {
  assert.deepEqual(filmAt(0), { angle: 180, moving: 0, asleep: 0 });
  assert.deepEqual(filmAt(filmTime), { angle: 180, moving: 0, asleep: 0 });
  const steps = Array.from({ length: 200 }, (_, i) => filmAt((filmTime * i) / 199));
  assert(steps.some(({ angle, moving }) => angle === 0 && moving === 0));
  assert(steps.every(({ moving, asleep }) => moving >= 0 && moving <= 1 && asleep >= 0 && asleep <= 1));
  // The screen that comes on is dark just after it turned to you, both times.
  assert.equal(steps.filter((step, i) => step.asleep === 1 && steps[i - 1].asleep === 0).length, 2);
  for (let i = 1; i < steps.length; i++) assert(Math.abs(steps[i].angle - steps[i - 1].angle) < 8, String(i));
});
