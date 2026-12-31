// What is committed and what is not, on the phone and in the viewer. This works
// on copies of the checkouts in a temporary folder, so that it can commit, choose
// another branch and remove files. usage: npm run test:code [-- tcger|pgmaps]
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { chromium } from 'playwright-core';
import { checkout } from './checkout.js';

const place = mkdtempSync(join(tmpdir(), 'apppath-code-'));
const asked = process.argv.slice(2);
const wanted = (name) => !asked.length || asked.includes(name);
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  args: ['--enable-unsafe-swiftshader', '--mute-audio'],
});
const errors = [];
const opened = [];

async function openApp(name) {
  const sources = join(place, name);
  const repo = join(sources, name);
  cpSync(checkout(name), repo, { recursive: true, verbatimSymlinks: true });
  const env = { ...process.env, APPPATH_HOME: join(place, name + '-home'), MOBILE_SOURCES: sources };
  for (const key of ['APPPATH_URL', 'APPPATH_RUNS']) delete env[key];
  const git = (...args) =>
    execFileSync('git', ['-C', repo, '-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
  git('config', 'commit.gpgsign', 'false');
  const cli = resolve('scripts/apps/workspace/cli.js');
  const server = spawn(process.execPath, [cli, 'open', repo, '--no-browser', '--port', '0'], {
    env,
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  let log = '';
  await new Promise((ready, fail) => {
    server.stdout.on('data', (text) => (log += text).includes('Control-C') && ready());
    server.on('exit', () => fail(Error('AppPath stopped\n' + log)));
  });
  const base = log.match(/http:\/\/127\.0\.0\.1:\d+\//)[0];
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  context.setDefaultTimeout(30000);
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(name + ' ' + error.message));
  const path = (file) => join(repo, file);
  const app = page.locator('#phone iframe').contentFrame();
  const it = {
    ...{ repo, env, git, server, base, page, app, context, path },
    log: () => log,
    edit(file, from, to) {
      const text = readFileSync(path(file), 'utf8');
      assert(text.includes(from), `Not in ${file}: ${from}`);
      writeFileSync(path(file), text.replace(from, to));
    },
    ready: () => page.locator('#state[data-phase=ready],#state[data-phase=manual]').waitFor(),
    // Whether the phone runs the files or the last commit.
    async shows(which) {
      await page.waitForFunction(
        (which) =>
          new URL(document.querySelector('#phone iframe')?.src || location).searchParams.get('ap-code') ===
            (which === 'commit' ? 'commit' : null) &&
          ['ready', 'manual'].includes(document.getElementById('state').dataset.phase),
        which,
      );
    },
    button: (words) => page.locator('#workspace', { hasText: words }).waitFor(),
    choose: (name) => page.locator('#code-shown').getByRole('button', { name }).click(),
    state: async () => (await fetch(base + 'lab/hot/state')).json(),
    async close() {
      await context.close();
      server.kill();
    },
  };
  opened.push(it);
  return it;
}
const until = async (test, words, most = 20000) => {
  for (const end = Date.now() + most; ; await new Promise((done) => setTimeout(done, 100))) {
    const found = await test();
    if (found) return found;
    if (Date.now() > end) throw Error('Did not happen: ' + words);
  }
};

async function tcger() {
  const it = await openApp('tcger');
  const { page, app, git, edit, path } = it;
  const swift = 'mobile-apps/ios/TCGer/TCGer/Views/DashboardView.swift';
  const screen = 'apps/mobile/src/App.tsx';
  const titled = (title) =>
    page.waitForFunction(
      (title) =>
        document.querySelector('#phone iframe')?.contentDocument?.documentElement?.dataset.screenTitle ===
        title,
      title,
    );
  const first = git('rev-parse', '--short=7', 'HEAD');
  // Everything is committed: nothing to choose.
  await page.goto(it.base + 'AppPath-Views.html#instant-home');
  await it.ready();
  assert(await page.locator('#code-shown').isHidden());
  await page.keyboard.press('c');
  await page.locator('#message', { hasText: 'Nothing on the phone is different' }).waitFor();

  // Swift: a save shows at once, and the commit is one press away.
  edit(swift, '.navigationTitle("Dashboard")', '.navigationTitle("My start")');
  await titled('My start');
  await it.button('1 change');
  await it.choose('Last commit');
  await titled('Dashboard');
  await page.locator('#code-bar', { hasText: first }).waitFor();
  // A save while the commit is there does not change it, and says so.
  edit(swift, '.navigationTitle("My start")', '.navigationTitle("My home")');
  await page.locator('#message', { hasText: 'Your change is saved' }).waitFor();
  assert.equal(await page.locator('#code-bar').isVisible(), true);
  await titled('Dashboard');
  // Also a file that was still the same when the commit came on the phone.
  const other = 'mobile-apps/ios/TCGer/TCGer/Views/CollectionsView.swift';
  edit(other, '.navigationTitle("Binders")', '.navigationTitle("My shelves")');
  const past = await (await fetch(it.base + 'lab/instant/source.json?ap-code=commit')).json();
  assert(past.committed && past.sources['TCGer/Views/CollectionsView.swift'].includes('"Binders"'));
  await page.locator('#message button').click();
  await titled('My home');

  // React Native keeps the place you are in.
  await page.goto(it.base + 'AppPath-Views.html#tcger-native');
  await it.ready();
  await app.getByText('Register on this server').click();
  await app.getByText('Back to sign in').waitFor();
  edit(screen, 'Connect to a server', 'Join a server');
  await app.getByText('Join a server').waitFor();
  await it.button('3 changes');
  // The phone has the keys now, so C would be typed in the app.
  await it.choose('Last commit');
  await it.shows('commit');
  await app.getByText('Connect to a server').waitFor();
  await app.getByText('Back to sign in').waitFor();
  assert.equal(await app.getByText('Join a server').count(), 0);
  assert.match(await page.locator('#details').innerText(), new RegExp('Last commit · ' + first));

  // The code beside it is the old text too, and only of files in the app.
  const code = async (path) => {
    const query = new URLSearchParams({ app: 'tcger', path, 'ap-code': 'commit' });
    const answer = await fetch(it.base + 'lab/hot/source?' + query);
    return answer.ok ? answer.text() : answer.status;
  };
  assert.match(await code(screen), /Connect to a server/);
  assert.match(await code(swift), /navigationTitle\("Dashboard"\)/);
  for (const path of ['package.json', '.git/config', '../../../etc/passwd'])
    assert.equal(await code(path), 404);

  // The list says what is on the phone, what is staged and what did not compile.
  git('add', swift);
  writeFileSync(path('note to self.txt'), 'not part of the app\n');
  edit(screen, 'Join a server', 'Join a <server');
  await until(async () => (await it.state()).errors.tcger, 'a mistake is named');
  await page.click('#workspace');
  const item = (words) => page.locator('#workspace-changes li', { hasText: words });
  await item('App.tsx').getByText('Did not compile').waitFor();
  await item('DashboardView.swift').getByText('Changed, staged').waitFor();
  await item('note to self.txt').getByText('Not in this app').waitFor();
  await item('note to self.txt').getByText('Top folder').waitFor();
  await page.getByRole('button', { name: 'Done' }).click();
  edit(screen, 'Join a <server', 'Join a server');
  await page.keyboard.press('c');
  await it.shows('files');
  await app.getByText('Join a server').waitFor();

  // Side by side.
  const both = await it.context.newPage();
  await both.goto(it.base + 'lab/variants/?view=tcger-native&set=files,commit');
  const frames = both.locator('iframe');
  await until(async () => (await frames.count()) === 2, 'two phones');
  await frames.nth(0).contentFrame().getByText('Join a server').waitFor();
  await frames.nth(1).contentFrame().getByText('Connect to a server').waitFor();
  await both.close();

  // The agent sees the same, and can look at both.
  const agent = spawn(process.execPath, [resolve('scripts/apps/workspace/cli.js'), 'mcp', it.repo], {
    env: it.env,
    stdio: ['pipe', 'pipe', 'inherit'],
  });
  try {
    const answers = new Map();
    createInterface({ input: agent.stdout }).on('line', (text) => {
      const answer = JSON.parse(text);
      answers.get(answer.id)?.(answer);
    });
    let id = 0;
    const ask = (method, params) =>
      new Promise((done) => {
        answers.set(++id, done);
        agent.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
      });
    const call = async (name, args = {}) => {
      const { result } = await ask('tools/call', { name, arguments: args });
      return { text: result.content.map(({ text }) => text).join('\n'), failed: !!result.isError };
    };
    await ask('initialize', {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'test', version: '1' },
    });
    const status = await call('status');
    assert.match(status.text, /4 files are not committed/);
    assert.match(status.text, /App\.tsx": changed, in this app/);
    assert.match(status.text, /note to self\.txt": new, not part of this app/);
    const old = await call('open_view', { id: 'tcger-native', code: 'commit' });
    assert.match(old.text, /This is the last commit/);
    assert.match(old.text, /Connect to a server/);
    assert((await call('wait_for_change', { seconds: 1 })).failed);
    const now = await call('open_view', { id: 'tcger-native', code: 'files' });
    assert.match(now.text, /Join a server/);
    assert((await call('open_view', { id: 'uikit-home', code: 'commit' })).failed);
  } finally {
    agent.kill();
  }

  // A commit made while the old one is on the phone: both are the same again.
  await page.keyboard.press('c');
  await it.shows('commit');
  rmSync(path('note to self.txt'));
  git('commit', '-qam', 'A new start');
  await page.locator('#message', { hasText: 'committed now' }).waitFor();
  await it.shows('files');
  await app.getByText('Join a server').waitFor();
  const second = git('rev-parse', '--short=7', 'HEAD');
  await it.button(second);
  assert(await page.locator('#code-shown').isHidden());

  // Another branch is one update, and what was open stays open.
  await page.evaluate(() => {
    document.querySelector('#phone iframe').contentWindow.unbroken = true;
  });
  const { version } = await it.state();
  git('checkout', '-q', '-b', 'before', first);
  await app.getByText('Connect to a server').waitFor();
  await it.button('before · ' + first);
  await until(async () => !(await it.state()).busy, 'the branch is there');
  const { changes } = await it.state();
  const news = changes.filter((change) => change.version > version);
  assert(news.length <= 2, 'One update for each kind of phone: ' + JSON.stringify(news));
  assert(await page.evaluate(() => document.querySelector('#phone iframe').contentWindow.unbroken));

  // A file that goes away is missed by what imports it, and a file that an
  // editor puts back at once is not.
  await page.goto(it.base + 'AppPath-Views.html#instant-home');
  await it.ready();
  for (const file of [screen, 'apps/mobile/src/media.tsx']) {
    const text = readFileSync(path(file));
    rmSync(path(file));
    await until(async () => (await it.state()).errors.tcger, 'a removed file is missed');
    writeFileSync(path(file), text);
    await until(async () => !(await it.state()).errors.tcger, 'it is back');
  }
  const whole = readFileSync(path(swift));
  rmSync(path(swift));
  await until(async () => !(swift.split('/TCGer/').at(-1) in (await sources(it))), 'the Swift file is gone');
  writeFileSync(path(swift), whole);
  await titled('Dashboard');
  assert.equal(git('status', '--porcelain'), '');
  await it.close();
}
const sources = async ({ base }) => {
  const { sources } = await (await fetch(base + 'lab/instant/source.json')).json();
  return Object.fromEntries(
    Object.entries(sources).map(([name, text]) => [name.replace(/^TCGer\//, ''), text]),
  );
};

async function pgmaps() {
  const it = await openApp('pgmaps');
  const { page, app, git, edit } = it;
  const catalogue = 'packages/map-apps/src/catalogue.ts';
  await page.goto(it.base + 'AppPath-Views.html#maps');
  await it.ready();
  await app.getByText('Around town').first().waitFor();
  edit(catalogue, 'Around town', 'Around the town');
  await app.getByText('Around the town').first().waitFor();
  await it.button('1 change');
  await it.choose('Last commit');
  await it.shows('commit');
  await app.getByText('Around town').first().waitFor();
  assert.equal(await app.getByText('Around the town').count(), 0);
  // A second commit while it is on the phone, with one file still not in it.
  edit(
    'apps/mobile/src/components/native/MapEntry.tsx',
    "'Press and hold for map options'",
    "'Hold for more'",
  );
  await page.locator('#message', { hasText: 'Your change is saved' }).waitFor();
  git('commit', '-qm', 'A new name', catalogue);
  await page.locator('#code-bar', { hasText: 'A new name' }).waitFor();
  await app.getByText('Around the town').first().waitFor();
  await it.shows('commit');
  // An edit in a submodule counts, and Git itself does not say which file it is.
  const module = 'packages/geo-toolkit';
  const inside = git('-C', join(it.repo, module), 'ls-files', '*.ts').split('\n')[0];
  writeFileSync(it.path(module + '/' + inside), readFileSync(it.path(module + '/' + inside), 'utf8') + '\n');
  await until(
    async () => (await it.state()).code.pgmaps.files.some(({ path }) => path === module + '/' + inside),
    'the edit in the submodule',
  );
  await it.close();
}

const began = Date.now();
try {
  if (wanted('tcger')) await tcger();
  if (wanted('pgmaps')) await pgmaps();
  assert.deepEqual(errors, []);
  console.log(`Your files and the last commit work, in ${Math.round((Date.now() - began) / 1000)} seconds`);
} catch (error) {
  const { page, log } = opened.at(-1) || {};
  if (page) {
    console.error('\nThe server said:\n' + log().slice(-2500));
    console.error('The viewer had: ' + page.url() + '\n' + (await page.locator('#message').innerText()));
    if (process.env.CODE_PICTURE) await page.screenshot({ path: process.env.CODE_PICTURE });
  }
  throw error;
} finally {
  for (const { server } of opened) server.kill();
  await browser.close();
  rmSync(place, { recursive: true, force: true });
}
process.exit();
