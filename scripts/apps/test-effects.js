// The effects which iOS adds around an app: the shrinking tab bar, the bounce
// at a list's edges, haptics and touches shown on the phone, and the choice of
// renderer. Run with a part's name to check only that part.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { chromePath } from '../../src/runtimes/web.js';
const base = process.env.PAGES_URL || 'http://127.0.0.1:4677/';
const out = process.env.EFFECTS_OUT || 'dist/effects/';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ['--enable-unsafe-swiftshader', '--mute-audio'],
  ...(process.env.LAB_PROXY
    ? { proxy: { server: process.env.LAB_PROXY, bypass: '127.0.0.1,localhost' } }
    : {}),
});
async function open(path, size = { width: 402, height: 874 }) {
  const context = await browser.newContext({ viewport: size, colorScheme: 'light' });
  // Headless Chrome lacks this object, which selects the refracting glass.
  await context.addInitScript(() => (window.chrome ??= {}));
  const page = await context.newPage();
  page.setDefaultTimeout(60000);
  page.failures = [];
  page.on('pageerror', (error) => page.failures.push(error.message));
  await page.goto(new URL(path, base).href, { waitUntil: 'domcontentloaded' });
  return page;
}
async function finish(page) {
  assert.deepEqual(page.failures, []);
  await page.context().close();
}
const lab = (path, renderer) => 'lab/' + path + (renderer === 'skia' ? '&ap-renderer=skia' : '');

async function tabBar(renderer) {
  const page = await open(lab('tcger-ios/?ap-view=uikit-home', renderer));
  const bar = page.locator('.ap-tabs');
  await bar.waitFor({ state: 'attached' });
  await page.waitForTimeout(2500);
  if (renderer === 'skia') assert.equal(await page.locator('html').getAttribute('data-renderer'), 'skia');
  const minimized = (value) =>
    page.waitForFunction(
      (value) => (document.querySelector('.ap-tabs').dataset.minimized || 'false') === value,
      String(value),
    );
  await page.mouse.move(200, 450);
  for (let i = 0; i < 6; i++) {
    await page.mouse.wheel(0, 90);
    await page.waitForTimeout(40);
  }
  await minimized(true);
  await page.waitForTimeout(700);
  await page.screenshot({ path: out + 'tabs-small-' + renderer + '.png' });
  await page.locator('.ap-tab-small').click();
  await minimized(false);
  await page.waitForTimeout(700);
  await page.screenshot({ path: out + 'tabs-whole-' + renderer + '.png' });
  await finish(page);
}

async function bounce(renderer) {
  const page = await open(lab('pgmaps-uikit/?page=maps', renderer));
  await page
    .locator('[data-ios-catalogue]')
    .filter({ hasText: 'Around town' })
    .first()
    .waitFor({ state: 'attached' });
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    window.pulls = [];
    document.addEventListener('apppath-overscroll', () => {
      const moved = [...document.querySelectorAll('*')]
        .map((el) => parseFloat(el.style.translate?.split(' ')[1]))
        .filter(Boolean);
      window.pulls.push(moved[0] || 0);
    });
  });
  await page.mouse.move(200, 450);
  for (let i = 0; i < 4; i++) await page.mouse.wheel(0, -80);
  await page.waitForFunction(() => window.pulls.length > 5 && window.pulls.at(-1) === 0);
  const pulls = await page.evaluate(() => window.pulls);
  assert(Math.max(...pulls) > 4, 'The list did not follow the wheel past its edge');
  assert(Math.max(...pulls) < 300, 'The list ran away');
  await finish(page);
}

