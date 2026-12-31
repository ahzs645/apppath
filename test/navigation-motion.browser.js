import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';
import { chromium, webkit } from 'playwright-core';
import { chromePath } from '../src/runtimes/web.js';

const dir = fileURLToPath(new URL('../scripts/apps/controls/', import.meta.url));
const fixture = `
  import React, { useContext, useState } from 'react';
  import { createRoot } from 'react-dom/client';
  import { flushSync } from 'react-dom';
  import { BackAction, PushedPage } from './navigation.jsx';
  import { installMotion } from './motion.js';
  installMotion(document.documentElement);
  function Back() {
    return <button id="back" data-bar-item={window.bar} onClick={useContext(BackAction)}>Back</button>;
  }
  function Route() {
    const [shown, show] = useState(true);
    return shown ? <PushedPage onBack={() => { ++window.pops; show(false) }}
      underneath={<button id="parent" data-bar-item={window.twin}>Parent</button>}><Back/></PushedPage> : <p id="done">Parent</p>;
  }
  const root = createRoot(document.querySelector('main'));
  let serial = 0;
  window.mount = () => {
    window.pops = 0;
    window.glides = [];
    flushSync(() => root.render(<Route key={++serial}/>));
  };
  // Hold the real animations on their first frame so the test can inspect
  // the handoff without relying on the host's frame rate.
  new MutationObserver(() => {
    for (const page of document.querySelectorAll('.pg-page-front, .pg-page-under')) {
      for (const effect of page.getAnimations()) {
        if (effect.animationName || window.glides.includes(effect)) continue;
        effect.pause();
        effect.currentTime = 0;
        window.glides.push(effect);
      }
    }
  }).observe(document.querySelector('main'), { subtree: true, attributes: true, attributeFilter: ['data-sliding','style'] });
`;

test('a push hands off to one Back or edge action and never replays after Reduce Motion', async (t) => {
  const wk = !!process.env.WEBKIT_PATH;
  const browser = await (wk ? webkit : chromium).launch({
    executablePath: wk ? process.env.WEBKIT_PATH : chromePath(),
  });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 402, height: 330 }, reducedMotion: 'no-preference' });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/*', (route) => route.abort());
  await page.setContent(`<!doctype html><style>
    ${readFileSync(dir + 'controls.css', 'utf8')}
    body { margin: 0 } main { display:flex; height:330px }
    .pg-page-front { animation-play-state: paused !important }
    button { margin: 30px 44px; width:80px; height:44px }
  </style><main></main>`);
  const app = buildSync({
    stdin: { contents: fixture, resolveDir: dir, loader: 'jsx' },
    define: { 'process.env.NODE_ENV': '"production"' },
    bundle: true,
    write: false,
  });
  await page.addScriptTag({ content: app.outputFiles[0].text });
  const front = page.locator('.pg-page-front');
  const push = async () => {
    const x = await page.evaluate(() => {
      window.mount();
      const node = document.querySelector('.pg-page-front');
      const motion = node.getAnimations().find((a) => a.animationName === 'pg-forward');
      motion.currentTime = motion.effect.getTiming().duration * 0.25;
      return node.getBoundingClientRect().left;
    });
    assert(x > 50 && x < 240, 'Expected a partially visible push, got ' + x);
    return x;
  };
  const offset = async () => (await front.boundingBox()).x;
  const stationary = async () => {
    await page.locator('[data-enter="false"][data-sliding="false"]').waitFor();
    assert(Math.abs(await offset()) < 0.5);
    assert(await front.evaluate((el) => !el.inert && el.getAnimations().length === 0));
  };
  const handoff = async (x) => {
    await page.waitForFunction(() => window.glides.length === 2);
    assert(Math.abs((await offset()) - x) < 1, 'The first frame of the slide jumped');
    assert(await page.evaluate(() =>
      ['.pg-page-front', '.pg-page-under'].every((sel) => document.querySelector(sel).inert)));
    assert.equal(await page.evaluate(() => window.pops), 0);
  };
  const finish = () => page.evaluate(() => window.glides.forEach((a) => a.finish()));
  const popped = async () => {
    await page.locator('#done').waitFor();
    assert.equal(await page.evaluate(() => window.pops), 1);
  };
  const reduce = (value) => page.emulateMedia({ reducedMotion: value ? 'reduce' : 'no-preference' });

  // Even with a head start from an arriving page, a short swipe must cancel.
  const origin = await push();
  await page.locator('#back').focus();
  await page.mouse.move(7, 205);
  await page.mouse.down();
  await page.mouse.move(37, 205, { steps: 3 });
  await page.locator('[data-sliding=true]').waitFor();
  assert(Math.abs((await offset()) - origin - 30) < 1);
  assert(await front.evaluate((el) => el.inert));
  await page.mouse.up();
  await handoff(origin + 30);
  await finish();
  await stationary();
  assert.equal(await page.evaluate(() => document.activeElement.id), 'back');
  assert.equal(await page.evaluate(() => window.pops), 0);

  // A fully open page still accepts a normal edge pop.
  await page.evaluate(() => { window.glides = []; });
  await page.mouse.move(7, 205);
  await page.mouse.down();
  await page.mouse.move(256, 205, { steps: 5 });
  await page.mouse.up();
  await handoff(249);
  await finish();
  await popped();

  // The Back button keeps its place while the page follows the finger, also
  // when the page below has one, and the real one comes back when it cancels.
  for (const twin of [undefined, 'back']) {
    await page.evaluate((value) => {
      window.bar = 'back';
      window.twin = value;
      window.mount();
      document.querySelector('.pg-page-front').getAnimations().forEach((a) => a.finish());
    }, twin);
    await stationary();
    const place = await page.locator('#back').boundingBox();
    await page.mouse.move(7, 205);
    await page.mouse.down();
    await page.mouse.move(57, 205, { steps: 3 });
    const still = page.locator('.pg-back-still');
    await still.waitFor();
    assert(Math.abs((await offset()) - 50) < 1);
    const kept = await still.boundingBox();
    assert(Math.abs(kept.x - place.x) < 1 && Math.abs(kept.y - place.y) < 1, 'The Back button moved');
    for (const id of twin ? ['back', 'parent'] : ['back'])
      assert.equal(await page.locator('#' + id).evaluate((el) => getComputedStyle(el).opacity), '0');
    // Held still first, so that the release is not a flick.
    await page.mouse.move(27, 205, { steps: 3 });
    await page.mouse.up();
    await page.waitForFunction(() => window.glides.length === 2);
    await finish();
    await stationary();
    assert.equal(await still.count(), 0);
    assert.equal(await page.locator('#back').evaluate((el) => getComputedStyle(el).opacity), '1');
  }
  await page.evaluate(() => { window.bar = window.twin = undefined; });

  const interrupted = await push();
  await page.locator('#back').click();
  await handoff(interrupted);
  await reduce(true);
  await popped();

  // Starting with reduced motion, or enabling it during admission,
  // must not schedule a new push when the preference returns to normal.
  await page.evaluate(() => window.mount());
  await stationary();
  await reduce(false);
  await stationary();
  await push();
  await reduce(true);
  await stationary();
  await reduce(false);
  await stationary();
  await page.locator('#back').press('Enter');
  await handoff(0);
  await finish();
  await popped();
  assert.deepEqual(errors, []);
});
