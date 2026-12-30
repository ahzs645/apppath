// Sample the actual UIKitWeb app on the browser animation timeline. Freeze
// only the two admission animations in this test page so a slow renderer can
// measure the same fractions as a fast one. Pointer and key actions remain real.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium, webkit } from 'playwright-core';
import { chromePath } from '../../src/runtimes/web.js';
import { profiles, springStep } from './controls/motion.js';

const wk = process.argv.includes('--webkit');
const base = new URL('lab/pgmaps-uikit/?page=results', process.env.PAGES_URL || 'http://127.0.0.1:4677/');
const out = process.env.MOTION_OUT || 'dist/motion/' + (wk ? 'webkit' : 'chromium');
mkdirSync(out, { recursive: true });
const browser = await (wk ? webkit : chromium).launch({
  ...(wk
    ? { executablePath: process.env.WEBKIT_PATH }
    : {
        executablePath: chromePath(),
        args: ['--enable-unsafe-swiftshader', '--mute-audio'],
        ignoreDefaultArgs: ['--hide-scrollbars'],
      }),
  ...(process.env.LAB_PROXY
    ? { proxy: { server: process.env.LAB_PROXY, bypass: 'localhost,127.0.0.1' } }
    : {}),
});
const page = await browser.newPage({
  viewport: { width: 402, height: 874 },
  colorScheme: 'light',
  permissions: [],
});
page.setDefaultTimeout(210000);
const errors = [],
  report = {};
