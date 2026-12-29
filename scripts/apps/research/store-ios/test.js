// Drive only the compiled app's touchscreen and keyboard, including modal
// dismissal. Compare visible content with the five native listing screens.
import assert from 'node:assert/strict';
import { createReadStream, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { chromePath } from '../../../../src/runtimes/web.js';

const file = process.env.APP_FILE;
assert(file && existsSync(file), 'Set APP_FILE to the private 440×956 TCGer HTML');
const out = resolve(process.env.FULL_OUT || 'dist/new/store-ios-test');
const verifyRoutes = process.argv.includes('--routes');
const requireSymbols = process.argv.includes('--symbols');
const interactions = process.argv.includes('--interactions');
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ['--enable-unsafe-swiftshader', '--disable-dev-shm-usage'],
});
const page = await browser.newPage({
  viewport: { width: 1180, height: 1250 },
  hasTouch: true,
  locale: 'en-CA',
});
const server = createServer((request, response) => {
  if (request.url !== '/') {
    response.writeHead(404);
    return response.end();
  }
  response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  createReadStream(file).pipe(response);
});
const phone = page.locator('.sc-screen');
const errors = [], network = [], states = [];
const inspect = async () => page.evaluate(() => {
  const host = window.__scHost;
  return {
    phase: window.__scBoot?.phase,
    errors: window.__scBoot?.errors || [],
    missing: [...(window.__scMissingIcons || [])],
    size: [host?.device?.width, host?.device?.height],
    route: window.__appPathRelease?.route,
    font: document.documentElement.dataset.appFont,
    fonts: [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family),
    labels: (host?.list?.ops || []).flatMap(op => op.lines?.map(line => line.s) || []),
    // Keep the renderer's own point coordinates for a native side-by-side
    // comparison. Device scaling in a browser screenshot can vary.
    textLayout: (host?.list?.ops || []).filter(op => op.op === 'text').map(op => ({
      text: op.lines.map(line => line.s).join(' '),
      x: Math.round(op.x * 2) / 2,
      y: Math.round(op.y * 2) / 2,
      font: op.font,
    })),
  };
});

async function tap(x, y) {
  const box = await phone.boundingBox();
  assert(box && box.width >= 320 && box.height >= 680, 'Expected full-size device');
  await page.touchscreen.tap(box.x + box.width * x / 440, box.y + box.height * y / 956);
  await page.waitForTimeout(500);
}

async function capture(id, expected, absent = []) {
  await page.waitForFunction(([yes, no]) => {
    const labels = (window.__scHost?.list?.ops || []).flatMap(op => op.lines?.map(l => l.s) || []);
    return yes.every(s => labels.includes(s)) && !no.some(s => labels.includes(s));
  }, [expected, absent], { timeout: 15000 });
  await page.waitForTimeout(400);
  const state = await inspect();
  assert.equal(state.phase, 'running');
  assert.deepEqual(state.errors, []);
  assert.deepEqual(state.size, [440, 956]);
  if (process.env.APPPATH_PRIVATE_REFERENCE === '1') {
    assert.equal(state.font, 'sf-pro');
    assert(state.fonts.some(name => name.replaceAll('"', '') === 'SF Pro'));
  }
  if (requireSymbols) assert.deepEqual(state.missing, []);
  for (const label of ['Black Lotus', 'Done', 'Add Card to Binder', 'New Wishlist']) {
    // The pages viewer covers the binder. Swift draws both presentations.
    const limit=id==='binder-pages' && (label==='Done'||label==='Black Lotus')?2:1;
    assert(state.labels.filter(t => t === label).length <= limit, id + ' duplicate sheet for ' + label);
  }
  for (const label of expected) assert(state.labels.includes(label), id + ' missing ' + label);
  for (const label of absent) assert(!state.labels.includes(label), id + ' unexpected ' + label);
  const clip = await phone.boundingBox();
  await page.screenshot({ clip, path: resolve(out, id + '.png') });
  states.push({ id, expected, absent, ...state });
  console.log('OK', id, state.missing.join(' '));
}

