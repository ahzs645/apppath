// The whole phone, by touch and by keyboard: npm run test:phone
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { chromePath } from '../../src/runtimes/web.js';
import { localWidgets } from './widgets/pack.js';

const base = new URL('lab/phone/', process.env.PAGES_URL || 'http://127.0.0.1:4677/');
const out = process.env.PHONE_OUT || 'dist/phone';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ['--enable-unsafe-swiftshader'],
});
const only = process.argv[2];
const failed = [];

// An icon of the home screen, and not the one in the App Library.
const onPages = '.ph-home .ph-app:not(.ph-applib *)';
/** A phone of its own, with what a test does on it. */
async function phone(show, settings = {}, { store: saved, ...options } = {}) {
  const context = await browser.newContext({
    viewport: { width: 402, height: 874 },
    hasTouch: true,
    serviceWorkers: 'block',
    ...options,
  });
  // TCGer's widgets from this computer, so a test needs no network.
  await context.route('**/lab/widgets/source.json', (route) =>
    route.fulfill({ contentType: 'application/json', body: localWidgets() }),
  );
  if (saved)
    await context.addInitScript(
      ([key, value]) => localStorage.getItem(key) || localStorage.setItem(key, value),
      ['apppath-phone', JSON.stringify(saved)],
    );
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
      .locator(onPages)
      .and(page.getByRole('button', { name: new RegExp('^' + name) }))
      .last();
  const store = () => page.evaluate(() => JSON.parse(localStorage.getItem('apppath-phone') || '{}'));
  return { page, swipe, shows, front, windows, icon, store, errors, close: () => context.close() };
}
const up = [
  [201, 868],
  [201, 420],
];

const tcger = (type) => 'tcger:' + type;
const onHome = (kind, size, chosen = {}) => ({ id: kind + size, kind, size, chosen });
/** Waits for so many pictures of TCGer's widgets, or says what went wrong. */
async function drawn(page, count = 1) {
  const found = await page.waitForFunction(
    (count) =>
      document.querySelector('.ph-waiting[data-error]')?.textContent ||
      document.querySelectorAll('.ph-widget img[src^=blob], img.ph-control').length >= count,
    count,
    { timeout: 25000 },
  );
  assert.equal(await found.jsonValue(), true);
}
const order = (it) =>
  it.page.locator('.ph-home [data-item]').evaluateAll((nodes) => nodes.map(({ dataset }) => dataset.item));
/** Holds a finger or the mouse on something until its menu shows. */
async function holdOn(it, target) {
  await target.dispatchEvent('contextmenu');
  const menu = it.page.getByRole('menu');
  await menu.waitFor();
  return menu;
}

const choose = (menu, name, role = 'menuitem') => menu.getByRole(role, { name, exact: true }).tap();
/** The menu of the brush, once the home screen is being changed. */
async function brush(it, item) {
  await it.page.getByRole('button', { name: 'Edit', exact: true }).tap();
  await choose(it.page.getByRole('menu', { name: 'Edit' }), item);
}
const middle = async (it, selector) => {
  const { x, y, width, height } = await it.page.locator(selector).first().boundingBox();
  return [x + width / 2, y + height / 2];
};
const question = (it) => it.page.getByRole('alertdialog');

