// Exercise the staged Dashboard toolbar and local search through real input.
import { chromium, webkit } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { chromePath } from '../../src/runtimes/web.js';
import { tapSwift } from './test-binder.js';

const stage = new URL('lab/tcger-ios/', process.env.PAGES_URL || 'http://127.0.0.1:4677/');
const out = process.env.TOOLS_OUT || 'dist/tcger-toolbar';
const browser = process.argv.includes('--webkit')
  ? await webkit.launch({ executablePath: process.env.WEBKIT_PATH })
  : await chromium.launch({ executablePath: chromePath(), args: ['--enable-unsafe-swiftshader'] });
const errors = [],
  result = [];
async function run(width, height, colorScheme) {
  const p = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: 2,
    hasTouch: true,
    colorScheme,
  });
  const dir = out + '/' + colorScheme + '-' + width;
  mkdirSync(dir, { recursive: true });
  p.setDefaultTimeout(90000);
  const labels = () =>
    p.locator('[aria-label]').evaluateAll((ns) => ns.map((n) => n.getAttribute('aria-label')));
  const label = (name) => p.locator('[aria-label="' + name + '"]').first();
  const has = (name) => label(name).waitFor({ state: 'attached' });
  const tap = (name) => tapSwift(p, p, name);
  const save = async (id) => {
    await p.waitForTimeout(510);
    const found = await labels();
    result.push({ width, height, colorScheme, id, labels: found });
    await p.screenshot({ path: dir + '/' + id + '.png' });
    console.log('OK', width, id, found.slice(0, 11).join(' / ').slice(0, 142));
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width);
  };
  p.on('pageerror', (e) => errors.push(e.message.slice(0, 148)));
  try {
    await p.goto(stage.href, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await has('First editions');
    await save('home');
    await tap('Search Cards');
    await has('Search cards or binders');
    await save('search');
    const input = label('Search cards or binders');
    await tap('Search cards or binders');
    const keyboard = p.locator('.ap-keyboard');
    await keyboard.waitFor();
    assert.equal(
      await input.evaluate((el) => el.spellcheck),
      false,
      'Desktop keyboard must not mark partial card names',
    );
    for (const k of ['t', 'w', 'i']) await keyboard.locator('button[data-key="' + k + '"]').tap();
    assert.equal(await input.inputValue(), 'twi');
    await has('Folder Trade binder Twilight Forward');
    await save('twilight');
    await tap('Clear search');
    assert.equal(await input.inputValue(), '');
    await input.fill('no results');
    await has('No matching cards or binders');
    await input.fill('thunder');
    await input.blur();
    await keyboard.waitFor({ state: 'hidden' });
    await save('thunder');
    const target = (await labels()).find(
      (name) => name.includes('First editions') && name.includes('Thunder'),
    );
    assert(target, 'Search did not expose the matched card');
    await tap(target);
    await has('Sunburst');
    await save('binder');
    for (const name of ['‹ Back', 'Add card', '+', '−']) {
      const r = await label(name).boundingBox();
      assert.ok(r.width >= 43 && r.height >= 43, name + ' needs a full sized target');
    }
    // A global match on "3" also finds Forest before any tap.
    const counts = async () =>
      p.locator('#app [aria-label]').evaluateAll((ns) => {
        const values = ns.map((n) => n.getAttribute('aria-label'));
        return values.flatMap((x, i) => (x === '−' && values[i + 2] === '+' ? [values[i + 1]] : []));
      });
    assert.deepEqual(await counts(), ['2', '1', '3', '1', '1']);
    const expectCounts = async (expected) => {
      const end = Date.now() + 3200;
      while (Date.now() < end) {
        if ((await counts()).join() === expected.join()) return;
        await p.waitForTimeout(90);
      }
      assert.deepEqual(await counts(), expected);
    };
    await tap('+');
    await expectCounts(['3', '1', '3', '1', '1']);
    await tap('−');
    await expectCounts(['2', '1', '3', '1', '1']);
    await tap('‹ Back');
    await has('Search Cards');
    await tap('Search Cards');
    await tap('Cancel');
    await has('Search Cards');
    await tap('Collections');
    await save('collections');
    await tap('New Binder');
    await has('Binder Name');
    await save('new');
    await label('Binder Name').fill('Green');
    await label('Binder Name').blur();
    await save('ready');
    await tap('Create');
    await has('No cards yet');
    await save('empty');
    await tap('Add card');
    await has('Moon Twilight Magic Add');
    await save('add');
    await tap('Moon Twilight Magic Add');
    await has('Twilight');
    await tap('Home');
    await has('Folder BINDERS 3');
    await has('Square On Square TOTAL COPIES 13');
    await save('updated');
    assert.deepEqual(errors, []);
  } catch (error) {
    console.log('Visible controls', (await labels()).slice(0, 24).join(' / ').slice(0, 320), errors);
    await p.screenshot({ path: dir + '/failure.png' });
    throw error;
  } finally {
    await p.close();
  }
}
try {
  await run(402, 874, 'light');
  if (!process.argv.includes('--quick')) await run(320, 690, 'dark');
  writeFileSync(out + '/tests.json', JSON.stringify(result, null, 2) + '\n');
  console.log('PASS', result.length, 'TCGer toolbar states');
} finally {
  await browser.close();
}
