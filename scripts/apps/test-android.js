// TCGer's Android screens in the viewer: every screen, the settings that they
// take, taps, a recording, the code behind a card and the way back to an iPhone.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { screens } from './android-ui/screens.js';

const base = process.env.PAGES_URL;
if (!base) throw Error('Set PAGES_URL to a built Pages site');
const only = process.argv[2];
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  args: ['--enable-unsafe-swiftshader', '--mute-audio'],
});
const errors = [];
// A browser of its own for each page, because the viewer remembers its panel.
async function fresh() {
  const context = await browser.newContext({ viewport: { width: 1300, height: 1100 } });
  context.on('weberror', (error) => errors.push(error.error().message));
  context.on('request', (request) => {
    const { protocol, origin } = new URL(request.url());
    // The viewer reads the code that you pick from GitHub. The app asks nobody.
    if (!/^http/.test(protocol) || origin === new URL(base).origin) return;
    if (request.frame().url().includes('/tcger-android/')) errors.push('Asked for ' + request.url());
  });
  return context.newPage();
}
async function open(address) {
  const page = await fresh();
  page.setDefaultTimeout(20000);
  await page.goto(new URL(address, base).href);
  await ready(page);
  return page;
}
const ready = (page) => page.locator('#state[data-phase=ready]').waitFor({ timeout: 45000 });
const phoneOf = (page) => page.locator('#phone iframe').contentFrame();
const spoken = (page) =>
  page.evaluate(async () => {
    const { readAloud } = await import(new URL('./lab/views/accessibility.js', location.href).href);
    return readAloud(document.querySelector('#phone iframe').contentWindow).map(({ speech }) => speech);
  });
const says = async (page, wanted) => {
  let last;
  for (const end = Date.now() + 9000; Date.now() < end; await page.waitForTimeout(150)) {
    last = await spoken(page);
    if (last.some((text) => wanted.test(text))) return last;
  }
  throw Error(`Nothing says ${wanted}: ${last.join(' | ').slice(0, 600)}`);
};
const picture = (page) => page.locator('#phone').screenshot();
// Every control with its name and place.
const layout = (page) =>
  page.evaluate(async () => {
    const { describe } = await import(new URL('./lab/atlas/screen.js', location.href).href);
    return describe(document.querySelector('#phone iframe').contentDocument);
  });
const screenOf = (page) => phoneOf(page).locator('html').getAttribute('data-screen');

