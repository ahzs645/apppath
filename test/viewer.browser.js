import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { once } from 'node:events';
import { unzipSync } from 'fflate';
import { serve } from '../src/server.js';

test(
  'review, branch, switch renderers, export, import and inspect a phone layout',
  { timeout: 180000 },
  async (t) => {
    const root = await mkdtemp('.test-');
    t.after(() => rm(root, { recursive: true, force: true }));
    const server = await serve(0, root);
    t.after(() => server.close());
    if (!server.listening) await once(server, 'listening');
    const url = 'http://127.0.0.1:' + server.address().port;
    assert.equal((await fetch(url + '/start', { method: 'POST' })).status, 403);
    const browser = await chromium.launch({
      executablePath:
        process.env.CHROME_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
    });
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    page.setDefaultTimeout(30000);
    const errors = [],
      requests = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('request', (r) => {
      if (!r.url().startsWith(url) && /^https?:/.test(r.url())) requests.push(r.url());
    });
    const button = (name) => page.getByRole('button', { name, exact: true });
    const click = (name) => button(name).click();
    await page.goto(url, { timeout: 60000 });
    await page.locator('.card').first().waitFor();
    assert.equal(await page.locator('.card').count(), 3);
    await click('Expand branches');
    assert.equal(await page.locator('.card').count(), 5);
    await click('Collapse branches');
    await click('Zoom in');
    await click('Fit to view');
    await click('Present');
    await page.getByRole('dialog').getByText('Switch to Celsius').click();
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.locator('dialog h2').textContent(), 'Cedar Bay · °C');
    await page.keyboard.press('Escape');
    await click('Gallery');
    assert.equal(await page.locator('.gallery img').count(), 5);
    await click('Flow');
    await page.locator('.project').filter({ hasText: 'Focus Dial' }).click();
    await click('Switch renderer');
    await click('UI Journey Review');
    await page.locator('ui-journey-review img').first().waitFor({ state: 'attached' });
    await page.waitForFunction(
      () => document.querySelector('ui-journey-review').shadowRoot.querySelector('img')?.naturalWidth > 0,
    );
    await click('Switch renderer');
    await click('AppPath');
    for (const label of ['Journey JSON + images', 'Offline HTML']) {
      await click('Export');
      const [download] = await Promise.all([page.waitForEvent('download'), click(label)]);
      const file = await readFile(await download.path());
      if (label === 'Offline HTML') {
        const tab = await browser.newPage();
        tab.on('pageerror', (e) => errors.push(e.message));
        await tab.setContent(file.toString());
        await tab.locator('.card').first().waitFor();
        assert.equal(await tab.locator('.project').count(), 1);
        assert.equal(await tab.locator('h1').textContent(), 'Focus session');
        await tab.close();
      } else {
        const files = unzipSync(file);
        const doc = JSON.parse(new TextDecoder().decode(files['journey.json']));
        assert.ok(files[doc.screens.timer.variants.light.src]);
        assert.equal(doc.id, 'focus');
      }
    }
    await click('New journey');
    await page.getByLabel('App name').fill('App test');
    await page.getByLabel('Journey title').fill('Import test');
    await page
      .locator('input[type=file]')
      .setInputFiles(['examples/focus/assets/timer.png', 'examples/focus/assets/paused.png']);
    await page.getByLabel('Action 2').fill('Press pause');
    await click('Create journey');
    await page.locator('h1').filter({ hasText: 'Import test' }).waitFor();
    assert.equal(await page.locator('.card').count(), 2);
    await click('New journey');
    await page.getByLabel('App name').fill('App test');
    await page.getByLabel('Journey title').fill('Alternate path test');
    await page
      .locator('input[type=file]')
      .setInputFiles([
        'examples/focus/assets/timer.png',
        'examples/focus/assets/paused.png',
        'examples/focus/assets/adjusted.png',
      ]);
    await page.getByLabel('Alternate path').selectOption('2');
    await page.getByLabel('Branch name').fill('Adjust');
    await click('Create journey');
    await page.locator('h1').filter({ hasText: 'Alternate path test' }).waitFor();
    assert.equal(await page.locator('.card').count(), 2);
    await click('Expand branches');
    assert.equal(await page.locator('.card').count(), 3);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    await page.locator('.vertical .card').first().waitFor();
    assert.ok(['Import test', 'Alternate path test'].includes(await page.locator('h1').textContent()));
    assert.ok((await page.locator('.vertical img').first().boundingBox()).width > 180);
    assert.deepEqual(errors, []);
    assert.deepEqual(requests, []);
  },
);
