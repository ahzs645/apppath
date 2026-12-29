// Test the gallery confirmation and the real Three.js fallback, including on
// CI machines without WebGPU. The test intercepts the first manifest request
// and never serves a worker module. test-ride.js checks the live renderer.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { chromePath } from '../../src/runtimes/web.js';

const site = new URL(process.env.PAGES_URL || 'http://127.0.0.1:4677/');
const gallery = new URL('AppPath-Views.html#ski-last-spike', site);
const files = 'https://pgmaps.ahmadjalil.com/engines/smartimposter/';
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ['--enable-unsafe-swiftshader', '--mute-audio'],
  ...(process.env.LAB_PROXY ? { proxy: { server: process.env.LAB_PROXY, bypass: 'localhost,127.0.0.1' } } : {}),
});
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, permissions: [] });
  page.setDefaultTimeout(120000);
  const downloads = [], errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.context().route(files + '**', (route) => {
    downloads.push(route.request().url().slice(files.length));
    return route.abort('failed');
  });
  // Simulate only successful adapter discovery. Leave Field's real settings,
  // networking, failure handling and WebGL rendering in place.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'gpu', { configurable: true, value: { requestAdapter: async () => ({}) } });
  });
  await page.goto(gallery.href, { waitUntil: 'domcontentloaded' });
  const offer = page.getByRole('button', { name: 'Prefer SmartImposter' });
  const dialog = page.getByRole('dialog', { name: 'Prefer SmartImposter?' });
  const phone = page.locator('#phone iframe');
  await offer.waitFor();
  const first = await phone.elementHandle();
  const link = await page.locator('#open-app').getAttribute('href');
  await offer.tap();
  await dialog.getByRole('button', { name: 'Cancel' }).tap();
  assert.equal(await first.evaluate((frame) => frame.isConnected), true);
  assert.deepEqual(downloads, []);
  await offer.tap();
  await dialog.getByRole('button', { name: 'Restart ride' }).tap();
  await first.waitForElementState('hidden');
  assert.equal(await page.locator('#open-app').getAttribute('href'), link);
  assert.equal(page.url(), gallery.href);
  console.log('Confirmed a single restart. Waiting for the embedded ride.');
  await page.locator('#state:is([data-phase=ready], [data-phase=manual])').waitFor({ timeout: 440000 });
  assert.equal(await page.locator('#state').getAttribute('data-phase'), 'ready');
  assert.deepEqual(downloads, ['engine-manifest.json']);
  assert.equal(await phone.evaluate((frame) => frame.appPathRidePreference), undefined);
  console.log('The gallery reported Live after the failed manifest.');
  const app = page.frameLocator('#phone iframe');
  // A restarted widget may reuse its srcdoc URL. Read the active document
  // through the current phone instead of waiting on the discarded frame.
  const paint = await phone.evaluate((frame) => {
    const doc = frame.contentDocument;
    const surface = doc.querySelector('iframe[data-widget="SkiRide"]')?.contentDocument;
    const canvas = surface?.querySelector('canvas.ride-canvas');
    return {
      smart: Boolean(surface?.querySelector('[data-engine="smartimposter"]')),
      width: canvas?.width, height: canvas?.height,
      visible: Boolean(canvas?.clientWidth && canvas.clientHeight && canvas.checkVisibility({ visibilityProperty: true })),
      paused: Boolean(doc.querySelector('[data-testid="ride-resume"]')),
    };
  });
  console.log('Active ride surface', paint);
  assert(!paint.smart && paint.visible && paint.width > 0 && paint.height > 0 && !paint.paused);
  // Account for the gallery's phone scale. Check the actual hit at both
  // levels before tapping, even when the WebGL render thread is busy.
  const [x, y] = await phone.evaluate((frame) => {
    const doc = frame.contentDocument;
    const button = doc.querySelector('[aria-label="Ride options and map credits"]');
    const rect = button.getBoundingClientRect();
    const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
    if (!button.contains(doc.elementFromPoint(cx, cy))) throw Error('Covered toolbar');
    const box = frame.getBoundingClientRect();
    const x = box.left + cx * box.width / frame.clientWidth, y = box.top + cy * box.height / frame.clientHeight;
    if (document.elementFromPoint(x, y) !== frame) throw Error('Covered phone');
    return [x, y];
  });
  await page.touchscreen.tap(x, y);
  console.log('Tapped ride options at', x, y);
  const menu = app.locator('.pg-sheet[aria-label="Ride options"]');
  await menu.getByText('Three.js', { exact: true }).waitFor();
  await menu.getByText('SmartImposter could not load its verified graphics files.', { exact: true }).waitFor();
  await page.locator('#reload').tap();
  await offer.waitFor();
  assert.equal(await phone.evaluate((frame) => frame.appPathRidePreference), undefined);
  assert.deepEqual(downloads, ['engine-manifest.json']);
  assert.deepEqual(errors, []);
  console.log('Verified cancellation, single use, failed manifest, Three.js fallback and reload.');
} finally {
  await browser.close();
}
