// Check both public hosts independently of WebGL, app startup and tile servers.
import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright-core';
import { chromePath } from '../../src/runtimes/web.js';

const site = new URL(process.env.PAGES_URL || 'http://127.0.0.1:4677/');
const wk = process.argv.includes('--webkit');
const browser = await (wk ? webkit : chromium).launch({
  executablePath: wk ? process.env.WEBKIT_PATH : chromePath(),
});
const page = await browser.newPage();
page.setDefaultTimeout(10000);
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
const sources = [
  { text: 'OpenFreeMap', href: 'https://openfreemap.org/' },
  { text: ' © OpenMapTiles Data from ' },
  { text: 'OpenStreetMap', href: 'https://www.openstreetmap.org/copyright' },
];
let publish;
await page.route(/\/lab\/(tcger|pgmaps)-[a-z]+\//, (route) => {
  const initial = publish && route.request().url().includes('/pgmaps-');
  if (initial) publish = false;
  return route.fulfill({
    contentType: 'text/html',
    body: initial ? `<script>frameElement.showCredits(${JSON.stringify(sources)})</script>` : '',
  });
});

const frame = page.locator('iframe[src*="lab/pgmaps-"]');
const line = page.getByRole('group', { name: 'Map credits' });
const send = (items) => frame.evaluate((el, data) => el.showCredits(data), items);
async function cleared() {
  await line.waitFor({ state: 'hidden' });
  assert.equal(await page.locator('#map-credit').textContent(), '');
}
try {
  for (const gallery of [false, true]) {
    publish = true;
    await page.setViewportSize({ width: 1440, height: 990 });
    await page.goto(new URL(gallery ? 'AppPath-Views.html#explore' : '#both', site).href);
    await line.waitFor();
    assert.equal(await line.textContent(), sources.map((item) => item.text).join(''));
    assert.deepEqual(
      await line
        .locator('a')
        .evaluateAll((links) => links.map(({ href, target, rel }) => [href, target, rel])),
      sources.filter((s) => s.href).map((s) => [s.href, '_blank', 'noopener noreferrer']),
    );
    if (gallery) {
      await page.locator('#play').click();
      await line.getByRole('link').first().focus();
      assert.equal(await page.locator('#play').innerText(), 'Play');
    } else {
      const [left, right] = await page
        .locator('.screen')
        .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().y));
      assert.equal(left, right, 'The phones should stay aligned');
      await page.locator('.choice a[href="#pgmaps"]').click();
    }
    assert(await send([{ text: '<b>Imagery</b> | ', href: 'javascript:void(0)' }, ...sources]));
    assert.equal(await line.locator('b').count(), 0);
    assert.equal(await line.locator('a').count(), 2);
    for (const [width, height] of [
      [390, 844],
      [320, 640],
    ]) {
      await page.setViewportSize({ width, height });
      await page.waitForFunction(() => {
        const phone = document.querySelector('#phone, .device:not([hidden]) .screen').getBoundingClientRect();
        const credits = document.querySelector('#map-credit').getBoundingClientRect();
        return (
          credits.top > phone.bottom &&
          credits.left >= 0 &&
          credits.right <= innerWidth &&
          document.body.scrollWidth <= innerWidth
        );
      });
    }
    await page.setViewportSize({ width: 1440, height: 990 });
    assert.equal(await send([]), false);
    await cleared();
    assert(await send(sources));
    // Navigating in place must clear the previous document's sources.
    await frame.evaluate((el) => (el.srcdoc = '<p>New document</p>'));
    await cleared();
    assert(await send(sources));
    const old = await frame.elementHandle();
    await page.locator(gallery ? '#reload' : '[aria-label="Restart PGMaps"]').click();
    await cleared();
    assert(await send(sources));
    assert.equal(await old.evaluate((el) => el.showCredits([])), false);
    assert(await line.isVisible());
    if (gallery) await page.locator('#app-button').click();
    await page.locator(gallery ? '[data-app=TCGer]' : '.choice a[href="#tcger"]').click();
    await cleared();
    assert.equal(await frame.count(), 0);
  }
  assert.deepEqual(errors, []);
  console.log('Verified public map credits, links, mobile fit, reloads and app switches');
} finally {
  await browser.close();
}
