// Plays a recording in the viewer and looks at the run that it leaves: on the
// page for runs, in the saved file without any site, and dropped back in.
//   PAGES_URL=http://127.0.0.1:4677/ npm run test:runs
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { packSteps } from './views/recorder.js';

const base = process.env.PAGES_URL;
if (!base) throw Error('Set PAGES_URL to a built Pages site');
const folder = mkdtempSync(join(tmpdir(), 'run-'));
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  args: ['--enable-unsafe-swiftshader', '--mute-audio'],
});
const errors = [];
const watch = (page) => page.on('pageerror', (error) => errors.push(error.message));
try {
  const context = await browser.newContext({
    viewport: { width: 1360, height: 940 },
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  await context.route('https://records.example/**', (route) =>
    route.fulfill({ status: 500, headers: { 'access-control-allow-origin': '*' }, body: 'no' }),
  );
  // The first press makes the app ask, write and store something.
  await context.addInitScript(() => {
    if (window === top || !location.pathname.includes('/lab/')) return;
    addEventListener(
      'click',
      () => {
        console.error('Not saved, token=abc123');
        fetch('https://records.example/save?access_token=abc123&place=4').catch(() => {});
        localStorage.setItem('draft', JSON.stringify({ place: 'Cabin', password: 'abc123' }));
        indexedDB.open('field', 1).onupgradeneeded = ({ target }) =>
          target.result.createObjectStore('notes', { autoIncrement: true }).add('one');
      },
      { once: true, capture: true },
    );
  });
  const viewer = await context.newPage();
  watch(viewer);
  viewer.setDefaultTimeout(20000);
  const steps = [
    { do: 'tap', name: 'Settings', wait: 0 },
    { do: 'see', text: 'Show pricing', wait: 0 },
    { do: 'tap', name: 'No such button', wait: 0 },
  ];
  const began = Date.now();
  await viewer.goto(
    new URL('AppPath-Views.html?scheme=dark#uikit-home?replay=' + (await packSteps(steps)), base).href,
  );
  await viewer.locator('#replay:enabled').click();
  await viewer.locator('#panel-record[data-result=problem]').waitFor({ timeout: 60000 });
  const [page] = await Promise.all([context.waitForEvent('page'), viewer.locator('#see-run').click()]);
  console.log('Replayed in', Date.now() - began, 'ms');
  watch(page);
  page.setDefaultTimeout(8000);
  const text = (selector, on = page) => on.locator(selector).innerText();

  // It opens at the first failure.
  await page.locator('nav [aria-current]').waitFor();
  assert.match(await text('nav > p >> nth=0'), /^4 steps, 1 did not work$/);
  assert.match(await text('nav [aria-current]'), /No such button/);
  assert.match(await text('.about'), /Could not find “No such button”/);
  await page.locator('nav li').nth(1).locator('button').click();
  const details = await text('#details');
  assert.match(details, /save\nrecords\.example · 500/);
  assert.match(details, /Not saved, token=\[hidden\]/);
  assert.match(details, /draft\nlocalStorage, added.*"Cabin","password":"\[hidden\]"/);
  assert.match(details, /field \/ notes\nIndexedDB, added, 1 record/);
  assert.match(details, /Show pricing/);
  assert(!details.includes('abc123'));
  const loaded = (on) =>
    on.waitForFunction(() => {
      const images = [...document.querySelectorAll('.shot img')];
      return images.length === 2 && images.every((image) => image.naturalWidth > 100);
    });
  await loaded(page);
  // The press is on the third tab, at the bottom.
  const finger = await page.locator('.finger:visible').evaluate(({ style }) => [style.left, style.top]);
  const [left, top] = finger.map(parseFloat);
  assert(left > 60 && left < 85 && top > 88, finger.join());

  // The playhead goes through the steps, and keys go from one to the next.
  await page.locator('#playhead').fill('0');
  assert.match(await text('nav [aria-current]'), /Open/);
  await page.keyboard.press('ArrowRight');
  assert.match(await text('nav [aria-current]'), /Settings/);
  await page.locator('#first-failure').click();
  assert.match(await text('nav [aria-current]'), /No such button/);
  assert.match(page.url(), /\/4$/);

  // Handing over. Nothing is sent by itself.
  const asked = [];
  context.on('request', (request) => asked.push(request.url()));
  await page.locator('#copy').click();
  await page.waitForFunction(() => document.querySelector('.said').textContent === 'Copied');
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(copied, /4\. FAILED tap "No such button"/);
  assert.match(copied, /AppPath-Views\.html\?scheme=dark#uikit-home\?replay=/);
  await page.locator('#make-issue').click();
  const link = new URL(await page.locator('#issue a').getAttribute('href'));
  assert.equal(link.origin + link.pathname, 'https://github.com/ahzs645/TCGer/issues/new');
  assert.match(link.searchParams.get('body'), /4\. tap "No such button"/);
  await page.locator('#issue-repository').fill('nowhere');
  assert.equal(await page.locator('#issue a').getAttribute('href'), null);
  await page.locator('#issue button', { hasText: 'Close' }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  assert.match(download.suggestedFilename(), /^run-2\d{3}-.*\.html$/);
  const file = join(folder, 'run.html');
  await download.saveAs(file);
  assert(!readFileSync(file, 'utf8').includes('abc123'));
  assert(
    !asked.some((url) => !url.startsWith(base) && !url.startsWith('blob:') && !url.startsWith('data:')),
    asked.join('\n'),
  );

  // The file by itself, in a browser without a network.
  const alone = await browser.newContext({ viewport: { width: 390, height: 844 }, offline: true });
  const saved = await alone.newPage();
  watch(saved);
  const needed = [];
  saved.on('request', (request) => needed.push(request.url()));
  await saved.goto(pathToFileURL(file).href);
  await saved.locator('nav [aria-current]').waitFor();
  assert.match(await text('.about', saved), /No such button/);
  await loaded(saved);
  assert.equal(await saved.evaluate(() => document.documentElement.scrollWidth), 390);
  assert.deepEqual(
    needed.filter((url) => !/^(?:file|data):/.test(url)),
    [],
  );
  await alone.close();

  // Back in the page, as a file. The list has the run too.
  await page.locator('#back').click();
  await page.locator('#mine li').waitFor();
  assert.match(await text('#mine li'), /Dashboard[\s\S]*4 steps, 1 did not work/);
  await page.locator('#file').setInputFiles(file);
  await page.locator('nav [aria-current]').waitFor();
  assert.match(page.url(), /#file$/);
  await loaded(page);
  await page.locator('#back').click();
  await page.locator('#mine li button').click();
  await page.locator('#mine[data-empty=true]').waitFor();
  await page.goto(new URL('lab/run/#2020-01-01-000000-abcdef', base).href);
  await page.reload();
  await page.locator('#message', { hasText: 'does not have this run' }).waitFor();

  // The browser keeps the last 20 runs, and no more than 80 MB of pictures.
  const bounds = await page.evaluate(async () => {
    const store = await import('./store.js');
    const id = (i) => `2025-01-01-0000${i + 10}-abcdef`;
    const save = async (i) =>
      store.saveRun({ format: 'apppath-run-1', id: id(i), startedAt: id(i), steps: [], screens: [] });
    for (let i = 0; i < 24; i++) await save(i);
    await store.trim(id(0));
    const many = (await store.listRuns()).map((run) => run.id);
    for (const i of [21, 22, 23]) await store.keepPicture(id(i), 'a.webp', new Uint8Array(30e6));
    await store.trim(id(23));
    const large = (await store.listRuns()).map((run) => run.id);
    const result = [many.length, many.includes(id(0)), large.includes(id(22)), large.includes(id(21))];
    for (const one of large) await store.removeRun(one);
    return result;
  });
  assert.deepEqual(bounds, [20, true, true, false]);
  assert.deepEqual(errors, []);
  console.log('OK runs,', Date.now() - began, 'ms');
} finally {
  await browser.close();
  rmSync(folder, { recursive: true, force: true });
}
