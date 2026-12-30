import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { addressOf, staysIn } from '../scripts/apps/atlas/address.js';
import {
  isFamiliar,
  isState,
  keepIds,
  nameOf,
  nextTask,
  ownItems,
  planTasks,
  sameSheet,
  place,
  remembers,
  stateName,
  taskKey,
  tasksOf,
  uniqueNames,
  waysFrom,
} from '../scripts/apps/atlas/model.js';
import { checkPlan, cutOff, isNamed, ruleOf, unmatched, wish } from '../scripts/apps/atlas/plan.js';
import { whyNever } from '../scripts/apps/atlas/never.js';
import { appIds, loadApp, readSettings, savePlan, sessionFile } from '../scripts/apps/atlas/settings.js';
import { isOwn } from '../scripts/apps/atlas/watch.js';
import { mapFlow } from '../scripts/apps/board/pack.js';
import { readFlows } from '../scripts/apps/board/flows.js';
import { coverageOf, readOpened, readTsx } from '../scripts/apps/views/component-index.js';

const button = (name, more) => ({ kind: 'button', name, nth: 0, box: [0, 0, 100, 40], ...more });
const look = (names, more) => ({ items: names.map((name) => button(name)), ...more });

test('Dangerous controls are never pressed', () => {
  for (const name of [
    'Delete',
    'Remove from binder',
    'Sign out',
    'Log Out',
    'Pay $4.00',
    'Buy now',
    'Send message',
    'Invite a friend',
    'Call 250 555 0100',
  ])
    assert(whyNever({ name }), name);
  for (const name of [
    'Recall',
    'Payload',
    'Calls for papers',
    'Sender',
    'Buyer guide',
    'Settings',
    'Undeleted',
  ])
    assert.equal(whyNever({ name }), undefined, name);
  // The label can be an icon only.
  assert.equal(whyNever({ name: '', id: 'btnSignOut' }), 'sign out');
  assert.equal(whyNever({ name: 'Yes', id: 'confirm_delete' }), 'delete');
  assert.equal(whyNever({ name: 'Continue', action: '/account/delete' }), 'delete');
  assert.equal(whyNever({ name: 'Bye', href: 'https://a.test/logout' }), 'logout');
  assert.equal(whyNever({ name: 'Read', href: 'https://a.test/blog/how-to-pay-less' }), undefined);
  assert.equal(whyNever({ name: 'Office', href: 'tel:+12505550100' }), 'tel:');
  assert.equal(whyNever({ name: 'Report', href: '/r.pdf', download: true }), 'download');
});
test('An app can add controls to leave alone, or allow one', () => {
  assert.equal(whyNever({ name: 'Start ride' }, { skip: ['start ride'] }), 'start ride');
  assert.equal(whyNever({ name: 'Remove filter' }, { allow: ['Remove filter'] }), undefined);
  // Allowing one control does not allow the others with that word.
  assert.equal(whyNever({ name: 'Remove account' }, { allow: ['Remove filter'] }), 'remove');
  assert.equal(whyNever({ name: 'Remove filter' }, { allow: ['Remove filter'], skip: ['filter'] }), 'filter');
  assert.equal(whyNever({ name: 'Abmelden' }), undefined);
  assert.equal(whyNever({ name: 'Abmelden' }, { languages: ['de-DE'] }), 'abmelden');
  assert(whyNever({ name: '今すぐ購入する' }, { languages: ['ja'] }));
});

