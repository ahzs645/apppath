// Edit both apps' real files under the hot reload server and check what the
// phone does. Every file is put back afterwards.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { get } from 'node:http';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { card } from './instant/test-github.js';

const port = Number(process.env.HOT_PORT || 4691);
const base = `http://127.0.0.1:${port}/`;
const sources = resolve(process.env.MOBILE_SOURCES || '.sources/mobile');
const originals = new Map();
const catalog = 'tcger/mobile-apps/ios/TCGer/TCGer/Assets.xcassets/';
function edit(path, from, to) {
  const file = resolve(sources, path);
  const text = readFileSync(file, 'utf8');
  if (!originals.has(file)) originals.set(file, text);
  assert(text.includes(from), 'Not in ' + path + ': ' + from);
  writeFileSync(file, text.replace(from, to));
}
const restore = () => originals.forEach((text, file) => writeFileSync(file, text));

const server = spawn('node', ['scripts/apps/hot/server.js', '--port', String(port)], {
  stdio: ['ignore', 'pipe', 'inherit'],
});
let log = '';
await new Promise((ready, fail) => {
  server.stdout.on('data', (text) => (log += text).includes('Control-C') && ready());
  server.on('exit', () => fail(Error('The hot reload server stopped')));
});
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  args: ['--enable-unsafe-swiftshader', '--mute-audio'],
});
const errors = [];
async function open(path, prepare) {
  const context = await browser.newContext({ viewport: { width: 402, height: 874 } });
  await context.addInitScript(() => (window.chrome ??= {}));
  context.setDefaultTimeout(15000);
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(path + ' ' + error.message));
  await prepare?.(page);
  await page.goto(base + path);
  await page.waitForFunction(() => !document.getElementById('status'), null, { timeout: 25000 });
  // A page that reloads loses this mark.
  await page.evaluate(() => (window.unbroken = true));
  let seen = null;
  // The outcome of the next update, and how long it took to arrive.
  const result = async (change) => {
    const start = Date.now();
    change();
    await page.waitForFunction(
      (seen) => (document.documentElement.dataset.hotResult ?? null) !== seen,
      seen,
      { timeout: 20000 },
    );
    seen = await page.evaluate(() => document.documentElement.dataset.hotResult);
    return { ...JSON.parse(seen), ms: Date.now() - start };
  };
  const whole = () => page.evaluate(() => window.unbroken === true);
  return { page, result, whole };
}

async function tcger() {
  const file = 'tcger/apps/mobile/src/App.tsx';
  const { page, result, whole } = await open('lab/tcger-uikit/');
  // The form for a new account is state inside the component.
  await page.getByText('Register on this server').click();
  const register = page.getByText('Back to sign in');
  await register.waitFor();
  // New text is drawn in the form that is open.
  const first = await result(() => edit(file, 'Connect to a server', 'Join a server'));
  assert.equal(first.kind, 'swapped');
  assert.equal(first.restarted, 0);
  await page.getByText('Join a server').waitFor();
  assert(await register.isVisible());
  // A new hook changes React's order, so the component starts again.
  const second = await result(() =>
    edit(
      file,
      'const [busy, setBusy] = useState(false);',
      'const [busy, setBusy] = useState(false);\n  const [extra] = useState("Fresh");',
    ),
  );
  assert(second.restarted > 0);
  await page.getByText('Register on this server').waitFor();
  // A mistake is shown and the last working version stays.
  edit(file, 'Join a server', 'Join a <server');
  await page.locator('html[data-hot=error]').waitFor();
  assert.match(await page.locator('[role=status]').last().innerText(), /App\.tsx:\d+/);
  await page.getByText('Join a server').waitFor();
  const repaired = await result(() => edit(file, 'Join a <server', 'Join your server'));
  assert.equal(repaired.kind, 'swapped');
  await page.getByText('Join your server').waitFor();
  // An import of a file that does not exist yet works once the file is there.
  const added = resolve(sources, 'tcger/apps/mobile/src/hot-reload-test.ts');
  assert(!existsSync(added));
  try {
    edit(file, 'import { Workspace }', 'import { word } from "./hot-reload-test";\nimport { Workspace }');
    edit(file, 'Join your server', '{word}');
    await page.locator('html[data-hot=error]').waitFor();
    await result(() => writeFileSync(added, 'export const word = "Join our server";\n'));
    await page.getByText('Join our server').waitFor();
    await result(() => writeFileSync(added, 'export const word = "Join their server";\n'));
    await page.getByText('Join their server').waitFor();
  } finally {
    rmSync(added, { force: true });
  }
  assert(await whole(), 'TCGer reloaded');
  return first.ms;
}

