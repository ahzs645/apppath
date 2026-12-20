import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { chromePath } from '../src/runtimes/web.js';
import { listReviews } from '../src/reviews.js';
import { bundle } from '../src/html.js';

test('switch between five profiles and three offline renderers', { timeout: 300000 }, async (t) => {
  const html = (await bundle())(await listReviews('showcase'));
  const browser = await chromium.launch({ executablePath: chromePath() });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
  page.setDefaultTimeout(90000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const origin = 'http://localhost/review';
  await page.route('**/*', (route) => {
    if (route.request().url() === origin) return route.fulfill({ body: html, contentType: 'text/html' });
    errors.push(route.request().url().slice(0, 90));
    return route.abort();
  });
  const click = (name) => page.getByRole('button', { name, exact: true }).click();
  const pick = (name) => page.locator('.project').filter({ hasText: name }).click();
  const count = async (n) => {
    const images = page.locator('.capture-image img');
    await images.first().waitFor();
    assert.equal(await images.count(), n);
    await images.evaluateAll((list) => Promise.all(list.map((image) => image.decode())));
  };
  await page.goto(origin);
  for (const app of ['PGMaps', 'TCGer']) {
    await pick(app);
    await count(5);
    await click('React Native');
    await count(2);
    assert.deepEqual(await page.locator('.compare-label strong').allTextContents(), ['iOS', 'Android']);
    await click('Web');
    await count(3);
    await click('All');
    await count(5);
  }
  await pick('PGMaps');
  await page.locator('.row').filter({ hasText: 'Project catalog' }).click();
  await count(3);
  await click('React Native');
  await count(2);
  await click('Next step');
  assert.equal(await page.locator('.compare-nav h2').textContent(), 'Flat map');
  await click('All');
  await count(5);
  for (const app of ['PGMaps', 'TCGer', 'OpenPeach', 'Swiftboard', 'Daylight', 'Focus Dial']) {
    await pick(app);
    for (const name of ['AppPath', 'UI Journey Review', 'Compare']) {
      await click('Switch renderer');
      await click(name);
      if (name === 'AppPath') await page.locator('.card img').first().waitFor();
      if (name === 'Compare') await page.locator('.capture-image').first().waitFor();
      if (name === 'UI Journey Review')
        await page.waitForFunction(
          () =>
            document.querySelector('ui-journey-review')?.shadowRoot?.querySelector('img')?.naturalWidth > 0,
        );
    }
  }
  assert.deepEqual(errors, []);
});