test('An address is the same for every record', () => {
  const base = 'https://a.test/app/';
  assert.equal(addressOf('users/42', base), '/users/:id');
  assert.equal(addressOf('users/550e8400-e29b-41d4-a716-446655440000/edit', base), '/users/:id/edit');
  assert.equal(addressOf('index.html', base), '/');
  assert.equal(
    addressOf('help/getting-started-with-maps-2024#top', base),
    '/help/getting-started-with-maps-2024',
  );
  assert.equal(addressOf('#/orders/7', base), '/#/orders/:id');
  assert.equal(addressOf('list?tab=new&user=12&utm_source=x', base), '/list?tab=new&user=:id');
});
test('Only allowed addresses are opened', () => {
  const base = 'https://a.test/app/';
  assert(staysIn('about', base));
  assert(!staysIn('https://b.test/', base));
  assert(!staysIn('mailto:a@b.test', base));
  assert(staysIn('https://b.test/x', base, { origins: ['https://b.test'] }));
  assert(staysIn('lab/map/', base, { paths: ['lab/*'] }));
  assert(staysIn('./', base, { paths: ['index.html'] }));
  assert(!staysIn('admin', base, { paths: ['index.html', 'lab/*'] }));
});

test('The same screen is known again', () => {
  const explorer = look(['Add', 'Search', 'Legend', 'Layers'], { heading: 'Explorer' });
  assert.equal(
    place([explorer], look(['Add', 'Search', 'Legend', 'Layers'], { heading: 'Explorer' })),
    explorer,
  );
  // Two maps have the same buttons. Their names tell them apart.
  assert.equal(
    place([explorer], look(['Add', 'Search', 'Legend', 'Layers'], { heading: 'Transit' })),
    undefined,
  );
  // A count that changed is not another screen.
  const list = look(['Close', '12 results'], { heading: 'List' });
  assert.equal(place([list], look(['Close', '1,340 results'], { heading: 'List' })), list);
  // The heading of a record is its name.
  const ann = look(['Edit', 'Friends'], { heading: 'Ann', address: '/users/:id' });
  assert.equal(place([ann], look(['Edit', 'Friends'], { heading: 'Bob', address: '/users/:id' })), ann);
  assert.equal(place([ann], look(['Edit', 'Friends'], { heading: 'Ann', address: '/teams/:id' })), undefined);
});
test('A sheet at another height is a state of its screen', () => {
  const search = {
    ...look(['Add', 'Layers', 'Change panel height', 'Close', 'Food', 'Parks'], { heading: 'Search' }),
    name: 'Search',
    panel: [0, 400, 400, 400],
  };
  const tall = look(['Change panel height', 'Close', 'Food', 'Parks'], {
    heading: 'Search',
    panel: [0, 60, 400, 800],
  });
  assert(isState(tall, search));
  assert.equal(stateName(search, tall, button('Change panel height')), 'Search, taller');
  assert(!isState({ ...tall, heading: 'Food' }, search));
  const rows = look(['Six', 'Seven', 'Eight', 'Nine'], { heading: 'Search', panel: [0, 60, 400, 800] });
  assert(isState(rows, { ...search, panel: [0, 400, 400, 460] }, button('Change panel height')));
  assert(!isState(look(['Close', 'One', 'Two', 'Three', 'Four', 'Five'], { heading: 'Search' }), search));
});
test('What lies under a sheet is not pressed again', () => {
  const at = (name, y) => button(name, { box: [0, y, 100, 40] });
  const binder = { items: [at('Select', 0), at('Edit', 50), at('Share', 100), at('Ann', 150)] };
  const sheet = { items: [...binder.items, at('Cancel', 10)], heading: 'Add a card' };
  assert.equal(place([binder], sheet), undefined);
  assert.deepEqual(
    ownItems(sheet, binder).map(({ name }) => name),
    ['Cancel'],
  );
  const saved = { ...sheet, own: ownItems(sheet, binder) };
  const second = { items: [at('Select', 0), at('Edit', 50), at('Share', 100), at('Bob', 150)] };
  const again = { items: [...second.items, at('Cancel', 10)], heading: 'Add a card' };
  assert.equal(sameSheet([saved], again, second), saved);
  const other = { items: [at('Select', 0), at('Bob', 50), at('Cid', 90)] };
  assert.equal(ownItems(other, binder).length, 3);
});
test('A screen is called by its own heading', () => {
  const parent = { name: 'Explorer' };
  assert.equal(nameOf({ heading: 'Search Explorer' }, button('Search this map'), parent), 'Search Explorer');
  assert.equal(nameOf({}, button('Change panel height'), parent), 'Explorer');
  assert.equal(nameOf({}, button('Downloads Offline maps', { label: 'Downloads' }), parent), 'Downloads');
  assert.equal(nameOf({ heading: 'Explorer' }, button('Expand legend'), parent), 'Explorer, legend');
  assert.equal(
    nameOf({ heading: 'Explorer' }, button('Explorer. 2,365 results · 5 layers'), parent),
    'Explorer, results',
  );
  const screens = [
    { id: 'a', name: 'Maps', path: [] },
    { id: 'b', name: 'Add', path: [1], parent: 'a' },
    { id: 'c', name: 'Transit', path: [1], parent: 'a' },
    { id: 'd', name: 'Add', path: [1, 2], parent: 'c' },
  ];
  uniqueNames(screens);
  assert.deepEqual(
    screens.map(({ title }) => title),
    ['Maps', 'Add', 'Transit', 'Add in Transit'],
  );
});