async function swiftBounce(renderer) {
  const page = await open(lab('tcger-ios/?ap-view=uikit-home', renderer));
  await page.locator('.ap-tabs').waitFor({ state: 'attached' });
  await page.waitForTimeout(3000);
  // Without a GPU a screenshot can take longer than the whole bounce. Compare
  // the frames that the browser presents.
  const frames = [];
  const session = await page.context().newCDPSession(page);
  session.on('Page.screencastFrame', ({ data, sessionId }) => {
    frames.push(data);
    session.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  await session.send('Page.startScreencast', { format: 'png' });
  for (let i = 0; i < 20 && !frames.length; i++) await page.waitForTimeout(100);
  const rest = frames[0];
  await page.mouse.move(200, 450);
  for (let i = 0; i < 5; i++) await page.mouse.wheel(0, -120);
  await page.waitForTimeout(3500);
  await session.send('Page.stopScreencast');
  const pulled = frames.find((frame) => frame !== rest);
  assert(pulled, 'The Swift list did not follow the wheel past its edge');
  writeFileSync(out + 'swift-pulled-' + renderer + '.png', Buffer.from(frames[frames.length >> 1], 'base64'));
  assert(frames.at(-1) === rest, 'The Swift list did not return to its edge');
  await finish(page);
}

async function haptics() {
  const page = await open('AppPath-Views.html#uikit-settings', { width: 1280, height: 900 });
  const frame = page.frameLocator('#phone iframe');
  await frame.locator('.ap-tabs').waitFor({ state: 'attached' });
  await page.waitForTimeout(3000);
  const layer = page.locator('.ap-feedback');
  const count = async () => Number((await layer.getAttribute('data-haptics')) || 0);
  const box = await page.locator('#phone iframe').boundingBox();
  // A touch shows under the pointer for as long as it is down.
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.locator('.ap-touch').waitFor();
  const dot = await page.locator('.ap-touch').boundingBox();
  assert(Math.abs(dot.x + dot.width / 2 - box.x - box.width / 2) < 2, 'The touch is not under the pointer');
  assert(Math.abs(dot.y + dot.height / 2 - box.y - box.height / 2) < 2, 'The touch is not under the pointer');
  await page.screenshot({ path: out + 'touch.png' });
  await page.mouse.up();
  await page.waitForFunction(() => !document.querySelector('.ap-touch'));
  // Every haptic passes through the same receiver, whichever runtime plays it.
  const before = await count();
  await frame.locator('body').evaluate(() => window.appPathHaptic('success', 1));
  await page.waitForFunction(
    (n) => Number(document.querySelector('.ap-feedback').dataset.haptics) === n + 1,
    before,
  );
  assert.equal(await layer.getAttribute('data-last-haptic'), 'success');
  await page.waitForTimeout(80);
  await page.screenshot({ path: out + 'haptic.png' });
  // TCGer's own HapticManager, from its Swift code: the fourth tap on the
  // version counts down with a selection and the seventh reports success.
  await page.waitForTimeout(1200);
  const version = frame.locator('[aria-label^="Version"]').first();
  for (let i = 0; i < 7; i++) {
    const row = await version.boundingBox();
    await page.mouse.click(row.x + 20, row.y + row.height / 2);
    await page.waitForTimeout(120);
  }
  await page.waitForFunction(
    (n) => Number(document.querySelector('.ap-feedback').dataset.haptics) === n + 5,
    before,
  );
  assert.equal(await layer.getAttribute('data-last-haptic'), 'success');
  await page.locator('#open-settings').click();
  await page.locator('#touches').uncheck();
  await page.getByRole('button', { name: 'Close settings' }).click();
  await frame.locator('body').evaluate(() => window.appPathHaptic('heavy', 1));
  assert.equal(await count(), before + 5, 'A hidden haptic was drawn');
  await finish(page);
}

async function renderers() {
  const page = await open('AppPath-Views.html#uikit-home', { width: 1280, height: 900 });
  const root = page.frameLocator('#phone iframe').locator('html');
  await page.frameLocator('#phone iframe').locator('.ap-tabs').waitFor({ state: 'attached' });
  assert.equal(await root.getAttribute('data-renderer'), null);
  await page.locator('#tab-device').click();
  await page.locator('#renderer [data-renderer="skia"]').click();
  await page
    .frameLocator('#phone iframe')
    .locator('html[data-renderer="skia"]')
    .waitFor({ state: 'attached' });
  await page.waitForTimeout(3000);
  // Everything on the screen comes from the one canvas: without it, no page
  // element leaves a mark.
  const colours = (hidden) =>
    page
      .frameLocator('#phone iframe')
      .locator('html')
      .evaluate((root, hidden) => {
        for (const el of root.querySelectorAll('[data-ap-skia]'))
          el.style.visibility = hidden ? 'hidden' : '';
        return root.querySelectorAll('canvas[data-ap-skia],[data-ap-skia] canvas').length;
      }, hidden);
  assert.equal(await colours(true), 1);
  const blank = await page.locator('#phone iframe').screenshot({ path: out + 'canvas-hidden.png' });
  await colours(false);
  const drawn = await page.locator('#phone iframe').screenshot({ path: out + 'canvas.png' });
  // The frame's rounded corners stay in both pictures.
  assert(blank.length * 5 < drawn.length, 'Page elements remain visible behind the canvas');
  await page.reload();
  await page
    .frameLocator('#phone iframe')
    .locator('html[data-renderer="skia"]')
    .waitFor({ state: 'attached' });
  await page.locator('#renderer [data-renderer="page"]').click();
  await page
    .frameLocator('#phone iframe')
    .locator('html:not([data-renderer]) .ap-tabs')
    .waitFor({ state: 'attached' });
  await finish(page);
}

const parts = {
  'tabs-page': () => tabBar('page'),
  'tabs-skia': () => tabBar('skia'),
  'bounce-page': () => bounce('page'),
  'bounce-skia': () => bounce('skia'),
  'swift-bounce-page': () => swiftBounce('page'),
  'swift-bounce-skia': () => swiftBounce('skia'),
  haptics,
  renderers,
};
const asked = process.argv.slice(2);
let failed = 0;
for (const name of asked.length ? asked : Object.keys(parts)) {
  try {
    await parts[name]();
    console.log('ok ' + name);
  } catch (error) {
    failed++;
    console.log('not ok ' + name + ' ' + error.stack.split('\n').slice(0, 6).join('\n  '));
  }
}
await browser.close();
if (failed) process.exitCode = 1;
