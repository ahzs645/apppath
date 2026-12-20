// Serve only the verified static export through Playwright. No app server or upstream API needed.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { chromePath } from '../src/runtimes/web.js';

const dir = 'dist/peach-browser';
const manifest = JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8'));
assert.equal(manifest.framework, 'swiftui');
assert.equal(manifest.appName, 'BinderApp');
const assets = new Map();
for (const { path, bytes, sha256 } of manifest.files) {
  assert.match(path, /^[a-zA-Z0-9_./-]+$/);
  assert(!path.includes('..'));
  const file = join(dir, path);
  const data = await readFile(file);
  assert.equal(data.length, bytes, path);
  assert.equal(createHash('sha256').update(data).digest('hex'), sha256, path);
  assets.set('http://localhost/' + path, file);
}
assert.deepEqual(
  await readFile(assets.get('http://localhost/' + manifest.wasmUrl)),
  await readFile('dist/empty-binder/EmptyBinder.wasm'),
  'The workbench should load the exact module checked by the scene test',
);
assets.set('http://localhost/', assets.get('http://localhost/' + manifest.entryHtml));
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: process.env.APPPATH_SOFTWARE_GL === '1' ? ['--enable-unsafe-swiftshader'] : [],
});
try {
  const page = await browser.newPage({ viewport: { width: 1350, height: 960 }, serviceWorkers: 'block' });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  let appLoaded = false;
  await page.route('**/*', (route) => {
    const url = route.request().url();
    if (url === 'http://localhost/' + manifest.wasmUrl) appLoaded = true;
    const path = assets.get(url);
    if (path) return route.fulfill({ path });
    errors.push('Unexpected request ' + url);
    return route.abort();
  });
  await page.goto('http://localhost/', { timeout: 90000 });
  await page.waitForFunction(
    () => window.__OPENPEACH_STATE__?.staticBootError || window.__OPENPEACH_STATE__?.lastRenderedFrame > 0,
    null,
    { timeout: 120000 },
  );
  const state = await page.evaluate(() => {
    const { staticBootError, lastRenderedFrame, device, staticMode, previewId } = window.__OPENPEACH_STATE__;
    return { staticBootError, lastRenderedFrame, device, staticMode, previewId };
  });
  assert(!state.staticBootError, state.staticBootError);
  assert(state.staticMode && appLoaded && state.lastRenderedFrame > 0);
  assert.equal(state.device, manifest.device);
  assert.equal(state.previewId, manifest.previewId);
  // A submitted frame can precede the actual paint. Check the two text bands in the
  // composited device screenshot as well as the label strings in the Swift scene test.
  const png = await page.locator('#sim-canvas').screenshot();
  const painted = await page.evaluate(async (encoded) => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + encoded;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = 402;
    canvas.height = 874;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0, 402, 874);
    return [
      [452, 35],
      [491, 54],
    ].every(([top, height]) => {
      const pixels = ctx.getImageData(16, top, 370, height).data;
      let ink = 0;
      for (let i = 0; i < pixels.length; i += 4) if (pixels[i] < 230) ink++;
      return ink > 100 && ink < (370 * height) / 2;
    });
  }, png.toString('base64'));
  await page.screenshot({ path: 'dist/empty-binder/browser.png' });
  assert(painted, 'Expected visible text in both bands of the light dashboard');
  assert.deepEqual(errors, []);
  console.log('Verified', manifest.files.length, 'files and rendered the compiled SwiftUI view.', state);
} finally {
  await browser.close();
}
