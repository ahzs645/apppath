// TCGer's Android screens in the viewer: every screen, the settings that they
// take, edits, a recording, the code behind a card and the way back to an iPhone.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { screens } from './android-ui/screens.js';
import { androids, usualAndroid } from './views/devices.js';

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
    if (typeof wanted === 'string' ? last.includes(wanted) : last.some((text) => wanted.test(text)))
      return last;
  }
  throw Error(`Nothing says ${wanted}: ${last.join(' | ').slice(0, 600)}`);
};
const picture = (page, path) => page.locator('#phone').screenshot({ path });
// Every control with its name and place.
const layout = (page) =>
  page.evaluate(async () => {
    const { describe } = await import(new URL('./lab/atlas/screen.js', location.href).href);
    return describe(document.querySelector('#phone iframe').contentDocument);
  });
const screenOf = (page) => phoneOf(page).locator('html').getAttribute('data-screen');

async function point(page, wanted) {
  // Compose can finish drawing before it publishes the new controls.
  let found;
  for (const end = Date.now() + 9000; Date.now() < end; await page.waitForTimeout(150)) {
    found = (await layout(page)).find(({ name, off }) => !off && wanted.test(name));
    if (found) break;
  }
  assert(found, 'No active control matching ' + wanted);
  const [x, y, width, height] = found.box;
  const frame = page.locator('#phone iframe');
  const box = await frame.boundingBox();
  const [w, h] = await frame.evaluate(({ contentWindow }) => [
    contentWindow.innerWidth,
    contentWindow.innerHeight,
  ]);
  return [box.x + ((x + width / 2) * box.width) / w, box.y + ((y + height / 2) * box.height) / h];
}
const tap = async (page, wanted) => page.mouse.click(...(await point(page, wanted)));

// During a Compose transition the old and new screens can both have tabs.
async function settle(page, since) {
  await page.evaluate(async (since) => {
    const { still } = await import(new URL('./lab/views/still.js', location.href).href);
    await still(document.querySelector('#phone iframe'), { most: 1500, since });
  }, since);
}

async function press(page, name, next) {
  await tap(page, name);
  await says(page, next);
  await settle(page);
}

async function type(page, field, text) {
  await tap(page, field);
  // Compose moves focus from its canvas to a hidden text field after the tap.
  await phoneOf(page).locator('[contenteditable=true]:focus').waitFor({ state: 'attached' });
  // Send the name in one input event. Back-to-back keystrokes can arrive
  // while the browser is still moving the caret in the new field.
  await page.keyboard.insertText(text);
}

async function createBinder(page) {
  await press(page, /^New Binder$/, /^Create, button, dimmed$/);
  await type(page, /^Binder Name$/, 'Parity Binder');
  await says(page, /^Create, button$/);
  await press(page, /^Create$/, /^Parity Binder 0 unique/);
}

async function tryControls(page) {
  await press(page, /^Binders$/, /^New Binder, button$/);
  await createBinder(page);
  // A short list viewport keeps the previous first row in place. Scroll
  // to the top to reveal the new binder before tapping it.
  await page.mouse.move(...(await point(page, /^First editions /)));
  const since = await page.evaluate(() => performance.now());
  await page.mouse.wheel(0, -400);
  await settle(page, since);
  await press(page, /^Parity Binder /, /^Parity Binder$/);
  await page.click('#phone-bar [data-act=back]');
  await says(page, /^Parity Binder 0 unique/);
  await settle(page);
  await press(page, /^Search$/, /^Name or card number, text field$/);
  await press(page, /^My collection$/, /^My collection, tick box, selected$/);
}

// Some headings in the app differ from their names in the viewer. Check the
// heading itself so a navigation tab or the wrong binder cannot stand in for it.
const headings = {
  'android-home': 'TCGer',
  'android-binder': 'First editions',
  'android-search': 'Card search',
  'android-wishlist': 'Night Sky set',
  'android-guides': 'Collection Guides',
  'android-sealed': 'Sealed Products',
};

