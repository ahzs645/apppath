// Use the viewer's tools the way a person would, on both apps.
// Set PLAYWRIGHT_CLI to Playwright's cli.js to run the exported test as well.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { chromium } from 'playwright-core';

const base = process.env.PAGES_URL;
if (!base) throw Error('Set PAGES_URL to a built Pages site');
const only = process.argv[2];
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  args: ['--enable-unsafe-swiftshader', '--mute-audio'],
});
const errors = [];
async function open(address, size = { width: 1440, height: 1100 }) {
  const context = await browser.newContext({ viewport: size, acceptDownloads: true });
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  context.setDefaultTimeout(20000);
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(address.slice(0, 60) + ' ' + error.message));
  await page.goto(new URL(address, base).href);
  return page;
}
const ready = (page) => page.locator('#state[data-phase=ready]').waitFor({ timeout: 45000 });
const phoneOf = (page) => page.locator('#phone iframe').contentFrame();
const named = (page, name) => phoneOf(page).locator(`[aria-label="${name}"]`).first();
const download = async (page, button) => {
  const [file] = await Promise.all([page.waitForEvent('download'), page.click(button)]);
  return readFileSync(await file.path(), 'utf8');
};
// A real click at a place on the phone, in its own points.
async function press(page, x, y) {
  const box = await page.locator('#phone').boundingBox();
  await page.mouse.click(box.x + (box.width * x) / 402, box.y + (box.height * y) / 874);
}
async function pressControl(page, name, kind = 'button') {
  const box = await phoneOf(page).getByRole(kind, { name, exact: true }).first().boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}
async function record(page) {
  if (await page.locator('#panel-record').isHidden()) await page.click('#tab-record');
  await page.click('#record');
  await page.locator('#record[data-state=recording]').waitFor({ timeout: 45000 });
}
async function result(page) {
  await page.locator('#panel-record[data-result]').waitFor({ timeout: 45000 });
  assert.equal(await page.locator('#record-note').innerText(), 'Every step worked');
}

