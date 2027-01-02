// The buttons below the phone and the picture that you can keep.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { chromePath } from '../../src/runtimes/web.js';

const base = process.env.PAGES_URL || 'http://127.0.0.1:4173/';
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
});
const errors = [];
async function open(query, options = {}) {
  const context = await browser.newContext({ viewport: { width: 1300, height: 900 }, ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(base + 'AppPath-Views.html' + query);
  await page.locator('#state[data-phase=ready]').waitFor();
  const button = (name) => page.locator('#phone-bar').getByRole('button', { name, exact: true });
  const shown = () =>
    page.locator('#phone-bar button:visible').evaluateAll((all) => all.map((el) => el.ariaLabel));
  return { page, button, shown, close: () => context.close() };
}
const pressed = (button) => button.getAttribute('aria-pressed');
const sizeOf = (file) => {
  const bytes = readFileSync(file);
  assert.equal(bytes.toString('latin1', 1, 4), 'PNG');
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
};

// The phone's own buttons are on its edges, flat and in 3D, where the whole phone is shown.
async function edges() {
  const { page, close } = await open('?device=17-pro#phone-home');
  const button = (name) => page.locator('.device').getByRole('button', { name, exact: true });
  const phone = page.frameLocator('#phone iframe');
  const asleep = () => phone.locator('html[data-power=dims]').waitFor();
  const awake = () => phone.locator('html:not([data-power])').waitFor();
  const body = await page.locator('#phone').boundingBox();
  for (const [name, right] of [
    ['Side button', true],
    ['Camera Control', true],
    ['Volume up', false],
    ['Action button', false],
  ]) {
    const { x, width } = await button(name).boundingBox();
    assert(right ? x > body.x + body.width : x + width < body.x, name);
  }
  await button('Side button').click();
  await asleep();
  // By keyboard too.
  await button('Side button').focus();
  await page.keyboard.press('Enter');
  await awake();
  await button('Volume up').click();
  await phone.getByRole('status', { name: 'Volume 56%' }).waitFor();
  // The Duo has other ones, at other places.
  await page.evaluate(() => (location.hash = 'uikit-home'));
  await page.waitForFunction(() => !document.querySelector('.case-button'));
  await page.goto(base + 'AppPath-Views.html?device=duo&again#phone-home');
  await page.locator('#state[data-phase=ready]').waitFor();
  assert.equal(await button('Action button').count(), 0);
  const [loud, fold] = [await button('Volume up').boundingBox(), await page.locator('#phone').boundingBox()];
  assert(loud.y < fold.y && loud.width > loud.height);
  // In 3D the drawing itself has them.
  await page.goto(base + 'AppPath-Views.html?device=17-pro&look=3d&again#phone-home');
  await page.locator('#state[data-phase=ready]').waitFor();
  await page.waitForFunction(() => window.appPathBent);
  await page.waitForTimeout(600);
  assert.equal(await button('Side button').count(), 0);
  const at = await page.evaluate(() => {
    const { left, top } = document.querySelector('.solid-body').getBoundingClientRect();
    const [x, y] = window.appPathBent.spot('side');
    return [left + x, top + y];
  });
  await page.mouse.move(...at);
  assert.notEqual(await page.locator('#stage').getAttribute('data-button'), null);
  await page.mouse.down();
  await page.mouse.up();
  await asleep();
  await close();
}

async function duo() {
  const { page, button, shown, close } = await open('?device=duo#uikit-home');
  const names = await shown();
  for (const name of ['Closed', 'Partly open', 'Open', 'Show a notification'])
    assert(names.includes(name), name);
  assert(!names.includes('Back'), 'an iPhone has no Back button');
  assert.equal(await pressed(button('Open')), 'true');
  await button('Partly open').click();
  await page.waitForFunction(() => document.querySelector('#hinge').value === '120');
  assert.equal(await pressed(button('Partly open')), 'true');
  assert.equal(await page.locator('#posture [value=partial]').getAttribute('aria-pressed'), 'true');
  // The phone and its buttons do not cover each other.
  const [body, bar] = await Promise.all(
    ['.fold-body', '#phone-bar'].map((selector) => page.locator(selector).boundingBox()),
  );
  assert(body.y + body.height <= bar.y + 1, 'the buttons are below the phone');

  await button('Take a picture').click();
  await page.locator('#shot-save:enabled').waitFor();
  assert.match(
    await page.locator('#shot-name').textContent(),
    /^iPhone Duo partly open \d{4}-\d\d-\d\d at \d\d\.\d\d\.\d\d\.png$/,
  );
  // The app's own colours are in the bent picture.
  const colours = await page.locator('#shot-picture').evaluate(async (img) => {
    await img.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: 200, height: 200 });
    const context = canvas.getContext('2d');
    context.drawImage(img, 0, 0, 200, 200);
    const { data } = context.getImageData(0, 0, 200, 200);
    const seen = new Set();
    for (let i = 0; i < data.length; i += 4) seen.add(data.slice(i, i + 4).join());
    return { seen: seen.size, corner: data[3] };
  });
  assert(colours.seen > 300, `${colours.seen} colours`);
  assert.equal(colours.corner, 0, 'nothing is drawn beside the phone');
  await page.locator('#shot-copy').click();
  await page.waitForFunction(() => document.querySelector('#shot-note').textContent);

  // The fold as a video, with the live phone back where it was.
  await page.getByRole('button', { name: 'Folding' }).click();
  await page.waitForFunction(() => document.querySelector('#shot-note').textContent.startsWith('Making'));
  const [film] = await Promise.all([page.waitForEvent('download'), page.locator('#shot-save').click()]);
  assert.match(film.suggestedFilename(), /^iPhone Duo folding .*\.(mp4|webm)$/);
  assert(readFileSync(await film.path()).length > 50000);
  assert.equal(await page.locator('#hinge').inputValue(), '120');
  await page.getByRole('button', { name: 'Done' }).click();
  await button('Turn the phone').click();
  assert.equal(await page.locator('#turn [value=landscape]').getAttribute('aria-pressed'), 'true');
  await close();
}

