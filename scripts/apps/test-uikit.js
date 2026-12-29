import { editBinder, tapSwift } from './test-binder.js';
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromePath } from '../../src/runtimes/web.js';
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ['--enable-unsafe-swiftshader'],
  ...(process.env.LAB_PROXY
    ? { proxy: { server: process.env.LAB_PROXY, bypass: 'localhost,127.0.0.1' } }
    : {}),
});
const base = new URL(process.env.PAGES_URL || 'http://127.0.0.1:4677/');
const page = await browser.newPage({ viewport: { width: 1440, height: 990 }, hasTouch: true });
const scale = Number(process.env.APPPATH_TEST_SCALE || 1);
assert(Number.isFinite(scale) && scale >= 1 && scale <= 6);
page.setDefaultTimeout(45000 * scale);
const errors = [];
page.on('pageerror', (e) => {
  console.log('Page error', e.message);
  errors.push(e.message);
});
page.on('response', (r) => {
  if (r.status() >= 400 && r.url().startsWith(base.href)) errors.push(r.url());
});
try {
  await page.goto(base.href, { waitUntil: 'domcontentloaded' });
  const renderer = page.getByLabel('Renderer', { exact: true });
  assert.equal(await renderer.inputValue(), 'uikit');
  const ios = page.frameLocator('iframe[src*="tcger-ios/"]');
  const pg = page.frameLocator('iframe[src*="pgmaps-uikit/"]');
  await ios.locator('[aria-label="First editions"]').waitFor({ state: 'attached' });
  await pg
    .getByLabel(/Explorer\. .*results/)
    .first()
    .waitFor();
  await pg.locator('canvas[data-uikit="UIButton"]').first().waitFor({ state: 'attached' });
  await page.locator('.state[data-ready=true]').nth(1).waitFor();
  await page.waitForTimeout(2600);
  await page.screenshot({ path: 'dist/mobile-uikit.png', fullPage: true });
  // The home screen scales the 402 × 874 canvas to fit the available frame.
  const tap = async (surface, x, y) => {
    const bounds = await surface.boundingBox();
    await page.touchscreen.tap(bounds.x + (x * bounds.width) / 402, bounds.y + (y * bounds.height) / 874);
    await page.waitForTimeout(310);
  };
  await tapSwift(page,ios,'First editions');
  await ios.locator('[aria-label="Sunburst"]').waitFor({ state: 'attached' });
  await tapSwift(page,ios,'+');
  await tapSwift(page,ios,'‹ Back');
  await ios.locator('[aria-label*="TOTAL COPIES 13"]').waitFor({ state: 'attached' });
  await ios.locator('[aria-label*="$143.00"]').waitFor({ state: 'attached' });
  console.log('OK TCGer iOS, local binder edit and refreshed stats');
  for (const tab of ['maps', 'saved', 'field', 'explore']) {
    await pg.getByTestId('tab-' + tab).click();
    await pg.getByTestId('current-' + tab).waitFor();
  }
  await pg.getByLabel('Map table', { exact: true }).click();
  await pg.getByRole('dialog').getByText('Name', { exact: true }).first().waitFor();
  await pg.getByLabel('Close', { exact: true }).last().click();
  await pg.getByTestId('tab-field').click();
  await pg.getByTestId('place-on-map').click();
  await tap(pg.locator('canvas.maplibregl-canvas'), 188, 365);
  await pg.getByTestId('field-title').waitFor();
  console.log('OK PGMaps tabs, table layout and Field point');
  await page.locator('.choice a[href="#tcger"]').click();
  await renderer.selectOption('hybrid');
  const rn = page.frameLocator('iframe[src*="tcger-uikit/"]');
  await rn.getByText('Try demo', { exact: true }).first().click();
  await rn.getByText('Binders', { exact: true }).last().click();
  await rn.getByText('First editions', { exact: false }).first().waitFor();
  await renderer.selectOption('uikit');
  await ios.locator('[aria-label*="TOTAL COPIES 12"]').waitFor({ state: 'attached' });
  await editBinder(page, ios);
  await page.setViewportSize({ width: 390, height: 844 });
  assert(await page.evaluate(() => document.documentElement.scrollWidth === innerWidth));
  await page.screenshot({ path: 'dist/phone-tcger.png', fullPage: true });
  await page.locator('.choice a[href="#pgmaps"]').click();
  await pg
    .getByLabel(/Explorer\. .*results/)
    .first()
    .waitFor();
  assert.equal(await page.locator('iframe').count(), 1);
  await page.waitForTimeout(1400);
  await page.screenshot({ path: 'dist/phone-pgmaps.png', fullPage: true });
  console.log('OK mobile layout and renderer selection');
  await page.goto(new URL('lab/support/', base).href);
  await page.locator('tbody tr').nth(14).waitFor();
  const projectsCompared = JSON.parse(readFileSync('scripts/lab/support/projects.json', 'utf8'));
  assert.equal(await page.locator('article').count(), projectsCompared.length);
  await page.getByText('Present an alert with an action').click();
  await page
    .locator('#detail pre')
    .getByText(/UIAlertController/)
    .waitFor();
  await page.goto(new URL('lab/pgmaps-pages/', base).href);
  const guide = (name) => JSON.parse(readFileSync('scripts/apps/pgmaps/' + name + '.json', 'utf8'));
  const projects = Object.values(guide('projects')).flat();
  const views = [...Object.values(guide('pages')).flat(), ...guide('catalogue')];
  const entries = [...views, ...projects];
  await page
    .locator('article')
    .nth(entries.length - 1)
    .waitFor();
  assert.deepEqual(
    await page
      .locator('article a')
      .evaluateAll((links) => links.map((link) => new URL(link.href).searchParams.get('page'))),
    entries.map(([key, , , route = key]) => route),
  );
  assert.deepEqual(
    await page.locator('article a').evaluateAll((links) => links.map((link) => new URL(link.href).searchParams.get('ap-view'))),
    entries.map(([id, , , route]) => route ? id : null),
  );
  await page.getByRole('searchbox').fill('Parks & Trails');
  await page.getByRole('button', { name: 'Enlarge Parks & Trails', exact: true }).click();
  await page.locator('dialog img').evaluate((img) => img.decode());
  await page.keyboard.press('Escape');
  await page.getByRole('searchbox').fill('');
  await page.setViewportSize({ width: 1390, height: 1050 });
  await page.getByRole('searchbox').blur();
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'dist/pages-gallery.png' });
  await page.evaluate(async () => {
    await Promise.all(
      [...document.querySelectorAll('article img')].map((img) => {
        img.loading = 'eager';
        return img.decode();
      }),
    );
  });
  await page.locator('#projects').click();
  await page
    .locator('article')
    .nth(projects.length - 1)
    .waitFor();
  assert.equal(await page.locator('article').count(), projects.length);
  await page.getByRole('searchbox').fill('Flight paths');
  await page.getByRole('link', { name: /Open live .* Flight paths$/ }).click();
  await pg.getByText('Flat map', { exact: true }).waitFor();
  await page.goto(new URL('lab/pgmaps-pages/?section=app', base).href);
  await page
    .locator('article')
    .nth(views.length - 1)
    .waitFor();
  assert.equal(await page.locator('article').count(), views.length);
  await page.getByRole('link', { name: /Open live .* Settings$/ }).click();
  await pg.getByText('Maps layout', { exact: true }).waitFor();
  assert.equal(await page.locator('iframe').count(), 1);
  assert.deepEqual(errors, []);
  console.log(
    'OK support matrix and PGMaps guide,',
    views.length,
    'app views and',
    projects.length,
    'projects',
  );
} catch (e) {
  await page.screenshot({ path: 'dist/uikit-failed.png', fullPage: true });
  throw e;
} finally {
  await browser.close();
}
