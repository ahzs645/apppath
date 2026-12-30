// Interrupt one Prague layer request, then exercise Field's real Retry.
// All maps, controls and successful responses come from the running app.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { chromePath } from '../../src/runtimes/web.js';
import { observeMaps, settleMaps } from './pgmaps/map-ready.js';

const book = 'project-example-prague';
const url = new URL(
  'lab/pgmaps-uikit/?page=' + book + '&chapter=4',
  process.env.PAGES_URL || 'http://127.0.0.1:4677/',
);
assert(['localhost', '127.0.0.1'].includes(url.hostname), 'Use the local app to exercise failed requests');
const output = process.env.READER_OUT || 'dist/new/story-retry';
const scale = Number(process.env.PGMAPS_TEST_SCALE || 1);
assert(Number.isFinite(scale) && scale >= 1);
mkdirSync(output, { recursive: true });
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ['--enable-unsafe-swiftshader', '--mute-audio'],
  ...(process.env.LAB_PROXY
    ? { proxy: { server: process.env.LAB_PROXY, bypass: 'localhost,127.0.0.1' } }
    : {}),
});
const page = await browser.newPage({
  viewport: { width: 402, height: 874 },
  hasTouch: true,
  permissions: [],
  acceptDownloads: false,
  serviceWorkers: 'block',
});
page.setDefaultTimeout(45000 * scale);
const result = { aborted: 0, reads: 0, errors: 0, passed: false };
const layer = (raw) => {
  const { hostname, pathname } = new URL(raw);
  return hostname === 'services5.arcgis.com' && pathname.endsWith('/FeatureServer/1/query');
};
const centerHit = (el) => {
  const r = el.getBoundingClientRect();
  return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
};
const save = (name) => page.screenshot({ path: output + '/' + name + '.png' });
try {
  await observeMaps(page);
  page.on('pageerror', () => result.errors++);
  page.on('response', (r) => {
    if (layer(r.url()) && r.ok()) result.reads++;
  });
  await page.route('**/*', (route) => {
    const req = route.request();
    if (
      !['GET', 'HEAD', 'OPTIONS'].includes(req.method()) ||
      (req.isNavigationRequest() && new URL(req.url()).origin !== url.origin)
    )
      return route.abort();
    if (!result.aborted && req.method() === 'GET' && layer(req.url())) {
      result.aborted++;
      return route.abort('failed');
    }
    return route.continue();
  });
  await page.goto(url.href, { waitUntil: 'domcontentloaded' });
  const article = page.getByTestId('story-article');
  const mode = page.getByTestId('story-mode');
  const chapter = page.locator('[data-testid="story-tab-3"][aria-pressed="true"]');
  await chapter.waitFor();
  assert.equal(await article.evaluate((el) => el.inert), false);
  await mode.tap();
  await page.getByLabel('Story', { exact: true }).waitFor();
  await page
    .getByText(/Couldn[’']t load both maps\./)
    .first()
    .waitFor();
  const retry = page.getByRole('button', { name: 'Retry', exact: true });
  assert.equal(result.aborted, 1);
  assert.equal(result.reads, 0);
  assert(await article.evaluate((el) => el.inert && el.ariaHidden === 'true' && el.clientHeight > 0));
  assert(await retry.evaluate(centerHit), 'The hidden article intercepted Retry');
  await save('retry');
  await retry.tap();
  const slider = page.getByTestId('comparison-divider');
  await slider.waitFor();
  assert(result.reads > 0);
  const state = await settleMaps(page, book, scale);
  assert(!state.loading && !state.review);
  assert.equal(state.maps.length, 3);
  assert(await slider.evaluate(centerHit), 'The hidden article intercepted the comparison divider');
  const stop = page.getByTestId('story-stop-0');
  assert.equal(await stop.getAttribute('aria-pressed'), 'true');
  assert(await stop.evaluate(centerHit), 'The hidden article intercepted the 1816 map stop');
  const box = await slider.boundingBox();
  result.before = Number(await slider.getAttribute('aria-valuenow'));
  assert.equal(result.before, 50);
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width / 2, y);
  await page.mouse.down();
  await page.mouse.move(280, y, { steps: 7 });
  await page.mouse.up();
  await page.waitForFunction(
    () => Number(document.querySelector('[data-testid="comparison-divider"]').ariaValueNow) >= 68,
  );
  result.dragged = Number(await slider.getAttribute('aria-valuenow'));
  await save('recovered');
  await mode.tap();
  await page.getByLabel('Full map', { exact: true }).waitFor();
  await chapter.waitFor();
  assert(
    await article.evaluate(
      (el) => !el.inert && el.ariaHidden !== 'true' && getComputedStyle(el).opacity === '1',
    ),
  );
  await save('story');
  assert.equal(result.errors, 0);
  result.passed = true;
} catch (error) {
  await save('failure').catch(() => {});
  throw error;
} finally {
  await browser.close();
  writeFileSync(output + '/retry.json', JSON.stringify(result, null, 2) + '\n');
  console.log(result);
}
