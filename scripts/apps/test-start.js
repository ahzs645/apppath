// A phone whose files do not all arrive says so and starts again on request.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const base = process.env.PAGES_URL;
if (!base) throw Error('Set PAGES_URL to a built Pages site');
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--mute-audio'] });
const pgmaps = 'lab/pgmaps-uikit/?page=saved';
const tcger = 'lab/tcger-uikit/';

async function lose(address, file, act) {
  const page = await browser.newPage({ viewport: { width: 402, height: 874 } });
  page.setDefaultTimeout(30000);
  let asked = 0;
  await page.route('**/' + file, (route) => act(route, ++asked));
  // A script that waits holds the page's own events back.
  await page.goto(new URL(address, base).href, { waitUntil: 'commit' });
  return page;
}
const started = (page) =>
  page.waitForFunction(
    () => !document.getElementById('status') && document.getElementById('mobile')?.childElementCount,
  );
const status = (page) => page.locator('#status');
const first = (route, asked) => (asked === 1 ? route.abort('connectionreset') : route.continue());

try {
  // The scripts of the page, what the start asks for, and the app itself.
  const lost = [
    [pgmaps, 'mobile/device.js'],
    [pgmaps, 'mobile/sql-wasm.js'],
    [pgmaps, 'mobile/maplibre-gl.js'],
    [pgmaps, 'mobile/uikit-boot.js'],
    [pgmaps, 'mobile/uikit/index.js'],
    [pgmaps, 'mobile/uikit/AppPathUIKit.wasm.gz'],
    [pgmaps, 'pgmaps-web/bundle.js'],
    [tcger, 'mobile/device.js'],
    [tcger, 'tcger-web/bundle.js'],
  ];
  const work = async () => {
    for (let row = lost.shift(); row; row = lost.shift()) {
      const page = await lose(...row, first);
      await page.locator('#status[data-error]').waitFor();
      assert.match(await status(page).innerText(), /^The phone could not start\.\s+Try again$/);
      await status(page).getByRole('button', { name: 'Try again' }).click();
      await started(page);
      await page.close();
    }
  };
  await Promise.all([work(), work(), work()]);
  console.log('OK a lost file is said, and Try again starts the phone');

  await Promise.all([
    // A style comes back by itself.
    ...['material.css', 'mobile/glass.css', 'mobile/device.css'].map(async (file) => {
      const page = await lose(pgmaps, file, first);
      await started(page);
      const again = page.locator('link[data-again]');
      assert.equal(await again.evaluate((link) => !!link.sheet), true, file);
      await page.close();
    }),
    // A file that takes long is not an error. The phone still starts with it.
    (async () => {
      let waiting;
      const page = await lose(pgmaps, 'mobile/uikit/index.js', (route) => (waiting = route));
      await status(page).getByText('This takes longer than usual.').waitFor();
      assert.equal(await status(page).getAttribute('data-error'), null);
      await waiting.continue();
      await started(page);
      await page.close();
    })(),
  ]);
  console.log('OK a lost style is asked for again, and a slow phone starts late');
} finally {
  await browser.close();
}