const parts = {
  async settings() {
    const page = await open('AppPath-Views.html?scheme=dark&text=XXL&turn=landscape#maps');
    await ready(page);
    const look = () =>
      phoneOf(page)
        .locator('html')
        .evaluate((el) => {
          const text = [...document.querySelectorAll('[dir]')].find(
            (node) => node.innerText === 'Around town',
          );
          return {
            dark: matchMedia('(prefers-color-scheme: dark)').matches,
            still: matchMedia('(prefers-reduced-motion: reduce)').matches,
            wide: innerWidth > innerHeight,
            size: parseFloat(getComputedStyle(text).fontSize),
            appearance: el.dataset.appearance,
          };
        });
    const first = await look();
    assert.deepEqual([first.dark, first.still, first.wide, first.appearance], [true, false, true, 'dark']);
    await page.click('#tab-device');
    await page.click('#scheme [value=light]');
    await page.click('#turn [value=portrait]');
    await page.locator('#motion').check();
    await page.locator('#text-size').fill('3');
    await page.waitForTimeout(500);
    const second = await look();
    assert.deepEqual(
      [second.dark, second.still, second.wide, second.appearance],
      [false, true, false, 'light'],
    );
    assert(first.size / second.size > 1.2, 'The text did not change size');
    assert.equal(new URL(page.url()).search, '?scheme=light&motion=reduce');
    await page.click('#usual');
    assert.equal(new URL(page.url()).search, '');
  },

  // UIKit and SwiftUI read the same settings.
  async swift() {
    const page = await open('AppPath-Views.html?text=AXL#uikit-home');
    await ready(page);
    const height = () =>
      phoneOf(page)
        .getByRole('button', { name: /BINDERS/ })
        .evaluate((el) => el.getBoundingClientRect().height);
    const large = await height();
    await page.click('#tab-device');
    await page.click('#usual');
    await page.waitForTimeout(900);
    assert(large > (await height()) + 10, 'TCGer kept its text size');

    await record(page);
    await pressControl(page, 'First editions');
    await page.waitForTimeout(1300);
    const after = await phoneOf(page).locator('#app').innerText();
    await page.click('#record');
    assert.deepEqual(await page.locator('#steps li > :first-child').allInnerTexts(), [
      'Tap “First editions”',
    ]);
    await page.click('#replay');
    await result(page);
    await page.waitForTimeout(1300);
    assert.equal(await phoneOf(page).locator('#app').innerText(), after);

    // Swift's code is found by its words.
    await page.click('#tab-code');
    await page.click('#reload');
    await ready(page);
    await page.click('#pick');
    await press(page, 70, 205);
    await page.locator('#places details').first().waitFor();
    assert.match(await page.locator('#places summary').first().innerText(), /DashboardView\.swift:190/);
  },

  async record() {
    const page = await open('AppPath-Views.html#maps');
    await ready(page);
    await record(page);
    // A scroll, a tap on a named control and typing.
    const box = await page.locator('#phone').boundingBox();
    await page.mouse.move(box.x + 200, box.y + 450);
    await page.mouse.wheel(0, 260);
    await page.waitForTimeout(500);
    await pressControl(page, 'Saved', 'tab');
    const field = phoneOf(page).getByPlaceholder('Search everything saved here');
    await field.click();
    await field.pressSequentially('river');
    await page.waitForTimeout(400);
    await page.click('#record');
    const steps = await page.locator('#steps li > :first-child').allInnerTexts();
    assert.deepEqual(steps[0], 'Scroll down');
    assert.deepEqual(steps[1], 'Tap “Saved”');
    assert.equal(steps.at(-1), 'Type “river”');
    await page.click('#replay');
    await result(page);
    assert.equal(await field.inputValue(), 'river');

    await page.click('#copy-recording');
    await page.getByText('Link to this recording copied').waitFor();
    const link = await page.evaluate(() => navigator.clipboard.readText());
    assert(new URL(link).hash.includes('?replay=') && !new URL(link).search.includes('replay'));
    const other = await open(link);
    await other.locator('#steps li').first().waitFor();
    await ready(other);
    // Someone else's link waits for a person to press Play.
    assert(await phoneOf(other).getByText('Around town').first().isVisible());
    const theirs = phoneOf(other).getByPlaceholder('Search everything saved here');
    assert.equal(await theirs.inputValue(), '');
    assert.deepEqual(await other.locator('#steps li > :first-child').allInnerTexts(), steps);
    await other.click('#replay');
    await result(other);
    assert.equal(await theirs.inputValue(), 'river');
    const flow = await download(other, '#save-maestro');
    assert.match(flow, /appId: com\.ahmadjalil\.pgmaps\n---\n- launchApp/);
    assert.match(flow, /inputText: "river"/);
    await runExport(await download(other, '#save-playwright'));
  },

  async code() {
    const page = await open('AppPath-Views.html#maps');
    await ready(page);
    await page.click('#tab-device');
    await page.click('#tab-code');
    await page.click('#pick');
    const box = await phoneOf(page).getByText('Food Safety').first().boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    const first = page.locator('#places details').first();
    assert.match(await first.locator('summary').innerText(), /MapCatalogue\.tsx:\d+/);
    assert.match(
      await first.locator('a').getAttribute('href'),
      /^https:\/\/github\.com\/ahzs645\/PGMaps\/blob\/[0-9a-f]{40}\/apps\/mobile\/src\/features\/map\/MapCatalogue\.tsx#L\d+$/,
    );
    // The same place as text for a coding agent.
    await page.evaluate(() => {
      navigator.clipboard.writeText = async (text) => void (window.copied = text);
    });
    await page.fill('#ask', 'Make this bolder');
    await page.click('#hand-over button');
    const copied = await page.waitForFunction(() => window.copied).then((text) => text.jsonValue());
    assert.match(copied, /^Make this bolder\n/);
    assert.match(copied, /Picked: "[^"]*Food Safety/);
    assert.match(copied, /- \S*MapCatalogue\.tsx:\d+ https:\/\/github\.com\//);
    assert.match(copied, /See it: http.*AppPath-Views\.html/);
    // Picking does not press what is under it.
    assert(await phoneOf(page).getByText('Around town').first().isVisible());
  },

  async network() {
    const page = await open('AppPath-Views.html#explore');
    await ready(page);
    await page.click('#tab-device');
    await page.click('#tab-network');
    await page.locator('#requests details').first().waitFor();
    const hosts = await page.locator('#requests small').allInnerTexts();
    assert(hosts.includes('tiles.openfreemap.org'));
    // The map's tiles are fetched by a worker.
    const sources = await phoneOf(page)
      .locator('html')
      .evaluate(() => AppPathDevice.settings.network.rows().map((row) => row.source));
    assert(
      sources.some((source) => source.startsWith('worker')),
      'The worker’s requests are missing',
    );
    // An opened request says what was asked and answered, with its keys hidden.
    await phoneOf(page)
      .locator('html')
      .evaluate(() =>
        fetch('https://tiles.openfreemap.org/planet?token=abc', {
          headers: { Accept: 'application/json', Authorization: 'Bearer abcdefgh' },
        }).catch(() => {}),
      );
    await page.locator('#network-filter').fill('token -fonts');
    const one = page.locator('#requests details');
    await page.waitForFunction(() => document.querySelectorAll('#requests details').length === 1);
    assert.match(await page.locator('#network-count').innerText(), /^1 of \d+ requests/);
    await one.locator('summary').click();
    await one.getByText('Request headers').waitFor();
    assert.match(await one.innerText(), /authorization\s+\[hidden\]/);
    assert(!(await one.innerText()).includes('abcdefgh'));
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await one.getByRole('button', { name: 'Copy as cURL' }).click();
    const curl = await page.evaluate(() => navigator.clipboard.readText());
    assert.match(curl, /^curl 'https:\/\/tiles\.openfreemap\.org\/planet\?token=\[hidden\]'/);
    await page.locator('#network-filter').fill('');
    await page.locator('#offline').check();
    await page.click('#clear-network');
    await page.locator('#network-errors').check();
    let reached = 0;
    page.on(
      'request',
      (request) => (reached += !request.url().startsWith(base) && /^http/.test(request.url())),
    );
    const box = await page.locator('#phone').boundingBox();
    await page.mouse.move(box.x + 200, box.y + 450);
    await page.mouse.wheel(0, 1500);
    await page.locator('#requests [data-failed]').first().waitFor();
    assert.equal(reached, 0, 'A request got out while the phone was offline');
    assert.equal(
      await phoneOf(page)
        .locator('html')
        .evaluate(() => navigator.onLine),
      false,
    );
    assert.equal(new URL(page.url()).search, '?offline=1');
  },

  async variants() {
    const page = await open('lab/variants/?view=maps&set=light,dark,XXXL', { width: 1440, height: 900 });
    const phones = page.locator('figure[data-state=ready]');
    await page.waitForFunction(
      () => document.querySelectorAll('figure[data-state=ready]').length === 3,
      null,
      {
        timeout: 60000,
      },
    );
    const frames = page.locator('figure iframe');
    const colours = [];
    for (let i = 0; i < 3; i++)
      colours.push(
        await frames
          .nth(i)
          .contentFrame()
          .locator('html')
          .evaluate((el) => el.dataset.appearance),
      );
    assert.deepEqual(colours, ['light', 'dark', 'light']);
    const box = await frames.nth(0).contentFrame().getByRole('tab', { name: 'Saved' }).boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    for (let i = 0; i < 3; i++)
      await frames.nth(i).contentFrame().getByPlaceholder('Search everything saved here').waitFor();
    if (process.env.SCREENSHOTS) await page.screenshot({ path: process.env.SCREENSHOTS + '/variants.png' });
    assert.equal(await phones.count(), 3);
  },
};

