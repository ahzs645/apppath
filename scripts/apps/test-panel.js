// The one panel on the right, Settings and the keys.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { chromePath } from '../../src/runtimes/web.js';
import { keys } from './views/keys.js';

const base = process.env.PAGES_URL || 'http://127.0.0.1:4173/';
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
});
const errors = [];
async function open(query, options = {}) {
  const context = await browser.newContext({ viewport: { width: 1300, height: 850 }, ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.on('pageerror', (error) => errors.push(query + ' ' + error.message));
  await page.goto(base + 'AppPath-Views.html' + query);
  await page.locator('#state[data-phase=ready]').waitFor();
  return page;
}
const chosen = (page) =>
  page.locator('#panel-tabs [aria-selected=true]').evaluateAll((all) => all.map((el) => el.dataset.panel));
const ink = (page) => page.evaluate(() => getComputedStyle(document.body).color);

const checks = {
  async tabs() {
    const page = await open('#uikit-home');
    const names = await page
      .locator('#panel-tabs [role=tab]')
      .evaluateAll((all) => all.map((el) => el.dataset.panel));
    for (const name of names) {
      await page.locator(`#panel-tabs [data-panel=${name}]`).click();
      if (name === 'details') continue;
      assert.deepEqual(await chosen(page), [name]);
      const open = page.locator('#details [role=tabpanel]:visible');
      assert.equal(await open.count(), 1, name);
      assert.equal(await open.getAttribute('aria-labelledby'), 'tab-' + name);
    }
    // No tab is cut off, and none overlaps the next.
    const boxes = await page.locator('#panel-tabs [role=tab]').evaluateAll((all) =>
      all.map((el) => {
        const { top, bottom } = el.getBoundingClientRect();
        return { top, bottom, fits: el.scrollWidth <= el.clientWidth };
      }),
    );
    boxes.forEach(({ top, fits }, i) => assert(fits && (!i || top >= boxes[i - 1].bottom), names[i]));
    // It comes back as it was. A second press on its tab closes it.
    await page.reload();
    await page.locator('#state[data-phase=ready]').waitFor();
    assert.deepEqual(await chosen(page), [names.at(-1)]);
    await page.locator('#panel-tabs [aria-selected=true]').click();
    assert(await page.locator('#details').isHidden());
    // Android has the same tabs, so the open one stays.
    await page.locator('#tab-network').click();
    await page.locator('#system [value=Android]').click();
    await page.waitForFunction(() => document.body.dataset.kind === 'android');
    assert.deepEqual(await chosen(page), ['network']);
    await page.context().close();
  },
  async look() {
    const page = await open('?board=1#uikit-home', { colorScheme: 'light' });
    const light = await ink(page);
    await page.keyboard.press(',');
    await page.locator('#app-look [value=dark]').click();
    const dark = await ink(page);
    assert.notEqual(dark, light);
    // The phone keeps its own look, and the choice is there before the page is drawn.
    const phone = () =>
      page.evaluate(() => {
        const view = document.querySelector('#phone iframe').contentWindow;
        return view.matchMedia('(prefers-color-scheme: dark)').matches;
      });
    assert.equal(await phone(), false);
    await page.reload();
    assert.equal(await ink(page), dark);
    await page.locator('#state[data-phase=ready]').waitFor();
    await page.keyboard.press(',');
    await page.locator('#app-look [value=system]').click();
    assert.equal(await ink(page), light);
    await page.context().close();
  },
  // A setting that the app on the phone does not use says so.
  async unused() {
    const page = await open('#uikit-home');
    await page.click('#tab-device');
    const grey = () =>
      page
        .locator('#panel-device .ignored')
        .evaluateAll((all) => all.filter((el) => el.checkVisibility()).map((el) => el.innerText));
    const [ios, zone, ...rest] = await grey();
    assert.match(ios, /^iOS of the instant preview.*Only the instant preview/s);
    assert.match(zone, /^Time zone.*fixed/s);
    assert.deepEqual(rest, []);
    assert(await page.locator('#option-ios').isDisabled());
    assert(await page.locator('#option-island').isVisible());
    assert(await page.locator('#option-symbols').isHidden());
    assert.match(await page.locator('#options-note').innerText(), /^These screens have their symbols/);
    await page.goto(base + 'AppPath-Views.html#instant-home');
    await page.locator('#option-island').waitFor({ state: 'hidden' });
    assert(await page.locator('#option-ios').isEnabled());
    for (const id of ['tabs', 'rim', 'camera', 'face', 'banner'])
      assert(await page.locator('#option-' + id).isHidden(), id);
    for (const id of ['motion', 'contrast', 'transparency', 'borders', 'clock', 'zone', 'text-size'])
      assert(await page.locator('#' + id).isEnabled(), id);
    assert(await page.locator('#slowmo').isDisabled());
    assert(await page.locator('#renderer button').first().isDisabled());
    const said = await grey();
    assert.equal(said.length, 2, said.join());
    assert(
      said.every((text) => /The instant preview (?:is|has)/.test(text)),
      said.join(),
    );
    const empty = await page.locator('#options h3:visible').evaluateAll((all) =>
      all
        .filter((heading) => {
          let next = heading.nextElementSibling;
          while (next && next.tagName !== 'H3' && !next.checkVisibility()) next = next.nextElementSibling;
          return !next || next.tagName === 'H3';
        })
        .map((heading) => heading.textContent),
    );
    assert.deepEqual(empty, [], 'A heading without settings');
    assert(await page.locator('#options-note').isVisible());
    await page.goto(base + 'AppPath-Views.html#uikit-home');
    await page.locator('#option-island').waitFor();
    assert(await page.locator('#slowmo').isEnabled());
    await page.context().close();
  },
  async kept() {
    const page = await open('#uikit-home');
    await page.evaluate(() => {
      const note = {
        view: 'uikit-home',
        title: 'Dashboard',
        label: 'Title',
        text: 'Larger',
        spot: [0.5, 0.5],
      };
      localStorage.setItem('apppath-notes', JSON.stringify([note, note]));
    });
    await page.reload();
    await page.locator('#state[data-phase=ready]').waitFor();
    await page.locator('#open-settings').click();
    await page.locator('#settings-tabs [value=kept]').click();
    const notes = page.locator('#kept-list .setting', { hasText: 'Notes' });
    await notes.getByText('2', { exact: true }).waitFor();
    const remove = notes.getByRole('button');
    await remove.click();
    assert.match(await remove.innerText(), /them\?/, 'It asks before it removes');
    await remove.click();
    await notes.getByText('None').waitFor();
    assert.equal(await page.evaluate(() => localStorage.getItem('apppath-notes')), '[]');
    // The phone as you left it.
    await page.locator('#settings-tabs [value=general]').click();
    await page.locator('#phone-start [value=last]').click();
    await page.getByRole('button', { name: 'Close settings' }).click();
    await page.locator('#phone-bar').getByRole('button', { name: 'Turn the phone' }).click();
    await page.goto(base + 'AppPath-Views.html?clock=real#uikit-recent');
    await page.goto(base + 'AppPath-Views.html#uikit-home');
    await page.reload();
    await page.locator('#state[data-phase=ready]').waitFor();
    assert.equal(await page.locator('#turn [value=landscape]').getAttribute('aria-pressed'), 'true');
    await page.context().close();
  },
  async keys() {
    const page = await open('#uikit-home');
    await page.keyboard.press('?');
    assert.equal(await page.locator('#keys-list dt').count(), keys.length);
    await page.keyboard.press('j');
    assert.match(page.url(), /uikit-home$/, 'Keys rest while a window is open');
    await page.keyboard.press('Escape');
    await page.keyboard.press('2');
    assert.deepEqual(await chosen(page), ['device']);
    await page.keyboard.press('i');
    assert(await page.locator('#details').isHidden());
    await page.keyboard.press('d');
    assert.equal(await page.locator('#scheme [value=dark]').getAttribute('aria-pressed'), 'true');
    await page.keyboard.press('t');
    assert.equal(await page.locator('#turn [value=landscape]').getAttribute('aria-pressed'), 'true');
    await page.keyboard.press('m');
    await page.locator('#stage[data-board]').waitFor();
    await page.keyboard.press('m');
    await page.locator('#stage:not([data-board])').waitFor();
    await page.keyboard.press('j');
    await page.waitForFunction(() => location.hash !== '#uikit-home');
    assert.match(await page.locator('#next').getAttribute('title'), /\(J\)$/);
    await page.context().close();
  },
  // Marks on a picture of the screen, with a note and the code behind each.
  async draw() {
    const page = await open('#maps');
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.locator('#phone-bar').getByRole('button', { name: 'Draw on the screen' }).click();
    const canvas = page.locator('#draw-picture');
    await canvas.waitFor();
    const box = await canvas.boundingBox();
    const at = (x, y) => [box.x + (box.width * x) / 100, box.y + (box.height * y) / 100];
    const inks = () =>
      canvas.evaluate((el) => {
        const { data } = el.getContext('2d').getImageData(0, 0, el.width, el.height);
        let n = 0;
        for (let i = 0; i < data.length; i += 4)
          n += data[i] === 255 && data[i + 1] === 59 && data[i + 2] === 48;
        return n;
      });
    const before = await inks();
    await page.mouse.move(...at(10, 25));
    await page.mouse.down();
    await page.mouse.move(...at(60, 32), { steps: 4 });
    await page.mouse.up();
    await page.keyboard.type('Larger, please');
    await page.locator('#draw-kind [value=arrow]').click();
    await page.mouse.move(...at(20, 80));
    await page.mouse.down();
    await page.mouse.move(...at(50, 45), { steps: 4 });
    await page.mouse.up();
    // A press alone is a point.
    await page.mouse.click(...at(80, 60));
    assert.equal(await page.locator('#draw-list li').count(), 3);
    assert((await inks()) > before + 500);
    await page.locator('#draw-undo').click();
    assert.equal(await page.locator('#draw-list li').count(), 2);
    await page.waitForTimeout(500);
    if (process.env.SCREENSHOTS) await page.screenshot({ path: process.env.SCREENSHOTS + '/draw.png' });
    await page.locator('#draw-copy').click();
    await page.locator('#draw-note', { hasText: 'Copied' }).waitFor();
    const words = await page.evaluate(() => navigator.clipboard.readText());
    assert.match(words, /^Review of “.*” in PGMaps \(maps\), on iPhone 17 Pro, 402 × 874 pt\./);
    assert.match(
      words,
      /1\. Box at 4\d, 21\d, 20\d × 6\d pt, on “.+”: Larger, please\n {3}Code: .+\.tsx:\d+/,
    );
    assert.match(words, /2\. Arrow to 20\d, 39\d pt/);
    assert(await page.locator('#draw-send').isHidden(), 'There is no agent on the public site');
    await page.locator('#draw-keep').click();
    await page.locator('#draw').waitFor({ state: 'hidden' });
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('apppath-notes')).length), 2);
    await page.context().close();
  },
  // On a phone the tabs are a row under the panel, and the phone stays in view.
  async small() {
    const page = await open('#uikit-home', {
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    await page.locator('#open-details').click();
    await page.locator('#tab-device').click();
    await page.waitForTimeout(300);
    const [phone, panel, strip] = await Promise.all(
      ['.device', '#details', '#panel-tabs'].map((name) => page.locator(name).boundingBox()),
    );
    assert(phone.y + phone.height <= panel.y, 'The phone is above the panel');
    assert(phone.height > 150 && strip.y > panel.y && strip.width === 390);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    await page.locator('#close-details').click();
    await page.locator('#browse').click();
    await page.locator('#open-settings').click();
    const box = await page.locator('#settings').boundingBox();
    assert(box.x >= 0 && box.x + box.width <= 390 && box.y + box.height <= 844);
    await page.context().close();
  },
};
const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(checks);
try {
  for (let i = 0; i < names.length; i += 2)
    await Promise.all(
      names.slice(i, i + 2).map((name) => checks[name]().then(() => console.log('OK', name))),
    );
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
