// An Expo project on the phone: npm run test:expo
// It needs a project with Expo's server running, whose folder is EXPO_PROJECT and whose
// App.tsx is scripts/apps/expo/sample.tsx. EXPO.md says how to make one.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { chromePath } from '../../src/runtimes/web.js';
import { serveExpo, upstreamOf } from './expo/server.js';

const project = process.env.EXPO_PROJECT;
if (!project) throw Error('Set EXPO_PROJECT to the folder of the project.');
const out = process.env.EXPO_OUT || 'dist/expo';
mkdirSync(out, { recursive: true });
const server = serveExpo({ site: resolve('dist/pages'), upstream: upstreamOf(process.env.EXPO_SERVER) });
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ executablePath: chromePath() });
const file = join(project, 'App.tsx');
const code = readFileSync(file, 'utf8');
try {
  const page = await browser.newPage({ viewport: { width: 402, height: 874 }, hasTouch: true });
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(base + 'lab/phone/?show=expo&ap-device=iphone-17-pro&ap-location=unbc&ap-scheme=dark');
  const app = page.frameLocator('iframe[title="Expo app"]');
  await app.getByText('Hello Expo').waitFor({ timeout: 60000 });
  // The phone's safe area and its dark mode.
  await app.getByText('top 62 bottom 34').waitFor();
  await page.waitForTimeout(500);
  await page.screenshot({ path: out + '/dark.png' });
  await page.evaluate(() => window.appPathPhone.change({ scheme: 'light' }));
  assert.equal(
    await app.locator('body').evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches),
    false,
  );
  await app.getByRole('button', { name: 'Where' }).click();
  await page.getByRole('button', { name: 'Allow While Using App' }).click();
  await app.getByText('53.89').waitFor();
  await app.getByRole('button', { name: 'Library' }).click();
  await app.locator('.ap-photo-grid button').nth(1).click();
  await app.getByLabel('picked').waitFor();
  await page.waitForTimeout(500);
  await page.screenshot({ path: out + '/light.png' });
  await app.getByRole('button', { name: 'Shoot' }).click();
  await page.getByRole('button', { name: 'Allow', exact: true }).click();
  await app.locator('.ap-camera').getByRole('button', { name: /^Take/ }).last().click();
  await app.getByRole('button', { name: 'Use Photo' }).click();
  await app.locator('.ap-camera').waitFor({ state: 'detached' });
  // The app chooses the field itself, and the keyboard comes, at the bottom of the phone.
  await app.getByRole('button', { name: 'Name' }).click();
  const keyboard = app.getByRole('group', { name: 'Onscreen keyboard' });
  await keyboard.getByRole('button', { name: /^q$/i }).waitFor();
  await page.waitForTimeout(600);
  const { y, height } = await keyboard.boundingBox();
  assert.deepEqual([y > 450, Math.round(y + height)], [true, 874]);
  await keyboard.getByRole('button', { name: /^j$/i }).tap();
  assert.match(await app.getByLabel('Your name').inputValue(), /^j$/i);
  await page.screenshot({ path: out + '/keyboard.png' });
  await app.getByLabel('Your name').press('Escape');
  await keyboard.waitFor({ state: 'hidden' });
  // A saved file is on the phone without a new start: what was picked stays.
  writeFileSync(file, code.replace('Hello Expo', 'Hello again'));
  await app.getByText('Hello again').waitFor();
  await app.getByLabel('picked').waitFor();
  await app.getByText('53.89').waitFor();
  // The same address in the viewer.
  const viewer = await browser.newPage({ viewport: { width: 1400, height: 950 } });
  await viewer.goto(base + 'apppath');
  await viewer.waitForFunction(() => document.getElementById('state').dataset.phase === 'ready');
  await viewer
    .frameLocator('#phone iframe')
    .frameLocator('iframe[title="Expo app"]')
    .getByText('Hello again')
    .waitFor();
  await viewer.screenshot({ path: out + '/viewer.png' });
  assert.deepEqual(errors, []);
  console.log('Expo: safe area, dark mode, location, photos, fast refresh and the viewer work.');
} finally {
  writeFileSync(file, code);
  await browser.close();
  server.close();
  server.closeAllConnections();
}
