// Open recorded screens live from the app map and use it on a phone.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const base = process.env.PAGES_URL;
if (!base) throw Error('Set PAGES_URL to a built Pages site');
const out = process.env.SCREENSHOTS;
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  args: ['--enable-unsafe-swiftshader', '--mute-audio'],
});
async function open(query, viewport) {
  const page = await browser.newPage({ viewport });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => (window.chrome ??= {}));
  await page.goto(new URL('lab/atlas/' + query, base).href);
  await page.locator('.screen[aria-current]').waitFor();
  return { page, errors };
}
async function desktop(app, query, size) {
  const { page, errors } = await open('?app=' + app, { width: 1280, height: 900 });
  const all = await page.evaluate((app) => fetch(app + '.json').then((r) => r.json()), app);
  if (size) await page.locator(`#windows [data-id="${size}"]`).click();
  const window = size || all.windows[0].id;
  const screens = all.screens.filter((screen) => screen.window === window);
  const links = all.links.filter(({ from }) => screens.some(({ id }) => id === from));
  const map = { screens, links };
  await page.locator(`.screen[data-id="${screens[0].id}"][aria-current]`).waitFor();
  assert.equal(await page.locator('.screen').count(), map.screens.length);
  assert(
    map.links.every(
      (link) =>
        map.screens.some(({ id }) => id === link.from) && map.screens.some(({ id }) => id === link.to),
    ),
  );
  if (out) await page.screenshot({ path: out + '/atlas-' + app + '.png' });
  // The deepest screen needs the most taps to reach.
  const deepest = map.screens
    .filter(({ outside, unsure }) => !outside && !unsure)
    .reduce((a, b) => (b.path.length > a.path.length ? b : a));
  await page.locator(`.screen[data-id="${deepest.id}"]`).click();
  assert(page.url().includes('screen=' + deepest.id));
  await page.locator('#live').click();
  await page.locator('#state', { hasText: 'Running.' }).waitFor({ timeout: 60000 });
  if (out) {
    await page.waitForTimeout(1500);
    await page.screenshot({ path: out + '/atlas-' + app + '-live.png' });
  }
  await page.locator('#stop').click();
  assert.equal(await page.locator('#phone iframe').count(), 0);
  await page.locator('#search').fill(query);
  const [dim, all] = [await page.locator('.screen[data-dim]').count(), await page.locator('.screen').count()];
  assert(dim > 0 && dim < all, 'Search keeps some screens and dims others');
  assert.deepEqual(errors, []);
}
async function phone() {
  const { page } = await open('', { width: 390, height: 844 });
  assert(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    'No sideways scroll on a phone',
  );
  if (out) await page.screenshot({ path: out + '/atlas-phone.png' });
}
// Two pages at a time.
await Promise.all([desktop('tcger', 'New Binder'), phone()]);
await Promise.all([desktop('pgmaps', 'legend'), desktop('tcger-web', 'Pokédex', 'desktop')]);
await desktop('tcger-instant', 'Wishlist');
await browser.close();
console.log('The app map opens recorded screens live');
