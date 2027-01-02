// Exercise the real gallery header and Inter face with a synthetic adapter.
// Empty phone documents keep Swift and the 3D scene out of this layout test.
import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright-core';
import { chromePath } from '../../src/runtimes/web.js';
import { catalogue } from './views/build.js';

const wk = process.argv.includes('--webkit');
const browser = await (wk ? webkit : chromium).launch({
  executablePath: wk ? process.env.WEBKIT_PATH : chromePath(),
});
try {
  const start = 'ski-last-spike';
  const ids = [start + '-expanded', 'uikit-home', 'uikit-pick-8-7', start];
  const rows = catalogue().filter((row) => ids.includes(row.id));
  const page = await browser.newPage({ isMobile: true, hasTouch: true });
  // The open details have the title instead of the header.
  await page.addInitScript(() => localStorage.setItem('apppath-details', 'hide'));
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (url.origin === 'https://gallery.test') {
      if (path === '/') return route.fulfill({ path: 'scripts/apps/views/index.html' });
      if (path === '/lab/views/catalogue.json') return route.fulfill({ json: rows });
      if (path === '/lab/board/flows.txt') return route.fulfill({ body: '' });
      if (path === '/lab/mobile/Inter.woff2')
        return route.fulfill({
          path: 'scripts/apps/node_modules/@fontsource-variable/inter/files/inter-latin-standard-normal.woff2',
        });
      if (path === '/lab/pgmaps/ride-support.js')
        return route.fulfill({
          contentType: 'text/javascript',
          body: 'export const canOfferRideEngine=()=>true,requestRideAdapter=async()=>({});',
        });
      if (path === '/lab/packs/packs.json') return route.fulfill({ json: {} });
      // The viewer reads the last two a moment after it opened.
      if (
        ['/lab/pictures/list.json', '/lab/pictures/inspections.json', '/lab/views/components.json'].includes(
          path,
        )
      )
        return route.fulfill({ json: {} });
      if (/^\/lab\/(?:views|board|run|packs)\/[a-z-]+\.(css|js)$/.test(path))
        return route.fulfill({ path: 'scripts/apps' + path.slice(4) });
      if (path === '/lab/atlas/screen.js') return route.fulfill({ path: 'scripts/apps/atlas/screen.js' });
      if (path.endsWith('.wasm.gz')) return route.fulfill({ status: 404, body: '' });
      if (path === '/lab/pgmaps-uikit/' || path === '/lab/tcger-ios/')
        return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Fixture</title>' });
    }
    errors.push('Unexpected request ' + url.href);
    return route.abort();
  });
  const trigger = page.getByRole('button', { name: 'Prefer SmartImposter', exact: true });
  const dialog = page.getByRole('dialog', { name: 'Prefer SmartImposter?' });
  await page.goto('https://gallery.test/#' + start);
  await trigger.waitFor();
  await page.evaluate(() => document.fonts.ready);
  for (const id of ids) {
    await page.evaluate((id) => (location.hash = id), id);
    await page.locator('a[aria-current][data-id="' + id + '"]').waitFor({ state: 'attached' });
    await trigger.waitFor({ state: id === start ? 'visible' : 'hidden' });
    for (const width of [320, 361, 390, 430, 751, 1230]) {
      await page.setViewportSize({ width, height: width < 750 ? 740 : 940 });
      await page.waitForFunction((n) => innerWidth === n, width);
      const issue = await page.evaluate(() => {
        for (const el of document.querySelectorAll('header a,header button,#title,#context')) {
          if (!el.getClientRects().length) continue;
          const rect = el.getBoundingClientRect();
          if (rect.left < 0 || rect.right > innerWidth || el.scrollWidth > el.clientWidth) return el.id;
          if (el.matches('a,button') && (rect.width < 44 || rect.height < 44)) return el.id;
        }
      });
      assert.equal(issue, undefined, [id, width, issue].join(' '));
    }
  }
  await page.setViewportSize({ width: 320, height: 640 });
  if (!wk) {
    const session = await page.context().newCDPSession(page);
    await session.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 47, bottom: 21 } });
    await page.waitForFunction(() => document.getElementById('browse').getBoundingClientRect().top >= 47);
  }
  await trigger.focus();
  await page.keyboard.press('Enter');
  await dialog.waitFor();
  assert(
    await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight),
  );
  assert(await dialog.getByText('Cancel').evaluate((el) => el === document.activeElement));
  for (const key of ['ArrowRight', '/', 'Escape']) await page.keyboard.press(key);
  await dialog.waitFor({ state: 'hidden' });
  assert(await trigger.evaluate((el) => el === document.activeElement));
  await trigger.tap();
  await dialog.getByText('Restart ride').tap();
  assert.equal(await page.evaluate(() => document.activeElement.id), 'title');
  assert.equal(new URL(page.url()).hash, '#' + start);
  assert.deepEqual(errors, []);
  console.log('Verified mobile and desktop titles, touch targets, dialog and keyboard focus.');
} finally {
  await browser.close();
}
