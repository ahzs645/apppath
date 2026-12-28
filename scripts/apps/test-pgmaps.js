// Exercise direct links and stateful screens in real PGMaps, and capture the guide images.
import { readFileSync, mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { chromePath } from '../../src/runtimes/web.js';
const pages = JSON.parse(readFileSync('scripts/apps/pgmaps/pages.json', 'utf8'));
const maps = JSON.parse(readFileSync('scripts/apps/pgmaps/catalogue.json', 'utf8'));
const out = 'dist/pgmaps-views';
mkdirSync(out, { recursive: true });
const root = new URL('lab/pgmaps-uikit/', process.env.PAGES_URL || 'http://127.0.0.1:4677/');
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ['--enable-unsafe-swiftshader'],
  ...(process.env.LAB_PROXY
    ? { proxy: { server: process.env.LAB_PROXY, bypass: 'localhost,127.0.0.1' } }
    : {}),
});
const p = await browser.newPage({ viewport: { width: 402, height: 874 }, hasTouch: true });
p.setDefaultTimeout(15000);
let key;
const errors = [];
p.on('pageerror', (e) => {
  console.error(key, e.message);
  errors.push([key, e.message]);
});
p.on('dialog', async (d) => {
  errors.push([key, d.message()]);
  await d.dismiss();
});
p.on('response', (r) => {
  if (r.status() >= 400 && r.url().startsWith(root.origin + '/')) errors.push([key, r.status(), r.url()]);
});
const testId = (id) => p.getByTestId(id).first();
const text = (name) => p.getByText(name, { exact: true }).last();
const inside = () => p.getByRole('dialog').last();
const label = (name) => p.getByLabel(name, { exact: true }).last();
const marker = {
  explore: '@current-explore',
  maps: '@current-maps',
  saved: '@current-saved',
  field: '@current-field',
  add: '@add-point',
  layers: 'Appearance',
  packs: 'Packs and basemaps',
  observations: '@library-open',
  library: 'Every kind',
  measure: 'Record a GPS track',
  record: '@field-title',
  search: 'Search Explorer',
  results: '@result-0',
  detail: '@save-map',
  matches: '@match-0',
  legend: 'Map legend',
  tool: 'Park guide',
  table: '@table-source',
  settings: 'Maps layout',
  download: '@area-name',
  downloads: 'Storage on this device',
  data: '@area-name',
  mini: 'Mini maps',
  flight: 'Flat map',
  'open-ski-hills': 'Revelstoke Mountain Resort',
  'open-unbc': 'Floor 1',
  'open-cloudburst': 'Drain',
  'mode-projects': '@result-0',
};
async function visit(id, title, route) {
  key = id;
  await p.goto(new URL('?page=' + encodeURIComponent(route), root).href, {
    waitUntil: 'domcontentloaded',
    timeout: 45000,
  });
  await p.waitForFunction(() => window.appPathUIKit?.name === 'UIKitWeb', null, { timeout: 45000 });
  const expected = marker[route];
  if (expected) await (expected.startsWith('@') ? testId(expected.slice(1)) : text(expected)).waitFor();
  else
    await p.waitForFunction(
      (title) =>
        [...document.querySelectorAll('[aria-label]')].some(
          (el) => el.ariaLabel?.startsWith(title + '. ') && !/loading/i.test(el.ariaLabel),
        ),
      title,
    );
  if (route === 'explore')
    await p
      .getByLabel(/Explorer\. .*results/)
      .first()
      .waitFor();
  if (route === 'table') await inside().getByText('Name', { exact: true }).first().waitFor();
  if (id === 'maps-filter') {
    await label('Search maps').click();
    await p.getByPlaceholder('Find a map').fill('parks');
    await testId('mode-food').waitFor({ state: 'hidden' });
  } else if (id === 'query') {
    await p.getByPlaceholder('Search places and layers').fill('Park');
    await testId('match-place-0').waitFor();
  } else if (id === 'options') {
    await label('Map options').click();
    await inside().getByText('Manage downloads').waitFor();
  } else if (id === 'columns' || id === 'summary') {
    await text(id === 'columns' ? 'Columns' : 'Summary').click();
    await inside()
      .getByText(id === 'columns' ? 'Restore default columns' : 'Median', { exact: true })
      .first()
      .waitFor();
  } else if (id === 'favourite') {
    await testId('save-map').click();
    await testId('favourite-0').click();
    await testId('open-favourite').waitFor();
  } else if (id === 'downloadInfo') {
    await label('Download').click();
    await testId('download-0').click();
    await testId('open-download').waitFor();
  }
  await p.waitForTimeout(id.startsWith('mode-') || id.startsWith('open-') || id === 'explore' ? 2450 : 600);
  const content = await p.locator('body').innerText();
  assert.doesNotMatch(
    content,
    /PGMaps couldn’t display|Table unavailable|could not start|is not a function/i,
  );
  await p.screenshot({ path: out + '/' + id + '.png' });
  console.log('OK', id, content.split('\n').slice(1, 5).join(' ').slice(0, 90));
}
try {
  const only = process.argv.slice(2);
  const checks = [...Object.values(pages).flat(), ...maps];
  for (const [id, title, , route = id] of checks) {
    if (only.length && !only.includes(id)) continue;
    try {
      await visit(id, title, route);
    } catch (e) {
      console.error('Failed', id, e.message.slice(0, 140));
      errors.push([id, e.message.slice(0, 140)]);
      await p.screenshot({ path: 'dist/pgmaps-failed-' + id + '.png' }).catch(() => {});
    }
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