async function pgmaps() {
  const { page, result, whole } = await open('lab/pgmaps-uikit/?page=maps');
  await page.getByText('Around town').first().waitFor({ timeout: 30000 });
  // A file of components.
  const card = 'pgmaps/apps/mobile/src/components/native/MapEntry.tsx';
  const first = await result(() => edit(card, "'Press and hold for map options'", "'Hold for more'"));
  assert.equal(first.kind, 'swapped');
  // Constants reach the screen through the files that import them.
  const second = await result(() =>
    edit('pgmaps/packages/map-apps/src/catalogue.ts', 'Around town', 'Around the town'),
  );
  assert.equal(second.kind, 'swapped');
  assert(second.files > 1, 'Only one file ran again');
  await page.getByText('Around the town').first().waitFor();
  // An edit where AppPath changes the file itself does not stop the app.
  const third = await result(() =>
    edit(
      'pgmaps/apps/mobile/src/components/MapChrome.tsx',
      '<View style={[styles.notice,',
      '<View accessible style={[styles.notice,',
    ),
  );
  assert.equal(third.kind, 'swapped');
  assert.match(log, /“notice anchor” no longer fits apps\/mobile\/src\/components\/MapChrome\.tsx/);
  assert(await whole(), 'PGMaps reloaded');
  return [first.ms, second.ms];
}

// TCGer's Swift source is drawn again without compiling it.
async function instantSwift() {
  const file = 'tcger/mobile-apps/ios/TCGer/TCGer/Views/CollectionsView.swift';
  const { page, result, whole } = await open('lab/instant/?view=TCGer');
  await page.locator('html[data-instant=ready]').waitFor();
  await page.mouse.click(145, 820);
  const titled = (text) =>
    page.waitForFunction((title) => document.documentElement.dataset.screenTitle === title, text);
  await titled('Binders');
  const first = await result(() =>
    edit(file, '.navigationTitle("Binders")', '.navigationTitle("My shelves")'),
  );
  assert(first.used && !first.error, JSON.stringify(first));
  await titled('My shelves');
  // A mistake is named and the last working screen stays.
  const broken = await result(() => edit(file, 'var body: some View {', 'var body: some View { VStack( {'));
  assert.match(broken.error, /Views\/CollectionsView\.swift:\d+/);
  await titled('My shelves');
  const mended = await result(() => edit(file, 'var body: some View { VStack( {', 'var body: some View {'));
  assert(!mended.error);
  assert(await whole(), 'The instant preview reloaded');
  // A new phone starts from the edited file too.
  // Its card back is slow to arrive, so the next edit is there first.
  const old = Promise.withResolvers();
  const late = Promise.withResolvers();
  const { page: other } = await open('lab/instant/?view=Collections', (page) =>
    page.route(
      (url) => url.href.includes('pokemon_card_back.png'),
      async (route) => {
        const response = await route.fetch();
        const body = await response.body();
        old.resolve();
        await late.promise;
        await route.fulfill({ response, body });
      },
    ),
  );
  await other.locator('html[data-instant=ready]').waitFor();
  assert.equal(await other.evaluate(() => document.documentElement.dataset.screenTitle), 'My shelves');
  // The card backs come from this computer, and a new one shows at once.
  await old.promise;
  const greens = () =>
    other.evaluate(() => {
      const canvas = document.querySelector('canvas');
      const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
      let count = 0;
      for (let i = 0; i < data.length; i += 4)
        if (data[i] === 0 && data[i + 1] === 170 && data[i + 2] === 85) count++;
      return count;
    });
  assert.equal(await greens(), 0);
  const back = resolve(sources, catalog + 'CardBacks/PokemonCardBack.imageset/pokemon_card_back.png');
  originals.set(back, readFileSync(back));
  writeFileSync(back, card);
  await other.waitForFunction(() => document.documentElement.dataset.hotResult);
  const until = Date.now() + 5000;
  while ((await greens()) < 1000 && Date.now() < until) await other.waitForTimeout(50);
  assert((await greens()) > 1000, 'The new picture is not on the phone');
  // The one from before the edit does not take its place.
  late.resolve();
  await other.waitForFunction(() => !document.documentElement.dataset.pictures);
  await other.waitForTimeout(400);
  assert((await greens()) > 1000, 'An older picture took the place of the new one');
  return first.ms;
}

