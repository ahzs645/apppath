import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';
import { chromium } from 'playwright-core';
import { chromePath } from '../src/runtimes/web.js';

const dir = fileURLToPath(new URL('../scripts/apps/controls/', import.meta.url));

test('the drawn keyboard starts with a capital and has a search key that waits for a word', async (t) => {
  const browser = await chromium.launch({ executablePath: chromePath() });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 402, height: 874 }, offline: true });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setContent(`<!doctype html><html data-device="sample"><style>
    ${readFileSync(dir + 'controls.css', 'utf8')}
    ${readFileSync(dir + 'keyboard.css', 'utf8')}
  </style>
  <input id="search" enterkeyhint="search" autocapitalize="sentences">
  <input id="names" autocapitalize="words">
  <input id="address" autocapitalize="none">
  <input id="unknown">`);
  const { outputFiles } = buildSync({
    stdin: {
      resolveDir: dir,
      contents: `import { attachKeyboard } from './keyboard.js'; attachKeyboard(true);`,
    },
    bundle: true,
    write: false,
  });
  await page.addScriptTag({ content: outputFiles[0].text });
  const panel = page.locator('.ap-keyboard');
  const key = (name) => panel.locator(`[data-key="${name}"]`);
  const go = key('Return');
  const press = async (...names) => {
    for (const name of names) await key(name).click();
  };

  await page.locator('#search').click();
  assert.equal(await go.getAttribute('aria-label'), 'Search');
  assert.equal(await go.isDisabled(), true);
  assert.equal(await key('Shift').getAttribute('aria-pressed'), 'true');
  // One capital, then small letters. A new sentence begins with a capital again.
  await press('P', 'a', 'r', 'k');
  assert.equal(await go.isDisabled(), false);
  await press('Space', 'a', 'Numbers or letters', '.', 'Space', 'Numbers or letters');
  await press('B');
  assert.equal(await page.locator('#search').inputValue(), 'Park a. B');
  // Shift still wins, and an empty field starts over.
  await press('Shift', 'C');
  assert.equal(await page.locator('#search').inputValue(), 'Park a. BC');
  for (let i = 0; i < 10; i++) await press('Delete');
  assert.equal(await go.isDisabled(), true);
  assert.equal(await key('Shift').getAttribute('aria-pressed'), 'true');

  // Typing on a real keyboard moves the drawn keys along.
  await page.keyboard.type('par');
  assert.equal(await key('Shift').getAttribute('aria-pressed'), 'false');
  await press('k');
  assert.equal(await page.locator('#search').inputValue(), 'park');

  await page.locator('#names').click();
  await press('A', 'b', 'Space', 'C');
  assert.equal(await page.locator('#names').inputValue(), 'Ab C');
  assert.equal(await go.getAttribute('aria-label'), 'Return');
  assert.equal(await go.isDisabled(), false);
  for (const id of ['address', 'unknown']) {
    await page.locator('#' + id).click();
    await press('a');
    assert.equal(await page.locator('#' + id).inputValue(), 'a');
  }
  assert.deepEqual(errors, []);
});
