// Exercise both UIKitWeb input and the pixels the compositor actually produced.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { chromePath } from '../../src/runtimes/web.js';

const base = new URL('lab/pgmaps-uikit/', process.env.PAGES_URL || 'http://127.0.0.1:4677/');
const out = process.env.MATERIAL_OUT || 'dist/material';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ['--enable-unsafe-swiftshader'],
  ...(process.env.LAB_PROXY
    ? { proxy: { server: process.env.LAB_PROXY, bypass: '127.0.0.1,localhost' } }
    : {}),
});
const errors = [];
const page = await browser.newPage({ viewport: { width: 402, height: 874 }, hasTouch: true });
const scale = Number(process.env.PGMAPS_TEST_SCALE || 1);
assert(scale >= 1 && scale <= 6);
page.setDefaultTimeout(60000 * scale);
page.on('pageerror', (error) => errors.push(error.message));
const pause = (ms = 350) => page.waitForTimeout(ms);
const save = async (name, clip) => {
  await pause();
  return page.screenshot({ path: out + '/' + name + '.png', clip });
};
const track = page.getByRole('tablist', { name: 'Map sections' });
const lens = track.locator('[data-ios-material=lens]');
const selected = (name) => page.getByTestId('current-' + name).waitFor();
const style = (el, property) => el.evaluate((e, prop) => getComputedStyle(e)[prop], property);
const middle = async (el) => {
  const r = await el.boundingBox();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
};

