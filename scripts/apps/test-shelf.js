// Views that are ready before they are asked for: going back and on is instant,
// and still each view opens as after a fresh start.
//   node scripts/apps/test-shelf.js back touched
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const base = process.env.PAGES_URL;
if (!base) throw Error('Set PAGES_URL to a built Pages site');
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  args: ['--enable-unsafe-swiftshader', '--mute-audio'],
});
const errors = [];
const ready = (page) => page.locator('#state[data-phase=ready]').waitFor({ timeout: 60000 });
async function open(hash, { before, ...options } = {}) {
  const context = await browser.newContext({ viewport: { width: 1360, height: 940 }, ...options });
  // The same on every computer, whatever its memory.
  await context.addInitScript(() =>
    Object.defineProperty(Navigator.prototype, 'deviceMemory', { get: () => 8, configurable: true }),
  );
  if (before) await context.addInitScript(before);
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.on('pageerror', (error) => errors.push(hash + ' ' + error.message));
  await page.goto(new URL('AppPath-Views.html?clock=test#' + hash, base).href);
  await ready(page);
  return page;
}
const waiting = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('#stage [aria-hidden=true] > iframe')].map((frame) => ({
      url: frame.src,
      ready: frame.parentElement.style.contentVisibility === 'hidden',
    })),
  );
const waits = (page, part) =>
  page.waitForFunction(
    (text) =>
      [...document.querySelectorAll('#stage [aria-hidden=true] > iframe')].some(
        (frame) => frame.src.includes(text) && frame.parentElement.style.contentVisibility === 'hidden',
      ),
    part,
  );
// A mark that a new start would not have.
const mark = (page) =>
  page.evaluate(() => (document.querySelector('#phone iframe').contentWindow.itsMark ||= Math.random()));
// How long a press takes until the view is there.
const press = (page, selector) =>
  page.evaluate(async (target) => {
    const state = document.querySelector('#state');
    const began = performance.now();
    const there = new Promise((done) => {
      let left = false;
      new MutationObserver((_, watch) => {
        if (state.dataset.phase === 'loading') left = true;
        else if (left || state.dataset.phase === 'ready') (watch.disconnect(), done());
      }).observe(state, { attributes: true });
    });
    document.querySelector(target).click();
    await there;
    return performance.now() - began;
  }, selector);
const onPhone = (page, text) =>
  page
    .frameLocator('#phone iframe')
    .locator(`[aria-label*="${text}"]`)
    .first()
    .waitFor({ state: 'attached' });
const rest = (page, ms = 400) => page.waitForTimeout(ms);

