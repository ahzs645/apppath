import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';
import { chromium, webkit } from 'playwright-core';
import { chromePath } from '../src/runtimes/web.js';

const dir = fileURLToPath(new URL('../scripts/apps/controls/', import.meta.url));
const css = ['material', 'inset', 'glass-optics'].map((name) => readFileSync(dir + name + '.css', 'utf8'));

// No network, fonts, or map required. A neutral paper and monochrome ruler
// make it possible to separate edge lighting from coloured refraction.
test('glass reflects at the rim, leaves the centre clear and respects accessibility settings', async (t) => {
  const wk = !!process.env.WEBKIT_PATH;
  const browser = await (wk ? webkit : chromium).launch({
    executablePath: wk ? process.env.WEBKIT_PATH : chromePath(),
  });
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: { width: 300, height: 134 },
    deviceScaleFactor: 3,
    reducedMotion: 'reduce',
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/*', (route) => route.abort());
  await page.setContent(`<!doctype html><html data-device="pgmaps" data-appearance="light">
    <style>${css.join('\n')}
      body { margin: 0; background: #e1e6df }
      #ruler { position:absolute; inset:66px 0 0; background:repeating-linear-gradient(134deg,#202020 0 9px,#efefef 9px 18px) }
      .surface { position:absolute; left:12px; top:12px; width:48px; height:48px; border-radius:24px }
      #nav { left:84px }
      #lens { top:72px; width:100px; height:56px; border-radius:28px }
      #sheet { left:144px; width:144px; height:110px }
    </style><div id="mobile">
      <div id="ruler"></div>
      <div class="surface" id="button" data-testid="glass"></div>
      <div class="surface" id="nav" data-ios-material="regular" data-ios-interactive="true"></div>
      <div class="surface" id="lens" data-ios-material="lens" data-held="true"></div>
      <div class="surface" id="sheet" data-ios-material="sheet"></div>
    </div></html>`);
  const bundle = buildSync({
    stdin: {
      contents: "import { installMaterials } from './material.js'; window.stopGlass = installMaterials();",
      resolveDir: dir,
    },
    bundle: true,
    write: false,
  });
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  await page.waitForFunction(() => document.querySelector('feFuncA'));

  async function capture() {
    const bytes = await page.screenshot();
    return page.evaluate(async (data) => {
      const image = new Image();
      image.src = 'data:image/png;base64,' + data;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(image, 0, 0);
      const pixel = (x, y) => ctx.getImageData(Math.floor(x * 3), Math.floor(y * 3), 1, 1).data[1];
      const lens = ctx.getImageData(72, 242, 220, 115).data;
      let split = 0;
      for (let i = 0; i < lens.length; i += 4) split += Math.abs(lens[i] - lens[i + 1]);
      const arcs = (x) => ({ top: pixel(x, 12.5), bottom: pixel(x, 59.5), centre: pixel(x, 36) });
      return { button: arcs(36), nav: arcs(108), split: (4 * split) / lens.length };
    }, bytes.toString('base64'));
  }
  const lit = await capture();
  // nav never samples an offscreen map. This also covers WebKit's CSS path.
  for (const cell of [lit.button, lit.nav]) {
    assert(Math.min(cell.top, cell.bottom) > cell.centre + 5, JSON.stringify(cell));
    assert(cell.centre > 225 && cell.centre < 250, JSON.stringify(cell));
  }
  if (!wk) {
    assert(await page.locator('#button[data-ios-sampled=true]').count());
    assert.equal(await page.locator('filter[id*="-sheet-"] feFuncA').count(), 0);
    // Remove only the split. The stripes and the main displacement stay live.
    await page.locator('feDisplacementMap[result=outer]').evaluate((el) => el.setAttribute('scale', '32'));
    const neutral = await capture();
    assert(lit.split > neutral.split + 0.1 && lit.split < 6, JSON.stringify({ lit, neutral }));
    assert.deepEqual(lit.button, neutral.button);
    await page.emulateMedia({ forcedColors: 'active' });
    await page.waitForFunction(() => !document.querySelector('feFuncA'));
    assert.equal(
      await page.locator('#button').evaluate((el) => getComputedStyle(el, '::after').content),
      'none',
    );
  }
  await page.evaluate(() => window.stopGlass());
  assert.equal(await page.locator('filter,.ap-frost').count(), 0);
  assert.deepEqual(errors, []);
});
