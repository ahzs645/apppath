import { chromium } from 'playwright-core';
import { chromePath } from '../../src/runtimes/web.js';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
const base = process.env.PAGES_URL || 'http://127.0.0.1:4677/';
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ['--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1400, height: 910 }, hasTouch: true });
const errors = [];
await mkdir('dist', { recursive: true });
page.on('pageerror', (e) => errors.push(e.message));
page.on('requestfailed', (r) => console.warn('Request failed', r.url().slice(0, 140), r.failure()));
page.on('response', (r) => {
  if (r.status() >= 400) console.warn('HTTP', r.status(), r.url().slice(0, 150));
});
let frame;
async function expectLabel(label) {
  await frame.waitForFunction(
    (label) =>
      JSON.stringify(window.__OPENPEACH_STATE__?.accessibilityTree || {}).includes(JSON.stringify(label)),
    label,
    { timeout: 20000 },
  );
  console.log('✓', label);
}
async function ready(id, label) {
  await page.locator('iframe[src="./' + id + '/?embed"]').waitFor();
  await page.locator('.loading').waitFor({ state: 'hidden', timeout: 120000 });
  frame = page.frames().find((f) => f.url().includes('/' + id + '/?embed'));
  assert(frame);
  await expectLabel(label);
  // Check the actual compositor output too. An accessibility tree alone can
  // exist while the device is still showing a blank canvas.
  await frame.waitForFunction(
    () => {
      const canvas = document.createElement('canvas');
      canvas.width = 40;
      canvas.height = 87;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(document.querySelector('#sim-canvas'), 0, 0, 40, 87);
      const data = ctx.getImageData(0, 0, 40, 87).data;
      let light = 0,
        ink = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (!data[i + 3]) continue;
        if (data[i] > 200) light++;
        if (data[i] < 160) ink++;
      }
      return light > 1500 && ink > 10;
    },
    null,
    { timeout: 15000, polling: 200 },
  );
  await page.screenshot({ path: 'dist/' + id + '-' + page.viewportSize().width + '-page.png' });
}
async function tap(x, y, expected, touch = false) {
  const box = await frame.locator('#sim-canvas').boundingBox();
  const target = [box.x + (box.width * x) / 402, box.y + (box.height * y) / 874];
  if (touch) await page.touchscreen.tap(...target);
  else await page.mouse.click(...target);
  await expectLabel(expected);
}
try {
  await page.goto(new URL('legacy.html', base).href, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await ready('tcger', '$113.00');
  await tap(146, 465, 'Charizard ex');
  await tap(114, 280, 'Card details');
  await tap(110, 410, '2 copies');
  await tap(110, 504, '1 copy');
  await tap(200, 778, 'Simulated camera');
  await tap(140, 291, 'Mew ex');
  await tap(146, 389, 'Lightning Bolt');
  await tap(75, 780, '$131.00');
  await expectLabel('8');
  await page.locator('[data-id=pgmaps]').click();
  await ready('pgmaps', '544 records • Tap the map to pick a stop');
  await tap(150, 762, 'Transit');
  await tap(164, 273, '597 records • Tap the map to pick a stop');
  await tap(110, 412, 'Stop details');
  await tap(100, 577, 'Open saved map');
  await expectLabel('N Nechako Rd at Arend Dr');
  await tap(130, 180, 'Stop details');
  await expectLabel('Stop 180053');
  await tap(334, 767, 'Add field note');
  await tap(116, 206, 'Downtown stop 1');
  await page.setViewportSize({ width: 390, height: 844 });
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await tap(78, 763, 'Save map', true);
  await frame.locator('canvas[aria-label^="Prince George"]').tap();
  await expectLabel('Stop details');
  await page.screenshot({ path: 'dist/mobile-page.png' });
  await page.locator('[data-id=tcger]').tap();
  await ready('tcger', '$113.00');
  await tap(146, 465, 'Charizard ex', true);
  assert.deepEqual(errors, []);
  console.log('Passed OpenPeach click and touch journeys at ' + base);
} catch (e) {
  console.error(
    errors,
    await frame
      ?.evaluate(() =>
        JSON.stringify(window.__OPENPEACH_STATE__?.accessibilityTree)
          ?.match(/"label":"[^"]+"/g)
          ?.slice(0, 40),
      )
      .catch(() => {}),
  );
  await page.screenshot({ path: 'dist/failed-page.png' });
  throw e;
} finally {
  await browser.close();
}
