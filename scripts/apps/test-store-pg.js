// Exercise the same PGMaps screens and controls as a visitor following a
// listing link. All post-launch actions use public, interactive controls.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium, webkit } from 'playwright-core';
import { chromePath } from '../../src/runtimes/web.js';
import { observeMaps, waitForMap } from './pgmaps/map-ready.js';

const base = new URL('lab/pgmaps-uikit/', process.env.PAGES_URL || 'http://127.0.0.1:4677/');
const wk = process.argv.includes('--webkit');
const out = process.env.STORE_PG_OUT || 'dist/store-pg' + (wk ? '-webkit' : '');
mkdirSync(out, { recursive: true });
const browser = await (wk ? webkit : chromium).launch({
  ...(wk
    ? { executablePath: process.env.WEBKIT_PATH }
    : {
        executablePath: chromePath(),
        args: ['--enable-unsafe-swiftshader'],
      }),
  ...(process.env.LAB_PROXY
    ? { proxy: { server: process.env.LAB_PROXY, bypass: 'localhost,127.0.0.1' } }
    : {}),
});
const page = await browser.newPage({ viewport: { width: 440, height: 956 }, hasTouch: true });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
page.setDefaultTimeout(45000);
const by = (id) => page.getByTestId(id);
const text = (name) => page.getByText(name, { exact: true }).last();
const button = (name) => page.getByRole('button', { name, exact: true }).last();
const sheet = page.locator('.pg-sheet[data-detent=medium]');
// Exercise an isolated release build using the same player as the latest
// app, then return to the regular bundle for the settings check.
const bundle = process.env.STORE_PG_BUNDLE;
const bundlePath = new URL('../pgmaps-web/bundle.js', base).href;
const loadBundle = (route) => route.fulfill({ path: bundle, contentType: 'text/javascript' });

async function open(id) {
  await page.goto(new URL('?page=store-' + id, base).href, { waitUntil: 'domcontentloaded' });
  await page.locator('html[data-store-view="store-' + id + '"]').waitFor();
  const appearance = await page.locator('html').getAttribute('data-appearance');
  assert.equal(appearance, id === 'loop' ? 'dark' : 'light');
  assert.equal(await page.locator('.ap-clock').innerText(), '9:41');
}

async function capture(id) {
  if (id !== 'maps') {
    const maps = await waitForMap(page);
    const active = maps.at(-1);
    assert(active?.overlays > 0, id + ' needs live PGMaps features');
    if (id === 'measure') assert.equal(active.zoom, 14);
    if (id === 'parks') assert(active.zoom > 13 && active.zoom < 14);
  }
  if (id === 'parks' || id === 'loop') {
    const rect = await sheet.boundingBox();
    assert(Math.abs(rect.y - 451) <= 2 && Math.abs(rect.width - 424) <= 2, 'Expected an inset half sheet');
  }
  await page.screenshot({ path: out + '/' + id + '.png' });
}

try {
  await observeMaps(page);
  if (bundle) await page.route(bundlePath, loadBundle);
  await open('explorer');
  const legend = by('toggle-legend');
  await button('Collapse legend').waitFor();
  await capture('explorer');
  const linuxWebKit = wk && (await page.evaluate(() => /^Linux/.test(navigator.platform)));
  if (linuxWebKit) {
    // The expanded five-row legend exceeds the usual toolbar height.
    const sampled = await legend.evaluate(
      (button) =>
        !!button.closest('[data-testid=glass]')?.querySelector('.ap-frost[data-source=map]:not([hidden])'),
    );
    assert(sampled, 'The expanded legend lost its map backing');
  }
  await legend.tap();
  await button('Expand legend').waitFor();
  await legend.tap();
  await button('Collapse legend').waitFor();

  await open('parks');
  await text('Cottonwood Island Park').waitFor();
  await sheet.waitFor();
  await capture('parks');
  await button('Search').tap();
  await text('Search Parks & Trails').waitFor();

  await open('measure');
  await text('16.2 ha · Path 1.28 km · 7 points').waitFor();
  await capture('measure');
  assert(await by('save-survey').isEnabled());
  await button('Undo').tap();
  await page.getByText(/· 6 points$/).waitFor();
  await button('Edit').tap();
  await text('Tap to move vertex 1 of 6').waitFor();
  await button('Cycle').tap();
  await text('Tap to move vertex 2 of 6').waitFor();

  await open('maps');
  await by('current-maps').waitFor();
  await by('mode-parks').waitFor();
  await capture('maps');
  await by('mode-parks').tap();
  await by('current-explore').waitFor();
  await page
    .getByLabel(/^Parks & Trails\. .*results/)
    .first()
    .waitFor();

  if (linuxWebKit) {
    // Record the source of the renderer's shared copy, with no pixel readback.
    await page.addInitScript(() => {
      const draw = CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.drawImage = function (image, ...args) {
        if (image.classList?.contains('maplibregl-canvas')) window.lastMapCopy = image;
        return draw.call(this, image, ...args);
      };
    });
  }
  await open('loop');
  await sheet.waitFor();
  const first = '2.77 km · 41 min';
  await text(first).waitFor();
  await text('Start 0 m from centre').waitFor();
  assert.equal(await by('loop-goal').inputValue(), '3');
  await capture('loop');
  if (linuxWebKit) {
    const foreground = await page.evaluate(() => {
      const maps = document.querySelectorAll('.maplibregl-canvas');
      return maps.length === 2 && window.lastMapCopy === maps[1];
    });
    assert(foreground, 'Explorer replaced the mini map beneath the glass');
  }
  // A dark preset can be opened on a device set to light appearance.
  for (const name of ['Map centre', 'Distance', 'Loop 1']) {
    const control = button(name);
    assert.equal(await control.getAttribute('aria-pressed'), 'true');
    const readable = await control.evaluate((el) => {
      const thumb = el.closest('.pg-segments').querySelector('.pg-form-thumb');
      return getComputedStyle(el).color !== getComputedStyle(thumb).backgroundColor;
    });
    assert(readable, name + ' has the same color as its selection');
  }
  await button('Loop 2').tap();
  await text('2.74 km · 41 min').waitFor();
  await button('Loop 1').tap();
  await text(first).waitFor();
  await button('3 trails').tap();
  await text('Willow Walk').waitFor();
  await button('Done').tap();
  await button(first).waitFor();
  await button('Search this map').tap();
  await by('mini-map-result-7').waitFor();
  assert.equal(await page.locator('[data-testid^="mini-map-result-"]').count(), 8);
  await button('Close').tap();
  await button('Close mini map').tap();
  await by('current-maps').waitFor();
  await page.locator('.maplibregl-canvas').nth(1).waitFor({ state: 'detached' });
  if (linuxWebKit) {
    await page.waitForFunction(() => window.lastMapCopy === document.querySelector('.maplibregl-canvas'));
  }

  // A regular launch retains its normal theme, status and settings even
  // in the same browser context after all five previews.
  if (bundle) await page.unroute(bundlePath, loadBundle);
  await page.goto(new URL('?page=explore', base).href, { waitUntil: 'domcontentloaded' });
  await by('current-explore').waitFor();
  await button('Expand legend').waitFor();
  assert.equal(await page.locator('html').getAttribute('data-store-view'), null);
  assert.equal(await by('save-survey').count(), 0);
  assert.deepEqual(errors, []);
  console.log('OK listing presets, Explorer, park details, editable draft, catalogue, loops and search');
} catch (error) {
  await page.screenshot({ path: out + '/failure.png' }).catch(() => {});
  throw error;
} finally {
  await browser.close();
}