const tests = {
  async 'the gallery adds a widget of TCGer, and a tap on it opens its screen'() {
    const it = await phone('edit');
    await brush(it, 'Add Widget');
    const sheet = it.page.getByRole('dialog', { name: 'Add a Widget' });
    // Safari scrolls a sheet on its way up to the button with the focus, if it can.
    const scrolled = await sheet.evaluate((node) => {
      node.querySelector('.ap-sheet-panel').getAnimations()[0]?.pause();
      node.scrollTop = 200;
      const { scrollTop } = node;
      node.querySelector('.ap-sheet-panel').getAnimations()[0]?.play();
      return scrollTop;
    });
    assert.equal(scrolled, 0);
    await sheet.getByRole('button', { name: /^Binder Snapshot/ }).tap();
    const detail = it.page.getByRole('dialog', { name: 'TCGer' });
    await detail.getByRole('button', { name: 'Binder Snapshot, Medium' }).tap();
    await drawn(it.page);
    await it.page.waitForTimeout(500);
    await detail.getByRole('button', { name: 'Add Widget' }).tap();
    // It flies from the sheet to its place.
    await it.page.locator('.ph-flight').waitFor();
    await detail.waitFor({ state: 'detached' });
    await it.page.locator('.ph-flight').waitFor({ state: 'detached' });
    assert.equal(await it.page.locator('[data-landing]').count(), 0);
    const [added] = (await it.store()).home;
    assert.deepEqual([added.kind, added.size], [tcger('BinderWidget'), 'systemMedium']);
    const widget = it.page.locator('.ph-home [data-family=systemMedium]');
    await drawn(it.page);
    // The widget's own words, which its code got from the sample data.
    await it.page.getByRole('button', { name: /^TCGer widget\. .*First editions.*8/ }).waitFor();
    const box = await widget.boundingBox();
    assert(Math.abs(box.width / box.height - 338 / 158) < 0.05, JSON.stringify(box));
    await it.page.getByRole('button', { name: 'Done' }).tap();
    await widget.tap();
    await it.page.waitForTimeout(900);
    assert.equal(await it.front(), 'tcger');
    const address = await it.page.locator('.ph-window iframe').getAttribute('src');
    assert.match(address, /tcger-ios\/\?.*uikit-first/);
    return it;
  },
  async 'a widget has a menu with its sizes and choices, and can go'() {
    const it = await phone(
      undefined,
      {},
      { store: { home: [onHome(tcger('BinderWidget'), 'systemSmall')] } },
    );
    const widget = it.page.locator('.ph-pages .ph-widget');
    await drawn(it.page);
    await it.page.waitForTimeout(300);
    let menu = await holdOn(it, widget);
    await it.page.screenshot({ path: out + '/widget-menu.png' });
    assert.equal(
      await menu.getByRole('menuitemradio', { name: 'Small widget' }).getAttribute('aria-checked'),
      'true',
    );
    await menu.getByRole('menuitemradio', { name: 'Medium widget' }).tap();
    assert.equal(await widget.getAttribute('data-family'), 'systemMedium');
    menu = await holdOn(it, widget);
    await menu.getByRole('menuitem', { name: 'Edit Widget' }).tap();
    const card = it.page.getByRole('dialog', { name: 'Binder Snapshot' });
    await it.page.waitForTimeout(600);
    await card.getByRole('button', { name: /^Binder/ }).tap();
    await card.getByRole('option', { name: 'Trade binder' }).tap();
    await it.page.screenshot({ path: out + '/widget-choices.png' });
    await it.page.touchscreen.tap(201, 800);
    await it.page.getByRole('button', { name: /^TCGer widget\. .*Trade binder/ }).waitFor();
    assert.deepEqual((await it.store()).home[0].chosen, { binder: 'trade-binder' });
    await card.waitFor({ state: 'detached' });
    // A tap beside the menu closes it, and does not press what lies there.
    await holdOn(it, widget);
    const search = await it.page.locator('.ph-pill').boundingBox();
    await it.page.touchscreen.tap(search.x + search.width / 2, search.y + search.height / 2);
    await it.page.waitForTimeout(400);
    assert.equal(await it.page.getByRole('menu').count(), 0);
    assert.equal(await it.page.locator('.ph-search').count(), 0);
    menu = await holdOn(it, widget);
    await menu.getByRole('menuitem', { name: 'Remove Widget' }).tap();
    await question(it).getByText('Remove “TCGer” Widget?').waitFor();
    await question(it).getByRole('button', { name: 'Cancel' }).tap();
    await question(it).waitFor({ state: 'detached' });
    assert.equal(await widget.count(), 1);
    await choose(await holdOn(it, widget), 'Remove Widget');
    await question(it).getByRole('button', { name: 'Remove' }).tap();
    await widget.waitFor({ state: 'detached' });
    assert.deepEqual(
      (await it.store()).home.filter(({ app }) => !app),
      [],
    );
    return it;
  },
  async 'a finger moves things while the home screen is changed, and so do the arrow keys'() {
    const it = await phone();
    // A long touch beside the icons begins it.
    await it.swipe([200, 640], [201, 640], { steps: 1, pause: 600 });
    const done = it.page.getByRole('button', { name: 'Done' });
    await done.waitFor();
    assert.deepEqual((await order(it)).slice(0, 3), ['clock', 'photos', 'app-photos']);
    const at = (id) => middle(it, `[data-item=${id}]`);
    // To the edge of the other one. Its middle is where a stack begins.
    const [x, y] = await at('photos');
    await it.swipe(await at('clock'), [x + 74, y], { steps: 14 });
    assert.deepEqual((await order(it)).slice(0, 2), ['photos', 'clock']);
    await it.swipe(await at('app-notes'), await at('app-photos'), { steps: 14 });
    assert.equal((await order(it))[2], 'app-notes');
    assert.equal(await it.page.locator('.ph-held').count(), 0);
    // An app does not open meanwhile. The dock shakes too, so nothing here stands still.
    await it.icon('Settings').tap({ force: true });
    assert.equal(await it.shows(), 'home');
    await it.icon('Notes').press('ArrowRight');
    assert.equal((await order(it))[3], 'app-notes');
    await it.page.getByRole('button', { name: 'Remove Clock' }).first().tap();
    await question(it).getByRole('button', { name: 'Remove' }).tap();
    await it.page.locator('[data-item=clock]').waitFor({ state: 'detached' });
    await done.tap();
    assert.equal(await done.count(), 0);
    await it.page.reload();
    await it.page.waitForSelector('html[data-phone=ready]');
    assert.equal((await order(it))[0], 'photos');
    return it;
  },
  async 'holding and then moving takes a thing along, as its menu goes'() {
    const it = await phone();
    const from = await middle(it, '[data-item=app-expo]');
    const to = await middle(it, '[data-item=app-photos]');
    const touch = await it.page.context().newCDPSession(it.page);
    const send = (type, touchPoints) => touch.send('Input.dispatchTouchEvent', { type, touchPoints });
    await send('touchStart', [{ x: from[0], y: from[1] }]);
    await it.page.getByRole('menu', { name: /Expo/ }).waitFor();
    for (let i = 1; i <= 12; i++) {
      const point = from.map((one, axis) => one + ((to[axis] - one) * i) / 12);
      await send('touchMove', [{ x: point[0], y: point[1] }]);
      await it.page.waitForTimeout(16);
    }
    assert.equal(await it.page.getByRole('menu').count(), 0);
    assert.equal(await it.page.locator('.ph-held').count(), 1);
    await send('touchEnd', []);
    await it.page.waitForTimeout(600);
    assert.equal((await order(it))[2], 'app-expo');
    await it.page.getByRole('button', { name: 'Done' }).waitFor();
    return it;
  },
  async 'an icon that rests on another one makes a folder, which opens, moves and goes'() {
    const it = await phone('edit');
    const { page } = it;
    const middleOf = (id) => middle(it, `[data-item=app-${id}] .ph-face`);
    const folder = page.locator('.ph-strip-pages [data-holds]');
    const open = page.locator('.ph-folder:not([data-gone])');
    const kept = async () => {
      const { home, dock } = await it.store();
      const sayAll = (list) =>
        list.map(({ app, kind, name, folder }) => app || kind || `${name}: ${folder.join(' ')}`);
      return [sayAll(home).slice(2), sayAll(dock)];
    };
    await it.swipe(await middleOf('notes'), await middleOf('clock'), { pause: 600 });
    assert.deepEqual((await kept())[0], ['photos', 'tcger', 'Utilities: clock notes', 'controls', 'expo']);
    assert.equal(await folder.getAttribute('aria-label'), 'Utilities folder, 2 apps');
    assert.equal(await open.count(), 0);
    // A longer rest opens it, with the icon still under the finger.
    const [x, y] = await middle(it, '[data-holds] .ph-face');
    await it.swipe(await middleOf('controls'), [x, y], { pause: 1800 });
    assert.equal(await open.locator('.ph-app').count(), 3);
    await page.screenshot({ path: out + '/folder-edit.png' });
    // Another name. An empty one does not count.
    const name = open.getByRole('textbox', { name: 'Folder Name' });
    await name.fill('');
    await name.press('Enter');
    assert.equal(await name.inputValue(), 'Utilities');
    await name.fill('Tools');
    await name.press('Enter');
    assert.equal((await kept())[0][2], 'Tools: clock notes controls');
    // Inside, two of them change places.
    await it.swipe(await middleOf('clock'), await middleOf('notes'), { pause: 300 });
    assert.equal((await kept())[0][2], 'Tools: notes clock controls');
    // Beside it the folder closes, and the finger goes on to the dock.
    const [left, top] = await middle(it, '.ph-dock');
    await it.swipe(await middleOf('clock'), [left + 58, top], { pause: 900 });
    await open.waitFor({ state: 'detached' });
    const [home, dock] = await kept();
    assert.equal(home[2], 'Tools: notes controls');
    assert(dock.includes('clock') && dock.length === 4, dock.join());
    // It is full now, so one more stays where it was.
    await it.swipe(await middleOf('expo'), [left, top + 34], { pause: 500 });
    assert.deepEqual(await kept(), [home, dock]);
    await it.swipe(await middleOf('clock'), await middleOf('photos'), { pause: 0 });
    assert.equal((await kept())[1].length, 3);
    // An app opens out of the folder and goes back into it. Home closes the folder.
    await page.getByRole('button', { name: 'Done' }).tap();
    await folder.tap();
    await open.locator('[data-app=notes]').tap();
    await page.waitForTimeout(700);
    assert.equal(await it.front(), 'notes');
    await page.evaluate(() => window.appPathPhone.home());
    await page.waitForTimeout(700);
    await page.screenshot({ path: out + '/folder.png' });
    await open.waitFor();
    await page.evaluate(() => window.appPathPhone.home());
    await open.waitFor({ state: 'detached' });
    // Its menu has Rename first. Removing it leaves the apps in the App Library.
    await page.waitForTimeout(300);
    await choose(await holdOn(it, folder), 'Rename');
    assert(await name.evaluate((node) => node === document.activeElement));
    await page.screenshot({ path: out + '/folder-name.png' });
    await page.touchscreen.tap(200, 110);
    await open.waitFor({ state: 'detached' });
    // The home screen is still being changed.
    await page.getByRole('button', { name: 'Done' }).tap();
    await page.waitForTimeout(300);
    await choose(await holdOn(it, folder), 'Remove Folder');
    await question(it).getByRole('button', { name: 'Remove from Home Screen' }).tap();
    await folder.waitFor({ state: 'detached' });
    assert.deepEqual((await it.store()).removed.sort(), ['controls', 'notes']);
    return it;
  },
  async 'holding the lock screen shows the wallpapers, adds one and deletes one'() {
    const it = await phone('lock');
    const { page } = it;
    await page.waitForTimeout(500);
    const all = page.getByRole('dialog', { name: 'Wallpapers' });
    const press = async (name) => {
      await all.getByRole('button', { name, exact: typeof name === 'string' }).tap();
      await page.waitForTimeout(450);
    };
    const touch = await page.context().newCDPSession(page);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 200, y: 560 }] });
    await all.waitFor();
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(500);
    const card = all.locator('.ph-posters-row > [data-now]');
    const { x, y, width, height } = await card.boundingBox();
    assert.deepEqual([x, y, width, height].map(Math.round), [60, 131, 281, 612], 'as large as on iOS');
    await press('Add a wallpaper');
    await page.screenshot({ path: out + '/wallpapers.png' });
    await press(/^Colour, Bright$/);
    await page.getByRole('dialog', { name: 'Background Colour' }).getByRole('radio', { name: 'Coral' }).tap();
    await page.touchscreen.tap(200, 380);
    // A swipe changes the treatment.
    const style = page.getByRole('slider', { name: 'Style' });
    await it.swipe([320, 520], [90, 520]);
    assert.equal(await style.getAttribute('aria-valuetext'), 'Solid');
    await style.press('ArrowLeft');
    await press('Font and colour of the clock');
    const clock = page.getByRole('dialog', { name: 'Font & Colour' });
    await clock.getByRole('radio', { name: 'Serif' }).tap();
    await clock.getByRole('radio', { name: 'White' }).tap();
    await clock.getByRole('radio', { name: 'Solid' }).tap();
    await page.screenshot({ path: out + '/wallpaper-clock.png' });
    await page.keyboard.press('Escape');
    await press('Add');
    await press('Customize Home Screen');
    await all.getByRole('radio', { name: 'Colour' }).tap();
    await page.screenshot({ path: out + '/wallpaper-home.png' });
    await press('Done');
    const { papers, paper } = await it.store();
    assert.equal(papers.length, 2);
    assert.equal(paper, papers[1].id);
    assert.deepEqual(papers[1].art, { kind: 'colour', colour: '#ffa57d', style: 'bright' });
    assert.deepEqual(papers[1].clock, { font: 'serif', weight: 600, colour: '#ffffff', solid: true });
    assert.deepEqual([papers[1].home.kind, papers[1].home.colour], ['colour', '#ffa57d']);
    // A tap on the card in the middle goes back to the lock screen with it.
    await card.locator('button').first().tap();
    await all.waitFor({ state: 'detached' });
    const time = page.locator('.ph-lock .ph-time');
    assert.match(await time.evaluate((node) => getComputedStyle(node).fontFamily), /serif/);
    assert.equal(await time.evaluate((node) => getComputedStyle(node).color), 'rgb(255, 255, 255)');
    await page.keyboard.press('Tab');
    await page.getByRole('button', { name: 'Wallpapers' }).press('Enter');
    await page.waitForTimeout(500);
    // Pushed up, its card shows a bin. The other one comes in its place.
    await it.swipe([200, 560], [200, 340]);
    await press('Delete this wallpaper');
    await question(it).getByRole('button', { name: 'Delete Wallpaper' }).tap();
    await page.waitForTimeout(500);
    assert.deepEqual(
      (await it.store()).papers.map(({ id }) => id),
      ['first'],
    );
    assert.equal((await it.store()).paper, 'first');
    await it.swipe([200, 560], [200, 340]);
    assert.equal(await all.getByRole('button', { name: 'Delete this wallpaper' }).count(), 0, 'one stays');
    return it;
  },
  async 'a saved wallpaper of before is kept, and Settings and the home screen open the editors'() {
    const it = await phone('settings:wallpaper', {}, { store: { wallpaper: 'lake' } });
    const { page } = it;
    const all = page.getByRole('dialog', { name: 'Wallpapers' });
    await page.getByRole('button', { name: /^Home Screen The same/ }).tap();
    await all.getByRole('button', { name: 'Blur' }).tap();
    await all.getByRole('button', { name: 'Done' }).tap();
    await all.waitFor({ state: 'detached' });
    const { papers, wallpaper } = await it.store();
    assert.deepEqual([papers.length, papers[0].art.scene, papers[0].home.blur], [1, 'lake', true]);
    assert.equal(wallpaper, undefined);
    assert.equal(await page.locator('.ph-phone > .ph-wallpaper[data-blur]').count(), 1);
    await it.close();
    const next = await phone('edit');
    await brush(next, 'Edit Wallpaper');
    const home = next.page.getByRole('dialog', { name: 'Wallpapers' });
    await home.getByRole('radio', { name: 'Gradient' }).tap();
    // Nothing is kept after Cancel, and there is nothing to blur in a gradient.
    assert(await home.getByRole('button', { name: 'Blur' }).isDisabled());
    await next.page.keyboard.press('Escape');
    await home.waitFor({ state: 'detached' });
    assert.equal(await next.page.locator('.ph-phone > .ph-home').count(), 1);
    assert.equal((await next.store()).papers?.[0].home.kind ?? 'pair', 'pair');
    return next;
  },
  async 'two apps share the open iPhone Duo, change places and stay a pair'() {
    const it = await phone(undefined, { 'ap-device': 'duo' }, { viewport: { width: 951, height: 669 } });
    const { page } = it;
    const halves = () =>
      page.evaluate(() =>
        [...document.querySelectorAll('.ph-window')]
          .filter((node) => getComputedStyle(node).visibility === 'visible')
          .map((node) => [node.dataset.app, Math.round(node.getBoundingClientRect().left), node.offsetWidth])
          .sort((a, b) => a[1] - b[1]),
      );
    /** Up to the middle, a rest there, and then to a side. */
    const toSide = async (from, to) => {
      const touch = await page.context().newCDPSession(page);
      const send = (type, touchPoints) => touch.send('Input.dispatchTouchEvent', { type, touchPoints });
      const path = [
        ...Array.from({ length: 10 }, (_, i) => [from, 660 - i * 34]),
        'rest',
        ...Array.from({ length: 12 }, (_, i) => [from + ((to - from) * (i + 1)) / 12, 352]),
      ];
      await send('touchStart', [{ x: from, y: 664 }]);
      for (const at of path) {
        if (at === 'rest') await page.waitForTimeout(320);
        else await send('touchMove', [{ x: at[0], y: at[1] }]);
        await page.waitForTimeout(14);
      }
      assert.equal(await page.locator('.ph-zones [data-over]').count(), 1);
      await send('touchEnd', []);
      await page.waitForTimeout(800);
    };
    await it.icon('Notes').tap();
    await page.waitForTimeout(800);
    await toSide(475, 180);
    assert.deepEqual(await halves(), [['notes', 0, 469]]);
    // The home screen has the other half, for the second app.
    const home = page.locator('.ph-home');
    assert.equal(await home.getAttribute('data-half'), 'right');
    const narrow = await home
      .locator('[data-now] [data-item]')
      .evaluateAll((all) =>
        all.every(
          (node) => node.getBoundingClientRect().left > 480 && node.getBoundingClientRect().right < 951,
        ),
      );
    assert(narrow, 'the home screen fits into its half');
    await page.screenshot({ path: out + '/split-home.png' });
    await page.locator('.ph-dock [data-app=settings]').tap();
    await page.waitForTimeout(800);
    assert.deepEqual(await halves(), [
      ['notes', 0, 469],
      ['settings', 483, 469],
    ]);
    await toSide(235, 800);
    assert.deepEqual(
      (await halves()).map(([app]) => app),
      ['settings', 'notes'],
    );
    await page.screenshot({ path: out + '/split.png' });
    // Folded, the app that you used last is on the cover screen. Open, both are back.
    await page.locator('.ph-window[data-app=settings] h1').first().tap();
    await page.setViewportSize({ width: 466, height: 678 });
    await page.waitForTimeout(400);
    assert.deepEqual(await halves(), [['settings', 0, 466]]);
    await page.setViewportSize({ width: 951, height: 669 });
    await page.waitForTimeout(400);
    assert.equal((await halves()).length, 2);
    // A tap on the divider makes them a pair, which opens from either icon.
    const divider = page.locator('.ph-divider button');
    await divider.tap();
    assert.deepEqual((await it.store()).pairs, [['settings', 'notes']]);
    assert.equal(await page.locator('.ph-strip-home').count(), 1);
    await page.evaluate(() => window.appPathPhone.home());
    await page.waitForTimeout(800);
    assert.deepEqual(await halves(), []);
    await it.icon('Notes').tap();
    await page.waitForTimeout(900);
    assert.deepEqual(
      (await halves()).map(([app]) => app),
      ['settings', 'notes'],
    );
    // Pulled to one side the divider takes the app there away, and the pair ends.
    await it.swipe([475, 335], [150, 335]);
    assert.deepEqual(await halves(), [['notes', 0, 951]]);
    assert.deepEqual((await it.store()).pairs, []);
    return it;
  },
  async 'Split View works from a menu and by keyboard, and one half can go home'() {
    const it = await phone(undefined, { 'ap-device': 'duo' }, { viewport: { width: 951, height: 669 } });
    const { page } = it;
    const sides = () =>
      page.evaluate(() =>
        Object.fromEntries(
          [...document.querySelectorAll('.ph-window[data-half]')].map(({ dataset }) => [
            dataset.half,
            dataset.app,
          ]),
        ),
      );
    await choose(await holdOn(it, it.icon('Photos')), 'Open in Split View');
    await page.waitForTimeout(800);
    await page.locator('.ph-dock [data-app=settings]').tap();
    await page.waitForTimeout(800);
    assert.deepEqual(await sides(), { left: 'photos', right: 'settings' });
    await page.getByRole('button', { name: /^Home Screen, Photos/ }).press('ArrowRight');
    await page.waitForTimeout(700);
    assert.deepEqual(await sides(), { left: 'settings', right: 'photos' });
    // Up from under one app: only that half goes home.
    await it.swipe([235, 664], [235, 480], { steps: 5 });
    await page.waitForTimeout(500);
    assert.deepEqual(await sides(), { right: 'photos' });
    assert.equal(await page.locator('.ph-home').getAttribute('data-half'), 'left');
    await page.locator('.ph-divider button').press('ArrowLeft');
    await page.waitForTimeout(700);
    assert.deepEqual(await sides(), {});
    assert.equal(await it.front(), 'photos');
    // Other phones have no such thing.
    const plain = await phone();
    const menu = await holdOn(plain, plain.icon('Photos'));
    assert.equal(await menu.getByRole('menuitem', { name: 'Open in Split View' }).count(), 0);
    await plain.close();
    return it;
  },
  async 'folders and the dock work by keyboard too'() {
    const it = await phone('edit');
    const { page } = it;
    const arrange = async (app, item) => {
      await page
        .locator(onPages + `[data-app=${app}]`)
        .last()
        .press('Enter');
      await choose(page.getByRole('menu', { name: /^Move/ }), item);
      await page.waitForTimeout(350);
    };
    await arrange('notes', 'New Folder with “Controls”');
    await arrange('expo', 'Add to “Utilities”');
    await arrange('photos', 'Move to Dock');
    let { home, dock } = await it.store();
    assert.deepEqual(home.at(-1).folder, ['controls', 'notes', 'expo']);
    assert.equal(dock.at(-1).app, 'photos');
    await page.locator('.ph-dock [data-app=photos]').press('ArrowLeft');
    await page.locator('.ph-strip-pages [data-holds]').press('Enter');
    await page.locator('.ph-folder [data-app=notes]').press('ArrowLeft');
    await arrange('expo', 'Move to Home Screen');
    await page.keyboard.press('Escape');
    await page.locator('.ph-folder').waitFor({ state: 'detached' });
    await arrange('pgmaps', 'Move to Home Screen');
    ({ home, dock } = await it.store());
    assert.deepEqual(
      home.slice(-3).map(({ app, folder }) => app || folder),
      [['notes', 'controls'], 'expo', 'pgmaps'],
    );
    assert.deepEqual(
      dock.map(({ app }) => app),
      ['camera', 'photos', 'settings'],
    );
    return it;
  },
  async 'a menu is beside its thing, the sizes near and Remove far'() {
    const it = await phone();
    const box = (target) => target.boundingBox();
    const names = (menu) => menu.locator('[role=menuitem]').allInnerTexts();
    let menu = await holdOn(it, it.page.locator(onPages + '[data-app=photos]'));
    await it.page.waitForTimeout(500);
    let [lifted, near] = [await box(it.page.locator('.ph-lifted')), await box(menu)];
    assert.deepEqual(
      [near.width, near.x, lifted.width].map((n) => Math.round(n * 10)),
      [250, lifted.x, 73.6].map((n) => Math.round(n * 10)),
    );
    assert(Math.abs(near.y - lifted.y - lifted.height - 16.5) < 1, JSON.stringify([near, lifted]));
    assert.deepEqual(await names(menu), ['Most Recent', 'Edit Home Screen', 'Remove App']);
    const sizes = await menu
      .getByRole('menuitemradio')
      .evaluateAll((all) => all.map((node) => node.getAttribute('aria-label')));
    assert.deepEqual(sizes, [
      'App icon',
      ...['Small', 'Medium', 'Large', 'Extra large'].map((size) => size + ' widget'),
    ]);
    assert((await box(menu.getByRole('menuitemradio').first())).y < near.y + 20);
    await it.page.keyboard.press('Escape');
    await menu.waitFor({ state: 'detached' });
    // In the dock it opens upwards, the other way round and with no sizes.
    menu = await holdOn(it, it.page.locator(onPages + '[data-app=settings]'));
    await it.page.waitForTimeout(500);
    [lifted, near] = [await box(it.page.locator('.ph-lifted')), await box(menu)];
    assert(near.y + near.height < lifted.y && near.x + near.width <= 402 - 14, JSON.stringify(near));
    assert.deepEqual(await names(menu), ['Remove App', 'Edit Home Screen', 'Display', 'Location']);
    assert.equal(await menu.getByRole('menuitemradio').count(), 0);
    return it;
  },
  async 'an icon turns into a widget in its place, and back'() {
    const it = await phone();
    const before = await order(it);
    await choose(
      await holdOn(it, it.page.locator(onPages + '[data-app=photos]')),
      'Large widget',
      'menuitemradio',
    );
    await it.page.waitForTimeout(600);
    const { home } = await it.store();
    const at = home.findIndex(({ as }) => as === 'photos');
    assert.deepEqual(
      [at, home[at].kind, home[at].size],
      [before.indexOf('app-photos'), 'photos', 'systemLarge'],
    );
    assert.equal(await it.page.locator(onPages + '[data-app=photos]').count(), 0);
    await it.page.reload();
    await it.page.waitForSelector('html[data-phone=ready]');
    assert.equal(await it.page.locator(onPages + '[data-app=photos]').count(), 0);
    const widget = it.page.locator('[data-family=systemLarge]');
    await choose(await holdOn(it, widget), 'App icon', 'menuitemradio');
    await it.page.waitForTimeout(600);
    assert.deepEqual(await order(it), before);
    return it;
  },
  async 'two widgets make a stack, which turns under a finger and can be changed'() {
    const it = await phone('edit');
    const { page } = it;
    await it.swipe(await middle(it, '[data-item=clock]'), await middle(it, '[data-item=photos]'), {
      steps: 16,
      pause: 120,
    });
    const [item] = (await it.store()).home;
    assert.deepEqual(
      item.stack.map(({ kind }) => kind),
      ['clock', 'photos'],
    );
    assert.deepEqual([item.size, item.rotate, item.suggest], ['systemSmall', true, true]);
    await page.getByRole('button', { name: 'Done' }).tap();
    const stack = page.locator('.ph-stack');
    const [x, y] = await middle(it, '.ph-stack');
    await it.swipe([x, y + 50], [x, y - 60], { steps: 6 });
    assert.match(await stack.getAttribute('aria-label'), /^Stack, 2 of/);
    // A turn is no tap, and no search.
    assert.equal(await it.shows(), 'home');
    await it.swipe([x, y - 50], [x, y + 60], { steps: 6 });
    assert.match(await stack.getAttribute('aria-label'), /^Stack, 1 of/);
    await choose(await holdOn(it, stack.locator('.ph-widget').first()), 'Edit Stack');
    const sheet = page.getByRole('dialog', { name: 'Edit Stack' });
    await page.waitForTimeout(400);
    await page.screenshot({ path: out + '/stack.png' });
    await sheet.getByRole('switch', { name: 'Smart Rotate' }).tap();
    await sheet.getByRole('switch', { name: 'Widget Suggestions' }).tap();
    await sheet.getByRole('listitem').first().press('ArrowDown');
    const [now] = (await it.store()).home;
    assert.deepEqual(
      [now.stack.map(({ kind }) => kind), now.rotate, now.suggest],
      [['photos', 'clock'], false, false],
    );
    // A widget from the gallery joins the stack.
    await sheet.getByRole('button', { name: 'Add Widget' }).tap();
    const gallery = page.getByRole('dialog', { name: 'Add a Widget' });
    await gallery
      .getByRole('button', { name: /^Notes/ })
      .last()
      .tap();
    await page.getByRole('dialog', { name: 'Notes' }).getByRole('button', { name: 'Add Widget' }).tap();
    await gallery.waitFor({ state: 'detached' });
    assert.equal((await it.store()).home[0].stack.length, 3);
    // With one left it is a widget again.
    for (let left = 3; left > 1; left--) {
      await sheet
        .getByRole('button', { name: /^Remove/ })
        .first()
        .tap();
      await page.waitForTimeout(150);
    }
    await sheet.waitFor({ state: 'detached' });
    const [alone] = (await it.store()).home;
    assert.deepEqual([alone.stack, alone.size], [undefined, 'systemSmall']);
    return it;
  },
  async 'a stack goes as a whole, after a question'() {
    const stack = ['clock', 'photos'].map((kind) => ({ id: 'in-' + kind, kind, chosen: {} }));
    const it = await phone(
      undefined,
      {},
      { store: { home: [{ id: 's', size: 'systemMedium', at: 0, stack }] } },
    );
    await choose(await holdOn(it, it.page.locator('.ph-stack .ph-widget').first()), 'Remove Stack');
    await question(it).getByText('Remove Stack?').waitFor();
    await question(it).getByRole('button', { name: 'Remove' }).tap();
    await it.page.locator('.ph-stack').waitFor({ state: 'detached' });
    assert.deepEqual(
      (await it.store()).home.filter(({ app }) => !app),
      [],
    );
    return it;
  },
  async 'the corner of a widget changes its size, by finger and by arrow'() {
    const it = await phone('edit', {}, { store: { home: [onHome('photos', 'systemSmall')] } });
    const size = async () => (await it.store()).home[0].size;
    const pull = async (x, y) => {
      const from = await middle(it, '.ph-size');
      await it.swipe(from, [from[0] + x, from[1] + y], { steps: 8 });
    };
    await pull(180, 0);
    assert.equal(await size(), 'systemMedium');
    await pull(0, 190);
    assert.equal(await size(), 'systemLarge');
    await it.page.locator('.ph-size').press('ArrowLeft');
    await it.page.locator('.ph-size').press('ArrowLeft');
    assert.equal(await size(), 'systemSmall');
    return it;
  },
  async 'Customize gives icons and widgets another look'() {
    const it = await phone(
      'customize',
      {},
      { store: { home: [onHome(tcger('BinderWidget'), 'systemSmall'), onHome('notes', 'systemSmall')] } },
    );
    const { page } = it;
    await drawn(page);
    const panel = page.getByRole('dialog', { name: 'Customize' });
    const home = page.locator('.ph-home');
    const corner = () =>
      page.locator('.ph-widget img').evaluate(async (image) => {
        await image.decode();
        const context = new OffscreenCanvas(1, 1).getContext('2d');
        context.drawImage(image, -image.naturalWidth / 2, -20);
        return [...context.getImageData(0, 0, 1, 1).data];
      });
    const after = async (act) => {
      const old = await page.locator('.ph-widget img').getAttribute('src');
      await act();
      await page.waitForFunction(
        (old) => ![old, null].includes(document.querySelector('.ph-widget img')?.getAttribute('src')),
        old,
      );
    };
    const pick = (name) => panel.getByRole('radio', { name, exact: true }).first().tap();
    assert((await corner())[0] > 180);
    await after(() => pick('Dark'));
    assert.equal(await home.getAttribute('data-skin'), 'dark');
    assert((await corner())[0] < 90);
    await after(() => pick('Clear'));
    // Nothing behind the words, so that the wallpaper shows.
    assert.equal((await corner())[3], 0);
    await pick('Tinted');
    await panel.getByRole('slider', { name: 'Colour' }).fill('30');
    const { look } = await it.store();
    assert.deepEqual([look.style, look.hue], ['tinted', 30]);
    await panel.getByRole('button', { name: 'Use wallpaper colour' }).tap();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('apppath-phone')).look.hue !== 30);
    // The case gives its colour too, and a change of the case in Settings changes it again.
    const hue = async () => (await it.store()).look.hue;
    const ofWallpaper = await hue();
    await panel.getByRole('button', { name: 'Use case colour' }).tap();
    await page.waitForFunction(
      (old) => JSON.parse(localStorage.getItem('apppath-phone')).look.hue !== old,
      ofWallpaper,
    );
    await page.screenshot({ path: out + '/case-colour.png' });
    const ofCase = await hue();
    await panel.getByRole('button', { name: 'Large app icons' }).tap();
    await panel.getByRole('button', { name: 'Dim wallpaper' }).tap();
    assert.equal(await page.locator('.ph-grid .ph-label').count(), 0);
    await page.keyboard.press('Escape');
    await panel.waitFor({ state: 'detached' });
    // Settings puts everything back.
    await page.evaluate(() => window.appPathPhone.open('settings', { page: 'home' }));
    await page.getByRole('button', { name: 'Colour of the case' }).tap();
    await page.getByRole('menuitemradio', { name: 'Orange' }).tap();
    await page.waitForFunction(
      (old) => JSON.parse(localStorage.getItem('apppath-phone')).look.hue !== old,
      ofCase,
    );
    await page.getByRole('button', { name: /^Put the icons and widgets back/ }).tap();
    await page.waitForTimeout(300);
    const store = await it.store();
    assert.deepEqual(
      [store.look.style, store.dim, store.large, store.removed],
      ['default', false, false, []],
    );
    return it;
  },
  async 'Edit Pages takes a page away and brings it back'() {
    const it = await phone(
      'edit',
      {},
      { store: { home: [onHome('photos', 'systemLarge'), onHome('world', 'systemMedium')] } },
    );
    const pages = () => it.page.locator('.ph-dots button').count();
    assert.equal(await pages(), 2);
    await brush(it, 'Edit Pages');
    const list = it.page.getByRole('dialog', { name: 'Edit Pages' });
    await list.getByRole('checkbox', { name: 'Show page 2' }).tap();
    assert.equal(await pages(), 1);
    // The last one has to stay.
    assert(await list.getByRole('checkbox', { name: 'Show page 1' }).isDisabled());
    await list.getByRole('checkbox', { name: 'Show page 2' }).tap();
    assert.equal(await pages(), 2);
    await list.getByRole('button', { name: 'Done' }).tap();
    await list.waitFor({ state: 'detached' });
    return it;
  },
  async 'an app without an icon is still in Search, and comes back from there'() {
    const it = await phone();
    await choose(await holdOn(it, it.page.locator(onPages + '[data-app=notes]')), 'Remove App');
    await question(it).getByRole('button', { name: 'Remove from Home Screen' }).tap();
    await it.page.locator(onPages + '[data-app=notes]').waitFor({ state: 'detached' });
    assert.deepEqual((await it.store()).removed, ['notes']);
    await it.page.getByRole('button', { name: 'Search', exact: true }).tap();
    await it.page.locator('.ph-field input').fill('notes');
    await choose(
      await holdOn(it, it.page.locator('.ph-search [data-app=notes]').first()),
      'Add to Home Screen',
    );
    await it.page.locator(onPages + '[data-app=notes]').waitFor({ state: 'attached' });
    assert.deepEqual((await it.store()).removed, []);
    return it;
  },
  async 'PGMaps and TCGer have the icons from their own files'() {
    const it = await phone();
    const { page } = it;
    for (const app of ['pgmaps', 'tcger']) {
      const image = page.locator(`.ph-home [data-app=${app}] image`).first();
      const size = await image.evaluate(async (node) => {
        const file = new Image();
        file.src = node.href.baseVal;
        await file.decode();
        return file.naturalWidth;
      });
      assert(size >= 512, app + ' ' + size);
    }
    return it;
  },
  async 'the App Library has every app, after the last page'() {
    const it = await phone(undefined, {}, { store: { removed: ['notes'] } });
    const { page } = it;
    const library = page.getByRole('region', { name: 'App Library' });
    const there = () => library.getAttribute('data-now');
    const sideways = (from, to) => it.swipe([from, 560], [to, 565], { steps: 6 });
    assert.equal(await there(), null);
    await sideways(340, 60);
    assert.equal(await there(), 'true');
    // The dock leaves with the pages.
    const dock = await page.locator('.ph-home .ph-dock').boundingBox();
    assert(dock.x + dock.width <= 0, JSON.stringify(dock));
    await page.screenshot({ path: out + '/library.png' });
    await sideways(60, 340);
    assert.equal(await there(), null);
    await sideways(340, 60);
    // An app without an icon is here, and goes back to the home screen from its menu.
    const notes = library.getByRole('region', { name: 'Creativity' }).locator('[data-app=notes]');
    await choose(await holdOn(it, notes), 'Add to Home Screen');
    await page.waitForFunction(() => !JSON.parse(localStorage.getItem('apppath-phone')).removed.length);
    await page.evaluate(() => window.appPathPhone.library());
    await page.waitForTimeout(600);
    // A hold on an app with nothing to offer does not open it.
    const maps = library.getByRole('region', { name: 'Travel' }).locator('[data-app=pgmaps]');
    await maps.click({ delay: 700 });
    await page.waitForTimeout(400);
    assert.equal(await it.front(), undefined);
    // More than four of a kind open as a page of their own.
    await library.getByRole('button', { name: 'All apps in Utilities' }).tap();
    const group = page.getByRole('dialog', { name: 'Utilities' });
    assert.equal(await group.locator('.ph-app').count(), 5);
    await page.keyboard.press('Escape');
    await group.waitFor({ state: 'detached' });
    // Its field has the list of all, from A to Z.
    const field = library.getByRole('searchbox', { name: 'Search the App Library' });
    await field.tap();
    const names = await library.locator('.ph-applib-list button > span:last-child').allTextContents();
    assert.equal(names.length, 9);
    assert.deepEqual(names, names.toSorted());
    await field.fill('zzz');
    await library.getByText('No Results for “zzz”').waitFor();
    await field.fill('clo');
    await field.press('Enter');
    await page.waitForTimeout(700);
    assert.equal(await it.front(), 'clock');
    await page.evaluate(() => window.appPathPhone.home());
    await page.waitForTimeout(700);
    // It is as it was, and home again is the first page.
    assert.equal(await there(), 'true');
    assert.equal(await field.inputValue(), '');
    await page.evaluate(() => window.appPathPhone.home());
    await page.waitForTimeout(700);
    assert.equal(await there(), null);
    // By keyboard, from the dots.
    await page.getByRole('button', { name: 'App Library', exact: true }).press('Enter');
    await page.waitForTimeout(600);
    assert.equal(await there(), 'true');
    return it;
  },
  async 'Smart Rotate shows what you use at this time, and leaves a turn by hand alone'() {
    const stack = ['world', 'photos', 'notes'].map((kind) => ({ id: 'in-' + kind, kind, chosen: {} }));
    const day = 24 * 3600 * 1000;
    const home = [{ id: 's', size: 'systemMedium', at: 0, rotate: true, stack }];
    const uses = [3, 2, 1].map((days) => ['photos', Date.now() - days * day, 1]);
    const it = await phone(undefined, {}, { store: { home, uses } });
    const at = async () => (await it.store()).home[0].at;
    await it.page.waitForTimeout(400);
    assert.equal(await at(), 1);
    const [x, y] = await middle(it, '.ph-stack');
    await it.swipe([x, y + 50], [x, y - 60], { steps: 6 });
    assert.equal(await at(), 2);
    // Customizing and back is a return to the home screen.
    await choose(await holdOn(it, it.icon('Notes')), 'Edit Home Screen');
    await it.page.getByRole('button', { name: 'Done' }).tap();
    await it.page.waitForTimeout(500);
    assert.equal(await at(), 2);
    // An app that you use counts again.
    await it.icon('Photos').tap();
    await it.page.waitForTimeout(700);
    await it.page.evaluate(() => window.appPathPhone.home());
    await it.page.waitForTimeout(900);
    assert.equal(await at(), 1);
    await it.close();
    // Without learning, the phone keeps nothing and the stack stays.
    const other = await phone(undefined, {}, { store: { home, uses, learn: false } });
    await other.icon('Notes').tap();
    await other.page.waitForTimeout(700);
    await other.page.evaluate(() => window.appPathPhone.home());
    await other.page.waitForTimeout(700);
    const kept = await other.store();
    assert.deepEqual([kept.home[0].at, kept.uses.length], [0, 3]);
    return other;
  },
  async 'a change in TCGer shows in its widgets, and a new binder opens from one'() {
    const it = await phone(
      undefined,
      {},
      {
        store: {
          home: [
            onHome(tcger('BinderWidget'), 'systemSmall'),
            onHome(tcger('CollectionStatsWidget'), 'systemSmall'),
          ],
        },
      },
    );
    const { page } = it;
    await drawn(page, 2);
    const says = (words) =>
      page.waitForFunction(
        (words) =>
          [...document.querySelectorAll('.ph-home .ph-widget')].some((node) =>
            node.getAttribute('aria-label').includes(words),
          ),
        words,
      );
    const app = page.frameLocator('iframe');
    // It draws on a canvas over its buttons, so a finger goes to their place.
    const press = async (target) => {
      await target.first().waitFor({ state: 'attached' });
      const { x, y, width, height } = await target.first().boundingBox();
      await page.touchscreen.tap(x + width / 2, y + height / 2);
      await page.waitForTimeout(600);
    };
    const button = (name) => app.getByRole('button', { name, exact: true });
    await says('12 copies');
    await page.locator('.ph-home .ph-widget').first().tap();
    await button('+').first().waitFor({ state: 'attached' });
    await page.waitForTimeout(700);
    await press(button('+'));
    await page.evaluate(() => window.appPathPhone.home());
    await says('$143.00');
    await says('13 copies');
    await page.evaluate(() => window.appPathPhone.open('tcger'));
    await page.waitForTimeout(800);
    await press(button('‹ Back'));
    await app.locator('.ap-tab-bar, nav, [role=tablist]').getByText('Collections').first().tap();
    await page.waitForTimeout(600);
    await press(button('New Binder'));
    await press(app.getByRole('textbox'));
    await page.keyboard.type('Holo');
    await press(button('Create'));
    await press(button('Add a sample card'));
    await press(app.getByRole('button', { name: /Sunburst/ }));
    await page.evaluate(() => window.appPathPhone.home());
    await says('3 binders · 14 copies');
    // All of it is still there in a new visit, in the widgets and in the app.
    await page.reload();
    await page.waitForSelector('html[data-phone=ready]');
    await drawn(page, 2);
    await says('Holo');
    await page.locator('.ph-home .ph-widget').first().tap();
    await app.getByText('Holo', { exact: true }).first().waitFor({ state: 'attached' });
    await app.getByText('Sunburst').first().waitFor({ state: 'attached' });
    await page.screenshot({ path: out + '/tcger-binder.png' });
    return it;
  },
  async 'what does not fit is on another page'() {
    const store = {
      home: [
        onHome('photos', 'systemLarge'),
        onHome('world', 'systemMedium'),
        onHome('notes', 'systemMedium'),
      ],
    };
    const it = await phone(undefined, {}, { store });
    const page = () => it.page.locator('.ph-dots [aria-current]').getAttribute('aria-label');
    assert.equal(await page(), 'Page 1 of 2');
    await it.swipe([340, 500], [60, 505], { steps: 6 });
    assert.equal(await page(), 'Page 2 of 2');
    assert.equal(await it.shows(), 'home');
    await it.page.screenshot({ path: out + '/page-2.png' });
    await it.icon('Notes').tap();
    await it.page.waitForTimeout(700);
    assert.equal(await it.front(), 'notes');
    await it.page.evaluate(() => window.appPathPhone.home());
    await it.page.waitForTimeout(700);
    assert.equal(await page(), 'Page 2 of 2');
    // A finger that turns back stays on the page.
    await it.swipe([60, 500], [120, 500], { steps: 6, pause: 150 });
    assert.equal(await page(), 'Page 2 of 2');
    // Search is back in the place of the dots, which a key brings out again.
    await it.page.waitForTimeout(1500);
    assert(await it.page.getByRole('button', { name: 'Search', exact: true }).isVisible());
    await it.page.getByRole('button', { name: 'Page 1 of 2' }).press('Enter');
    assert.equal(await page(), 'Page 1 of 2');
    await it.close();
    // From right to left it is on the other side.
    const other = await phone(undefined, { 'ap-locale': 'rtl' }, { store });
    await other.swipe([60, 500], [340, 505], { steps: 6 });
    assert.equal(
      await other.page.locator('.ph-dots [aria-current]').getAttribute('aria-label'),
      'Page 2 of 2',
    );
    const box = await other.page.locator('[data-item=app-notes]').boundingBox();
    assert(box.x > 0 && box.x < 402, JSON.stringify(box));
    return other;
  },
  async 'the Lock Screen and Control Centre take what TCGer has for them'() {
    const it = await phone('lock');
    await it.page.getByRole('button', { name: 'Add Widgets' }).tap();
    await it.page.getByRole('button', { name: /^Scanner Shortcut/ }).tap();
    await it.page.getByRole('button', { name: 'Add Widget', exact: true }).tap();
    const lock = it.page.getByRole('dialog', { name: 'Lock Screen' });
    await lock.locator('[data-family=accessoryCircular] img').waitFor();
    await it.page.waitForTimeout(500);
    await it.page.screenshot({ path: out + '/lock-widget.png' });
    await lock.locator('[data-family=accessoryCircular]').tap();
    // This phone has no scanner, and says so.
    await it.page
      .getByRole('alertdialog')
      .getByText(/tcger:\/\/scan/)
      .waitFor();
    await it.page.getByRole('button', { name: 'OK' }).tap();
    await it.page.evaluate(() => window.appPathPhone.home());
    await it.swipe([360, 8], [360, 120]);
    await it.page.getByRole('button', { name: 'Add a control' }).tap();
    await it.page.getByRole('button', { name: /^Open Scanner/ }).tap();
    await it.page.getByRole('button', { name: 'Add Control' }).tap();
    const centre = it.page.getByRole('dialog', { name: 'Control Centre' });
    const control = centre.getByRole('button', { name: 'Open Scanner' });
    await control.locator('img').waitFor();
    // White on nothing, so it lies on the glass.
    const solid = await control.locator('img').evaluate(async (image) => {
      await image.decode();
      const context = new OffscreenCanvas(60, 60).getContext('2d');
      context.drawImage(image, 0, 0, 60, 60);
      const alpha = context.getImageData(0, 0, 60, 60).data.filter((_, i) => i % 4 === 3);
      return [alpha[0], alpha.filter((one) => one > 120).length > 60];
    });
    assert.deepEqual(solid, [0, true]);
    await it.page.waitForTimeout(500);
    const menu = await holdOn(it, control);
    await menu.getByRole('menuitem', { name: 'Remove Control' }).tap();
    assert.equal(await control.count(), 0);
    return it;
  },
  async 'widgets turn dark with the phone, and say what is wrong without a connection'() {
    const store = { home: [onHome(tcger('CollectionStatsWidget'), 'systemSmall')] };
    const it = await phone(undefined, {}, { store });
    await drawn(it.page);
    const light = () =>
      it.page.locator('.ph-widget img').evaluate(async (image) => {
        await image.decode();
        const context = new OffscreenCanvas(1, 1).getContext('2d');
        context.drawImage(image, -200, -20);
        return context.getImageData(0, 0, 1, 1).data[0];
      });
    assert((await light()) > 180);
    const before = await it.page.locator('.ph-widget img').getAttribute('src');
    await it.page.evaluate(() => window.appPathPhone.change({ scheme: 'dark' }));
    await it.page.waitForFunction(
      (old) => document.querySelector('.ph-widget img').getAttribute('src') !== old,
      before,
    );
    assert((await light()) < 90);
    await it.close();
    const other = await phone(undefined, {}, { store, offline: false });
    await other.page.route('**/lab/widgets/worker.js', (route) => route.abort());
    await other.page.reload();
    await other.page
      .locator('.ph-waiting[data-error]')
      .getByText(/Tap to try again/)
      .waitFor();
    return other;
  },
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
    const field = it.page.locator('.ph-search').getByRole('searchbox', { name: 'Search' });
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
  async 'the side button sleeps and wakes, and the volume shows'() {
    const it = await phone('home', { 'ap-device': '17-pro' });
    const { page } = it;
    const press = (name, time = 60) =>
      page.evaluate(
        async ([name, time]) => {
          window.appPathPhone.button(name, 'down');
          await new Promise((done) => setTimeout(done, time));
          window.appPathPhone.button(name, 'up');
        },
        [name, time],
      );
    await press('up');
    await page.getByRole('status', { name: 'Volume 56%' }).waitFor();
    await press('down', 700);
    assert((await it.store()).volume < 8);
    await press('side');
    await page.waitForSelector('html[data-power=dims]');
    await page.getByRole('dialog', { name: 'Lock Screen' }).waitFor();
    await press('side');
    await page.waitForSelector('html:not([data-power])');
    await press('action');
    await page.getByText('Hold for').waitFor();
    await press('action', 450);
    await page.getByText('Silent').waitFor();
    assert.equal((await it.store()).silent, true);
    // An iPhone without that display turns black, and a tap wakes it.
    await page.evaluate(() => window.appPathPhone.change({ device: '17e' }));
    await page.waitForTimeout(600);
    await page.waitForSelector('html[data-phone=ready]');
    await press('side');
    await page.waitForSelector('html[data-power=asleep]');
    await page.getByRole('button', { name: 'Wake the phone' }).tap();
    await page.waitForSelector('html:not([data-power])');
    return it;
  },
  async 'two buttons take a screenshot that is in Photos'() {
    const it = await phone('notes', { 'ap-device': '17-pro' });
    const { page } = it;
    await page.evaluate(() => {
      for (const how of ['down', 'up']) for (const name of ['side', 'up']) appPathPhone.button(name, how);
    });
    const thumb = page.getByRole('button', { name: /^The screenshot/ });
    await thumb.waitFor();
    // The picture has the screen and neither the flash nor the volume.
    const [colour, size] = await thumb.evaluate(async (node) => {
      const picture = new Image();
      picture.src = getComputedStyle(node).backgroundImage.slice(5, -2);
      await picture.decode();
      const canvas = Object.assign(document.createElement('canvas'), { width: 1, height: 1 });
      const context = canvas.getContext('2d');
      context.drawImage(picture, 0, 0, 1, 1);
      return [[...context.getImageData(0, 0, 1, 1).data], [picture.width, picture.height]];
    });
    assert(colour[0] > 150 && colour[3] === 255, colour.join());
    assert.equal((size[0] / size[1]).toFixed(2), (402 / 874).toFixed(2));
    await thumb.tap();
    await page.waitForFunction(() => document.querySelector('.ph-window[data-app=photos]'));
    assert.equal(await it.front(), 'photos');
    return it;
  },
  async 'a phone that is turned off closes its apps, and starts again'() {
    const it = await phone('notes', { 'ap-device': '17-pro' });
    const { page } = it;
    await page.evaluate(() => appPathPhone.button('side', 'down'));
    const dialog = page.getByRole('dialog', { name: 'Turn off the phone' });
    await dialog.waitFor();
    await page.evaluate(() => appPathPhone.button('side', 'up'));
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
    assert.equal(await it.front(), 'notes');
    await page.evaluate(() => appPathPhone.button('side', 'down'));
    await dialog.waitFor();
    const knob = await dialog.getByRole('button', { name: 'Slide to power off' }).boundingBox();
    const at = [knob.x + 30, knob.y + 30];
    // Not far enough leaves it on.
    await it.swipe(at, [at[0] + 90, at[1]]);
    await dialog.waitFor();
    await it.swipe(at, [at[0] + 280, at[1]]);
    const start = page.getByRole('button', { name: 'Start the phone' });
    await start.waitFor();
    assert.deepEqual(await it.windows(), []);
    await start.tap();
    await page.getByRole('status', { name: 'The phone starts' }).waitFor();
    await page.getByRole('dialog', { name: 'Lock Screen' }).waitFor();
    return it;
  },
  async 'the buttons are on the screen too, if you want'() {
    const it = await phone('settings:home', {}, { store: { assist: true } });
    const { page } = it;
    const dot = page.getByRole('button', { name: 'Buttons of the phone' });
    await dot.tap();
    await page.getByRole('menuitem', { name: 'Volume Down' }).tap();
    assert.equal((await it.store()).volume, 7);
    await page.keyboard.press('Escape');
    await dot.tap();
    await page.getByRole('menuitem', { name: 'Lock' }).tap();
    await page.getByRole('button', { name: 'Wake the phone' }).waitFor();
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
          [...document.querySelectorAll('.ph-home .ph-app:not(.ph-applib *), .ph-home .ph-widget')].filter(
            (node) => {
              const { left, top, right, bottom } = node.getBoundingClientRect();
              return left < 0 || top < 0 || right > innerWidth || bottom > innerHeight;
            },
          ).length,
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
const count = queue.length;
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
  `${count - failed.length} pass, ${failed.length} fail, ${Math.round((Date.now() - started) / 1000)} s`,
);
process.exitCode = failed.length ? 1 : 0;
