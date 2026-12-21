import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { chromePath } from '../../src/runtimes/web.js';
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ['--enable-unsafe-swiftshader'],
  ...(process.env.LAB_PROXY
    ? { proxy: { server: process.env.LAB_PROXY, bypass: '127.0.0.1,localhost' } }
    : {}),
});
const url = new URL('lab/', process.env.PAGES_URL || 'http://127.0.0.1:4677/').href;
const p = await browser.newPage({ viewport: { width: 1340, height: 1290 }, hasTouch: true });
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
p.on('console', (m) => {
  if (m.type() === 'error') console.log('console', m.text().slice(0, 160));
});
p.on('response', (r) => {
  if (r.url().startsWith(url) && r.status() >= 400) errors.push(r.url().slice(0, 110));
});
const frame = async (side) => (await p.locator('iframe').nth(side).elementHandle()).contentFrame();
async function compare(a, b) {
  await p.goto(url + '#' + a + '/' + b, { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(
    ([a, b]) =>
      [...document.querySelectorAll('iframe')].map((i) => i.src.split('/').at(-2)).join('/') === a + '/' + b,
    [a, b],
  );
  return Promise.all([frame(0), frame(1)]);
}
const label = async (f, name) =>
  f.waitForFunction(
    (name) => JSON.stringify(window.__OPENPEACH_STATE__?.accessibilityTree || {}).includes(name),
    name,
    { timeout: 60000 },
  );
async function tap(f, name) {
  await label(f, name);
  const rect = await f.evaluate((name) => {
    function find(t) {
      return t.label === name ? t.bounds : t.children?.map(find).find(Boolean);
    }
    return find(window.__OPENPEACH_STATE__.accessibilityTree);
  }, name);
  const canvas = f.locator('#sim-canvas'),
    box = await canvas.boundingBox();
  assert.ok(rect && box, name);
  await p.mouse.click(
    box.x + ((rect.x + rect.width * 0.5) * box.width) / 402,
    box.y + ((rect.y + rect.height * 0.5) * box.height) / 874,
  );
}
try {
  await p.goto(url, { waitUntil: 'domcontentloaded' });
  await p.waitForURL(url + '#tcger-web/pgmaps-web');
  const local = await frame(0);
  await local.getByText('Open local library', { exact: true }).click();
  await local.getByText('Dashboard', { exact: true }).waitFor();
  await local.getByText('0', { exact: true }).first().waitFor();
  console.log('OK fresh local library');
  const [tw, tp] = await compare('tcger-web', 'tcger-peach');
  await tw.getByText('Try demo', { exact: true }).click();
  await tw.getByText('12 cards').first().waitFor();
  await tap(tp, 'Try demo');
  await label(tp, 'First editions');
  await label(tp, '12 cards');
  await p.waitForTimeout(3600);
  await p.screenshot({ path: 'dist/mobile-tcger.png', fullPage: true });
  await tw.getByText('Binders', { exact: true }).last().click();
  await label(tp, 'Dashboard');
  await tap(tp, 'Binders');
  await label(tp, 'New binder');
  await tw.getByText('New binder', { exact: true }).waitFor();
  console.log('OK TCGer dashboard, demo and Binders');
  const [web, peach] = await compare('pgmaps-web', 'pgmaps-peach');
  await web.locator('canvas.maplibregl-canvas').waitFor();
  await label(peach, 'map-photo');
  await web
    .getByText(/results ·/)
    .first()
    .waitFor({ timeout: 65000 });
  await label(peach, 'results ·');
  await p.waitForTimeout(2800);
  assert.match(
    await web.getByTestId('glass-tabs').evaluate((el) => getComputedStyle(el).backdropFilter),
    /blur/,
  );
  await p.screenshot({ path: 'dist/mobile-pgmaps.png', fullPage: true });
  const canvas = web.locator('canvas.maplibregl-canvas');
  const before = await canvas.screenshot();
  await canvas.hover();
  await p.mouse.wheel(0, -390);
  await p.waitForTimeout(1300);
  assert.ok(!before.equals(await canvas.screenshot()));
  for (const tab of ['Maps', 'Saved', 'Explore']) {
    const k = tab.toLowerCase();
    await web.getByTestId('tab-' + k).click();
    await web.getByTestId('current-' + k).waitFor();
    await tap(peach, tab);
    await label(peach, 'current-' + k);
    await p.waitForTimeout(700);
    await p.screenshot({ path: 'dist/mobile-' + k + '.png', fullPage: true });
    console.log('OK PGMaps', tab);
  }
  await p.getByRole('button', { name: 'Gallery', exact: true }).click();
  const gallery = await frame(0);
  await gallery.locator('[data-material=Identity]').waitFor();
  const filters = await gallery
    .locator('[data-material]')
    .evaluateAll((els) => els.map((e) => getComputedStyle(e).backdropFilter));
  assert.equal(filters[2], 'none');
  assert.equal(new Set(filters).size, 3);
  assert.deepEqual(errors, []);
  console.log('OK gallery', filters);
} catch (e) {
  await p.screenshot({ path: 'dist/app-failure.png', fullPage: true });
  console.log(errors.slice(0, 5));
  throw e;
} finally {
  await browser.close();
}
