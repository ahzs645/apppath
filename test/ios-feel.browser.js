// Real pointer input against the shipped sheet, tab bar and alert modules.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';
import { chromium, webkit } from 'playwright-core';
import { chromePath } from '../src/runtimes/web.js';

const dir = fileURLToPath(new URL('../scripts/apps/controls/', import.meta.url));
const css = ['material', 'device', 'presentation', 'controls'].map((name) =>
  readFileSync(dir + name + '.css', 'utf8'),
);
const script = buildSync({
  stdin: {
    resolveDir: dir,
    loader: 'jsx',
    contents: `
      import React from 'react';
      import { createRoot } from 'react-dom/client';
      import { installMotion } from './motion.js';
      import { installMaterials } from './material.js';
      import { tabBar } from './tabbar.js';
      import { presentAlert } from './alert.js';
      import { MapSheet } from './sheet.jsx';
      installMotion(document.documentElement);
      installMaterials();
      window.appPathUIKit = { detentHeight: (value) => value };
      window.dismissed = 0;
      window.showSheet = (locked) => createRoot(document.getElementById('mobile')).render(
        <MapSheet close={() => window.dismissed++} group={{ props: { children: null, modifiers: [
          { name: 'presentationDetents', args: [[{ height: 300 }, { height: 600 }]] },
          { name: 'interactiveDismissDisabled', args: [locked] },
        ] } }} />);
      window.showTabs = () => {
        const bar = tabBar(['home', 'collections', 'settings'].map((id) => ({ id, title: id })),
          (id) => bar.update(id), 'Sample');
        document.body.append(bar.root);
        bar.update('home');
      };
      window.pressed = [];
      window.showAlert = () => presentAlert('Remove?', 'Sample', [
        { text: 'Cancel', style: 'cancel' }, { text: 'Remove', onPress: () => window.pressed.push('Remove') }]);
    `,
  },
  bundle: true,
  write: false,
  format: 'iife',
  jsx: 'automatic',
  nodePaths: [fileURLToPath(new URL('../node_modules', import.meta.url))],
  define: { 'process.env.NODE_ENV': '"production"' },
}).outputFiles[0].text;

async function open(t, reducedMotion = 'no-preference') {
  const wk = !!process.env.WEBKIT_PATH;
  const browser = await (wk ? webkit : chromium).launch({
    executablePath: wk ? process.env.WEBKIT_PATH : chromePath(),
  });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 402, height: 874 }, reducedMotion, offline: true });
  page.errors = [];
  page.on('pageerror', (error) => page.errors.push(error.message));
  await page.setContent(
    '<!doctype html><html data-device="sample"><style>' + css.join('\n') + '</style><div id="mobile"></div>',
  );
  await page.addScriptTag({ content: script });
  return page;
}
const middle = ({ x, width }) => x + width / 2;

test('a sheet resists past its limits and springs back to the detent', async (t) => {
  const page = await open(t);
  await page.evaluate(() => window.showSheet(true));
  const sheet = page.locator('.pg-sheet');
  await page.waitForFunction(() => !document.querySelector('.pg-sheet').dataset.entering);
  const height = async () => (await sheet.boundingBox()).height;
  const pull = async (distance) => {
    const grip = await sheet.locator('.pg-handle').boundingBox();
    await page.mouse.move(201, grip.y + 12);
    await page.mouse.down();
    await page.mouse.move(201, grip.y + 12 - distance / 2);
    await page.mouse.move(201, grip.y + 12 - distance);
    const pulled = await height();
    await page.waitForTimeout(150);
    await page.mouse.up();
    await page.waitForTimeout(650);
    return pulled;
  };
  // A locked sheet gives a little below its smallest detent but stays open.
  const low = await pull(-120);
  assert(low < 299 && low > 200, 'pulled down to ' + low);
  assert(Math.abs((await height()) - 300) < 1);
  assert.equal(await page.evaluate(() => window.dismissed), 0);
  await sheet.locator('.pg-handle').press('End');
  await page.waitForTimeout(650);
  const high = await pull(150);
  assert(high > 620 && high < 750, 'pulled up to ' + high);
  assert(Math.abs((await height()) - 600) < 1);
  assert.deepEqual(page.errors, []);
});

test('the raised tab lens stays under the finger, stretches and recovers', async (t) => {
  const page = await open(t);
  await page.evaluate(() => window.showTabs());
  const lens = page.locator('.ap-tab-lens');
  const buttons = page.locator('.ap-tab-track button');
  const boxes = [];
  for (let i = 0; i < 3; i++) {
    const box = await buttons.nth(i).boundingBox();
    boxes.push(box);
    await page.mouse.move(middle(box), box.y + 20);
    await page.mouse.down();
    await page.waitForTimeout(350);
    // The glass layer keeps the raised lens centred, so test the two together.
    assert.equal(await page.locator('.ap-tabs').getAttribute('data-ios-aperture'), 'true');
    assert(Math.abs(middle(await lens.boundingBox()) - middle(box)) < 1, 'lens drifted on tab ' + i);
    await page.mouse.up();
    await page.waitForTimeout(450);
  }
  await page.mouse.move(middle(boxes[2]), boxes[2].y + 20);
  await page.mouse.down();
  await page.waitForTimeout(350);
  const still = (await lens.boundingBox()).width;
  let widest = 0;
  // To the middle tab, however wide the bar is.
  const step = (middle(boxes[2]) - middle(boxes[1])) / 10;
  for (let i = 1; i <= 10; i++) {
    await page.mouse.move(middle(boxes[2]) - i * step, boxes[2].y + 20);
    await page.waitForTimeout(16);
    widest = Math.max(widest, (await lens.boundingBox()).width);
  }
  assert(widest > still + 1, 'width ' + still + ' became ' + widest);
  await page.waitForTimeout(400);
  assert(Math.abs((await lens.boundingBox()).width - still) < 0.5);
  await page.mouse.up();
  await page.waitForTimeout(500);
  assert.equal(await buttons.nth(1).getAttribute('aria-selected'), 'true');
  assert.deepEqual(page.errors, []);
});

for (const reduced of [false, true])
  test('a dismissed alert acts at once and ' + (reduced ? 'disappears' : 'shrinks away'), async (t) => {
    const page = await open(t, reduced ? 'reduce' : 'no-preference');
    await page.evaluate(() => window.showAlert());
    const alert = page.getByRole('alertdialog');
    await alert.waitFor();
    const state = await page.evaluate(() => {
      [...document.querySelectorAll('.ap-alert button')].find((b) => b.textContent === 'Remove').click();
      const copy = document.querySelector('[data-leaving]');
      return {
        pressed: window.pressed,
        open: document.querySelectorAll('dialog[open]').length,
        copy: copy && { inert: copy.inert, hidden: copy.ariaHidden, moving: copy.getAnimations().length },
      };
    });
    assert.deepEqual(state.pressed, ['Remove']);
    assert.equal(state.open, 0);
    if (reduced) assert.equal(state.copy, null);
    else {
      assert.equal(state.copy.inert, true);
      assert.equal(state.copy.hidden, 'true');
      assert(state.copy.moving > 0);
    }
    assert.equal(await alert.count(), 0);
    await page.waitForFunction(() => !document.querySelector('[data-leaving]'));
    assert.deepEqual(page.errors, []);
  });
