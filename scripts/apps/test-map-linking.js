// Tap the published PGMaps controls. Substitute only the final browser
// open so this test never hands coordinates to a directions provider.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { chromePath } from '../../src/runtimes/web.js';

const root = new URL('lab/pgmaps-uikit/', process.env.PAGES_URL || 'http://127.0.0.1:4677/');
const scale = Number(process.env.PGMAPS_TEST_SCALE || 1);
assert(scale >= 1 && scale <= 6);
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ['--enable-unsafe-swiftshader', '--mute-audio'],
  ...(process.env.LAB_PROXY
    ? { proxy: { server: process.env.LAB_PROXY, bypass: '127.0.0.1,localhost' } }
    : {}),
});
try {
  const page = await browser.newPage({
    viewport: { width: 402, height: 874 },
    hasTouch: true,
    permissions: [],
    acceptDownloads: false,
  });
  page.setDefaultTimeout(45000 * scale);
  let errors = 0;
  page.on('pageerror', () => errors++);
  page.on('popup', async (popup) => {
    errors++;
    await popup.close();
  });
  page.on('dialog', async (dialog) => {
    errors++;
    await dialog.dismiss();
  });
  await page.addInitScript(() => {
    let destination;
    window.openAttempts = [];
    window.open = (url, tab, features) => {
      const target = new URL(url);
      const point = target.searchParams.get('daddr');
      let name;
      if (
        target.origin === 'https://maps.apple.com' &&
        target.pathname === '/' &&
        /^-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?$/.test(point)
      ) {
        destination = point;
        name = 'Apple Maps';
      } else if (
        target.origin === 'https://www.google.com' &&
        target.pathname === '/maps/dir/' &&
        target.searchParams.get('api') === '1' &&
        destination &&
        target.searchParams.get('destination') === destination
      )
        name = 'Google Maps';
      else if (url === 'https://mapterhorn.com/attribution') name = 'Terrain © Mapterhorn';
      else if (url === 'https://www.openstreetmap.org/copyright') name = '© OpenStreetMap contributors';
      else if (url === 'https://openmaptiles.org/') name = '© OpenMapTiles';
      else if (url === 'https://openfreemap.org/') name = 'OpenFreeMap';
      const safe =
        tab === '_blank' && features === 'noopener,noreferrer' && navigator.userActivation.isActive;
      window.openAttempts.push(safe && name ? name : 'unexpected open');
      if (window.rejectOpen) throw Error('Blocked by test');
      return null;
    };
  });
  const check = async (expected) => {
    assert.deepEqual(await page.evaluate(() => window.openAttempts), expected);
    assert.equal(errors, 0);
  };
  const visit = (id) => page.goto(new URL('?page=' + id, root).href, { waitUntil: 'domcontentloaded' });
  const choose = async (name) => {
    await page.getByTestId('directions').tap();
    const prompt = page.getByRole('alertdialog', { name: 'Directions', exact: true });
    await prompt.getByRole('button', { name, exact: true }).tap();
    await prompt.waitFor({ state: 'hidden' });
  };
  await visit('detail');
  await choose('Cancel');
  await check([]);
  await choose('Apple Maps');
  await check(['Apple Maps']);
  await choose('Google Maps');
  await check(['Apple Maps', 'Google Maps']);
  await page.evaluate(() => {
    window.rejectOpen = true;
  });
  await choose('Google Maps');
  const failed = page.getByRole('alertdialog', { name: 'Unable to open directions' });
  await failed.getByRole('button', { name: 'OK' }).tap();
  await check(['Apple Maps', 'Google Maps', 'Google Maps']);

  await visit('open-ski-hills');
  await page.getByLabel('Map options and credits', { exact: true }).last().tap();
  await page.getByTestId('ski-plan').waitFor();
  await check([]);
  const credits = [];
  for (const title of [
    'Terrain © Mapterhorn',
    '© OpenStreetMap contributors',
    '© OpenMapTiles',
    'OpenFreeMap',
  ]) {
    const row = page.getByText(title, { exact: true }).last();
    await row.scrollIntoViewIfNeeded();
    await row.tap();
    credits.push(title);
    await check(credits);
  }
  console.log(
    'OK directions, cancellation, rejection alert and four ski map credits. All link opens intercepted.',
  );
} finally {
  await browser.close();
}
