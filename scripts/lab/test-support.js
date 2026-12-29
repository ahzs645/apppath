import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium, webkit } from 'playwright-core';
import { chromePath } from '../../src/runtimes/web.js';

const wk = process.argv.includes('--webkit');
const origin = new URL(process.env.PAGES_URL || 'http://127.0.0.1:4677/');
const out = process.env.SUPPORT_OUT || 'dist/support-' + (wk ? 'wk' : 'chrome');
const projects = JSON.parse(readFileSync('scripts/lab/support/projects.json'));
const browser = await (wk ? webkit : chromium).launch({
  ...(wk
    ? { executablePath: process.env.WEBKIT_PATH }
    : { executablePath: chromePath(), args: ['--mute-audio'] }),
  ...(process.env.LAB_PROXY
    ? { proxy: { server: process.env.LAB_PROXY, bypass: 'localhost,127.0.0.1' } }
    : {}),
});
mkdirSync(out, { recursive: true });
const errors = [];
const page = await browser.newPage({ viewport: { width: 1450, height: 1000 } });
page.setDefaultTimeout(120000);
page.on('pageerror', (e) => errors.push(e.message));
page.on('response', (r) => {
  if (r.status() >= 400) errors.push(r.status() + ' ' + r.url().slice(0, 180));
});
const shot = (id) => page.screenshot({ path: out + '/' + id + '.png' });
try {
  const url = new URL('lab/support/', origin).href;
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.locator('#matrix tbody tr').nth(14).waitFor();
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await page.locator('#catalogue article').count(), projects.length);
  assert.equal(await page.locator('#actions tbody tr').count(), 4);
  const imports = page.locator('#import-summary');
  assert.equal(await imports.innerText(), '20 of 26 imports passed');
  await imports.click();
  assert.deepEqual((await page.locator('#unavailable').innerText()).split(', '), [
    'CoreImage.CIFilterBuiltins',
    'CoreML',
    'CoreMedia',
    'CoreVideo',
    'VideoToolbox',
    'VisionKit',
  ]);
  assert((await page.locator('#available').innerText()).split(', ').includes('CoreImage'));
  await imports.click();
  assert.deepEqual(
    await page.locator('#matrix th span').allTextContents(),
    [15, 15, 15, 15, 0, 14, 15, 6, 7, 5].map((x) => x + ' / 15'),
  );
  await shot('matrix');
  await page.getByText('Present an alert with an action').click();
  await page
    .locator('#detail pre')
    .getByText(/UIAlertController/)
    .waitFor();
  await page.locator('[data-probe=glass] button').click();
  await page
    .locator('#detail pre')
    .getByText(/UIGlassEffect/)
    .waitFor();
  assert.equal(await page.locator('[data-probe=glass] td').nth(6).innerText(), 'Error');
  assert.equal(await page.locator('[data-probe=glass] td').nth(7).innerText(), 'Pass');
  await page.locator('#mode').selectOption('pair');
  await page.locator('#left').selectOption({ label: 'OpenUIKit' });
  await page.locator('#right').selectOption({ label: 'QuillUI' });
  assert.equal(await page.locator('#matrix td').count(), 45);
  await page.locator('[data-probe=action] button').click();
  await page.locator('#runtime').evaluate((el) => el.scrollIntoView());
  await shot('runtime');
  await page.locator('#evidence').selectOption('review');
  assert.equal(
    await page.locator('article:visible').count(),
    projects.filter((p) => p.evidence === 'review').length,
  );
  await page.locator('#query').fill('SwiftAnywhere');
  await page.locator('#clear').click();
  await page.locator('#query').fill('QuillUI');
  assert.equal(await page.locator('article:visible').count(), 1);
  await page.locator('#matrix th a').first().click();
  await page.locator('#project-openkit').waitFor();
  assert.equal(await page.locator('article:visible').count(), projects.length);
  for (const w of [390, 320]) {
    await page.setViewportSize({ width: w, height: 815 });
    await page.goto(url + '?w=' + w, { waitUntil: 'domcontentloaded' });
    await page.locator('#matrix tbody tr').nth(14).waitFor();
    assert.equal(await page.locator('#mode').inputValue(), 'pair');
    await page.locator('#right').selectOption({ label: 'SwiftAnywhere' });
    await page.locator('#compiler').evaluate((el) => el.scrollIntoView());
    const layout = await page.evaluate(() => {
      const table = document.querySelector('#matrix').parentElement;
      return {
        width: innerWidth,
        over: document.documentElement.scrollWidth - innerWidth,
        table: table.scrollWidth - table.clientWidth,
      };
    });
    await shot('phone-' + w);
    assert(layout.over <= 1 && layout.table <= 1, JSON.stringify(layout));
  }
  assert.deepEqual(errors, []);
  console.log(
    'Verified 150 compiler results, four runtime rows,',
    projects.length,
    'projects, filters and phone layout.',
  );
} catch (err) {
  console.log('load errors', errors);
  await shot('failure').catch(() => {});
  throw err;
} finally {
  await browser.close();
}
