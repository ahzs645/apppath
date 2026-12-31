// Export what one browser keeps, and import it in another.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { strFromU8, unzipSync, zipSync } from 'fflate';
import { chromium } from 'playwright-core';

const base = process.env.PAGES_URL || 'http://127.0.0.1:4677/';
const flow = (name, start, tap) => `=== Flow: ${name}\n=== Start: ${start}\nFirst -> Second: tap "${tap}"\n`;
const kept = {
  'apppath-notes': JSON.stringify([
    { view: 'uikit-home', title: 'Home', label: 'Title', said: 'Larger', text: 'A note', spot: [0.2, 0.3] },
    { view: 'explore', title: 'Explore', label: 'Map', said: '', text: 'Other app', spot: [0.5, 0.5] },
  ]),
  'apppath-links': '=== Links\nuikit-home -> uikit-search: note "By hand"\n',
  'apppath-flows': JSON.stringify([
    { name: 'Mine', text: flow('Mine', 'uikit-home', 'Settings') },
    { name: 'Maps', text: flow('Maps', 'explore', 'Maps') },
  ]),
};
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  args: ['--enable-unsafe-swiftshader', '--mute-audio'],
});
const errors = [];
async function open(storage) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  context.setDefaultTimeout(20000);
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/blank', (route) => route.fulfill({ contentType: 'text/html', body: '' }));
  await page.goto(base + 'blank');
  await page.evaluate((all) => Object.entries(all).forEach(([k, v]) => localStorage.setItem(k, v)), storage);
  await page.goto(base + 'AppPath-Views.html#uikit-home');
  await page.locator('#state[data-phase=ready],#state[data-phase=manual]').waitFor();
  await page.locator('#open-settings').click();
  await page.locator('#settings-tabs button[value=kept]').click();
  return page;
}
const choose = (page, buffer, name = 'a.apppath.zip') =>
  page.locator('#import-choose').setInputFiles({ name, mimeType: 'application/zip', buffer });
const shot = async (page, name) => {
  if (!process.env.SCREENSHOTS) return;
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme });
    await page.locator('#export-file').scrollIntoViewIfNeeded();
    await page
      .locator('#settings')
      .screenshot({ path: `${process.env.SCREENSHOTS}/${name}-${colorScheme}.png` });
  }
};
try {
  const first = await open(kept);
  assert.match(await first.locator('#move-words').innerText(), /^3 things of TCGer/);
  const [download] = await Promise.all([
    first.waitForEvent('download'),
    first.locator('#export-file').click(),
  ]);
  assert.equal(download.suggestedFilename(), 'TCGer.apppath.zip');
  const bytes = readFileSync(await download.path());
  const files = unzipSync(bytes);
  const text = (name) => strFromU8(files[name]);
  assert.deepEqual(Object.keys(files).sort(), ['flows.json', 'links.txt', 'notes.json', 'workspace.json']);
  assert(!/Other app|Maps/.test(text('notes.json') + text('flows.json')), 'The other app is in the file');
  assert.equal(JSON.parse(text('workspace.json')).source.repo, 'ahzs645/TCGer');
  await first.locator('#move-app button[value=pgmaps]').click();
  assert.match(await first.locator('#move-words').innerText(), /^2 things of PGMaps/);

  // The other browser has another workflow with the same name.
  const other = flow('Mine', 'uikit-home', 'Search Cards');
  const second = await open({ 'apppath-flows': JSON.stringify([{ name: 'Mine', text: other }]) });
  await choose(second, bytes);
  await second.locator('#import-review').waitFor();
  assert.match(await second.locator('#import-words').innerText(), /adds 1 note, 1 link and 1 workflow/);
  assert.equal(await second.evaluate(() => localStorage.getItem('apppath-notes')), null, 'Added too early');
  await shot(second, 'import');
  await second.locator('#import-add').click();
  await second.locator('#move-said', { hasText: 'Added 1 note' }).waitFor();
  const flows = await second.evaluate(() => JSON.parse(localStorage.getItem('apppath-flows')));
  assert.deepEqual(
    flows.map(({ name }) => name),
    ['Mine', 'Mine 2'],
  );
  assert.equal(flows[0].text, other, 'What was there has changed');
  assert.match(await second.locator('#kept-list').innerText(), /Notes\s+1[^]*Workflows\s+2/);
  // Without loading the page again, they are in the list.
  assert(await second.locator('#group option', { hasText: 'Workflow: Mine 2' }).count());

  // Twice adds nothing.
  await choose(second, bytes);
  await second.locator('#import-words', { hasText: 'Nothing in it is new' }).waitFor();
  assert(!(await second.locator('#import-add').isVisible()));
  await second.locator('#import-cancel').click();

  for (const [buffer, says] of [
    [Buffer.from('not a zip'), /not a workspace/],
    [Buffer.from(zipSync({ '../out.txt': new Uint8Array(1) })), /not a workspace/],
  ]) {
    await choose(second, buffer);
    await second.locator('#move-said[data-problem]', { hasText: says }).waitFor();
  }
  assert.equal((await second.evaluate(() => JSON.parse(localStorage.getItem('apppath-flows')))).length, 2);

  // On a small phone nothing is cut off.
  await second.setViewportSize({ width: 320, height: 640 });
  await choose(second, bytes);
  await second.locator('#import-review').waitFor();
  const cut = await second
    .locator('#settings-kept .card')
    .evaluateAll((all) => all.filter((el) => el.scrollWidth > el.clientWidth).length);
  assert.equal(cut, 0, 'Something is cut off');
  await shot(second, 'import-320');
  assert.deepEqual(errors, []);
  console.log('Export and import work');
} finally {
  await browser.close();
}