async function tabs() {
  await page.goto(base + '?page=maps', { waitUntil: 'domcontentloaded' });
  await selected('maps');
  await track.locator('[data-ios-material=bar][data-ios-sampled=true]').waitFor();
  const bar = await track.boundingBox();
  assert.equal(bar.height, 64);
  assert.equal(bar.y, 790);
  const resting = await lens.boundingBox();
  // Full-width iPhone bars have a five-point rim around the selector.
  assert.equal(resting.height, 54);
  assert.equal(resting.y, 795);
  assert.equal(resting.width, 98.5);
  await save('maps');
  const session = await page.context().newCDPSession(page);
  const send = (type, ...touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
  const maps = await middle(track.getByRole('tab', { name: 'Maps', exact: true }));
  const saved = await middle(track.getByRole('tab', { name: 'Saved', exact: true }));
  await send('touchStart', maps);
  await save('hold');
  const raised = await lens.boundingBox();
  assert(raised.height > resting.height + 7);
  assert.match(await style(lens, 'backdropFilter'), /url\(/);
  const between = { x: maps.x + (saved.x - maps.x) * 0.72, y: maps.y - 6 };
  await send('touchMove', between);
  await save('slide');
  await selected('maps');
  assert(Math.abs((await middle(lens)).x - between.x) < 2, 'Lens must follow the finger between tabs');
  await send('touchEnd');
  await selected('saved');
  await save('saved');
  assert.equal(await style(lens, 'backdropFilter'), 'none');
  await send('touchStart', saved);
  await send('touchMove', { x: maps.x, y: 600 });
  await send('touchEnd');
  await selected('saved');
  await session.detach();
  await track.getByRole('tab', { name: 'Saved', exact: true }).press('ArrowLeft');
  await selected('maps');
  // A filled icon can replace its outline during pointerdown. The button
  // must remain the target even if its old SVG paths are detached.
  await track.getByRole('tab', { name: 'Field', exact: true }).click();
  await selected('field');
  const hits = await track.getByRole('tab').evaluateAll((nodes) =>
    nodes.map((node) => {
      const box = node.getBoundingClientRect();
      return document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2) === node;
    }),
  );
  assert.deepEqual(hits, [true, true, true, true]);
  const explore = await middle(track.getByRole('tab', { name: 'Explore', exact: true }));
  await page.mouse.click(explore.x, explore.y);
  await selected('explore');
  await page.mouse.click(maps.x, maps.y);
  await selected('maps');
  await page.setViewportSize({ width: 320, height: 640 });
  await save('compact');
  assert.equal((await track.boundingBox()).width, 280);
  await page.setViewportSize({ width: 402, height: 874 });
  for (const colorScheme of ['dark', 'light']) {
    await page.emulateMedia({ colorScheme });
    await page.locator('.pg-tabs[data-appearance="' + colorScheme + '"]').waitFor();
    await save('maps-' + colorScheme);
  }
  console.log(
    'OK UIKitWeb tap track, touch hold, continuous slide, cancel, release, keyboard and compact width',
  );
}

// A synthetic background gives exact colour targets on every run. Diagonal
// stripes expose vertical as well as horizontal sampling errors at the rim.
async function samples() {
  const count = () => page.locator('filter[id^="apppath-glass-"]').count();
  const before = await count();
  await page.evaluate(() => {
    const root = document.createElement('div');
    root.id = 'materials-test';
    root.dataset.appearance = 'light';
    root.style.cssText = 'position:fixed;inset:0;z-index:2147483646;background:white;';
    root.innerHTML =
      '<div id="stripes" style="position:absolute;inset:118px 0 0;background:repeating-linear-gradient(135deg,#007aff 0 13px,#ffcc00 13px 26px,#fc3158 26px 39px,#34c759 39px 52px)"></div>';
    function surface(type, top, height) {
      const el = document.createElement('div');
      el.dataset.iosMaterial = type;
      el.style.cssText =
        'position:absolute;left:21px;width:360px;border-radius:32px;top:' +
        top +
        'px;height:' +
        height +
        'px;';
      root.append(el);
      return el;
    }
    const plate = surface('bar', 28, 64);
    plate.innerHTML =
      '<span data-ios-material="lens" data-held="false" style="position:absolute;top:4px;left:92px;width:88px;height:56px;border-radius:28px"></span>';
    surface('regular', 152, 60).dataset.iosInteractive = 'true';
    surface('clear', 238, 60);
    surface('sheet', 324, 180).style.borderRadius = '32px 32px 0 0';
    const tabs = window.AppPathDevice.tabBar(
      [
        { id: 'home', title: 'Home' },
        { id: 'collections', title: 'Binders' },
        { id: 'settings', title: 'Settings' },
      ],
      (id) => tabs.update(id),
      'Sample',
    );
    tabs.update('home');
    root.append(tabs.root);
    document.body.append(root);
  });
  const scene = page.locator('#materials-test');
  const sample = scene.locator('[data-ios-material=regular][data-ios-interactive=true]');
  await scene.locator('[data-ios-material=sheet][data-ios-sampled=true]').waitFor();
  const clip = { x: 0, y: 0, width: 402, height: 504 };
  const capture = async (name) => {
    const png = await save(name, clip);
    return page.evaluate(async (data) => {
      const raw = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([raw], { type: 'image/png' }));
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(bitmap, 0, 0);
      bitmap.close();
      const pixels = (x, y, w = 1) => {
        const row = ctx.getImageData(x, y, w, 1).data;
        return Array.from(row).filter((_, i) => i % 4 !== 3);
      };
      return {
        plate: pixels(245, 58),
        selected: pixels(152, 58),
        rim: pixels(64, 154, 274),
        middle: pixels(64, 182, 274),
        clear: pixels(64, 268, 274),
        sheet: pixels(64, 384, 274),
      };
    }, png.toString('base64'));
  };
  const mean = (a) => a.reduce((sum, n) => sum + n, 0) / a.length;
  const delta = (a, b) => mean(a.map((n, i) => Math.abs(n - b[i])));
  const variation = (a) => {
    const avg = mean(a);
    return Math.sqrt(mean(a.map((n) => (n - avg) ** 2)));
  };
  const light = await capture('light');
  // Change only refraction. The middle retains its frost, while points
  // along the shoulder must be sampled from different background pixels.
  const displacements = page.locator('filter[id^="apppath-glass-"] feDisplacementMap');
  await displacements.evaluateAll((nodes) => nodes.forEach((e) => e.setAttribute('scale', '0')));
  const flat = await capture('undistorted');
  await displacements.evaluateAll((nodes) => nodes.forEach((e) => e.setAttribute('scale', '32')));
  await scene.locator('#stripes').evaluate((el) => (el.style.backgroundPosition = '23px 0'));
  const moved = await capture('moved');
  await scene.evaluate((el) => (el.dataset.appearance = 'dark'));
  const dark = await capture('dark');
  const values = {
    plate: light.plate,
    selected: light.selected,
    darkPlate: dark.plate,
    darkSelected: dark.selected,
    rimDelta: delta(light.rim, flat.rim),
    middleDelta: delta(light.middle, flat.middle),
    movement: delta(light.middle, moved.middle),
    edge: variation(light.rim),
    regular: variation(light.middle),
    clear: variation(light.clear),
    sheet: variation(light.sheet),
  };
  writeFileSync(out + '/samples.json', JSON.stringify(values, null, 2));
  console.log(values);
  assert(Math.abs(mean(light.plate) - 252) < 4);
  assert(Math.abs(mean(light.selected) - 233) < 5);
  assert(mean(dark.plate) < 95 && mean(dark.selected) > mean(dark.plate) + 12);
  assert(values.rimDelta > 10 && values.middleDelta < 1);
  assert(values.movement > 5 && values.edge > values.regular && values.clear > values.regular * 2);
  assert(values.sheet < values.regular);
  await scene.evaluate((el) => (el.dataset.appearance = 'light'));
  const nested = scene.getByRole('navigation', { name: 'Sample' });
  const settings = await middle(nested.getByRole('tab', { name: 'Settings', exact: true }));
  await page.mouse.move(settings.x, settings.y);
  await page.mouse.down();
  await save('nested');
  assert.equal(await nested.getAttribute('data-ios-aperture'), 'true');
  assert(Math.abs((await middle(nested.locator('[data-ios-material=lens]'))).x - settings.x) < 2);
  await page.mouse.up();
  assert.equal(await nested.getAttribute('data-ios-aperture'), null);
  assert.equal(await nested.getByRole('tab', { name: 'Settings' }).getAttribute('aria-selected'), 'true');
  await page.mouse.move(90, 175);
  await page.mouse.down();
  // A fixed delay can expire before a loaded compositor draws its first
  // frame. Wait for the actual press animation and verify the final scale.
  await sample.evaluate(async (el) => {
    await Promise.all(el.getAnimations().filter((a) => a.transitionProperty === 'scale').map((a) => a.finished));
  });
  assert.equal(await sample.getAttribute('data-ios-pressed'), 'true');
  assert(Math.abs((await sample.boundingBox()).width - 360 * 1.075) < 1);
  await page.mouse.up();
  assert.equal(await sample.getAttribute('data-ios-pressed'), null);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.mouse.down();
  assert.equal(await sample.getAttribute('data-ios-pressed'), 'true');
  assert.equal(await sample.evaluate((el) => el.getAnimations().some((a) => a.transitionProperty === 'scale')), false);
  assert.equal((await sample.boundingBox()).width, 360);
  await page.mouse.up();
  // The long PGMaps province and network band menus share the texture
  // budget of the map legend. Resizing must release and recreate the lens.
  await scene.evaluate((root) => {
    const list = document.createElement('div');
    list.className = 'ap-choice-list';
    list.dataset.iosMaterial = 'regular';
    list.style.cssText = 'width:280px;height:860px;top:0;left:0;border-radius:29px';
    root.append(list);
  });
  const list = scene.locator('.ap-choice-list');
  await scene.locator('.ap-choice-list[data-ios-sampled=true]').waitFor();
  assert.match(await style(list, 'backdropFilter'), /url\(/);
  await list.evaluate((el) => (el.style.width = '320px'));
  await page.waitForFunction(() => !document.querySelector('.ap-choice-list')?.dataset.iosSampled);
  assert.doesNotMatch(await style(list, 'backdropFilter'), /url\(/);
  await list.evaluate((el) => (el.style.width = '228px'));
  await scene.locator('.ap-choice-list[data-ios-sampled=true]').waitFor();
  await page.emulateMedia({ forcedColors: 'active' });
  await pause();
  assert.equal(await style(sample, 'backdropFilter'), 'none');
  assert.equal(await count(), 0);
  await page.emulateMedia({ forcedColors: 'none', reducedMotion: 'no-preference' });
  await pause();
  await scene.evaluate((el) => el.remove());
  await pause();
  assert.equal(await count(), before);
  console.log(
    'OK light and dark, refraction, live movement, clear vs regular glass, touch feedback, reduced motion, forced colours, filter cleanup',
  );
}

try {
  await tabs();
  await samples();
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
