// Exercise the Pages build itself so a missing deploy asset cannot pass a local source test.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium, webkit } from 'playwright-core';
import { chromePath } from '../../src/runtimes/web.js';
import { catalogue } from './views/build.js';
import { checkpoints, selectViews } from './views/batch.js';

const rows = catalogue();
const plan = selectViews(rows, process.argv.slice(2));
const wk = plan.webkit;
const site = new URL(process.env.PAGES_URL || 'http://127.0.0.1:4677/');
const folder = process.env.VIEW_TEST_OUT || 'dist/view-tests/' + (wk ? 'webkit' : 'chromium');
const url = new URL('AppPath-Views.html', site);
if (plan.list) {
  const lines = plan.requested.slice(0, plan.limit).map((row) => {
    const link = new URL(url);
    link.hash = row.id;
    return JSON.stringify({ ...row, view: link.href, direct: new URL(row.url, site).href });
  });
  await new Promise((resolve) => process.stdout.write(lines.join('\n') + '\n', resolve));
  process.exit(0);
}
mkdirSync(folder, { recursive: true });
const progress = checkpoints(folder, plan, site, rows);
const { ids } = progress;
if (!ids.length) {
  console.log('All', plan.requested.length, 'selected views already checked. Omit --resume to rerun.');
  process.exit(0);
}
progress.start();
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
page.setDefaultTimeout(60000);
const errors = [];
page.on('pageerror', (e) => errors.push((e.stack || e.message).slice(0, 600)));
page.on('response', (r) => {
  if (r.url().startsWith(site.href) && r.status() >= 400)
    errors.push(r.status() + ' ' + r.url().split('?')[0]);
});
async function frame() {
  return (await page.locator('#phone iframe').elementHandle()).contentFrame();
}
async function fitPhone(width, height) {
  await page.setViewportSize({ width, height });
  await page.waitForFunction(
    ([w, h]) => {
      const bounds = (selector) => document.querySelector(selector).getBoundingClientRect();
      const stage = bounds('#stage');
      const phone = bounds('#phone');
      const content = bounds('#phone iframe');
      // The buttons are in the room below the phone.
      const bar = bounds('#phone-bar');
      const under = bar.height + 18;
      // The strip of tabs is at the right edge of a wide window.
      const end = innerWidth > 750 ? bounds('#panel-tabs').left : stage.right;
      return (
        innerWidth === w &&
        innerHeight === h &&
        Math.abs(phone.x * 2 + phone.width - stage.x - end) < 2 &&
        Math.abs(phone.y * 2 + phone.height - stage.y * 2 - stage.height + under) < 2 &&
        phone.left >= stage.left + 16 &&
        phone.right <= end - 16 &&
        phone.top >= stage.top + 18 &&
        phone.bottom <= bar.top - 4 &&
        bar.bottom <= stage.bottom &&
        Math.abs(content.width - phone.width) < 1 &&
        Math.abs(content.height - phone.height) < 1 &&
        Math.abs(phone.width / phone.height - 402 / 874) < 0.002
      );
    },
    [width, height],
  );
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
    { timeout: id.startsWith('ski-last-spike') ? 455000 : 365000 },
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
  assert(['inter', 'native'].includes(screen.font), 'Unexpected public font ' + screen.font);
  if (id === 'explore' || id === 'uikit-home') {
    assert(screen.glass > 0, 'Missing material controls on ' + id);
  }
  if (row.url.includes('ap-view=')) assert.equal(screen.shortcut, 'ready');
  if (row.app === 'TCGer') {
    assert(screen.canvas);
    if (id === 'uikit-home') assert.equal(screen.tab, 'Home');
    const queries = {
      'uikit-search': '',
      'uikit-search-typing': '',
      'uikit-search-card': 'twi',
      'uikit-search-game': 'poké',
      'uikit-search-binder': 'trade',
      'uikit-search-empty': 'comet',
      'uikit-keyboard-numbers': 'comet2',
      'uikit-keyboard-symbols': 'comet2#',
      'uikit-keyboard-emoji': 'comet2#😀',
    };
    if (Object.hasOwn(queries, id)) assert.equal(screen.search, queries[id], id);
    if (id.startsWith('uikit-search-case-')) {
      const query = id.slice('uikit-search-case-'.length);
      assert.equal(screen.search, query === 'space' ? ' ' : query, id);
    }
    if (id.startsWith('uikit-pick-')) {
      assert.equal(screen.tab, 'Collections');
      const picks = id.slice('uikit-pick-'.length).split('-');
      const labels = await f
        .locator('#app [aria-label]')
        .evaluateAll((nodes) => nodes.map((el) => el.ariaLabel));
      assert(labels.includes('Weekend trades') && labels.includes('Add card'));
      let previous = -1;
      for (const pick of new Set(picks)) {
        const card = rows.find((r) => r.id === 'uikit-pick-' + pick).title;
        const index = labels.indexOf(card);
        assert(index > previous, card + ' is missing or out of order');
        assert.deepEqual(labels.slice(index + 2, index + 5), [
          '−',
          String(picks.filter((p) => p === pick).length),
          '+',
        ]);
        previous = index;
      }
      assert.equal(labels.filter((text) => text === '−').length, new Set(picks).size);
    }
  } else assert.equal(screen.engine, 'UIKitWeb');
  assert.deepEqual(errors, []);
}
try {
  for (const id of ids) {
    await check(id);
    progress.record(id);
  }
  for (const w of [390, 320]) {
    await fitPhone(w, w === 390 ? 844 : 640);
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
    const clipped = await page.evaluate(
      (pairs) => {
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
      },
      rows.map((row) => [row.title, row.app + ' / ' + (row.story || row.group)]),
    );
    assert.equal(clipped, undefined, JSON.stringify(clipped));
    await page.locator('#browse').click();
    await page.locator('#open-settings').click();
    await page.locator('#settings-tabs [value=about]').click();
    assert.equal(
      await page.getByRole('link', { name: 'View guide' }).getAttribute('href'),
      'https://github.com/ahzs645/apppath/blob/main/VIEWS.md',
    );
    await page.getByRole('button', { name: 'Close settings' }).click();
    await page.locator('#browse').click();
    await page.locator('#search').fill('no-matching-screens');
    assert(await page.locator('#nothing').isVisible());
    await page.locator('#clear').click();
    assert((await page.locator('#items a').count()) > 30);
    await page.screenshot({ path: folder + '/menu-' + w + '.png' });
    await page.locator('#close').click();
  }
  await fitPhone(640, 320);
  await page.screenshot({ path: folder + '/phone-landscape.png' });
  await fitPhone(1160, 850);
  await page.locator('#search').fill(rows.find((r) => r.id === ids.at(-1)).id);
  assert(await page.locator('[aria-current=page]').count());
  await page.locator('#search').fill('');
  await page.locator('#play').click();
  assert.equal(await page.locator('#play').innerText(), 'Pause');
  await page.locator('#play').click();
  assert.equal(await page.locator('#play').innerText(), 'Play');
  await page.locator('#app-button').click();
  await page.locator('[data-app=TCGer]').click();
  await page.locator('#group').selectOption('Card picker');
  assert.equal(await page.locator('#items a').count(), 72);
  await page.locator('#search').fill('Two copies of');
  assert.equal(await page.locator('#items a').count(), 8);
  assert.equal(await page.locator('#items a').first().getAttribute('href'), '#uikit-pick-1-1');
  assert.deepEqual(errors, []);
  progress.finish();
  console.log(
    'Verified',
    ids.length,
    'live views, picker filter, search, Play, Pause, portrait and landscape',
  );
  if (progress.remaining) console.log(progress.remaining, 'pending. Use --resume with the same selection.');
} catch (error) {
  console.log('Page errors', errors.slice(0, 5));
  await page.screenshot({ path: folder + '/failure.png', timeout: 30000 }).catch(() => {});
  throw error;
} finally {
  await browser.close();
}