test('The crawler walks the shortest known way', () => {
  const links = [
    { from: 'a', to: 'b', step: 1 },
    { from: 'b', to: 'c', step: 2 },
    { from: 'a', to: 'c', step: 3, bad: 1 },
    { from: 'c', to: 'a', step: 4 },
  ];
  const { cost, way } = waysFrom(links, 'a');
  assert.deepEqual(
    way('c').map(({ step }) => step),
    [1, 2],
  );
  assert.equal(cost.get('c'), 2);
  assert.deepEqual(waysFrom(links, 'x').way('a'), undefined);
});
test('A tab leads to the first screen that it showed', () => {
  const tab = { kind: 'tab', name: 'Binders' };
  const links = [{ from: 'home', to: 'binders', step: tab }];
  assert(!remembers(links, tab, 'binders'));
  assert(remembers(links, tab, 'one binder'));
  assert(!remembers(links, { ...tab, kind: 'button' }, 'one binder'));
});
test('The rows of a list are tried until they repeat', () => {
  const rows = tasksOf(
    ['Ann', 'Bob', 'Cid', 'Dee'].map((name) => button(name, { group: 'list' })),
    whyNever,
  );
  const finish = (to) => Object.assign(nextTask(rows), { state: 'done', to });
  finish('person');
  finish('person');
  assert.equal(nextTask(rows), undefined);
  assert.equal(rows.filter(({ state }) => state === 'skipped').length, 2);
  const menu = tasksOf(
    ['Ann', 'Bob', 'Cid', 'Delete'].map((name) => button(name, { group: 'list' })),
    whyNever,
  );
  for (const to of ['one', 'two', 'three']) Object.assign(nextTask(menu), { state: 'done', to });
  assert.equal(nextTask(menu), undefined);
  assert.equal(menu[3].state, 'never');
  // A way back is pressed last.
  assert.equal(nextTask(tasksOf([button('chevron.left, back'), button('Edit')])).item.name, 'Edit');
});
test('A plan says which rows to follow and what to leave alone', () => {
  const names = ['Ann', 'Bob', 'Cid', 'Dee', 'Delete'];
  const rows = tasksOf(
    names.map((name, row) => button(name, { group: 'list', row })),
    whyNever,
  );
  const states = () => rows.map(({ state, reason }) => (state === 'skipped' ? reason : state)).join(' ');
  let plan = wish({}, 'People', button('Cid'), 'follow');
  planTasks(rows, ruleOf(plan, ['People']));
  assert.equal(states(), 'left left waiting left never');
  assert.equal(nextTask(rows).item.name, 'Cid');
  // A dangerous control stays alone, whatever the plan says.
  planTasks(rows, ruleOf({ '*': { follow: ['Delete'] } }, ['People']));
  assert.equal(states(), 'waiting waiting waiting waiting never');
  // One choice per control, and a rule that says nothing goes.
  plan = wish(plan, 'People', button('Cid'), 'block');
  assert.deepEqual(plan, { People: { block: ['Cid'] } });
  planTasks(rows, ruleOf(plan, ['People']));
  assert.equal(states(), 'waiting waiting blocked waiting never');
  assert.deepEqual(wish(plan, 'People', button('Cid')), {});
  // Stopping at a screen leaves the way back.
  const screen = tasksOf([button('Back'), button('More')]);
  planTasks(screen, ruleOf({ People: { stop: true } }, ['People']));
  assert.deepEqual(
    screen.map(({ state }) => state),
    ['waiting', 'blocked'],
  );
  // "Flight*" is a beginning, and dates in a name may change.
  assert(isNamed(['Flight*'], button('Flight paths, 2026')));
  assert(isNamed(['Taken 2025'], button('Taken 2026')));
  assert(!isNamed(['Flight'], button('Flight paths')));
  assert.throws(() => checkPlan({ People: { blocks: ['Cid'] } }), /not known/);
  assert.throws(() => checkPlan({ People: { block: 'Cid' } }), /a list/);
});
test('A cut link leaves out what only it leads to', () => {
  const screens = ['a', 'b', 'c', 'd'].map((id) => ({ id }));
  const links = [
    { from: 'a', to: 'b' },
    { from: 'b', to: 'c' },
    { from: 'a', to: 'd' },
    { from: 'd', to: 'c' },
  ];
  assert.deepEqual([...cutOff(screens, links, 'a', ({ to }) => to === 'b')], ['b']);
  assert.deepEqual([...cutOff(screens, links, 'a', ({ from }) => from === 'a')], ['b', 'c', 'd']);
});
test('Only the page itself may steer a crawl', () => {
  const own = (method, headers) => isOwn({ method, headers }, 4690);
  const host = '127.0.0.1:4690';
  assert(own('GET', { host }));
  assert(own('PUT', { host, origin: 'http://' + host }));
  assert(!own('PUT', { host }));
  assert(!own('PUT', { host, origin: 'https://example.com' }));
  assert(!own('GET', { host: 'example.com:4690' }));
});
test('A saved plan keeps the other settings', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'plan-'));
  const file = join(folder, 'shop.json');
  writeFileSync(file, '{ "title": "Shop", "url": "x", "limits": { "depth": 3 } }');
  await savePlan('shop', { Cart: { stop: true } }, folder);
  assert.deepEqual(loadApp('shop', folder).plan, { Cart: { stop: true } });
  assert.equal(loadApp('shop', folder).limits.depth, 3);
  await savePlan('shop', {}, folder);
  assert(!readFileSync(file, 'utf8').includes('plan'));
  rmSync(folder, { recursive: true });
});
test('A control that did the same on two screens is left on the third', () => {
  const [task] = tasksOf([button('Add')]);
  const screens = {
    x: look(['Close', 'Point', 'Line']),
    y: look(['Close', 'Point', 'Line']),
    z: look(['Other']),
  };
  const familiar = (...to) => isFamiliar(task, new Map([[taskKey(task), to]]), (id) => screens[id]);
  assert(familiar(['a', 'x'], ['b', 'y']));
  assert(!familiar(['a', 'x']));
  assert(!familiar(['a', 'x'], ['b', 'z']));
});

