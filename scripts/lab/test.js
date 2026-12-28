import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { chromePath } from '../../src/runtimes/web.js';
import modes from '../../dist/pages/lab/available.js';
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ['--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1200, height: 1130 }, hasTouch: true });
const errors = [];
page.on('pageerror', (e) => {
  console.error(e.message);
  errors.push(e.message);
});
page.on('response', (r) => {
  if (r.status() >= 400) errors.push(r.url());
});
const base = new URL('lab/', process.env.PAGES_URL || 'http://127.0.0.1:4677/');
const pane = (i) => page.locator('article').nth(i);
const pick = async (i, key) => pane(i).locator('.renderer').selectOption(key);
const frame = async (i) => (await pane(i).locator('iframe').elementHandle()).contentFrame();
const expectText = (f, needle) =>
  f.waitForFunction(
    (needle) => {
      const debug = window.__swiftuiwebDebug;
      return [
        document.body?.innerText,
        JSON.stringify(window.__OPENPEACH_STATE__?.accessibilityTree),
        JSON.stringify(debug?.displayList?.()),
        JSON.stringify(debug?.semantics?.()),
      ].some((s) => s?.includes(needle));
    },
    needle,
    { timeout: 45000 },
  );
async function act(f, key, label) {
  console.log(key, label);
  const control = f.getByRole('button', { name: label, exact: true }).first();
  if (['uikit', 'canvas'].includes(key)) {
    const pos =
      key === 'canvas'
        ? {
            'Add copy': [249, 224],
            'Save stop': [201, 416],
            'Glass button': [201, 554],
            'Prominent action': [201, 609],
          }
        : { 'Add copy': [269, 214], 'Save / remove stop': [201, 410] };
    const canvas = f.locator('canvas').first();
    const box = await canvas.boundingBox();
    const [x, y] = pos[label];
    await page.mouse.click(box.x + (x * box.width) / 402, box.y + (y * box.height) / 874);
  } else await control.click();
}
try {
  assert.deepEqual(modes, ['dom', 'canvas', 'uikit', 'cross', 'paint', 'objc', 'gallery', 'wasmany']);
  await page.goto(new URL('../', base).href, { waitUntil: 'domcontentloaded' });
  await page.getByRole('link', { name: 'Renderer lab' }).click();
  await page.getByRole('button', { name: 'SwiftUI', exact: true }).click();
  await page.waitForURL(base + '#dom/canvas');
  const left = await frame(0),
    right = await frame(1);
  await Promise.all([expectText(left, '$42'), expectText(right, '$42')]);
  await act(left, 'dom', 'Add copy');
  await act(right, 'canvas', 'Save stop');
  await Promise.all([expectText(left, '$84'), expectText(right, '$42'), expectText(right, '180053 saved')]);
  await page.screenshot({ path: 'dist/lab-swiftui.png', fullPage: true });
  await page.getByRole('button', { name: 'ARM64', exact: true }).click();
  await page.waitForURL(base + '#uikit/objc');
  const swift = await frame(0),
    objc = await frame(1);
  await Promise.all([expectText(swift, 'Regular glass'), expectText(objc, '$42')]);
  await act(swift, 'uikit', 'Save / remove stop');
  await act(objc, 'objc', 'Glass button');
  await Promise.all([expectText(swift, '180053 saved'), expectText(objc, 'Button taps: 1')]);
  await page.screenshot({ path: 'dist/lab-arm64.png', fullPage: true });
  await page.goto(base + '#paint/glass-variants');
  await pane(1)
    .locator('img')
    .evaluate((img) => img.decode());
  for (const key of modes) {
    console.log('Checking', key);
    await pick(0, key);
    const f = await frame(0);
    if (key === 'gallery') {
      await pick(1, 'glass-variants');
      await expectText(f, 'Identity');
      for (const [tab, text] of [
        ['Containers', 'Gap between shapes'],
        ['Contrast', 'Busy background'],
        ['Light & dark', 'Dark scene'],
        ['Icons', 'Glass text'],
        ['Tint', 'Like'],
        ['Variants', 'Identity'],
      ]) {
        await act(f, key, tab);
        await expectText(f, text);
        if (tab === 'Tint') {
          await f.getByText('Like', { exact: true }).click();
          await expectText(f, 'Liked');
        }
      }
      await page.screenshot({ path: 'dist/lab-gallery.png', fullPage: true });
      continue;
    }
    await expectText(f, 'Charizard ex');
    await act(f, key, 'Add copy');
    await expectText(f, '$84');
    await act(f, key, key === 'uikit' ? 'Save / remove stop' : 'Save stop');
    await expectText(f, '180053 saved');
    if (key === 'uikit') {
      await expectText(f, 'Regular glass');
      await expectText(f, 'Clear glass');
    }
    if (['dom', 'canvas', 'paint', 'objc', 'wasmany'].includes(key)) {
      await act(f, key, 'Glass button');
      await expectText(f, 'Button taps: 1');
      await act(f, key, 'Prominent action');
      await expectText(f, 'Button taps: 2');
    }
    await page.screenshot({ path: 'dist/lab-' + key + '.png', fullPage: true });
    await pane(0).locator('button').click();
    await expectText(await frame(0), '$42');
  }
  await page.getByRole('button', { name: 'App previews' }).click();
  await Promise.all([expectText(await frame(0), '$113.00'), expectText(await frame(1), '544 records')]);
  // Drive the pinned OpenPeach builds through the actual scaled iframes.
  async function tap(i, x, y, target) {
    console.log('Navigating to', target);
    await pane(i).locator('iframe').scrollIntoViewIfNeeded();
    const f = await frame(i);
    await f.waitForFunction(() => window.__OPENPEACH_STATE__?.lastRenderedFrame > 0);
    const box = await f.locator('#sim-canvas').boundingBox();
    await page.mouse.click(box.x + (x * box.width) / 402, box.y + (y * box.height) / 874);
    await expectText(f, target);
  }
  await tap(0, 146, 465, 'Charizard ex');
  await tap(0, 114, 280, 'Card details');
  await tap(0, 110, 410, '2 copies');
  await tap(1, 150, 762, 'Transit');
  await tap(1, 164, 273, '597 records');
  await tap(1, 110, 412, 'Stop details');
  await tap(1, 100, 577, 'Open saved map');
  await expectText(await frame(1), 'N Nechako Rd at Arend Dr');
  await expectText(await frame(0), '2 copies');
  await page.screenshot({ path: 'dist/lab-apps.png', fullPage: true });
  assert.equal(await page.locator('#catalog a').count(), 33);
  await pick(0, 'paint');
  await pick(1, 'paint');
  const paint = await frame(0);
  const pixels = () => paint.locator('canvas').evaluate((c) => c.toDataURL());
  const before = await pixels();
  await pane(0).getByLabel('Material').selectOption('clear');
  assert.notEqual(await pixels(), before);
  await paint.getByText('Add copy').tap();
  await expectText(await frame(0), '$84');
  await expectText(await frame(1), '$42');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(() => document.documentElement.scrollWidth <= innerWidth, null, {
    timeout: 3000,
  });
  await page.locator('#reset').tap();
  await expectText(await frame(0), '$42');
  assert.deepEqual(errors, []);
  console.log('PASS', modes, 'plus OpenPeach TCGer and PGMaps, touch, reset and independent state');
} catch (e) {
  await page.screenshot({ path: 'dist/lab-failed.png', fullPage: true });
  console.error(
    await Promise.all(
      page.frames().map((f) => f.evaluate(() => document.body.innerText.slice(0, 330)).catch(() => '')),
    ),
  );
  throw e;
} finally {
  await browser.close();
}