async function runExport(text) {
  assert.match(text, /import \{ expect, test \} from '@playwright\/test'/);
  if (!process.env.PLAYWRIGHT_CLI) return;
  const folder = mkdtempSync(join(tmpdir(), 'apppath-export-'));
  try {
    // The published package is a name for playwright/test.
    const library = join(process.env.PLAYWRIGHT_CLI, '../test.mjs');
    writeFileSync(
      join(folder, 'recorded.spec.mjs'),
      text.replace("'@playwright/test'", JSON.stringify(library)),
    );
    writeFileSync(
      join(folder, 'playwright.config.mjs'),
      `export default { use: { launchOptions: { executablePath: ${JSON.stringify(process.env.CHROME_PATH)}, args: ['--enable-unsafe-swiftshader'] } } };`,
    );
    const { stdout } = await promisify(execFile)(
      process.execPath,
      [process.env.PLAYWRIGHT_CLI, 'test', '--trace', 'off', '--reporter', 'line'],
      { cwd: folder },
    ).catch((error) => Promise.reject(Error(error.stdout + error.stderr)));
    assert.match(stdout, /1 passed/);
    console.log('The exported Playwright test passed');
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

const chosen = Object.entries(parts).filter(([name]) => !only || only.split(',').includes(name));
const failed = [];
// Two phones at a time.
const work = async () => {
  for (let next; (next = chosen.shift());) {
    const [name, run] = next;
    try {
      await run();
      console.log('OK', name);
    } catch (error) {
      failed.push(name);
      console.error('Failed', name, error);
    }
  }
};
await Promise.all([work(), work()]);
await browser.close();
assert.deepEqual(errors, []);
assert.deepEqual(failed, []);
console.log('Viewer tools OK');