test('A new crawl keeps the ids and names of the last one', () => {
  const screen = (id, title, path, names) => ({
    id,
    title,
    path: path.map((name) => ({ name })),
    ...look(names),
  });
  const saved = {
    version: 2,
    last: 7,
    screens: [
      screen('s1', 'Home', [], ['Add', 'Search']),
      screen('s4', 'Search', ['Search'], ['Cancel', 'Ann']),
      screen('s5', 'Settings', ['Settings'], ['Theme', 'Text size']),
    ],
  };
  const map = keepIds(
    {
      screens: [
        screen('n1', 'Home', [], ['Add', 'Search', 'More']),
        screen('n2', 'Profile', ['More'], ['Photo', 'Address']),
        { ...screen('n3', 'Search all', ['Search'], ['Cancel', 'Ann']) },
        { ...screen('n4', 'Search all, taller', ['Search', 'Up'], ['Cancel']), state: true, of: 'n3' },
      ],
      links: [{ from: 'n1', to: 'n3', name: 'Search' }],
    },
    saved,
  );
  // s7 was given away once, so the next new one is s8.
  assert.deepEqual(
    map.screens.map(({ id, title }) => [id, title]),
    [
      ['s1', 'Home'],
      ['s8', 'Profile'],
      ['s4', 'Search'],
      ['s9', 'Search all, taller'],
    ],
  );
  assert.equal(map.screens[3].of, 's4');
  assert.deepEqual([map.links[0].from, map.links[0].to, map.last], ['s1', 's4', 9]);
});

