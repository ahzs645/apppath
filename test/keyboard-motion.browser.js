import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';
import { chromium, webkit } from 'playwright-core';
import { chromePath } from '../src/runtimes/web.js';

const dir = fileURLToPath(new URL('../scripts/apps/controls/', import.meta.url));

test('refocusing during keyboard dismissal preserves the sheet edge and respects Reduce Motion', async (t) => {
  const wk = !!process.env.WEBKIT_PATH;
  const browser = await (wk ? webkit : chromium).launch({
    executablePath: wk ? process.env.WEBKIT_PATH : chromePath(),
  });
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: { width: 402, height: 874 },
    reducedMotion: 'reduce',
    offline: true,
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setContent(`<!doctype html><html data-device="sample"><style>
    ${readFileSync(dir + 'controls.css', 'utf8')}
    ${readFileSync(dir + 'keyboard.css', 'utf8')}
    .pg-sheet { height:812px; --pg-reserve:62px; }
  </style><div class="pg-sheet-layer"><div class="pg-sheet"><input type="search"></div></div>`);
  const { outputFiles } = buildSync({
    stdin: {
      resolveDir: dir,
      contents: `
        import { installMotion } from './motion.js';
        import { attachKeyboard } from './keyboard.js';
        installMotion(document.documentElement);
        window.keyboard = attachKeyboard(true);
      `,
    },
    bundle: true,
    write: false,
  });
  await page.addScriptTag({ content: outputFiles[0].text });
  await page.locator('input').click();
  const panel = page.locator('.ap-keyboard');
  await panel.waitFor();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const result = await panel.evaluate((element) => {
    const layer = document.querySelector('.pg-sheet-layer');
    const read = () => {
      const y = element.getBoundingClientRect().y;
      return { y, gap: y - layer.getBoundingClientRect().bottom, inert: element.inert };
    };
    const seek = (fraction) => {
      const animations = [...element.getAnimations(), ...layer.getAnimations()];
      for (const a of animations) {
        a.pause();
        a.currentTime = fraction * a.effect.getTiming().duration;
      }
      return read();
    };
    const replays = element.getAnimations().length;
    window.keyboard.dismiss();
    const before = seek(0.25);
    window.keyboard.show(document.querySelector('input'));
    const after = read();
    const middle = seek(0.25);
    return { replays, before, after, middle };
  });
  const { replays, before, after, middle } = result;
  assert.equal(replays, 0);
  assert(before.inert && !after.inert);
  assert(before.y > 700 && before.y < 800);
  assert(Math.abs(before.y - after.y) < 1, JSON.stringify(result));
  assert(middle.y < after.y && middle.y > 546);
  for (const sample of [before, after, middle]) assert(Math.abs(sample.gap) < 1, JSON.stringify(result));

  // Turning on Reduce Motion should settle both layers even during a reversal.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForFunction(
    () => !document.getAnimations().length && !window.keyboard.element.dataset.entering,
  );
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  assert.equal(await panel.evaluate((el) => el.getAnimations().length), 0);
  assert(Math.abs((await panel.boundingBox()).y - 545.5) < 1);
  await panel.locator('[data-key="p"]').click();
  assert.equal(await page.locator('input').inputValue(), 'p');
  await page.keyboard.press('Escape');
  await panel.waitFor({ state: 'hidden' });
  assert.deepEqual(errors, []);
});
