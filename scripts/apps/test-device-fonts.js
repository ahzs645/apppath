// Check the actual device entry point, including its public webfont request.
// Only the mocked platform properties vary. The browser decodes the real face.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildSync } from 'esbuild';
import { chromium, webkit } from 'playwright-core';
import { chromePath } from '../../src/runtimes/web.js';

const wk = process.argv.includes('--webkit');
const root = 'scripts/apps/';
const device = process.env.DEVICE_PATH
  ? readFileSync(process.env.DEVICE_PATH, 'utf8')
  : buildSync({
      entryPoints: [root + 'controls/device.js'],
      bundle: true,
      write: false,
      format: 'iife',
      globalName: 'AppPathDevice',
      loader: { '.css': 'text' },
    }).outputFiles[0].text;
const face = readFileSync(
  root + 'node_modules/@fontsource-variable/inter/files/inter-latin-standard-normal.woff2',
);
const browser = await (wk ? webkit : chromium).launch({
  executablePath: wk ? process.env.WEBKIT_PATH : chromePath(),
});
try {
  for (const [platform, userAgent, expected] of [
    ['Linux x86_64', 'Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15', 'inter'],
    ['MacIntel', 'Mozilla/5.0', 'native'],
    ['iPhone', 'Mozilla/5.0 (iPhone)', 'native'],
    [null, null, null],
  ]) {
    const page = await browser.newPage();
    try {
      const rootUrl = 'https://preview.test/lab/';
      let requests = 0;
      await page.route('**/*', (route) => {
        const url = route.request().url();
        if (url === rootUrl + 'mobile/Inter.woff2') {
          requests++;
          return route.fulfill({ contentType: 'font/woff2', body: face });
        }
        if (url === rootUrl + 'tcger-ios/')
          return route.fulfill({
            contentType: 'text/html',
            body: '<!doctype html><title>Typeface check</title>',
          });
        return route.abort();
      });
      await page.goto(rootUrl + 'tcger-ios/', { timeout: 90000 });
      await page.evaluate(
        ([platform, userAgent]) => {
          if (!platform) return;
          Object.defineProperties(navigator, {
            platform: { value: platform },
            userAgent: { value: userAgent },
          });
          const supports = CSS.supports.bind(CSS);
          CSS.supports = (...args) => (args[1] === '-apple-system-body' ? false : supports(...args));
        },
        [platform, userAgent],
      );
      await page.addScriptTag({ content: device });
      const result = await page.evaluate(async () => {
        const font = await window.AppPathDevice.initialize('classic');
        await document.fonts.ready;
        return {
          font,
          platform: navigator.platform,
          macUA: /Macintosh/.test(navigator.userAgent),
          faces: [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family),
          family: document.documentElement.style.getPropertyValue('--app-font'),
        };
      });
      console.log(platform ? 'Fixture' : 'Host', JSON.stringify({ requests, ...result }));
      if (expected) assert.equal(result.font, expected);
      assert(['native', 'inter'].includes(result.font));
      assert.equal(requests, result.font === 'inter' ? 1 : 0);
      if (requests) {
        assert(result.faces.some((s) => s.includes('AppPath Inter')));
        assert(result.family.startsWith('"AppPath Inter"'));
      }
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