test('A screen with a new name is found by its controls', () => {
  const saved = {
    screens: [{ id: 's2', title: 'Folder BINDERS 2', path: [{ name: 'Folder' }], ...look(['New', 'Ann']) }],
  };
  const fresh = { id: 'n1', title: 'Collections', path: [{ name: 'Collections' }], ...look(['New', 'Ann']) };
  assert.equal(keepIds({ screens: [fresh], links: [] }, saved).screens[0].id, 's2');
  // Another card of the same list was found first this time.
  const items = [button('Copy 1'), button('Save'), button('Notes')];
  const before = { version: 2, screens: [{ id: 's3', title: 'Ann', heading: 'Ann', path: [], items }] };
  const now = (heading) => ({ screens: [{ id: 'n1', title: 'Bob', heading, path: [], items }], links: [] });
  assert.equal(keepIds(now('Ann'), before).screens[0].title, 'Ann');
  assert.equal(keepIds(now('Bob'), before).screens[0].title, 'Bob');
  assert.equal(keepIds(now('Ann'), before, { names: ['Bob'] }).screens[0].title, 'Bob');
});

test('Every app has valid settings', () => {
  for (const id of appIds()) assert(loadApp(id).windows.length);
  assert.throws(() => readSettings('a', '{"url":"x","colour":1}'), /unknown setting “colour”/);
  assert.throws(() => readSettings('a', '{'), /not valid JSON/);
  assert.throws(() => loadApp('nothing'), /There is no apps\/nothing\.json/);
});
test('A saved sign-in stays out of the source branch and the map', () => {
  const folder = mkdtempSync(join(tmpdir(), 'apppath-'));
  try {
    execFileSync('git', ['init', '-q'], { cwd: folder });
    const session = join(folder, 'me.json');
    writeFileSync(session, '{}');
    const app = { title: 'App', session };
    assert.throws(() => sessionFile(app, { keep: true }), /Git would keep/);
    writeFileSync(join(folder, '.gitignore'), 'me.json\n');
    assert.throws(() => sessionFile(app), /--save-signed-in/);
    assert.equal(sessionFile(app, { keep: true }), session);
    assert.equal(sessionFile({ title: 'App' }), undefined);
  } finally {
    rmSync(folder, { recursive: true });
  }
});

test('The board leaves states out and goes through them', () => {
  const map = {
    windows: [{ id: 'phone', first: 's1' }],
    screens: [
      { id: 's1', title: 'Home', window: 'phone' },
      { id: 's2', title: 'Search', window: 'phone' },
      { id: 's3', title: 'Search, taller', window: 'phone', state: true, of: 's2' },
      { id: 's4', title: 'Place: 1', window: 'phone' },
      { id: 's5', title: 'Home', window: 'desktop' },
      { id: 'outside', title: 'Other sites', outside: true },
    ],
    links: [
      { from: 's2', to: 's3', name: 'Up' },
      { from: 's3', to: 's4', name: 'Ann', nth: 1 },
      { from: 's1', to: 's2', name: 'Search' },
      { from: 's1', to: 'outside', name: 'Help' },
    ],
  };
  const text = mapFlow(map, { start: 'home', window: 'phone' });
  const { flows, problems } = readFlows(text);
  assert.deepEqual(problems, []);
  assert.deepEqual(
    flows[0].screens.map(({ name }) => name),
    ['Home', 'Search', 'Place 1'],
  );
  assert.deepEqual(flows[0].screens[2].steps, [
    { do: 'tap', name: 'Search' },
    { do: 'tap', name: 'Up' },
    { do: 'tap', name: 'Ann', nth: 1 },
  ]);
});