const checks = {
  async screens() {
    const page = await open('AppPath-Views.html#android-home');
    // Workflows have more screens of their own.
    assert.equal(await page.locator('#items a:not([data-id^=flow-])').count(), screens.length);
    const pictures = new Set();
    for (const [id, title, route] of screens) {
      await page.locator(`#items [data-id=${id}]`).click();
      await page.locator('#state[data-phase=loading]').waitFor();
      await ready(page);
      assert.equal(await page.locator('#title').innerText(), title);
      assert.equal((await screenOf(page)).split(/[/?]/)[0], route.split('/')[0]);
      assert((await spoken(page)).length > 1, id + ' is empty');
      pictures.add((await picture(page)).toString('base64'));
    }
    assert.equal(pictures.size, screens.length, 'Two screens look the same');
  },

  async settings() {
    const page = await open('AppPath-Views.html#android-more');
    assert.match(page.url(), /device=android/);
    await page.click('#open-tools');
    assert.equal(await page.locator('#model-size').innerText(), '412 × 915 pt');
    assert.equal(await page.locator('#glass').isVisible(), false);
    assert.equal(await page.locator('#tab-send').isVisible(), false);
    let last = await picture(page);
    const changes = async (what, act) => {
      await act();
      await page.waitForTimeout(700);
      const now = await picture(page);
      assert(!now.equals(last), what + ' changed nothing');
      last = now;
    };
    await changes('Dark', () => page.click('#scheme [value=dark]'));
    // Its bars follow, so that you can read them.
    assert.equal(
      await phoneOf(page)
        .locator('.status-bar')
        .evaluate((bar) => getComputedStyle(bar).color),
      'rgb(255, 255, 255)',
    );
    await changes('Text size', () => page.locator('#text-size').fill('6'));
    await changes('Landscape', () => page.click('#turn [value=landscape]'));
    await changes('A small phone', () => page.selectOption('#model', 'android-small'));
    assert.equal(await page.locator('#model-size').innerText(), '740 × 360 pt');
    await page.locator('label:has(#clock)').click();
    assert.equal(await phoneOf(page).locator('time').innerText(), '9:41');
    await page.click('#usual');
    assert.equal(await page.locator('#model').inputValue(), 'android');
    await changes('In 3D', async () => {
      await page.click('#look [value="3d"]');
      await page.locator('.device[data-solid]').waitFor();
    });
  },

  async use() {
    const page = await open('AppPath-Views.html#android-binders');
    await page.click('#open-tools');
    await page.click('#tab-record');
    await page.click('#record');
    await page.locator('#record[data-state=recording]').waitFor();
    const box = await page.locator('#phone').boundingBox();
    const at = await page.evaluate(async () => {
      const { readScreen } = await import(new URL('./lab/atlas/screen.js', location.href).href);
      const view = document.querySelector('#phone iframe').contentWindow;
      const { box: found } = readScreen(view.document).find(({ name }) => name.startsWith('First editions'));
      return [(found[0] + 90) / view.innerWidth, (found[1] + 20) / view.innerHeight];
    });
    await page.mouse.click(box.x + at[0] * box.width, box.y + at[1] * box.height);
    await says(page, /^Flame/);
    assert.match(await screenOf(page), /^binder/);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.7);
    await page.mouse.wheel(0, 400);
    await page.waitForTimeout(900);
    const end = await layout(page);
    await page.click('#record');
    const steps = await page.locator('#steps li').allInnerTexts();
    assert.match(steps[0], /First editions/);
    assert(steps.length >= 2, 'The scroll is missing: ' + steps);
    await page.click('#replay');
    await page.locator('#panel-record[data-result]').waitFor({ timeout: 40000 });
    assert.equal(await page.locator('#panel-record').getAttribute('data-result'), 'done');
    await says(page, /^Flame/);
    await page.waitForTimeout(900);
    assert.deepEqual(await layout(page), end);
  },

  async code() {
    const page = await open('AppPath-Views.html#android-binder');
    await page.click('#open-tools');
    await page.click('#tab-code');
    await page.click('#pick');
    const box = await page.locator('#phone').boundingBox();
    const at = await page.evaluate(async () => {
      const { readScreen } = await import(new URL('./lab/atlas/screen.js', location.href).href);
      const view = document.querySelector('#phone iframe').contentWindow;
      const { box: found } = readScreen(view.document).find(({ name }) => /Filter & sort/.test(name));
      return [(found[0] + found[2] / 2) / view.innerWidth, (found[1] + found[3] / 2) / view.innerHeight];
    });
    await page.mouse.click(box.x + at[0] * box.width, box.y + at[1] * box.height);
    const first = page.locator('#places details').first();
    assert.match(
      await first.locator('a').getAttribute('href'),
      /^https:\/\/github\.com\/ahzs645\/TCGer\/blob\/[0-9a-f]{40}\/mobile-apps\/android\/.+\.(?:kt|xml)#L\d+$/,
    );
  },

  // The phone that you had for the other apps comes back.
  async back() {
    const page = await open('AppPath-Views.html?device=se#uikit-home');
    await page.click('#apps [data-app=Android]');
    await ready(page);
    assert.match(page.url(), /device=android#android-home/);
    await page.click('#apps [data-app=TCGer]');
    await ready(page);
    assert.match(page.url(), /device=se/);
    await page.click('#open-tools');
    assert.equal(await page.locator('#model').inputValue(), 'se');
    assert(await page.locator('#glass').isVisible());
  },
};

try {
  // Two at a time: each phone is a whole app on a processor without a GPU.
  const waiting = Object.entries(checks).filter(([name]) => !only || name === only);
  const failed = [];
  await Promise.all(
    [0, 1].map(async () => {
      for (let next; (next = waiting.shift());) {
        try {
          await next[1]();
          console.log('OK', next[0]);
        } catch (error) {
          failed.push(error);
          console.error('Failed', next[0], error);
        }
      }
    }),
  );
  assert.deepEqual(errors, []);
  if (failed.length) process.exitCode = 1;
  else console.log('Android screens OK');
} finally {
  await browser.close();
}
