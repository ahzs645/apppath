// Plan a crawl on the map page, watch it, and block a screen while it runs.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const base = process.env.PAGES_URL;
if (!base) throw Error('Set PAGES_URL to a built Pages site');
const here = fileURLToPath(new URL('atlas/', import.meta.url));
const folder = mkdtempSync(join(tmpdir(), 'crawl-'));
const settings = join(folder, 'apps/tcger.json');
cpSync(here + 'apps/tcger.json', settings);
const crawler = spawn(
  process.execPath,
  [here + 'crawl.js', '--app', 'tcger', '--watch', '--port', '0', '--seconds', '70'].concat(
    ['--apps', join(folder, 'apps')],
    ['--out', join(folder, 'data')],
  ),
);
let said = '';
for (const stream of [crawler.stdout, crawler.stderr]) stream.on('data', (part) => (said += part));
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });

// On the site a plan stays in the browser, until it is copied.
async function onSite() {
  const context = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  await page.goto(new URL('lab/atlas/?app=tcger', base).href);
  await page.locator('.screen[aria-current]').waitFor();
  assert(!(await page.locator('#plan').isVisible()));
  await page.locator('#crawler').click();
  await page.locator('#steer select[data-name="Search Cards"]').selectOption('block');
  await page.locator('.screen[data-cut]', { hasText: 'Search Cards' }).waitFor();
  await page.locator('#copy').click();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  assert.deepEqual(JSON.parse(`{${text}}`).plan.Home.block, ['Search Cards']);
  await page.reload();
  await page.locator('#steer select[data-name="Search Cards"]').waitFor();
  assert.equal(await page.locator('#steer select[data-name="Search Cards"]').inputValue(), 'block');
  await page.locator('#undo').click();
  assert.equal(await page.locator('.screen[data-cut]').count(), 0);
  await context.close();
}

async function watched() {
  let url;
  for (const from = Date.now(); !(url = said.match(/http:\S+/)?.[0]);) {
    assert(Date.now() - from < 15000, said);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  // Another site cannot steer it.
  const foreign = await fetch(url + 'lab/atlas/watch.json', {
    method: 'PUT',
    headers: { origin: 'https://example.com' },
    body: '{"state":"start"}',
  });
  assert.equal(foreign.status, 403);
  const page = await browser.newPage({ viewport: { width: 1300, height: 850 } });
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on('pageerror', ({ message }) => errors.push(message));
  await page.goto(url);
  await page.locator('#empty', { hasText: 'no map' }).waitFor();
  await page.locator('#begin').click();
  await page.locator('.screen', { hasText: 'Search Cards' }).waitFor({ timeout: 45000 });
  await page.locator('.screen[data-here]').first().waitFor();
  await page.locator('#along').uncheck();
  await page.locator('.screen').first().click();
  await page.locator('#steer select[data-name="Search Cards"]').selectOption('block');
  await page.locator('.screen', { hasText: 'Search Cards' }).waitFor({ state: 'detached' });
  await page.locator('#hold').click();
  await page.locator('#run-state', { hasText: 'Paused' }).waitFor();
  const taps = async () => (await (await fetch(url + 'lab/atlas/watch.json')).json()).presses;
  // The press that had begun may end.
  await page.waitForTimeout(3000);
  const before = await taps();
  await page.waitForTimeout(1500);
  assert.equal(await taps(), before, 'Nothing is pressed while it is held');
  if (process.env.SCREENSHOTS) await page.screenshot({ path: process.env.SCREENSHOTS + '/crawl-plan.png' });
  await page.locator('#hold').click();
  await page.locator('#end').click();
  await page.locator('#run-state', { hasText: 'Saved' }).waitFor({ timeout: 60000 });
  const map = JSON.parse(readFileSync(join(folder, 'data/tcger.json'), 'utf8'));
  assert(map.screens.length > 1 && !map.screens.some(({ title }) => title === 'Search Cards'));
  const home = map.screens.find(({ title }) => title === 'Home');
  assert.equal(home.items.find(({ name }) => name === 'Search Cards').tap, 'blocked');
  assert.deepEqual(JSON.parse(readFileSync(settings, 'utf8')).plan, { Home: { block: ['Search Cards'] } });
  assert.deepEqual(errors, []);
}
try {
  await Promise.all([onSite(), watched()]);
  console.log('A crawl can be planned, watched, held and steered');
} catch (error) {
  console.error(said);
  throw error;
} finally {
  await browser.close();
  crawler.kill();
  rmSync(folder, { recursive: true, force: true });
}