async function checkScreens(device = usualAndroid, scheme = 'light', turn = 'portrait') {
  const query = new URLSearchParams({ device, scheme, turn, clock: 'test' });
  const size = [...androids[device].size];
  if (turn === 'landscape') size.reverse();
  const folder = process.env.SCREENSHOTS && join(process.env.SCREENSHOTS, [device, scheme, turn].join('-'));
  const page = await open('AppPath-Views.html?' + query + '#android-home');
  try {
    // Workflows have more screens of their own.
    assert.equal(await page.locator('#items a:not([data-id^=flow-])').count(), screens.length);
    const pictures = new Set();
    for (const [id, title, route] of screens) {
      if (id !== 'android-home') await page.locator(`#items [data-id=${id}]`).click();
      // A preloaded phone can go straight to ready in the click handler.
      await page.waitForURL((url) => url.hash === '#' + id);
      await ready(page);
      assert.equal(await page.locator('#title').innerText(), title);
      assert.equal((await screenOf(page)).split(/[/?]/)[0], route.split('/')[0]);
      // Compose can publish its controls a frame after the route is ready.
      const words = await says(page, headings[id] || title);
      assert(words.length > 1 && words.includes(headings[id] || title), id + ': ' + words.join(' | '));
      const phone = await page.locator('#phone iframe').evaluate(({ contentWindow: view }) => ({
        size: [view.innerWidth, view.innerHeight],
        scheme: view.document.documentElement.style.colorScheme,
      }));
      assert.deepEqual(phone, { size, scheme }, id);
      pictures.add((await picture(page, folder ? join(folder, id + '.png') : undefined)).toString('base64'));
    }
    assert.equal(pictures.size, screens.length, 'Two screens look the same');
    if (only === 'matrix') await tryControls(page);
  } finally {
    await page.context().close();
  }
}

