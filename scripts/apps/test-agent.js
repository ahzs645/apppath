// Talk to the agent server as a coding agent would.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { get } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

const versionFile = '.versions/instant-home.txt';

const runFolder = mkdtempSync(join(tmpdir(), 'runs-'));
const child = spawn(process.execPath, ['scripts/apps/agent/server.js'], {
  stdio: ['pipe', 'pipe', 'inherit'],
  env: { ...process.env, APPPATH_URL: process.env.PAGES_URL || '', APPPATH_RUNS: runFolder },
});
const waiting = new Map();
createInterface({ input: child.stdout }).on('line', (line) => {
  const message = JSON.parse(line);
  waiting.get(message.id)?.(message);
});
let last = 0;
const ask = (method, params) =>
  new Promise((done) => {
    waiting.set(++last, done);
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: last, method, params }) + '\n');
  });
const use = async (name, args = {}) => {
  const { result, error } = await ask('tools/call', { name, arguments: args });
  assert(!error, error?.message);
  return {
    failed: !!result.isError,
    text: result.content[0].text,
    parts: result.content,
    ...result.content[0],
  };
};
try {
  const { result } = await ask('initialize', {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'test', version: '1' },
  });
  assert.equal(result.protocolVersion, '2025-06-18');
  child.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
  const names = (await ask('tools/list')).result.tools.map((tool) => tool.name);
  for (const name of ['open_view', 'tap', 'type_text', 'take_screenshot', 'check_design', 'find_source'])
    assert(names.includes(name));
  assert.equal((await ask('nothing')).error.code, -32601);
  assert.equal((await use('tap', { name: 'Home' })).failed, true, 'A tap needs an open view');
  assert.match((await use('list_views', { search: 'maps', app: 'PGMaps' })).text, /^maps: /m);

  assert.match((await use('tap', { nmae: 'Home' })).text, /Did you mean name\?/);

  let screen = await use('open_view', { id: 'instant-tcger', device: '16e' });
  assert.match(screen.text, /390 × 844/);
  assert.match(screen.text, /Overview/);
  screen = await use('tap', { name: 'Collections' });
  assert.match(screen.text, /Favorites Binder/);
  assert.match((await use('wait_for', { text: 'favorites binder' })).text, /Favorites Binder/);
  // Pings are answered while something waits, and a wait can be cancelled.
  const wait = ask('tools/call', { name: 'wait_for', arguments: { text: 'never there', seconds: 50 } });
  const began = Date.now();
  const waitId = last;
  await ask('ping');
  child.stdin.write(
    JSON.stringify({ jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId: waitId } }) +
      '\n',
  );
  assert.match((await use('read_screen')).text, /Favorites Binder/);
  assert(Date.now() - began < 20000, 'The cancelled wait held up the next request');
  assert.equal(await Promise.race([wait, 'no answer']), 'no answer');
  screen = await use('type_text', { field: 'Search binders', text: 'trade' });
  assert(!/Favorites Binder/.test(screen.text) && /Trade Binder/.test(screen.text), screen.text);
  assert.match((await use('check_design')).text, /Low contrast .*CollectionCardView\.swift/);
  assert.match((await use('find_source', { x: 200, y: 300 })).text, /exact lines\nmobile-apps\/ios\/TCGer/);
  const picture = await use('take_screenshot');
  assert.equal(Buffer.from(picture.data, 'base64').toString('latin1', 1, 4), 'PNG');

  screen = await use('open_view', { id: 'maps', device: '17-pro' });
  assert.match(screen.text, /Food Safety, button/);
  screen = await use('set_phone', { scheme: 'dark', turn: 'landscape' });
  assert.match(screen.text, /874 × 402/);
  screen = await use('set_phone', { turn: 'portrait', device: 'duo', hinge: 0, borders: true });
  assert.match(screen.text, /466 × 678/);
  screen = await use('set_phone', { hinge: 180, borders: false, location: '53.9,-122.7' });
  assert.match(screen.text, /951 × 669/);
  assert.equal((await use('set_phone', { location: 'the moon' })).failed, true);
  // A setting that this app does not use is answered with the reason.
  screen = await use('set_phone', { ios: '26' });
  assert.match(screen.text, /^ios changes nothing here: Only the instant preview/);
  await use('set_phone', { ios: '27' });
  screen = await use('set_phone', {
    turn: 'portrait',
    scheme: 'auto',
    device: '17-pro',
    location: 'browser',
  });
  screen = await use('tap', { name: 'Map options' });
  assert(!screen.failed, screen.text);
  assert.equal((await use('tap', { name: 'No such button' })).failed, true);
  assert.equal((await use('open_view', { id: 'nothing' })).failed, true);
  assert.equal((await use('scroll', { sideways: 1 })).failed, true);
  // The widgets of the whole phone: found by their screen, tested, and used in their app.
  assert.match(
    (await use('list_widgets', { search: 'uikit-first' })).text,
    /^Binder Snapshot .*BinderWidget/,
  );
  const tested = await use('test_widgets', { name: 'binder' });
  assert.match(tested.text, /^1 widget, \d+ checks, all passed/);
  assert.match(tested.text, /Trade binder: “Trade binder” \(uikit-trade\)/);
  assert.equal(tested.parts[1].type, 'image');
  assert.match((await use('test_widgets', { name: 'pears' })).text, /No widget is called “pears”/);
  assert.match((await use('add_widget', { name: 'binder', size: 'Large' })).text, /has Small, Medium/);
  screen = await use('add_widget', { name: 'binder', size: 'Medium' });
  assert.match(screen.text, /TCGer widget\. First editions, 5, Unique/);
  screen = await use('tap', { name: 'TCGer widget', hold: true });
  assert.match(screen.text, /Medium widget, button, selected[\s\S]*Edit Widget[\s\S]*Remove Widget/);
  await use('tap', { name: 'Edit Widget' });
  await use('tap', { name: 'Binder' });
  await use('tap', { name: 'Trade binder' });
  await use('tap', { x: 200, y: 800 });
  // The app on the phone is read and used like any other screen.
  screen = await use('tap', { name: 'TCGer widget' });
  assert.match(screen.text, /Trade binder[\s\S]*Twilight/);
  screen = await use('tap', { name: 'Back' });
  assert(!/Twilight/.test(screen.text), screen.text);

  // Two versions of a screen: one can be drawn, the other does not fit the code.
  const change = (name, from, to) =>
    `=== Version: ${name}\n--- File: TCGer/Views/DashboardView.swift\n<<<<<<< SEARCH\n${from}\n=======\n${to}\n>>>>>>> REPLACE\n`;
  const old = existsSync(versionFile) && readFileSync(versionFile);
  try {
    const { parts } = await use('show_versions', {
      screen: 'instant-home',
      versions:
        change('Your cards', '.navigationTitle("Dashboard")', '.navigationTitle("Your cards")') +
        change('Old', '.navigationTitle("Nothing")', ''),
    });
    assert.deepEqual(
      parts.map(({ type }) => type),
      ['text', 'image', 'text'],
    );
    assert.match(parts[2].text, /^Old: .*not in DashboardView\.swift/);
    assert.match(readFileSync(versionFile, 'utf8'), /^=== Screen: instant-home\n/);
  } finally {
    if (old) writeFileSync(versionFile, old);
    else rmSync(versionFile, { force: true });
  }
  assert.equal((await use('show_versions', { screen: 'maps', versions: 'x' })).failed, true);

  // A workflow is recorded while the app is used, with a branch.
  const flowFile = new URL('../../.flows/test-agent.txt', import.meta.url);
  const mark = (screen) => use('mark_screen', { flow: 'Test agent', screen });
  try {
    await use('open_view', { id: 'uikit-home' });
    await mark('Home');
    assert.equal((await mark('Again')).failed, true, 'Nothing was done since the last mark');
    await use('tap', { name: 'Search Cards' });
    await mark('Search');
    await use('type_text', { field: 'Search cards or binders', text: 'flame' });
    await mark('Results');
    await use('open_view', { id: 'uikit-home' });
    await mark('Home');
    await use('tap', { name: 'Settings' });
    await mark('Settings');
    assert.equal(
      readFileSync(flowFile, 'utf8'),
      `=== Flow: Test agent
=== Start: uikit-home
Home -> Search: tap "Search Cards"
Search -> Results: type "Search cards or binders" = "flame"
Home -> Settings: tap "Settings"
`,
    );
  } finally {
    rmSync(flowFile, { force: true });
  }

  // A link is tried before it is added.
  const linkFile = new URL('../../.flows/links.txt', import.meta.url);
  const kept = existsSync(linkFile) && readFileSync(linkFile);
  try {
    const link = { from: 'uikit-home', to: 'uikit-settings' };
    assert.equal((await use('add_link', { ...link, steps: 'tap "Nowhere"' })).failed, true);
    const { text } = await use('add_link', { ...link, steps: 'tap "Settings"' });
    assert.match(text, /The steps work[\s\S]*Show pricing/);
    await use('add_link', { from: 'explore', to: 'saved', note: 'After a place is saved' });
    const saved = readFileSync(linkFile, 'utf8');
    assert.match(saved, /^uikit-home -> uikit-settings: tap "Settings"$/m);
    assert.match(saved, /^explore -> saved: note "After a place is saved"$/m);
  } finally {
    if (kept) writeFileSync(linkFile, kept);
    else rmSync(linkFile, { force: true });
  }

  // Every step above is part of a run. A new one begins after a finished one,
  // goes on after a step that does not work, and ends with a summary.
  await use('finish_run');
  assert.equal((await use('finish_run')).failed, true, 'There is no run to finish');
  await use('open_view', { id: 'uikit-home' });
  assert.equal((await use('tap', { name: 'Nowhere' })).failed, true);
  assert.match(
    (await use('go_to', { screen: 'uikit-settings', only_say: true })).text,
    /: tap "Settings"\.$/,
  );
  assert.match((await use('go_to', { screen: 'uikit-settings' })).text, /tap "Settings"[\s\S]*Show pricing/);
  assert.equal((await use('go_to', { screen: 'Nowhere' })).failed, true);
  await use('check_text', { text: 'Show pricing' });
  const map = (await use('read_map')).text;
  assert.match(map, /The phone is on Settings \(uikit-settings\)/);
  assert.match(map, /^visited uikit-settings: /m);
  assert.match(map, /^new     uikit-search: /m);
  const step = await use('read_run', { step: 2 });
  assert.match(step.text, /Nothing on the screen is called “Nowhere”/);
  assert.deepEqual(
    step.parts.filter(({ type }) => type === 'image').map(({ mimeType }) => mimeType),
    ['image/webp', 'image/webp'],
  );
  const summary = (await use('finish_run')).text;
  const id = summary.match(/^Run ([\w-]+) of TCGer: 4 steps, 1 did not work\./)[1];
  for (const part of [
    '“Show pricing” was on the screen',
    'Step 2, Tap “Nowhere”',
    'screens with a known way',
    'read_run with id ' + id,
  ])
    assert(summary.includes(part), summary);
  assert.match(
    (await use('list_runs')).text,
    new RegExp(`^${id}: TCGer, Dashboard, .*4 steps, 1 did not work`),
  );
  const saved = JSON.parse(readFileSync(join(runFolder, id, 'run.json'), 'utf8'));
  for (const { picture } of saved.screens)
    assert.equal(readFileSync(join(runFolder, id, 'pictures', picture)).toString('latin1', 8, 12), 'WEBP');
  // Only this computer can read it, and only by its own name.
  const page = summary.match(/http:\/\/\S+/)?.[0];
  if (existsSync('dist/pages/lab/run/index.html') || !process.env.PAGES_URL) {
    const answer = (Host) =>
      new Promise((done) =>
        get(new URL(`agent/${id}/run.json`, page), { headers: { ...(Host && { Host }) } }, ({ statusCode }) =>
          done(statusCode),
        ),
      );
    assert.equal(await answer(), 200);
    assert.equal(await answer('elsewhere.example'), 403);
  }
  console.log('OK agent,', names.length, 'tools');
} finally {
  child.stdin.end();
  await Promise.race([
    new Promise((done) => child.on('close', done)),
    new Promise((done) => setTimeout(done, 5000)),
  ]);
  child.kill();
  rmSync(runFolder, { recursive: true, force: true });
}
