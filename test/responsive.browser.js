import sources from '../sources.json' with { type: 'json' };
import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { chromePath } from '../src/runtimes/web.js';
import { serve } from '../src/server.js';
import { listReviews } from '../src/reviews.js';

test(
  'record, replay, compare and export one web flow across three profiles',
  { timeout: 300000 },
  async (t) => {
    const root = await mkdtemp('.test-');
    t.after(() => rm(root, { recursive: true, force: true }));
    const visits = [];
    const fixture = createServer((req, res) => {
      if (req.url.startsWith('/visit/')) visits.push(req.url);
      res.writeHead(200, { 'Content-Type': 'text/html' }).end(`<!doctype html>
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <main><input type="password"><button>Enter Demo</button></main>
    <script>
      fetch('/visit/'+innerWidth+'/'+innerHeight+'/'+navigator.maxTouchPoints+'/'+(localStorage.visited || 'fresh'));
      localStorage.visited='yes';
      document.querySelector('button').onclick=()=>{
        if(document.querySelector('input').value==='demo'){
          document.querySelector('main').innerHTML='<a href="#workspace">Collection workspace</a>';
          document.querySelector('a').onclick=()=>document.querySelector('main').textContent='Cards owned';
        }
      };
    </script>`);
    });
    fixture.listen(0, '127.0.0.1');
    await once(fixture, 'listening');
    t.after(() => fixture.close());
    const previous = process.env.TCGER_URL;
    process.env.TCGER_URL = 'http://127.0.0.1:' + fixture.address().port;
    t.after(() => {
      if (previous) process.env.TCGER_URL = previous;
      else delete process.env.TCGER_URL;
    });
    const server = await serve(0, root);
    t.after(() => server.close());
    if (!server.listening) await once(server, 'listening');
    const origin = 'http://127.0.0.1:' + server.address().port;
    const browser = await chromium.launch({ executablePath: chromePath() });
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.setDefaultTimeout(45000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const click = (name) => page.getByRole('button', { name, exact: true }).click();
    await page.goto(origin);
    await click('Connections');
    const row = page.locator('.repo').filter({ hasText: 'TCGer' });
    assert.equal(await page.locator('.revision').count(), Object.keys(sources).length);
    await row.getByText('Run 3 sizes').click();
    await page.locator('.compare-grid').waitFor({ timeout: 185000 });
    assert.deepEqual(visits, ['/visit/393/852/1/fresh', '/visit/412/915/1/fresh', '/visit/1440/900/0/fresh']);
    const runs = (await listReviews(root)).filter((r) => r.meta.runId);
    assert.equal(runs.length, 3);
    assert.equal(new Set(runs.map((r) => r.meta.runId)).size, 1);
    assert.equal(runs.find((r) => r.meta.platform === 'desktop-web').doc.platform, 'desktop-web');
    assert.ok(runs.every((r) => r.doc.repo === 'https://github.com/ahzs645/TCGer'));
    await click('Next step');
    await click('Inspect Desktop · Collection dashboard');
    assert.match(await page.locator('dialog').innerText(), /1440 × 900/);
    await click('Close');
    await click('Choose viewport');
    await click('Desktop');
    assert.equal(await page.locator('.card .desktop-web').count(), 3);
    await click('Switch renderer');
    await click('UI Journey Review');
    await page.locator('ui-journey-review img').first().waitFor({ state: 'attached' });
    await click('Switch renderer');
    await click('Compare');
    await click('Export');
    const [download] = await Promise.all([page.waitForEvent('download'), click('Offline HTML')]);
    const offline = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await offline.setContent(await readFile(await download.path(), 'utf8'));
    await offline.locator('.capture-image').first().waitFor();
    assert.equal(await offline.locator('.capture-image').count(), 3);
    assert.equal(await offline.evaluate(() => document.body.scrollWidth), 390);
    await offline.close();
    await click('Connections');
    await row.getByText('Record').click();
    await page.getByLabel('Platform').selectOption('desktop-web');
    await click('Start session');
    await page.getByAltText('Interactive app').waitFor();
    await click('Add screen');
    await click('Create journey');
    await page.locator('.card').first().waitFor();
    assert.equal(await page.locator('.card').count(), 1);
    assert.deepEqual(errors, []);
  },
);
