import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { chromePath } from '../src/runtimes/web.js';

test('Map information loses its label without moving the icon or widening the hit target', async (t) => {
  const source = readFileSync(new URL('../scripts/apps/controls/credit-motion.js', import.meta.url));
  const browser = await chromium.launch({ executablePath: chromePath() });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 402, height: 874 } });
  for (const reducedMotion of ['no-preference', 'reduce']) {
    await page.emulateMedia({ reducedMotion });
    await page.setContent(`
      <style>
        div { position: relative; display: flex; box-sizing: border-box; align-items: center }
        #mobile { position: absolute; top: 64px; right: 12px }
        #label { width: 112px }
        #icon { width: 48px; height: 48px }
      </style>
      <div id="mobile"><div role="button" aria-label="Map information">
        <div data-testid="glass"><div id="label">© Credits</div><div id="icon">ⓘ</div></div>
      </div></div>`);
    const state = await page.evaluate(
      async (url) => {
        const { withCreditMotion } = await import(url);
        const button = document.querySelector('[role=button]');
        const glass = button.firstElementChild;
        const label = glass.firstElementChild;
        const icon = glass.lastElementChild;
        const layout = withCreditMotion({ configureNext() {} });
        const config = { duration: 240, update: { type: 'easeInEaseOut' }, delete: { property: 'opacity' } };
        // The legend calls configureNext too. No deletion means no animation.
        layout.configureNext(config);
        const standalone = glass.getAnimations({ subtree: true }).length;
        layout.configureNext(config);
        label.remove();
        await Promise.resolve();
        const motions = glass.getAnimations({ subtree: true });
        for (const animation of motions) {
          animation.pause();
          animation.currentTime = 120;
        }
        const during = {
          right: glass.getBoundingClientRect().right,
          icon: icon.getBoundingClientRect().left,
          hit: button.contains(document.elementFromPoint(365, 88)),
          extraHit: button.contains(document.elementFromPoint(310, 88)),
          width: glass.offsetWidth,
          opacity: label.isConnected ? Number(getComputedStyle(label).opacity) : 0,
        };
        for (const animation of motions) animation.finish();
        return { standalone, animations: motions.length, during };
      },
      'data:text/javascript;base64,' + source.toString('base64'),
    );
    const animate = reducedMotion === 'no-preference';
    assert.equal(state.standalone, 0);
    assert.equal(state.animations, animate ? 2 : 0);
    assert.deepEqual(state.during, {
      right: 390,
      icon: 342,
      hit: true,
      extraHit: false,
      width: animate ? 104 : 48,
      opacity: animate ? 0.5 : 0,
    });
    await page.locator('#label').waitFor({ state: 'detached' });
    assert.equal(await page.getByTestId('glass').evaluate((el) => el.offsetWidth), 48);
  }
});
