// Open TCGer's checkout the way a person does, with an agent beside them. The
// workspace is in a temporary folder. The edited file is put back.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { chromium } from 'playwright-core';
import { checkout } from './checkout.js';
import { createWorkspace } from './workspace/workspace.js';

const home = mkdtempSync(join(tmpdir(), 'apppath-home-'));
const cli = join(import.meta.dirname, 'workspace/cli.js');
const env = { ...process.env, APPPATH_HOME: home };
delete env.APPPATH_URL;
delete env.APPPATH_RUNS;
const repo = checkout('tcger');
const file = join(repo, 'mobile-apps/ios/TCGer/TCGer/Views/DashboardView.swift');
const original = readFileSync(file, 'utf8');
const git = (...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8' }).trim();
const before = git('status', '--porcelain');
const commit = git('rev-parse', 'HEAD');
const title = (text) => writeFileSync(file, original.replace('.navigationTitle("Dashboard")', text));
assert(original.includes('.navigationTitle("Dashboard")'));

const server = spawn(process.execPath, [cli, 'open', repo, '--no-browser', '--port', '0'], {
  env,
  stdio: ['ignore', 'pipe', 'inherit'],
});
let agent, browser;
try {
  let log = '';
  await new Promise((ready, fail) => {
    server.stdout.on('data', (text) => (log += text).includes('Control-C') && ready());
    server.on('exit', () => fail(Error('AppPath stopped\n' + log)));
  });
  const folder = join(home, 'TCGer');
  assert.match(log, /Workspace “TCGer”/);
  assert.match(log, /claude mcp add/);
  const { url: base } = JSON.parse(readFileSync(join(folder, 'server.json'), 'utf8'));
  // Opening a running workspace should not start a second server or download a phone.
  const again = execFileSync(process.execPath, [cli, 'open', repo, '--wasmdroid', '--no-browser'], {
    env,
    encoding: 'utf8',
    timeout: 20000,
  });
  assert(again.includes(base + 'AppPath-Views.html#android-home'));
  assert.match(again, /stop that server.*--wasmdroid/);
  const source = execFileSync(process.execPath, [cli, 'open', repo, '--compose', '--no-browser'], {
    env,
    encoding: 'utf8',
    timeout: 20000,
  });
  assert(source.includes(base + 'AppPath-Views.html?source=1#android-home'));
  assert.match(source, /stop that server.*--compose/);

  // The person's viewer. This browser has a note from before.
  browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    args: ['--enable-unsafe-swiftshader', '--mute-audio'],
  });
  const note = { view: 'instant-home', title: 'Home', label: 'Old', text: 'Old one', spot: [40, 40] };
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  context.setDefaultTimeout(20000);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/blank', (route) => route.fulfill({ contentType: 'text/html', body: '' }));
  await page.goto(base + 'blank');
  await page.evaluate((note) => localStorage.setItem('apppath-notes', JSON.stringify([note])), note);
  await page.goto(base + 'AppPath-Views.html#instant-home');
  await page.locator('#state[data-phase=ready],#state[data-phase=manual]').waitFor();
  const button = page.locator('#workspace');
  assert.match(await button.innerText(), new RegExp('TCGer[^]*' + commit.slice(0, 7)));
  assert.match(await page.locator('#details-body').innerText(), /Runs from\s+Your files/);
  const notes = join(folder, 'notes.json');
  const until = async (test, what) => {
    for (let i = 0; i < 100; i++) {
      if (test()) return;
      await new Promise((done) => setTimeout(done, 50));
    }
    throw Error('Did not happen: ' + what);
  };
  await until(() => existsSync(notes), 'the old note moved into the workspace');
  assert.deepEqual(JSON.parse(readFileSync(notes, 'utf8')), [note]);
  const [stamp] = Object.values(JSON.parse(readFileSync(join(folder, 'stamps.json'), 'utf8')));
  assert.equal(stamp.repo, 'ahzs645/TCGer');
  assert.equal(stamp.commit, commit);

  // Everything about it, with links to the code.
  await button.click();
  const panel = page.locator('#workspace-facts');
  assert.match(await panel.innerText(), /1 note/);
  assert.match(
    await panel.locator('a', { hasText: commit.slice(0, 7) }).getAttribute('href'),
    /^https:\/\/github\.com\/ahzs645\/TCGer\/commit\/[0-9a-f]{40}$/,
  );
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    panel.getByText('Export', { exact: true }).click(),
  ]);
  assert.equal(download.suggestedFilename(), 'TCGer.apppath.zip');

  // Somebody else's file. Its note keeps the commit that it was made at.
  const theirs = createWorkspace({
    name: 'Theirs',
    app: 'tcger',
    source: { repo: 'ahzs645/TCGer', branch: 'idea', commit: 'c'.repeat(40) },
    home: join(home, 'other'),
  });
  theirs.keep('notes', JSON.stringify([{ ...note, text: 'From them' }]));
  await panel.getByText('Import…').click();
  await page
    .locator('#import-choose')
    .setInputFiles({ name: 'a.zip', mimeType: 'application/zip', buffer: theirs.pack() });
  await page.locator('#import-words', { hasText: 'It adds 1 note.' }).waitFor();
  await page.locator('#import-add').click();
  await page.locator('#move-said', { hasText: 'Added 1 note.' }).waitFor();
  await until(() => /Old one[^]*From them/.test(readFileSync(notes, 'utf8')), 'the note was added');
  await page.locator('#kept-list', { hasText: /Notes\s*2/ }).waitFor();
  const commits = Object.values(JSON.parse(readFileSync(join(folder, 'stamps.json'), 'utf8'))).map(
    (stamp) => stamp.commit,
  );
  assert.deepEqual(commits.sort(), [commit, 'c'.repeat(40)].sort());
  assert.throws(
    () => execFileSync(process.execPath, [cli, 'import', 'x.zip', '--into', folder], { env, stdio: 'pipe' }),
    /is open/,
  );
  await page.getByRole('button', { name: 'Close settings' }).click();

  // Another browser has the same workspace.
  const other = await (await browser.newContext()).newPage();
  await other.goto(base + 'AppPath-Views.html#instant-home');
  assert.match(await other.evaluate(() => localStorage.getItem('apppath-notes')), /Old one/);
  assert.equal(await other.evaluate(() => appPathWorkspace.token), undefined);

  // Nobody else can write.
  const write = (headers, name = 'notes.json') =>
    fetch(base + 'lab/workspace/' + name, { method: 'PUT', headers, body: '[]' }).then(
      ({ status }) => status,
    );
  assert.equal(await write({}), 403);
  assert.equal(await write({ 'X-AppPath-Token': 'wrong' }), 403);
  const token = (await (await fetch(base + 'AppPath-Views.html')).text()).match(/"token":"(\w+)"/)[1];
  assert.equal(await write({ 'X-AppPath-Token': token, Origin: 'https://example.com' }), 403);
  assert.equal(await write({ 'X-AppPath-Token': token }, 'other.json'), 404);
  assert.match(readFileSync(notes, 'utf8'), /Old one/);

  // The agent, which finds the open workspace by itself.
  agent = spawn(process.execPath, [cli, 'mcp'], { cwd: home, env, stdio: ['pipe', 'pipe', 'inherit'] });
  const waiting = new Map();
  createInterface({ input: agent.stdout }).on('line', (line) => {
    const message = JSON.parse(line);
    waiting.get(message.id)?.(message);
  });
  let last = 0;
  const use = (name, args = {}) =>
    new Promise((done) => {
      waiting.set(++last, ({ result, error }) =>
        done({ failed: !!(error || result.isError), text: error?.message || result.content[0].text }),
      );
      const params = { name, arguments: args };
      agent.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: last, method: 'tools/call', params }) + '\n');
    });
  let answer = await use('status');
  assert(answer.text.includes(`ahzs645/TCGer`) && answer.text.includes(commit.slice(0, 7)), answer.text);
  assert.match(answer.text, /views run from the files/);
  assert.match((await use('open_view', { id: 'instant-home' })).text, /Dashboard/);
  title('.navigationTitle("My cards")');
  answer = await use('wait_for_change');
  assert(!answer.failed, answer.text);
  assert.match(answer.text, /On the phone now: DashboardView\.swift[^]*My cards/);
  title('.navigationTitle("My cards"');
  answer = await use('wait_for_change');
  assert(answer.failed, 'A mistake in the code has to fail: ' + answer.text);
  title('.navigationTitle("Dashboard")');
  answer = await use('wait_for_change');
  assert.match(answer.text, /Dashboard/);
  answer = await use('wait_for_change', { seconds: 1 });
  assert(answer.failed && /No file was saved/.test(answer.text), answer.text);
  // Its run is in the workspace and knows the code.
  answer = await use('finish_run');
  const kept = JSON.parse(readFileSync(join(answer.text.match(/^Kept in (.+)$/m)[1], 'run.json'), 'utf8'));
  assert(answer.text.includes(folder), 'The run is not in the workspace');
  assert.equal(kept.source.repo, 'ahzs645/TCGer');
  assert.equal(kept.source.commit, commit);
  assert.match(kept.notes.join(), /DashboardView\.swift/);

  // Nothing was written to the repository.
  assert.equal(git('status', '--porcelain'), before);
  assert.deepEqual(errors, []);
  assert.match(
    execFileSync(process.execPath, [cli, 'workspaces'], { env, encoding: 'utf8' }),
    /TCGer \(open\)[^]*2 notes, 1 run/,
  );
  server.kill('SIGTERM');
  await new Promise((done) => server.on('exit', done));
  assert(!existsSync(join(folder, 'server.json')));
  console.log('The workspace works');
} finally {
  writeFileSync(file, original);
  agent?.stdin.end();
  await browser?.close();
  server.kill('SIGTERM');
  rmSync(home, { recursive: true, force: true });
}