// AppPath's own side of the phone cannot be swapped. The app starts again, and
// the viewer goes back to the screen that was open.
async function viewer() {
  const context = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
  context.setDefaultTimeout(20000);
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push('viewer ' + error.message));
  await page.goto(base + 'AppPath-Views.html#tcger-native');
  const ready = () => page.locator('#state[data-phase=ready]').waitFor();
  await ready();
  const app = page.locator('#phone iframe').contentFrame();
  await app.getByText('Register on this server').click();
  await app.getByText('Back to sign in').waitFor();
  const old = await page.locator('#phone iframe').elementHandle();
  edit(resolve('scripts/apps/glass.css'), '', '/* edited */\n');
  await page.waitForFunction((frame) => !frame.isConnected, old);
  await ready();
  await app.getByText('Back to sign in').waitFor();
  // The code opens in the editor on this computer.
  await page.click('#tab-device');
  await page.click('#tab-code');
  await page.click('#pick');
  const text = await app.getByText('Open a collection').boundingBox();
  await page.mouse.click(text.x + 20, text.y + text.height / 2);
  const link = page.locator('#places a').first();
  assert.match(
    await link.getAttribute('href'),
    /^vscode:\/\/file\/.*\/tcger\/apps\/mobile\/src\/App\.tsx:\d+$/,
  );
  await page.locator('#places mark').first().waitFor();
}

// A coding agent saves versions of a screen, and the viewer shows them.
const versionFile = resolve('.versions/test-hot.txt');
const flowFile = resolve('.flows/test-hot.txt');
async function versions() {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  context.setDefaultTimeout(20000);
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push('versions ' + error.message));
  const streams = new Set();
  context.on('request', (request) => /hot\/events\?/.test(request.url()) && streams.add(request));
  for (const end of ['requestfinished', 'requestfailed'])
    context.on(end, (request) => streams.delete(request));
  await page.goto(base + 'AppPath-Views.html#instant-home');
  await page.locator('html[data-versions]').waitFor();
  await page.locator('#state[data-phase=ready]').waitFor();
  mkdirSync('.versions', { recursive: true });
  const write = (title) =>
    writeFileSync(
      versionFile,
      `=== Screen: instant-home\n=== Version: Hot\n--- File: TCGer/Views/DashboardView.swift\n<<<<<<< SEARCH\n.navigationTitle("Dashboard")\n=======\n.navigationTitle("${title}")\n>>>>>>> REPLACE\n`,
    );
  const titled = (title) =>
    page.waitForFunction(
      (name) =>
        document.querySelector('#phone iframe')?.contentDocument?.documentElement?.dataset.screenTitle ===
        name,
      title,
    );
  write('First try');
  await titled('First try');
  // The folder can have other versions of this screen too.
  assert((await page.locator('#stage[data-board] .frame').count()) >= 2);
  write('Second try');
  await titled('Second try');
  // The viewer and all its phones share their connections, because a browser has
  // only six to a server and the next phone would wait for ever.
  assert(streams.size <= 2, streams.size + ' event streams are open');
  // A workflow comes in the same way.
  mkdirSync('.flows', { recursive: true });
  writeFileSync(flowFile, '=== Flow: Hot flow\n=== Start: uikit-home\nHome -> Settings: tap "Settings"\n');
  await page.waitForFunction(() => location.hash === '#flow-my-tcger-hot-flow-home');
  await page.locator('.arrow-label', { hasText: 'Settings' }).waitFor();
  await context.close();
}

try {
  // One app at a time, so the times are those of a person editing one file.
  const times = [await tcger(), ...(await pgmaps()), await instantSwift()];
  // What an agent saves opens in every viewer, so these cannot share the time.
  await viewer();
  await versions();
  assert.deepEqual(errors, []);
  // Another web site cannot read the checkouts by pointing its name here.
  const status = await new Promise((done, fail) =>
    get(base, { headers: { host: 'pages.example' } }, (answer) => done(answer.resume().statusCode)).on(
      'error',
      fail,
    ),
  );
  assert.equal(status, 403);
  console.log('Hot reload OK: a saved file reaches the phone in ' + times.join(', ') + ' ms');
} finally {
  restore();
  rmSync(versionFile, { force: true });
  rmSync(flowFile, { force: true });
  await browser.close();
  server.kill();
}