test('The board takes the nearest screens of a large map', () => {
  const step = (name) => ({ kind: 'button', name, nth: 0 });
  const rows = Array.from({ length: 120 }, (_, i) => 'Row ' + i);
  const map = {
    screens: [
      { id: 'home', title: 'Home', path: [] },
      ...rows.map((name, i) => ({
        id: name,
        title: name,
        path: i < 90 && i % 2 ? [step('Row 0'), step(name)] : [step(name)],
      })),
    ],
    links: rows.map((name, i) => ({ from: i < 90 && i % 2 ? 'Row 0' : 'home', to: name, ...step(name) })),
  };
  const { flows, problems } = readFlows(mapFlow(map, { start: 'home' }));
  assert.deepEqual(problems, []);
  assert.equal(flows[0].screens.length, 79);
  assert(flows[0].screens.some(({ name }) => name === 'Row 119'));
});
test('Views that only the source knows are listed', () => {
  const swift = `struct Home: View {
    var body: some View {
        List { NavigationLink("Prices") { PricesView() } }
            .sheet(isPresented: $adding) { AddSheet() }
            .sheet(item: $row) { row in PriceRow(row) }
    }
}`;
  const names = new Set(['Home', 'PricesView', 'AddSheet', 'PriceRow']);
  assert.deepEqual(readOpened(swift, 'swift', names), [
    { view: 'PricesView', how: 'link', line: 3 },
    { view: 'AddSheet', how: 'sheet', line: 4 },
  ]);
  const map = {
    title: 'App',
    screens: [
      { id: 's1', views: ['Home'] },
      { id: 's2', views: ['PricesView'] },
    ],
    links: [],
  };
  const opened = readOpened(swift, 'swift', names).map((one) => ({
    ...one,
    from: 'Home',
    file: 'Home.swift',
  }));
  const { coverage, codeLinks } = coverageOf(map, opened);
  assert.deepEqual([coverage.opened, coverage.onMap, coverage.missing[0].view], [2, 1, 'AddSheet']);
  assert.deepEqual(codeLinks, [
    { code: true, from: 's1', to: 's2', view: 'PricesView', how: 'link', place: 'Home.swift:3' },
    { code: true, from: 's1', view: 'AddSheet', how: 'sheet', place: 'Home.swift:4' },
  ]);
  map.links.push({ from: 's1', to: 's2' });
  assert.equal(coverageOf(map, opened).codeLinks.length, 1);
});
test('A component whose properties take several lines is found whole', () => {
  const [[name, from, to]] = readTsx(
    `export function Page({\n  title,\n}: {\n  title: string\n}) {\n  return <Text>{title}</Text>\n}\n`,
  );
  assert.deepEqual([name, from, to], ['Page', 1, 7]);
});

test('A plan says which of its names were not found', () => {
  const screens = [{ title: 'Projects', items: [{ name: 'Network Study MI' }, { name: 'Flights' }] }];
  const plan = {
    Projects: { follow: ['Flights', 'Network Study'] },
    '*': { block: ['Share'] },
    Gone: { stop: true },
  };
  assert.deepEqual(unmatched(plan, screens), [
    'no “Network Study” on “Projects”',
    'no “Share” on any screen',
    'no screen “Gone”',
  ]);
  assert.deepEqual(unmatched({ Projects: { follow: ['Network*'] } }, screens), []);
});