page.on('pageerror', (error) => errors.push(error.message));
page.on('dialog', (d) => {
  errors.push(d.type());
  void d.dismiss();
});
await page.addInitScript(() => {
  document.addEventListener(
    'DOMContentLoaded',
    () => {
      const style = document.createElement('style');
      style.textContent = '.pg-sheet,.ap-keyboard{animation-play-state:paused!important}';
      document.head.appendChild(style);
      // The sheet adjusts to the keyboard on a second animation. Keep
      // these clocks together when seeking, even on a slow compositor.
      new MutationObserver(() => {
        if (!document.documentElement.dataset.typing) return;
        const layer = document.querySelector('.pg-sheet-layer');
        const transition = layer?.getAnimations().find((a) => a.transitionProperty === 'bottom');
        if (transition) {
          transition.pause();
          window.panelLift = transition;
        }
      }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-typing'] });
    },
    { once: true },
  );
});
const shot = (name) => page.screenshot({ path: out + '/' + name + '.png' });
const panel = page.locator('.pg-sheet[aria-label="Explorer"]');
const keyboard = page.locator('.ap-keyboard');
const search = panel.locator('input').first();
async function measure(surface, kind, name) {
  const profile = profiles[kind],
    samples = [];
  await surface.waitFor({ state: 'attached' });
  for (const fraction of [0, 0.12, 0.24, 0.5, 0.75, 1]) {
    const measurement = await surface.evaluate(
      (node, { name, fraction }) => {
        const effect = node.getAnimations().find((a) => a.animationName === name);
        if (!effect) throw Error('Missing ' + name);
        const { duration, easing } = effect.effect.getTiming();
        effect.pause();
        effect.currentTime = duration * fraction;
        if (name === 'ap-key-show') {
          if (!window.panelLift) throw Error('Missing panel adjustment');
          const layer = document.querySelector('.pg-sheet-layer');
          const lifts = layer.getAnimations().filter((a) => a.transitionProperty === 'bottom');
          if (lifts.some((lift) => lift !== window.panelLift))
            throw Error('Keyboard height changed during entrance and restarted the sheet transition');
          window.panelLift.currentTime = duration * fraction;
          const panel = document.querySelector('.pg-sheet').getBoundingClientRect();
          const { y, height } = node.getBoundingClientRect();
          return { y, height, duration, easing, edge: y - panel.bottom, top: panel.top };
        }
        const { y, height } = node.getBoundingClientRect();
        return { y, height, duration, easing };
      },
      { name, fraction },
    );
    assert(Math.abs(measurement.duration - profile.duration) < 1);
    const sample = { fraction, y: measurement.y, height: measurement.height };
    if (kind === 'keyboard') {
      sample.gap = measurement.edge;
      sample.formTop = measurement.top;
      assert(Math.abs(sample.gap) < 1, 'Keyboard gap of ' + sample.gap + 'pt at ' + fraction);
      assert(Math.abs(sample.formTop - 62) < 1, 'Form moved under the status area at ' + fraction);
    }
    samples.push(sample);
    if ([0.12, 0.24, 0.5, 1].includes(fraction)) await shot(kind + '-' + Math.round(100 * fraction));
  }
  const distance = samples[0].y - samples.at(-1).y;
  assert(distance > samples.at(-1).height * 0.95, kind + ' should come from below the phone edge');
  for (const { y, fraction } of samples) {
    const amount = (samples[0].y - y) / distance;
    if (fraction > 0 && fraction < 1)
      assert(
        Math.abs(amount - springStep(profile, (fraction * profile.duration) / 1000)) < 0.015,
        kind + ' trajectory at ' + fraction + ' was ' + amount,
      );
  }
  report[kind] = samples;
  if (kind === 'keyboard') await page.evaluate(() => window.panelLift.finish());
  console.log('OK', kind, samples.map((s) => s.y.toFixed(1)).join(' → '));
  await surface.evaluate(
    (el, name) =>
      el
        .getAnimations()
        .find((a) => a.animationName === name)
        ?.finish(),
    name,
  );
}
async function dismiss(surface, kind) {
  await surface.evaluate((node) => {
    const container = node.closest('.pg-sheet-layer') || node;
    window.exitSeen = false;
    const watch = new MutationObserver(() => {
      if (!container.dataset.closing) return;
      window.exitSeen = {
        inert: container.inert,
        wasMounted: node.isConnected,
        animated: node.getAnimations().some((a) => a.playState === 'running'),
      };
      watch.disconnect();
    });
    watch.observe(container, { attributes: true, attributeFilter: ['data-closing'] });
  });
  await page.keyboard.press('Escape');
  await surface.waitFor({ state: 'hidden', timeout: 30000 });
  const proof = await page.evaluate(() => window.exitSeen);
  assert(
    proof?.inert && proof.wasMounted && proof.animated,
    kind + ' should slide away without taking input ' + JSON.stringify(proof),
  );
  report[kind + 'Exit'] = proof;
}
try {
  await page.goto(base.href, { waitUntil: 'domcontentloaded' });
  await panel.getByText('Food spinner', { exact: true }).waitFor({ state: 'attached' });
  await page.evaluate(() => document.fonts.ready);
  await measure(panel, 'panel', 'pg-show');
  await search.click();
  await keyboard.waitFor({ state: 'visible' });
  await measure(keyboard, 'keyboard', 'ap-key-show');
  if (wk) {
    const sample = keyboard.locator(':scope > .ap-frost[data-source="map"] canvas');
    await sample.waitFor({ state: 'visible' });
    const paint = await sample.evaluate((node) => {
      const match = getComputedStyle(node).filter.match(/#([\w-]+)/);
      const frost = match && document.getElementById(match[1])?.querySelector('feGaussianBlur');
      return { width: node.width, blur: Number(frost?.getAttribute('stdDeviation')) };
    });
    assert.deepEqual(paint, { width: 402, blur: 22 });
    report.keyboardBackdrop = paint;
    await shot('keyboard-settled');
  }
  await keyboard.locator('[data-key="p"]').click();
  assert.equal((await search.inputValue()).toLowerCase(), 'p');
  await dismiss(keyboard, 'keyboard');
  if (wk) await keyboard.locator(':scope > .ap-frost').waitFor({ state: 'detached' });
  assert(await panel.isVisible());
  await dismiss(panel, 'panel');
  assert(!(await page.locator('#mobile').evaluate((el) => el.inert)));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page
    .getByLabel(/Explorer\. .*results/)
    .first()
    .click();
  await panel.waitFor();
  assert.equal(await panel.evaluate((node) => node.getAnimations().length), 0);
  await search.click();
  await keyboard.waitFor();
  assert.equal(await keyboard.evaluate((node) => node.getAnimations().length), 0);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  const replays = await page.evaluate(
    () =>
      document
        .getAnimations()
        .filter((a) => ['ap-key-show', 'pg-show', 'pg-dim-in'].includes(a.animationName)).length,
  );
  assert.equal(replays, 0, 'A visible screen replayed its entrance on a preference change');
  report.replayedEntrances = replays;
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.keyboard.press('Escape');
  await keyboard.waitFor({ state: 'hidden' });
  report.reducedMotion = true;
  assert.deepEqual(errors, []);
  console.log('OK presentation and dismissal, keyboard input, Reduce Motion');
} catch (error) {
  await shot('failure').catch(() => {});
  throw error;
} finally {
  writeFileSync(out + '/motion.json', JSON.stringify({ report, errors }, null, 2) + '\n');
  await browser.close();
}