async function iphone() {
  const { page, button, shown, close } = await open('#uikit-home');
  assert(!(await shown()).includes('Closed'), 'only a phone that folds can close');
  await button('Take a picture').click();
  await page.locator('#shot-save:enabled').waitFor();
  const keep = async () => {
    const [file] = await Promise.all([page.waitForEvent('download'), page.locator('#shot-save').click()]);
    assert.equal(file.suggestedFilename(), await page.locator('#shot-name').textContent());
    return sizeOf(await file.path());
  };
  const framed = await keep();
  await page.locator('#shot-frame').uncheck();
  await page.waitForFunction(() => document.querySelector('#shot-size').textContent.startsWith('1206'));
  const plain = await keep();
  assert.deepEqual(plain, [1206, 2622]);
  assert(framed[0] > plain[0] && framed[1] > plain[1]);
  await page.getByRole('button', { name: 'Done' }).click();

  await button('Dark appearance').click();
  assert.equal(await page.locator('#scheme [value=dark]').getAttribute('aria-pressed'), 'true');
  await button('Record what you do').click();
  await button('Stop recording').waitFor();
  await page.waitForFunction(() => document.querySelector('#record').dataset.state === 'recording');
  await button('Stop recording').click();
  await page.locator('#panel-record').waitFor();
  await close();
}

async function android() {
  const { page, button, shown, close } = await open('#android-binder');
  const names = await shown();
  assert(names.includes('Back') && names.includes('Show a notification'));
  const text = () =>
    page.evaluate(async () => {
      const { readScreen } = await import(new URL('./lab/atlas/screen.js', location.href).href);
      return readScreen(document.querySelector('#phone iframe').contentDocument)
        .map(({ name }) => name)
        .join('|');
    });
  assert.match(await text(), /Search this binder|Add card/);
  await button('Back').click();
  for (let i = 0; /Add card/.test(await text()); i++) {
    assert(i < 40, 'Back left the binder');
    await page.waitForTimeout(150);
  }
  await close();
}

async function map() {
  const { page, button, close } = await open('?board=1#uikit-home');
  assert(await page.locator('#details #phone-bar').isVisible(), 'the buttons go with the phone');
  await button('Show a notification').click();
  await page.frameLocator('#phone iframe').getByText('This is how a notification looks').waitFor();
  await close();
}

try {
  await Promise.all([duo(), iphone()]);
  await Promise.all([android(), map(), edges()]);
  assert.deepEqual(errors, []);
  console.log('OK phone bar: the edges, Duo, iPhone, Android and the map');
} finally {
  await browser.close();
}
