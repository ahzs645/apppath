// Check the public gallery in one tab. Observe the actual Swift downloads
// and app state rather than relying on the cache's internal counters.
import { chromium, webkit } from 'playwright-core';
import assert from 'node:assert/strict';
import { chromePath } from '../../src/runtimes/web.js';

const wk = process.argv.includes('--webkit');
const site = new URL(process.env.PAGES_URL || 'http://127.0.0.1:4677/');
const gallery = new URL('AppPath-Views.html', site);
const browser = await (wk ? webkit : chromium).launch({
  ...(wk ? { executablePath: process.env.WEBKIT_PATH } :
    { executablePath: chromePath(), args: ['--enable-unsafe-swiftshader', '--mute-audio'] }),
  ...(process.env.LAB_PROXY ? { proxy: { server: process.env.LAB_PROXY, bypass: 'localhost,127.0.0.1' } } : {}),
});
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 940 }, permissions: [] });
  const programs = [], errors = [];
  const files = /\/(AppPathUIKit|TCGerIOS)\.wasm\.gz$/;
  page.on('request', (request) => {
    const hit = new URL(request.url()).pathname.match(files);
    if (hit) programs.push({ name: hit[1], parent: request.frame() === page.mainFrame() });
  });
  page.on('pageerror', (error) => errors.push(error.message));
  async function open(id) {
    const start = performance.now();
    gallery.hash = id;
    await page.goto(gallery.href, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction((key) => {
      const chosen = document.querySelector('#items a[aria-current]');
      const phone = document.querySelector('#phone iframe');
      return chosen?.dataset.id === key && phone?.contentDocument?.URL !== 'about:blank'
        && ['ready', 'manual'].includes(document.querySelector('#state')?.dataset.phase);
    }, id, { timeout: 330000, polling: 250 });
    assert.equal(await page.locator('#state').getAttribute('data-phase'), 'ready', id);
    const frame = await (await page.locator('#phone iframe').elementHandle()).contentFrame();
    const state = await frame.evaluate(() => ({
      previous: window.previousPhone,
      tab: document.querySelector('.ap-tabs [aria-selected=true]')?.ariaLabel,
      query: document.querySelector('input[aria-label="Search cards or binders"]')?.value,
      engine: window.appPathUIKit?.name,
    }));
    assert.equal(state.previous, undefined, 'The gallery kept a previous phone');
    // Someone uses the phone. One that nobody touched can come back as it was,
    // which test-shelf.js checks.
    await frame.evaluate(() => {
      window.previousPhone = true;
      document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    });
    if (id === 'uikit-search-card') assert.equal(state.query, 'twi');
    else if (id === 'uikit-home') assert.equal(state.tab, 'Home');
    else assert.equal(state.engine, 'UIKitWeb');
    console.log(id, Math.round(performance.now() - start) + ' ms', programs.length, 'requests');
  }
  const supportsCloning = await page.evaluate(async () => {
    try {
      const program = await WebAssembly.compile(Uint8Array.of(0,97,115,109,1,0,0,0));
      return structuredClone(program) instanceof WebAssembly.Module;
    } catch {
      return false;
    }
  });
  await open('uikit-search-card');
  await open('uikit-home');
  await open('maps');
  await open('saved');
  await open('uikit-home');
  if (supportsCloning) {
    assert.deepEqual(programs, [
      { name: 'TCGerIOS', parent: true },
      { name: 'AppPathUIKit', parent: true },
    ]);
  } else assert.equal(programs.filter((p) => !p.parent).length, 5);
  assert.deepEqual(errors, []);
  console.log('Verified fresh sessions.', supportsCloning ? 'One download per app.' : 'Using normal loader.');
} finally {
  await browser.close();
}
