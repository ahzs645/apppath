import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { clean, resolveQuery } from '../scripts/apps/controls/settings.js';
import { components } from '../scripts/apps/hot/refresh-calls.js';
import { originalLine } from '../scripts/apps/source-lines.js';
import { maestroFlow, playwrightTest } from '../scripts/apps/views/export-test.js';
import { cleanSteps, packSteps, sayStep, unpackSteps } from '../scripts/apps/views/recorder.js';
import { phoneAddress, readSettings, usual, writeSettings } from '../scripts/apps/views/settings.js';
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
  assert.deepEqual(clean({ scheme: 'pink', text: '__proto__', motion: 1, offline: 'yes' }), {
    scheme: 'auto',
    text: 'L',
    motion: 'auto',
    offline: false,
    device: '17-pro',
    locale: 'auto',
    clock: 'real',
  });
  const other = readSettings(new URLSearchParams('device=se&locale=ar&clock=test'));
  assert.deepEqual([other.device, other.locale, other.clock], ['se', 'ar', 'test']);
  assert.equal(readSettings(new URLSearchParams('device=ipad&locale=xx')).device, usual.device);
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