try {
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const url = 'http://127.0.0.1:' + server.address().port + '/';
  await page.route('**/*', route => {
    const request = route.request().url();
    if (request === url || /^(blob:|data:)/.test(request)) return route.continue();
    network.push(new URL(request).origin);
    return route.abort();
  });
  page.on('pageerror', error => errors.push(error.message.slice(0, 200)));
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => document.querySelector('#loading')?.hidden, null, { timeout: 100000 });

  const tabs = ['Home', 'Collections', 'Sets', 'Wishlists', 'More'];
  const dashboard = ['Dashboard', 'Overview', '2', '9', '12', 'US$25,155.90',
    'Recent Binders', 'Favorites Binder', 'US$25,123.90', 'Trade Binder', 'US$18.50'];
  const collections = ['Binders', 'Search binders', 'Last Opened', 'Add', 'Unsorted Library',
    'US$13.50', 'Favorites Binder', 'US$25,123.90', 'Trade Binder', 'US$18.50'];
  const details = ['Done', 'Select', 'Edit', 'Search cards, sets, or codes', 'Favorites Binder',
    'Showcase cards and personal favorites', 'US$25,123.90', '7', 'Black Lotus', 'US$25,000.00',
    'Blue-Eyes White Dragon', 'US$18.50', 'Charizard ex', 'US$66.80'];
  const sets = ['Sets', 'Search sets...', 'Starter Deck: Kaiba', 'Double Masters',
    'Limited Edition Alpha', 'Magic 2010'];
  const wishlists = ['Wishlists', 'Search wishlists', 'Want List', 'Grails', '3/3 owned', '1/1 owned'];

  await capture('home', [...tabs, ...dashboard]);
  await tap(140, 904);
  await capture('collections', [...tabs, ...collections], ['Dashboard']);
  await tap(124, 509);
  await capture('binder-detail', details);
  if(interactions){
    await tap(276,104);
    await capture('binder-select',['Cancel','Black Lotus'],['Select','Edit']);
    await tap(30,536);
    await capture('binder-checked',['Cancel','Move','Condition','Delete','Select All','1']);
    await tap(381,104);
    await capture('binder-uncheck',details,['Cancel','Select All']);
    await tap(348,104);
    await capture('binder-edit',['Save','Name','Description','Color','Default Condition'],['Select']);
    await tap(385,102);
    await capture('binder-saved',details,['Save','Default Condition']);
    await tap(402,104);
    await capture('binder-add',['Add Card to Binder','Cancel','Search for cards...','All']);
    await tap(65,104);
    await capture('binder-cancel-add',details,['Add Card to Binder']);
    await tap(211,104);
    await capture('binder-pages',['Favorites Binder Pages','Page 1','Revision 1 · 9 cards','Rescan']);
    await tap(56,103);
    await capture('binder-pages-return',details,['Favorites Binder Pages']);
  }
  await tap(52, 98);
  await capture('collections-return', collections, ['Done', 'Black Lotus']);
  if (interactions) {
    await tap(110, 188);
    await page.keyboard.insertText('Trade');
    await capture('search-trade', ['Cancel', 'Trade Binder', 'US$18.50'],
      ['Unsorted Library', 'Favorites Binder']);
    await tap(393, 185);
    await capture('cancel-search', collections, ['Cancel']);
    await tap(94,255);
    await capture('sort',['Last Edited','Name','Value','Card Count']);
    await tap(180,170);
    await capture('sort-dismiss', collections, ['Card Count']);
    await tap(382,257);
    await capture('add-menu',['New Binder','New Smart Folder','Import CSV']);
    await tap(244,267);
    await capture('new-binder',['Cancel','New Binder','Binder Name','Create'],['New Smart Folder']);
    await tap(172,215);
    await page.keyboard.insertText('River');
    await capture('binder-entry',['Cancel','Create','New Binder'],['Binder Name']);
    await tap(380,105);
    await capture('binder-created',['River','0 cards','Favorites Binder','Trade Binder'],['New Binder']);
  }
  await tap(220, 904);
  await capture('sets', sets, ['Search binders']);
  if (interactions) {
    await tap(82, 375);
    await capture('set-detail', ['Search this set', 'Starter Deck: Kaiba',
      '1 of 1 owned', 'Blue-Eyes White Dragon', 'US$18.50']);
    await tap(42, 85);
    await capture('set-return', sets, ['Search this set']);
  }
  await tap(300, 904);
  await capture('wishlists', wishlists, ['Search sets...']);
  if (interactions) {
    await tap(110, 254);
    await capture('wishlist-detail', ['Done', 'Want List', '3 of 3 owned',
      'Charizard ex', 'Black Lotus', 'Blue-Eyes White Dragon']);
    await tap(52, 98);
    await capture('wishlist-return', wishlists, ['Done', 'Black Lotus']);
  }
  await tap(380, 904);
  await capture('more', ['More', 'Settings'], ['Search wishlists']);
  await tap(57, 904);
  const refreshed=interactions?[...dashboard.filter(t=>t!=='2'),'3','River']:dashboard;
  await capture('home-return',refreshed, ['Settings']);
  if(interactions){
    await tap(98,458);
    await capture('empty-binder',['River','Add Your First Card','No cards in this binder yet'],['Black Lotus']);
    await tap(56,104);
    await capture('empty-dismiss',refreshed,['Add Your First Card']);
  }
  const favorites=states.at(-1).textLayout.find(label=>label.text==='Favorites Binder');
  await tap(favorites.x+40, favorites.y+9);
  await capture('recent-binder', details);
  await tap(52, 98);
  await capture('home-dismiss',refreshed, ['Done', 'Black Lotus']);
  if (verifyRoutes) {
    for (const [key, expected] of Object.entries({ dashboard, collections, binder: details, sets, wishlists })) {
      await page.goto(url + '#apppath=tcger-' + key);
      await page.reload({ waitUntil: 'domcontentloaded', timeout: 120000 });
      await page.waitForFunction(() => document.querySelector('#loading')?.hidden,
        null, { timeout: 100000 });
      await capture('launch-' + key, expected, ['River']);
      assert.equal(states.at(-1).route, 'tcger-' + key);
      if (key === 'binder') {
        await tap(52, 98);
        await capture('launch-binder-return', collections, ['Done', 'Black Lotus']);
      }
    }
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(network, []);
} catch (error) {
  try {
    console.error(JSON.stringify(await inspect()));
    await page.screenshot({ path: resolve(out, 'failed.png') });
  } catch {}
  throw error;
} finally {
  writeFileSync(resolve(out, 'states.json'), JSON.stringify({ states, errors, network }, null, 2));
  await browser.close();
  server.close();
}
