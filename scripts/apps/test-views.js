// Exercise the Pages build itself so a missing deploy asset cannot pass a local source test.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium, webkit } from 'playwright-core';
import { chromePath } from '../../src/runtimes/web.js';
import { catalogue } from './views/build.js';

const wk = process.argv.includes('--webkit');
const site = new URL(process.env.PAGES_URL || 'http://127.0.0.1:4677/');
const folder = process.env.VIEW_TEST_OUT || 'dist/view-tests/' + (wk ? 'webkit' : 'chromium');
const rows = catalogue();
const ids = process.argv.slice(2).filter((k) => !k.startsWith('--'));
if (!ids.length)
  ids.push('uikit-home', 'uikit-search-card', 'explore', 'project-example-sidecar-slideshow--chapter-1');
const url = new URL('AppPath-Views.html', site);
mkdirSync(folder, { recursive: true });
const browser = await (wk ? webkit : chromium).launch({
  ...(wk
    ? { executablePath: process.env.WEBKIT_PATH }
    : { executablePath: chromePath(), args: ['--enable-unsafe-swiftshader', '--mute-audio'] }),
  ...(process.env.LAB_PROXY
    ? { proxy: { server: process.env.LAB_PROXY, bypass: 'localhost,127.0.0.1' } }
    : {}),
});
const page = await browser.newPage({
  viewport: { width: 1230, height: 940 },
  hasTouch: true,
  acceptDownloads: false,
  permissions: [],
});
page.setDefaultTimeout(180000);
const errors = [];
page.on('pageerror', (e) => errors.push((e.stack || e.message).slice(0, 600)));
page.on('response', (r) => {
  if (r.url().startsWith(site.href) && r.status() >= 400)
    errors.push(r.status() + ' ' + r.url().split('?')[0]);
});
async function frame() {
  return (await page.locator('#phone iframe').elementHandle()).contentFrame();
}
async function check(id) {
  const row = rows.find((r) => r.id === id);
  assert(row, 'Unknown view ' + id);
  console.log('Opening', id);
  url.hash = id;
  await page.goto(url.href, { waitUntil: 'domcontentloaded' });
  await page.locator('#items a[data-id="' + id + '"][aria-current]').waitFor({ state: 'attached' });
  await page.waitForFunction(
    () => ['ready', 'manual'].includes(document.querySelector('#state').dataset.phase),
    null,
    { timeout: 365000 },
  );
  const status = await page.locator('#state').getAttribute('data-phase');
  const f = await frame();
  const screen = await f.evaluate(() => ({
    status: document.querySelector('#status')?.textContent,
    font: document.documentElement.dataset.appFont,
    shortcut: document.documentElement.dataset.shortcut,
    engine: window.appPathUIKit?.name,
    canvas: !!document.querySelector('#app canvas'),
    tab: document.querySelector('.ap-tabs [aria-selected=true]')?.ariaLabel,
    body: document.body.innerText.slice(0, 190),
    search: document.querySelector('input[aria-label="Search cards or binders"]')?.value,
    glass: document.querySelectorAll('.ap-frost,[data-ios-sampled=true],[data-ios-material]').length,
  }));
  console.log(id, status, JSON.stringify(screen).slice(0, 390));
  await page.screenshot({ path: folder + '/' + id + '.png' });
  assert.equal(status, 'ready', id + ' did not open');
  assert.equal(await page.locator('#open-app').evaluate((a) => a.href), new URL(row.url, site).href);
  assert.equal(await page.locator('#title').innerText(), row.title);
  assert(screen.font && screen.font !== 'sf-pro', 'Expected the public font policy');
  if (row.url.includes('ap-view=')) assert.equal(screen.shortcut, 'ready');
  if (row.app === 'TCGer') {
    assert(screen.canvas);
    if (id === 'uikit-home') assert.equal(screen.tab, 'Home');
    if (id === 'uikit-search-card') assert.equal(screen.search, 'twi');
  } else assert.equal(screen.engine, 'UIKitWeb');
  assert.deepEqual(errors, []);
}
try {
  for (const id of ids) await check(id);
  for (const w of [390, 320]) {
    await page.setViewportSize({ width: w, height: w === 390 ? 844 : 640 });
    await page.locator('#browse').waitFor();
    await page.waitForFunction(() => {
      const phone = document.querySelector('#phone').getBoundingClientRect();
      return Math.abs(phone.x + phone.width / 2 - innerWidth / 2) < 1;
    });
    await page.screenshot({ path: folder + '/phone-' + w + '.png' });
    assert(
      await page.evaluate(() => {
        const b = document.querySelector('#phone').getBoundingClientRect();
        return (
          b.width > 170 &&
          b.x > 0 &&
          b.right <= innerWidth &&
          b.bottom < innerHeight &&
          document.body.scrollWidth <= innerWidth
        );
      }),
    );
    const clipped = await page.evaluate((pairs) => {
      const title = document.querySelector('#title');
      const context = document.querySelector('#context');
      const [savedTitle, savedContext] = [title.textContent, context.textContent];
      try {
        for (const [t, c] of pairs) {
          title.textContent = t;
          context.textContent = c;
          const button = document.querySelector('#open-app').getBoundingClientRect();
          const position = document.querySelector('#position').getBoundingClientRect();
          if (Math.max(document.body.scrollWidth, button.right, position.right) > innerWidth)
            return { t, c, width: innerWidth, right: button.right };
        }
      } finally {
        title.textContent = savedTitle;
        context.textContent = savedContext;
      }
    }, rows.map(row => [row.title, row.app + ' / ' + (row.story || row.group)]));
    assert.equal(clipped, undefined, JSON.stringify(clipped));
    await page.locator('#browse').click();
    await page.locator('#search').fill('no-matching-screens');
    assert(await page.locator('#nothing').isVisible());
    await page.locator('#clear').click();
    assert((await page.locator('#items a').count()) > 30);
    await page.screenshot({ path: folder + '/menu-' + w + '.png' });
    await page.locator('#close').click();
  }
  await page.setViewportSize({ width: 1160, height: 850 });
  await page.locator('#search').fill(rows.find((r) => r.id === ids.at(-1)).id);
  assert(await page.locator('[aria-current=page]').count());
  await page.locator('#search').fill('');
  await page.locator('#play').click();
  assert.equal(await page.locator('#play').innerText(), 'Pause');
  await page.locator('#play').click();
  assert.equal(await page.locator('#play').innerText(), 'Play');
  assert.deepEqual(errors, []);
  console.log('Verified', ids.length, 'live views, search, Play, Pause and two phone sizes');
} catch (error) {
  console.log('Page errors', errors.slice(0, 5));
  await page.screenshot({ path: folder + '/failure.png', timeout: 30000 }).catch(() => {});
  throw error;
} finally {
  await browser.close();
}
