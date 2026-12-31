// Playwright's headless default hides the white track and the lost content width.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium, webkit } from 'playwright-core';
import { chromePath } from '../../src/runtimes/web.js';
const wk = process.argv.includes('--webkit');
const base = new URL('lab/pgmaps-uikit/', process.env.PAGES_URL || 'http://127.0.0.1:4677/');
const out = process.env.SCROLL_OUT || 'dist/scroll/' + (wk ? 'webkit' : 'chromium');
mkdirSync(out, { recursive: true });
const browser = await (wk ? webkit : chromium).launch({
  ...(wk
    ? { executablePath: process.env.WEBKIT_PATH }
    : {
        executablePath: chromePath(),
        ignoreDefaultArgs: ['--hide-scrollbars'],
        args: ['--enable-unsafe-swiftshader', '--mute-audio'],
      }),
  ...(process.env.LAB_PROXY
    ? { proxy: { server: process.env.LAB_PROXY, bypass: '127.0.0.1,localhost' } }
    : {}),
});
const page = await browser.newPage({
  viewport: { width: 402, height: 874 },
  hasTouch: true,
  colorScheme: 'light',
  permissions: [],
});
page.setDefaultTimeout(180000);
const failures = [],
  report = {};
page.on('pageerror', (error) => failures.push(error.message));
page.on('dialog', (dialog) => {
  failures.push(dialog.type());
  void dialog.dismiss();
});
const shot = (id) => page.screenshot({ path: out + '/' + id + '.png' });
const pause = async () =>
  page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
async function open(id) {
  await page.goto(new URL('?page=' + id, base).href, { waitUntil: 'domcontentloaded' });
  const selector = {
    maps: '[data-ios-catalogue]',
    saved: '[data-ios-page]',
    results: '.pg-sheet[aria-label="Explorer"]',
  }[id];
  const heading = { maps: 'Around town', saved: 'Downloads', results: 'Food spinner' }[id];
  const view = page.locator(selector).filter({ hasText: heading }).first();
  await view.waitFor();
  await pause();
  await view.evaluate((root) => Promise.allSettled(root.getAnimations().map((animation) => animation.finished)));
  const metrics = await view.evaluate((root) => {
    const rect = root.getBoundingClientRect();
    const gutter = (el) =>
      el.offsetWidth -
      el.clientWidth -
      ['borderLeftWidth', 'borderRightWidth'].reduce(
        (sum, name) => sum + parseFloat(getComputedStyle(el)[name]),
        0,
      );
    return {
      top: rect.top,
      width: rect.width,
      rootWidth: document.documentElement.clientWidth,
      lists: [root, ...root.querySelectorAll('*')]
        .filter((el) => el.clientWidth && /^(scroll|auto)$/.test(getComputedStyle(el).overflowY))
        .map((el) => ({
          width: el.clientWidth,
          height: el.clientHeight,
          content: el.scrollHeight,
          gutter: gutter(el),
        })),
      engine: window.appPathUIKit?.name,
    };
  });
  console.log(id, JSON.stringify(metrics));
  report[id] = metrics;
  assert.equal(metrics.engine, 'UIKitWeb');
  assert.equal(metrics.rootWidth, 402);
  assert.equal(metrics.width, 402);
  assert(metrics.lists.length);
  assert(metrics.lists.every((el) => Math.abs(el.gutter) < 1));
  if (id === 'results') assert(Math.abs(metrics.top - 62) < 1);
  await shot(id);
  return view;
}

async function scroll(view, id) {
  const list = view.locator('[data-ios-list]').first();
  const sample = () =>
    list.evaluate((el) => ({
      position: el.scrollTop,
      root: window.scrollY,
      x: el.getBoundingClientRect().x,
    }));
  const before = await sample();
  await list.evaluate((el) => {
    window.indicators = [];
    new MutationObserver(() => {
      const indicator = document.querySelector('.ap-scroll-indicator[data-axis="y"]');
      if (!indicator) return;
      const { x, y, width, height } = indicator.getBoundingClientRect();
      window.indicators.push({ x, y, width, height, pointer: getComputedStyle(indicator).pointerEvents });
    }).observe(document.body, { childList: true });
  });
  await page.mouse.move(180, 538);
  await page.mouse.wheel(0, 165);
  await page.waitForFunction(() => window.indicators.length > 0, undefined, { timeout: 20000 });
  const [thumb] = await page.evaluate(() => window.indicators);
  assert.equal(thumb.width, 3);
  assert.equal(thumb.pointer, 'none');
  assert(thumb.x > 380 && thumb.x < 400);
  assert(thumb.y > before.root && thumb.height > 17 && thumb.y + thumb.height <= 875);
  await shot(id + '-scroll');
  const after = await sample();
  assert(after.position > before.position && after.x === before.x && !after.root);
  report[id].scroll = { before, after, thumb };
  const faded = async () =>
    page.locator('.ap-scroll-indicator').waitFor({ state: 'detached', timeout: 15000 });
  await faded();
  await shot(id + '-idle');
  await list.focus();
  assert(await list.evaluate((el) => document.activeElement === el), 'The list must accept keyboard focus');
  await page.keyboard.press('PageDown');
  await page.waitForFunction(
    ({ selector, position }) => document.querySelector(selector)?.scrollTop > position,
    {
      selector: id === 'results' ? '.pg-sheet [data-ios-list]' : '[data-ios-catalogue] [data-ios-list]',
      position: after.position,
    },
    { timeout: 15000 },
  );
  await faded();
  report[id].scroll.keyboard = await sample();
  if (!wk) {
    const cdp = await page.context().newCDPSession(page);
    // Move the finger down to return towards the start, including on a
    // compact list already at the end after PageDown.
    for (let i = 0; i <= 6; i++) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: i === 0 ? 'touchStart' : 'touchMove',
        touchPoints: [{ x: 189, y: 361 + i * 33 }],
      });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await cdp.detach();
    await faded();
    report[id].scroll.touch = await sample();
    assert(report[id].scroll.touch.position < report[id].scroll.keyboard.position);
    assert.equal(report[id].scroll.touch.root, 0);
  }
  console.log('OK', id, JSON.stringify(report[id].scroll));
}
try {
  for (const id of ['maps', 'results', 'saved']) {
    const view = await open(id);
    if (id !== 'saved') await scroll(view, id);
  }
  assert.deepEqual(failures, []);
} catch (error) {
  await shot('failure').catch(() => {});
  throw error;
} finally {
  writeFileSync(out + '/scroll.json', JSON.stringify({ report, failures }, null, 2) + '\n');
  await browser.close();
}
