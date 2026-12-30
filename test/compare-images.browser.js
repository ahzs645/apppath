import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium } from 'playwright-core';
import { chromePath } from '../src/runtimes/web.js';
import { compareImages } from '../scripts/apps/compare-images.js';

test('screenshots score by structure and by changed pixels', async (t) => {
  const browser = await chromium.launch({ executablePath: chromePath() });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 160, height: 160 } });
  const draw = async (left, colour = '#06c') => {
    await page.setContent(
      '<body style="margin:0;background:#fff"><div style="position:absolute;top:40px;left:' +
        left +
        'px;width:80px;height:80px;background:' +
        colour +
        '">',
    );
    return page.screenshot();
  };
  const first = await draw(40);
  const tools = await browser.newPage();
  const same = await compareImages(tools, first, first);
  assert.equal(same.similarity, 1);
  assert.equal(same.changed, 0);
  assert.equal(same.resized, false);
  const moved = await compareImages(tools, first, await draw(48));
  assert(moved.similarity < 0.99);
  // Two strips of 8 by 80 points moved.
  assert.equal(moved.changed, (2 * 8 * 80) / (160 * 160));
  const tinted = await compareImages(tools, first, await draw(40, '#0865cb'));
  assert.equal(tinted.changed, 0);
  assert(tinted.similarity > moved.similarity);
  assert.equal(moved.difference.subarray(1, 4).toString(), 'PNG');
});