const checks = {
  async back() {
    const page = await open('uikit-home');
    const first = await mark(page);
    await waits(page, 'ap-view=uikit-recent');
    const on = await press(page, '#next');
    assert.equal(new URL(page.url()).hash, '#uikit-recent');
    await rest(page);
    const back = await press(page, '#prev');
    assert.equal(await mark(page), first, 'Home started again');
    console.log('  on', Math.round(on), 'ms, back', Math.round(back), 'ms');
    assert(on < 300 && back < 300, 'The waiting phones were not used');
    assert.equal(await page.locator('#phone iframe').count(), 1);
    await onPhone(page, 'Search Cards');
    // Its page is used as before.
    await page
      .frameLocator('#phone iframe')
      .locator('[role=tab]', { hasText: 'Collections' })
      .first()
      .click();
    await onPhone(page, 'New Binder');
    await page.context().close();
  },
  // What someone did on a phone is gone when they come back to the view.
  async touched() {
    const page = await open('uikit-home');
    const first = await mark(page);
    const { x, y, width, height } = await page.locator('#phone').boundingBox();
    await page.mouse.click(x + width / 2, y + height * 0.95);
    await onPhone(page, 'New Binder');
    await page.click('#next');
    await ready(page);
    assert(!(await waiting(page)).some(({ url }) => url.includes('ap-view=uikit-home')));
    await page.click('#prev');
    await ready(page);
    assert.notEqual(await mark(page), first);
    await onPhone(page, 'Search Cards');
    await page.context().close();
  },
  async reload() {
    const page = await open('uikit-home');
    const first = await mark(page);
    await rest(page);
    await press(page, '#reload');
    assert.notEqual(await mark(page), first, 'Reload has to start the app again');
    assert(!(await waiting(page)).some(({ url }) => url.includes('ap-view=uikit-home')));
    await page.context().close();
  },
  // A phone that waits has the settings of its start, so new ones empty the shelf.
  async settings() {
    const page = await open('uikit-home');
    const first = await mark(page);
    await waits(page, 'ap-view=uikit-recent');
    await page.click('#tab-device');
    await page.click('#scheme [value=dark]');
    await page.waitForFunction(() => !document.querySelector('#stage [aria-hidden=true] > iframe'));
    await press(page, '#next');
    const dark = () =>
      page.evaluate(
        () =>
          document.querySelector('#phone iframe').contentWindow.matchMedia('(prefers-color-scheme: dark)')
            .matches,
      );
    assert(await dark());
    await press(page, '#prev');
    assert(await dark());
    assert.notEqual(await mark(page), first);
    await page.context().close();
  },
  // A view that puts the cursor in a field would take it from the viewer.
  async typing() {
    const page = await open('uikit-search');
    await page.focus('#search');
    await rest(page, 3500);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'search');
    assert(!(await waiting(page)).some(({ url }) => url.includes('ap-view=uikit-search')));
    await page.keyboard.press('Escape');
    await press(page, '#next');
    await page.waitForFunction(
      () => document.querySelector('#phone iframe').contentDocument.activeElement.localName === 'input',
    );
    await page.context().close();
  },
  // A pointer that rests on a view starts it, with the steps of a workflow.
  async workflow() {
    const page = await open('uikit-home');
    const link = page.locator('#items a[data-id=flow-tcger-add-a-binder-colour-chosen]');
    await link.scrollIntoViewIfNeeded();
    await link.hover();
    await page.waitForFunction(() => {
      const [frame] = [...document.querySelectorAll('#stage [aria-hidden=true] > iframe')].slice(-1);
      return (
        frame?.parentElement.style.contentVisibility === 'hidden' &&
        frame.contentDocument.querySelector('[aria-label*="Binder Name"]')
      );
    });
    const took = await press(page, '#items a[data-id=flow-tcger-add-a-binder-colour-chosen]');
    assert(took < 300, 'It took ' + took);
    await onPhone(page, 'Binder Name');
    // Pressed too early, it goes on from where it is.
    await page.locator('#items a[data-id=flow-tcger-add-a-binder-ready-to-create]').hover();
    await page.waitForFunction(() => document.querySelector('#stage [aria-hidden=true] > iframe:only-child'));
    await rest(page, 300);
    await page.click('#items a[data-id=flow-tcger-add-a-binder-ready-to-create]');
    await ready(page);
    assert.equal(
      await page.frameLocator('#phone iframe').locator('[aria-label*="Binder Name"]').first().inputValue(),
      'Holiday trades',
    );
    await page.context().close();
  },
  // Each map has the way to its credits, also on a phone that comes back.
  async credits() {
    const page = await open('maps');
    await rest(page);
    await page.click('#next');
    await ready(page);
    await rest(page);
    const back = await press(page, '#prev');
    assert(back < 400, 'It took ' + back);
    await press(page, '#prev');
    await rest(page);
    const app = page.frameLocator('#phone iframe');
    await app.getByRole('button', { name: 'Map information' }).first().click();
    await app
      .locator('dialog.pg-credits[open]')
      .getByText(/OpenStreetMap/)
      .first()
      .waitFor();
    await page.context().close();
  },
  // A small phone keeps none, and without `moveBefore` each view starts anew.
  async without() {
    const small = await open('uikit-home', {
      viewport: { width: 390, height: 844 },
      before: () => Object.defineProperty(Navigator.prototype, 'deviceMemory', { get: () => 4 }),
    });
    const old = await open('uikit-home', { before: () => delete Element.prototype.moveBefore });
    for (const page of [small, old]) {
      const first = await mark(page);
      await rest(page, 2500);
      await press(page, '#next');
      assert.deepEqual(await waiting(page), []);
      await press(page, '#prev');
      assert.notEqual(await mark(page), first);
      await page.context().close();
    }
  },
};

const only = process.argv.slice(2);
const failed = [];
for (const name of Object.keys(checks).filter((each) => !only.length || only.includes(each))) {
  const began = Date.now();
  try {
    await checks[name]();
    console.log(name, ((Date.now() - began) / 1000).toFixed(1) + ' s');
  } catch (error) {
    failed.push(name);
    console.error(name, 'failed\n', error);
  }
}
await browser.close();
assert.deepEqual(errors, []);
assert.deepEqual(failed, []);
console.log('The shelf passed');
