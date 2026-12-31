// The whole phone, by touch and by keyboard: npm run test:phone
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { chromePath } from '../../src/runtimes/web.js';

const base = new URL('lab/phone/', process.env.PAGES_URL || 'http://127.0.0.1:4677/');
const out = process.env.PHONE_OUT || 'dist/phone';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ['--enable-unsafe-swiftshader'],
});
const only = process.argv[2];
const failed = [];

/** A phone of its own, with what a test does on it. */
async function phone(show, settings = {}, options = {}) {
  const context = await browser.newContext({
    viewport: { width: 402, height: 874 },
    hasTouch: true,
    serviceWorkers: 'block',
    ...options,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const url = new URL(base);
  for (const [key, value] of Object.entries({
    'ap-device': 'iphone-17-pro',
    'ap-location': 'unbc',
    ...settings,
  }))
    url.searchParams.set(key, value);
  if (show) url.searchParams.set('show', show);
  await page.goto(url.href);
  await page.waitForSelector('html[data-phone=ready]');
  const session = await context.newCDPSession(page);
  const swipe = async (from, to, { steps = 10, pause = 0, wait = 12 } = {}) => {
    const send = (type, touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
    await send('touchStart', [{ x: from[0], y: from[1] }]);
    for (let i = 1; i <= steps; i++) {
      await send('touchMove', [
        { x: from[0] + ((to[0] - from[0]) * i) / steps, y: from[1] + ((to[1] - from[1]) * i) / steps },
      ]);
      await page.waitForTimeout(wait);
    }
    if (pause) await page.waitForTimeout(pause);
    await send('touchEnd', []);
    await page.waitForTimeout(700);
  };
  const shows = () => page.evaluate(() => document.documentElement.dataset.shows);
  const front = () =>
    page.evaluate(() => document.querySelector('.ph-window:not([aria-hidden])')?.dataset.app);
  const windows = () =>
    page.evaluate(() => [...document.querySelectorAll('.ph-window')].map((node) => node.dataset.app));
  const icon = (name) =>
    page
      .locator('.ph-home')
      .getByRole('button', { name: new RegExp('^' + name) })
      .last();
  const store = () => page.evaluate(() => JSON.parse(localStorage.getItem('apppath-phone') || '{}'));
  return { page, swipe, shows, front, windows, icon, store, errors, close: () => context.close() };
}
const up = [
  [201, 868],
  [201, 420],
];

const tests = {
  async 'opens an app from its icon, and goes home by a swipe'() {
    const it = await phone();
    await it.icon('Settings').tap();
    await it.page.waitForTimeout(700);
    assert.equal(await it.front(), 'settings');
    const box = await it.page.locator('.ph-window[data-app=settings]').boundingBox();
    assert.deepEqual([box.x, box.y, box.width, box.height].map(Math.round), [0, 0, 402, 874]);
    await it.swipe(...up, { steps: 5, wait: 8 });
    assert.equal(await it.shows(), 'home');
    assert.equal(
      await it.page.locator('.ph-window').evaluate((node) => getComputedStyle(node).visibility),
      'hidden',
    );
    // The app was not closed: it comes back where it was.
    assert.deepEqual(await it.windows(), ['settings']);
    return it;
  },
  async 'a pull that rests shows the open apps, and a card thrown up closes'() {
    const it = await phone('settings');
    await it.swipe(...up, { steps: 5, wait: 8 });
    await it.icon('Notes').tap();
    await it.page.waitForTimeout(700);
    await it.swipe([201, 868], [201, 640], { pause: 250 });
    assert.equal(await it.shows(), 'switcher');
    await it.page.screenshot({ path: out + '/switcher.png' });
    // Along the cards, and a tap opens the one in the middle.
    await it.swipe([120, 400], [330, 400], { pause: 150 });
    await it.page.touchscreen.tap(201, 420);
    await it.page.waitForTimeout(700);
    assert.equal(await it.front(), 'settings');
    await it.swipe([201, 868], [201, 640], { pause: 250 });
    await it.swipe([201, 500], [201, 120], { steps: 5, wait: 8 });
    assert.deepEqual(await it.windows(), ['notes']);
    return it;
  },
  async 'a swipe along the bottom goes to the app before, and back'() {
    const it = await phone('settings');
    await it.swipe(...up, { steps: 5, wait: 8 });
    await it.icon('Notes').tap();
    await it.page.waitForTimeout(700);
    await it.swipe([120, 866], [320, 860]);
    assert.equal(await it.front(), 'settings');
    await it.swipe([120, 866], [320, 860]);
    assert.equal(await it.front(), 'notes');
    return it;
  },
  async 'search finds an app, an option and a screen inside PGMaps'() {
    const it = await phone();
    await it.swipe([200, 480], [200, 620], { steps: 5 });
    const field = it.page
      .getByRole('searchbox', { name: 'Search' })
      .or(it.page.getByRole('textbox', { name: 'Search' }));
    await field.fill('keyboard height');
    await it.page.getByRole('button', { name: /Look & Feel/ }).waitFor();
    await field.fill('transit');
    await it.page.locator('.ph-found section', { hasText: 'PGMaps' }).first().waitFor();
    await it.page.screenshot({ path: out + '/search.png' });
    await field.fill('clo');
    await field.press('Enter');
    await it.page.waitForTimeout(700);
    assert.equal(await it.front(), 'clock');
    return it;
  },
  async 'search brings the keyboard, a tap on its field keeps it, and a swipe up leaves'() {
    const it = await phone();
    await it.page.getByRole('button', { name: 'Search', exact: true }).tap();
    const keyboard = it.page.getByRole('group', { name: 'Onscreen keyboard' });
    await keyboard.waitFor();
    const field = it.page.locator('.ph-field input');
    const read = () =>
      it.page.evaluate(() => [
        document.querySelector('.ph-field input').value,
        document.querySelector('.ph-phone').scrollTop,
        document.querySelector('.ph-field').getBoundingClientRect().bottom <=
          document.querySelector('.ap-keyboard').getBoundingClientRect().top,
      ]);
    await it.page.waitForTimeout(500);
    // The field was already in use, so nothing may be typed and nothing may move.
    await field.tap();
    await it.page.waitForTimeout(600);
    assert(await keyboard.isVisible());
    assert.deepEqual(await read(), ['', 0, true]);
    // It has the focus but no keyboard. The keyboard moves it, and the tap must not miss it.
    await it.page.evaluate(() => window.appPathKeyboard.dismiss());
    await keyboard.waitFor({ state: 'hidden' });
    await field.tap();
    await it.page.waitForTimeout(600);
    assert(await keyboard.isVisible());
    assert.deepEqual(await read(), ['', 0, true]);
    await keyboard.getByRole('button', { name: 'n', exact: true }).tap();
    assert.equal((await read())[0], 'n');
    // A short pull goes back, a long one leaves.
    await it.swipe([201, 868], [201, 855], { steps: 4, pause: 150 });
    assert.equal(await it.page.locator('.ph-search').count(), 1);
    await it.swipe(...up, { steps: 6 });
    assert.equal(await it.page.locator('.ph-search').count(), 0);
    await keyboard.waitFor({ state: 'hidden' });
    assert.equal(await it.shows(), 'home');
    return it;
  },
  async 'the world clock knows the day and the hours of another city'() {
    const it = await phone('clock', {}, { timezoneId: 'America/Phoenix' });
    await it.page.clock.setFixedTime(new Date('2026-12-31T21:00:00Z'));
    await it.page.waitForTimeout(1300);
    // Phoenix is 7 hours behind UTC all year, and Tokyo 9 ahead.
    const says = (city) => it.page.locator('.ph-cities li', { hasText: city }).locator('small').innerText();
    assert.equal(await says('Tokyo'), 'Tomorrow, +16HRS');
    assert.equal(await says('London'), 'Today, +7HRS');
    return it;
  },
  async 'the home screen is blurred behind an app, and not drawn once the app covers it'() {
    const it = await phone();
    const behind = () =>
      it.page.evaluate(() => {
        const { filter, visibility } = getComputedStyle(document.querySelector('.ph-home'));
        return [/blur\((?!0px)/.test(filter), visibility];
      });
    assert.deepEqual(await behind(), [false, 'visible']);
    await it.icon('Notes').tap();
    await it.page.waitForFunction(() => 'covered' in document.querySelector('.ph-phone').dataset);
    assert.deepEqual(await behind(), [true, 'hidden']);
    await it.swipe([201, 868], [201, 640], { pause: 250 });
    assert.equal(await it.shows(), 'switcher');
    assert.deepEqual(await behind(), [true, 'visible']);
    await it.page.touchscreen.tap(20, 800);
    await it.page.waitForTimeout(700);
    assert.equal(await it.shows(), 'home');
    assert.deepEqual(await behind(), [false, 'visible']);
    return it;
  },
  async 'the options in Settings change the phone'() {
    const it = await phone('settings:home');
    const { page } = it;
    const flip = (name) => page.getByRole('switch', { name }).click();
    await flip('Widgets');
    await flip('Names under the icons');
    await flip('Swipe up from the bottom');
    assert.equal((await it.store()).widgets, false);
    // Without the gesture a pull does nothing, and a tap goes home.
    await it.swipe(...up, { steps: 5, wait: 8 }).catch(() => {});
    if ((await it.shows()) !== 'home') await page.touchscreen.tap(201, 866);
    await page.waitForTimeout(700);
    assert.equal(await it.shows(), 'home');
    assert.equal(await page.locator('.ph-widget').count(), 0);
    assert.equal(await page.locator('.ph-home .ph-grid .ph-label').count(), 0);
    return it;
  },
  async 'a choice about the look reaches the phone and the apps in it'() {
    const it = await phone('controls');
    await it.page.evaluate(() =>
      window.appPathPhone.change({ rim: 'none', keys: 'tall', scheme: 'dark', island: 'hide' }),
    );
    await it.page.waitForTimeout(400);
    const read = () =>
      (({ rim, keys, appearance }) => ({ rim, keys, appearance }))(document.documentElement.dataset);
    const wanted = { rim: 'none', keys: 'tall', appearance: 'dark' };
    assert.deepEqual(await it.page.evaluate(read), wanted);
    const inside = it.page.frames().find((frame) => frame.url().includes('controls.html'));
    assert.deepEqual(await inside.evaluate(read), wanted);
    assert.equal(
      await it.page
        .locator('.ap-island')
        .first()
        .evaluate((node) => getComputedStyle(node).visibility),
      'hidden',
    );
    assert.equal(await inside.evaluate(() => document.querySelectorAll('.ap-status, .ap-home').length), 0);
    return it;
  },
  async 'an app asks once, and Settings can take it back'() {
    const it = await phone('controls');
    const app = it.page.frameLocator('iframe[title=Controls]');
    await app.getByRole('button', { name: 'Where am I?' }).click();
    await it.page.getByRole('button', { name: 'Allow While Using App' }).click();
    await app.getByText(/^53\.89.*±8 m/).waitFor();
    assert.equal((await it.store()).permissions.controls.location, 'yes');
    // The accuracy is an option.
    await it.page.evaluate(() => window.appPathPhone.change({ accuracy: 120 }));
    await app.getByRole('button', { name: /Where am I/ }).click();
    await app.getByText(/±120 m/).waitFor();
    return it;
  },
  async 'an app uses the camera, a photo, Face ID and a notification'() {
    const it = await phone('controls');
    const app = it.page.frameLocator('iframe[title=Controls]');
    await it.page.evaluate(() => window.appPathPhone.change({ ask: 'allow', banner: 3 }));
    await app.getByRole('button', { name: 'Take a photo' }).click();
    const shutter = app.getByRole('button', { name: /^Take (the )?(photo|picture)$/i }).last();
    await shutter.click();
    await app.getByRole('button', { name: 'Use Photo' }).click();
    await app.getByLabel('The photo').waitFor();
    await app.getByRole('button', { name: 'Face ID' }).click();
    await app.getByText('It is you').waitFor();
    await app.getByRole('button', { name: /^Notification/ }).click();
    const banner = it.page.locator('.ap-notice');
    await banner.waitFor({ timeout: 6000 });
    await it.page.screenshot({ path: out + '/banner.png' });
    await banner.waitFor({ state: 'detached', timeout: 5500 });
    await it.page.evaluate(() => window.appPathPhone.home());
    await it.page.waitForTimeout(600);
    assert.match(await it.icon('Controls').innerText(), /1/);
    return it;
  },
  async 'Control Centre comes from the top right, and notices from the left'() {
    const it = await phone();
    await it.swipe([360, 8], [350, 300]);
    const centre = it.page.getByRole('dialog', { name: 'Control Centre' });
    await centre.getByRole('button', { name: 'Dark Mode' }).tap();
    assert.equal(await it.page.evaluate(() => document.documentElement.dataset.appearance), 'dark');
    await centre.getByRole('slider', { name: 'Text size' }).press('ArrowUp');
    await it.swipe([200, 700], [200, 250], { steps: 5 });
    assert.equal(await centre.count(), 0);
    await it.swipe([60, 8], [60, 300]);
    await it.page.getByRole('dialog', { name: 'Notification Centre' }).waitFor();
    return it;
  },
  async 'the lock screen opens with Face ID, and says when it does not know you'() {
    const it = await phone('lock', { 'ap-face': 'no' });
    const lock = it.page.getByRole('dialog', { name: 'Lock Screen' });
    await it.swipe([200, 780], [200, 400], { steps: 5 });
    await lock.getByText(/does not know you/).waitFor();
    await it.page.evaluate(() => window.appPathPhone.change({ face: 'yes' }));
    await lock.getByRole('button', { name: 'Swipe up to open' }).tap();
    await lock.waitFor({ state: 'detached' });
    assert.equal(await it.shows(), 'home');
    return it;
  },
  async 'the camera app keeps a photo that Photos shows, and a note stays'() {
    const it = await phone('camera');
    const before = 8;
    await it.page
      .locator('.ap-camera')
      .getByRole('button', { name: /photo|picture/i })
      .filter({ hasNotText: 'PHOTO' })
      .last()
      .click()
      .catch(() => {});
    await it.page.evaluate(() => window.appPathPhone.open('photos'));
    await it.page.waitForTimeout(900);
    assert.equal(await it.page.locator('.ph-library .ap-photo-grid button').count(), before + 1);
    await it.page.evaluate(() => window.appPathPhone.open('notes'));
    await it.page.waitForTimeout(700);
    await it.page.getByRole('button', { name: 'New note' }).click();
    await it.page.getByRole('textbox').last().fill('Buy milk');
    await it.page.waitForTimeout(300);
    assert((await it.store()).notes.some(({ text }) => text === 'Buy milk'));
    return it;
  },
  async 'works by keyboard, and stands still with Reduce Motion'() {
    const it = await phone(undefined, { 'ap-motion': 'reduce' });
    await it.icon('Clock').press('Enter');
    await it.page.waitForTimeout(400);
    assert.equal(await it.front(), 'clock');
    const strip = it.page.getByRole('button', { name: /^Home Screen/ });
    await strip.press('Shift+Enter');
    assert.equal(await it.shows(), 'switcher');
    await it.page.getByRole('button', { name: /^Clock\. Enter opens it/ }).press('Delete');
    await it.page.waitForTimeout(500);
    assert.equal(await it.shows(), 'home');
    assert.deepEqual(await it.windows(), []);
    return it;
  },
  async 'fits a small phone, a folding one and a phone on its side'() {
    let it;
    for (const [device, width, height] of [
      ['iphone-se-3', 375, 667],
      ['iphone-17-pro', 874, 402],
      ['iphone-17-pro', 320, 700],
      ['iphone-duo', 890, 640],
    ]) {
      it = await phone(undefined, { 'ap-device': device }, { viewport: { width, height } });
      const outside = await it.page.evaluate(
        () =>
          [...document.querySelectorAll('.ph-home .ph-app, .ph-home .ph-widget')].filter((node) => {
            const { left, top, right, bottom } = node.getBoundingClientRect();
            return left < 0 || top < 0 || right > innerWidth || bottom > innerHeight;
          }).length,
      );
      const crossing = await it.page.evaluate(() => {
        const dock = document.querySelector('.ph-dock').getBoundingClientRect().top;
        return [...document.querySelectorAll('.ph-grid .ph-app')].filter(
          (node) => node.getBoundingClientRect().bottom > dock + 1,
        ).length;
      });
      await it.page.screenshot({ path: `${out}/home-${width}.png` });
      assert.deepEqual([width, outside, crossing], [width, 0, 0]);
      if (width !== 890) await it.close();
    }
    return it;
  },
};
const queue = Object.entries(tests).filter(([name]) => !only || name.includes(only));
const started = Date.now();
await Promise.all(
  [0, 1, 2].map(async () => {
    while (queue.length) {
      const [name, run] = queue.shift();
      try {
        const it = await run();
        assert.deepEqual(it.errors, []);
        await it.close();
        console.log('✔ ' + name);
      } catch (error) {
        failed.push(name);
        console.log('✖ ' + name + '\n  ' + String(error.stack).split('\n').slice(0, 12).join('\n  '));
      }
    }
  }),
);
await browser.close();
console.log(
  `${Object.keys(tests).length - failed.length} pass, ${failed.length} fail, ${Math.round((Date.now() - started) / 1000)} s`,
);
process.exitCode = failed.length ? 1 : 0;