const checks = {
  screens: checkScreens,

  async filters() {
    const page = await open('AppPath-Views.html#android-search');
    const chosen = async (name) => {
      const words = await says(page, new RegExp('^' + name + ', .*selected'));
      const filters = words.filter((text) => /^(All cards|My collection),/.test(text));
      assert.equal(filters.length, 2);
      assert.deepEqual(
        filters.filter((text) => text.includes('selected')),
        [name + ', tick box, selected'],
      );
    };
    await chosen('All cards');
    await tap(page, /^My collection$/);
    await chosen('My collection');
    await tap(page, /^All cards$/);
    await chosen('All cards');
  },

  async navigation() {
    const page = await open('AppPath-Views.html#android-wishlist');
    const back = page.locator('#phone-bar [data-act=back]');
    await press(page, /^Add cards$/, /^Card search$/);
    await back.click();
    await says(page, /^Night Sky set$/);
    await press(page, /^Edit wishlist$/, /^Cancel, button$/);
    await back.click();
    await says(page, /^Edit wishlist, button$/);
    assert.match(await screenOf(page), /^wishlist\//);
  },

  // These features need Android services. A missing camera, WebView or
  // network should give an explanation and a way back to the collection.
  async offline() {
    const page = await open('AppPath-Views.html#android-home');
    await press(page, /^Scan$/, /^The scanner needs a phone$/);
    await press(page, /^Back$/, /^TCGer$/);
    await press(page, /^Open packs$/, /^Pack Opening Unavailable$/);
    await press(page, /^Done$/, /^TCGer$/);
    await press(page, /^Browse Game Store$/, /^This preview has no network$/);
    await press(page, /^Back$/, /^TCGer$/);
    assert.equal(await screenOf(page), 'home');
  },

  async collection() {
    const page = await open('AppPath-Views.html#android-binders');
    await createBinder(page);
    await press(page, /^Search$/, /^Name or card number, text field$/);
    await type(page, /^Name or card number$/, 'Flame');
    await says(page, /^Add Flame, button$/);
    await press(page, /^Add Flame$/, /^Binder: Parity Binder, button$/);
    await press(page, /^Binder: Parity Binder$/, /^Add Flame, button$/);
    await press(page, /^Binders$/, /^Parity Binder 1 unique/);
    await press(page, /^Parity Binder /, /^Flame, button$/);
    assert((await spoken(page)).includes('Parity Binder'));
    // The APK sheet must leave the edited preview in place.
    await page.click('#apk-open');
    await page.locator('#apk-window').waitFor();
    assert.equal(await page.locator('#apk-phone iframe').count(), 0);
    await page.click('#apk-preview');
    await says(page, /^Flame, button$/);
    assert((await spoken(page)).includes('Parity Binder'));
    await page.click('#phone-bar [data-act=back]');
    await says(page, /^Parity Binder 1 unique/);
    await page.reload();
    await ready(page);
    const words = await says(page, /^First editions/);
    assert(!words.some((word) => word.includes('Parity Binder')), 'An edit survived reload');
  },

  async appearance() {
    const page = await open('AppPath-Views.html?scheme=light&clock=test#android-settings');
    await press(page, /^Appearance /, /^System, tick box, selected$/);
    const clock = () => phoneOf(page).locator('.status-bar time').screenshot();
    const light = await clock();
    await press(page, /^Dark$/, /^Dark, tick box, selected$/);
    const dark = await clock();
    assert(!light.equals(dark), 'The clock background did not follow the app');
    // Changing the phone's appearance should leave the clock alone while the
    // app has its own theme. Check both directions against the matching theme.
    await page.click('#phone-bar [data-act=scheme]');
    await phoneOf(page).locator('html[style*="color-scheme: dark"]').waitFor();
    assert(dark.equals(await clock()), 'Dark app on a light phone lost its clock');
    await press(page, /^Light$/, /^Light, tick box, selected$/);
    assert(light.equals(await clock()), 'Light app on a dark phone lost its clock');
  },

  async settings() {
    const page = await open('AppPath-Views.html#android-more');
    assert.match(page.url(), /device=android/);
    await page.click('#tab-device');
    assert.equal(await page.locator('#model-size').innerText(), '412 × 915 dp');
    assert.equal(await page.locator('#glass').isVisible(), false);
    for (const id of ['transparency', 'contrast', 'option-face'])
      assert.equal(await page.locator('#' + id).isVisible(), false, id);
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
    assert.equal(await page.locator('#model-size').innerText(), '740 × 360 dp');
    await page.locator('label:has(#clock)').click();
    // The app starts again with that time.
    await phoneOf(page)
      .locator('time', { hasText: /^9:4[1-3]$/ })
      .waitFor();
    await ready(page);
    await page.click('#usual');
    assert.equal(await page.locator('#model').inputValue(), 'android');
    await changes('Layout bounds', () => page.locator('label:has(#borders)').click());
    await changes('A colour filter', () => page.selectOption('#filter', 'grey'));
    await page.click('#usual');
    await page.waitForTimeout(700);
    last = await picture(page);
    await changes('An open foldable', () => page.selectOption('#model', 'android-inner'));
    // The app has a rail at the side where there is room.
    await says(page, /^Home/);
    const home = (await layout(page)).filter(({ name }) => /^(?:Home|More)$/.test(name));
    assert(home[1].box[1] - home[0].box[1] > 100, 'The tabs are not in a rail');
    await page.click('#usual');
    await changes('In 3D', async () => {
      await page.click('#look [value="3d"]');
      await page.locator('.device[data-solid]').waitFor();
    });
  },

  // With slow animations the bar of tabs takes a second or more to change.
  async motion() {
    const pictures = async (address) => {
      const page = await open('AppPath-Views.html?slowmo=1' + address + '#android-home');
      const { x, y, width, height } = await page.locator('#phone').boundingBox();
      const clip = { x: x + 20, y: y + height * 0.86, width: width - 40, height: height * 0.1 };
      await tap(page, /^Binders$/);
      const seen = new Set();
      for (let i = 0; i < 12; i++) {
        seen.add((await page.screenshot({ clip })).toString('base64'));
        await page.waitForTimeout(100);
      }
      return seen.size;
    };
    const [moving, still] = await Promise.all([pictures(''), pictures('&motion=reduce')]);
    assert(moving > 3 && still <= 2, `${moving} pictures of a movement, and ${still} without`);
  },

  async language() {
    const [german, turned, tokyo] = await Promise.all([
      open('AppPath-Views.html?locale=de-DE#android-prices'),
      open('AppPath-Views.html?locale=rtl#android-binder'),
      open('AppPath-Views.html?zone=Asia/Tokyo#android-home'),
    ]);
    await says(german, /14,00\s\$/);
    const back = (await layout(turned)).find(({ name }) => name === 'Back');
    assert(back.box[0] > 300, 'Back is still on the left');
    const hour = await phoneOf(tokyo).locator('time').innerText();
    const wanted = new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Tokyo', timeStyle: 'short' });
    assert(Math.abs(parseInt(hour) - parseInt(wanted)) <= 1, hour + ' is not the time in Tokyo');
  },

  async send() {
    const page = await open('AppPath-Views.html#android-home');
    await page.click('#tab-send');
    assert.equal(await page.locator('#place').isVisible(), false);
    await page.fill('#link-text', 'https://example.com/');
    await page.click('#link-form button');
    await page.waitForTimeout(600);
    assert.equal(await screenOf(page), 'home');
    await page.fill('#link-text', 'tcger://search?q=charizard');
    await page.click('#link-form button');
    await says(page, /^Add “charizard” manually/);
    assert.equal(await screenOf(page), 'search');
    await page.fill('#notice-title', 'A new price');
    await page.fill('#notice-link', 'tcger://wishlists');
    await page.click('#notice-form button');
    const notice = phoneOf(page).locator('.notice');
    await notice.getByText('A new price').waitFor();
    // It comes in with a movement.
    await page.waitForTimeout(500);
    await notice.click();
    await notice.waitFor({ state: 'detached' });
    await says(page, /^Night Sky set/);
    assert.equal(await screenOf(page), 'wishlists');
  },

  async network() {
    const page = await open('AppPath-Views.html#android-home');
    await page.click('#tab-network');
    assert.equal(await page.locator('#offline').isVisible(), false);
    await press(page, /^Browse Game Store$/, /network/);
    const request = page.locator('#requests details').first();
    await request.waitFor();
    assert.match(await request.innerText(), /no network/);
    await request.locator('summary').click();
    assert.match(await request.locator('.address').innerText(), /^GET https:\/\//);
  },

  async checks() {
    const page = await open('AppPath-Views.html?text=AXL&device=android-short#android-binders');
    await page.click('#tab-checks');
    const found = page.locator('#findings');
    await found.getByText('“Binders” does not fit and is cut off.').waitFor();
    // A text that is hard to read, and two buttons that are too close.
    const wrong = await page.evaluate(async () => {
      const { checkScreen } = await import(new URL('./lab/views/checks.js', location.href).href);
      const { readSettings } = await import(new URL('./lab/views/settings.js', location.href).href);
      const phone = document.querySelector('#phone iframe').contentWindow;
      const device = phone.AppPathDevice;
      const look = device.look;
      device.look = () => {
        const seen = look();
        const title = seen.texts.find(({ size }) => size > 40);
        const button = (box) => ({ name: 'Near', box, touch: [box[0] - 12, box[1] - 12, 48, 48] });
        return {
          ...seen,
          texts: [{ ...title, colour: 0x22808080 | 0 }],
          touches: [button([20, 300, 24, 24]), button([48, 300, 24, 24])],
        };
      };
      const { items } = checkScreen(phone, readSettings(new URLSearchParams(location.search)));
      device.look = look;
      return items.map(({ kind, text }) => kind + ' ' + text);
    });
    assert(
      wrong.some((text) => /^contrast .*1\.\d:1/.test(text)),
      wrong.join('\n'),
    );
    assert.equal(
      wrong.filter((text) => /^touch “Near” has 38 × 48 dp/.test(text)).length,
      2,
      wrong.join('\n'),
    );
  },

  async components() {
    const page = await open('AppPath-Views.html#android-binders');
    await page.click('#lens [value=components]');
    const row = page.locator('.lens-part', { hasText: 'BinderRow' });
    await row.waitFor();
    assert.match(await row.innerText(), /^BinderRow\n\d+ times/);
    await row.click();
    await page.locator('.lens-code[href]').waitFor();
    assert.match(
      await page.locator('.lens-code').getAttribute('href'),
      /mobile-apps\/android\/app\/src\/main\/java\/.+\.kt#L\d+$/,
    );
  },

  // The same tap goes to every phone.
  async side() {
    const page = await fresh();
    await page.goto(new URL('lab/variants/?view=android-binders&set=light,inner,german', base).href);
    const phones = page.locator('figure');
    for (let i = 0; i < 3; i++)
      await phones.nth(i).and(page.locator('[data-state=ready]')).waitFor({ timeout: 45000 });
    assert.equal(await page.locator('#set [value=offline]').count(), 0);
    const box = await phones.first().locator('iframe').boundingBox();
    await page.mouse.click(box.x + box.width * 0.4, box.y + box.height * 0.25);
    for (let i = 0; i < 3; i++)
      await phones.nth(i).locator('iframe').contentFrame().locator('html[data-screen^=binder]').waitFor();
    await page.selectOption('#view', 'explore');
    await page.locator('#set [value=offline]').waitFor();
  },

  async use() {
    const page = await open('AppPath-Views.html#android-binders');
    await page.click('#tab-device');
    await page.click('#tab-record');
    await page.click('#record');
    await page.locator('#record[data-state=recording]').waitFor();
    const box = await page.locator('#phone').boundingBox();
    await tap(page, /^First editions/);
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
    await page.click('#tab-device');
    await page.click('#tab-code');
    await page.click('#pick');
    await tap(page, /^Filter & sort$/);
    const first = page.locator('#places details').first();
    assert.match(
      await first.locator('a').getAttribute('href'),
      /^https:\/\/github\.com\/ahzs645\/TCGer\/blob\/[0-9a-f]{40}\/mobile-apps\/android\/.+\.(?:kt|xml)#L\d+$/,
    );
  },

  // The phone that you had for the other apps comes back.
  async back() {
    const page = await open('AppPath-Views.html?device=se#uikit-home');
    await page.click('#system [value=Android]');
    await ready(page);
    assert.match(page.url(), /device=android#android-home/);
    await page.click('#system [value=TCGer]');
    await ready(page);
    assert.match(page.url(), /device=se/);
    await page.click('#tab-device');
    assert.equal(await page.locator('#model').inputValue(), 'se');
    assert(await page.locator('#glass').isVisible());
  },
};

try {
  // Keep the longer sweep opt-in. Each phone runs a full copy of Compose.
  const waiting = [];
  if (only === 'matrix') {
    const part = process.argv[3] || '';
    for (const device of Object.keys(androids).filter((name) => name.startsWith(part)))
      for (const scheme of ['light', 'dark'])
        for (const turn of ['portrait', 'landscape'])
          waiting.push([[device, scheme, turn].join(' '), () => checkScreens(device, scheme, turn)]);
  } else {
    for (const [name, check] of Object.entries(checks))
      if (!only || name === only) waiting.push([name, check]);
  }
  assert(waiting.length, 'Unknown Android check: ' + only);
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
