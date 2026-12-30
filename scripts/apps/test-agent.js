// Talk to the agent server as a coding agent would.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';

const versionFile = '.versions/instant-home.txt';

const child = spawn(process.execPath, ['scripts/apps/agent/server.js'], {
  stdio: ['pipe', 'pipe', 'inherit'],
  env: { ...process.env, APPPATH_URL: process.env.PAGES_URL || '' },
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

  let screen = await use('open_view', { id: 'instant-tcger', device: '16e' });
  assert.match(screen.text, /390 × 844/);
  assert.match(screen.text, /Overview/);
  screen = await use('tap', { name: 'Collections' });
  assert.match(screen.text, /Favorites Binder/);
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
  console.log('OK agent,', names.length, 'tools');
} finally {
  child.stdin.end();
  await Promise.race([
    new Promise((done) => child.on('close', done)),
    new Promise((done) => setTimeout(done, 5000)),
  ]);
  child.kill();
}
