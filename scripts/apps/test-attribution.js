// Exercise the app's own information controls on the direct UIKitWeb route.
// Gallery credits outside the phone have separate coverage in test-credit-hosts.
import { chromium, webkit } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { chromePath } from '../../src/runtimes/web.js';
import { observeMaps, settleMaps } from './pgmaps/map-ready.js';

const wk = process.argv.includes('--webkit');
const out = process.env.CREDIT_OUT || 'dist/credits' + (wk ? '-webkit' : '');
const base = new URL('lab/pgmaps-uikit/', process.env.PAGES_URL || 'http://127.0.0.1:4677/');
mkdirSync(out, { recursive: true });
const browser = await (wk ? webkit : chromium).launch({
  ...(wk
    ? { executablePath: process.env.WEBKIT_PATH }
    : { executablePath: chromePath(), args: ['--enable-unsafe-swiftshader'] }),
  ...(process.env.LAB_PROXY
    ? { proxy: { server: process.env.LAB_PROXY, bypass: '127.0.0.1,localhost' } }
    : {}),
});
const phone = { width: 402, height: 874 };
const page = await browser.newPage({ viewport: phone, hasTouch: true });
const scale = Number(process.env.PGMAPS_TEST_SCALE || 1);
assert(scale >= 1 && scale <= 6);
page.setDefaultTimeout(45000 * scale);
await observeMaps(page);
// Measure the label in the frame that renders it. On a busy software
// WebGL device a round trip to the driver can take the full five seconds.
await page.addInitScript(() => {
  if (window !== window.top || !location.search.includes('page=explore')) return;
  const observer = new MutationObserver(() => {
    const button = document.querySelector('[aria-label="Map information"]');
    const glass = button?.querySelector('[data-testid="glass"]');
    if (!glass) return;
    if (/© OpenMapTiles\s*© OpenStreetMap/.test(button.textContent)) {
      const { width, right } = glass.getBoundingClientRect();
      if (width > 100 && !window.openingCredits)
        window.openingCredits = { width, right, start: performance.now() };
    } else if (window.openingCredits) {
      window.openingCredits.duration = performance.now() - window.openingCredits.start;
      observer.disconnect();
    }
  });
  observer.observe(document, { childList: true, subtree: true, characterData: true });
});
const errors = [],
  records = [];
page.on('pageerror', (error) => errors.push(error.message));
page.on('dialog', async (d) => {
  errors.push(d.message());
  await d.dismiss();
});
const start = (id) => page.goto(new URL('?page=' + id, base).href, { waitUntil: 'domcontentloaded' });
const shot = (id) => page.screenshot({ path: out + '/' + id + '.png' });
const button = (name) => page.getByRole('button', { name, exact: true });
const info = button('Map information').last();
const expanded = info.filter({ hasText: /© OpenMapTiles\s*© OpenStreetMap/ });
const dialog = page
  .locator('dialog.pg-credits[open]')
  .and(page.getByRole('dialog', { name: 'MapLibre Native iOS', exact: true }));
const first = dialog.locator('a,button').first();
const outside = () => page.touchscreen.tap(12, page.viewportSize().height * 0.6);
const by = (id) => page.getByTestId(id).first();

async function checkMap(route, name) {
  const { maps } = await settleMaps(page, route, scale);
  assert(
    maps.some((map) => map.features > 0),
    name + ' has no painted map',
  );
  assert.equal(
    await page.locator('.maplibregl-ctrl-attrib:visible').count(),
    0,
    name + ' has a duplicate GL strip',
  );
  records.push({ name, maps });
  await shot(name);
}

async function checkInfo(name) {
  const glass = info.getByTestId('glass');
  await glass.waitFor();
  const state = await glass.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return {
      x: r.x,
      y: r.y,
      width: r.width,
      height: r.height,
      right: r.right,
      radius: parseFloat(style.borderRadius),
      filter: style.backdropFilter || style.webkitBackdropFilter,
      reachable: el.closest('[role=button]').contains(hit),
    };
  });
  const { width } = page.viewportSize();
  assert(
    state.reachable && state.y > 45 && state.y < 230 && state.right <= width && state.right > width - 24,
    name + ' information button is covered or offscreen ' + JSON.stringify(state),
  );
  assert(
    state.height >= 44 && state.radius >= 20 && /blur\(/.test(state.filter),
    name + ' lost the glass control',
  );
  records.push({ name, ...state });
  return state;
}

// The sheet can reflow before MapLibre's ResizeObserver sees the new viewport.
// An already painted map in WPE can also miss the next all-sources idle event.
async function waitForSheetMap(name) {
  const probe = await page.evaluateHandle(({ width, height, wk }) => {
    const state = { target: [width, height] };
    const backing = window.appPathMapFrame;
    let painted;
    function frame(canvas, removed) {
      backing?.(canvas, removed);
      if (!removed && canvas.clientWidth === width && canvas.clientHeight === height) {
        painted = canvas;
        state.frame = [canvas.width, canvas.height];
      }
    }
    function settled() {
      const canvas = document.querySelector('.maplibregl-canvas');
      const [map] = window.readPreviewMaps();
      state.viewport = [innerWidth, innerHeight];
      state.canvas = canvas && [canvas.clientWidth, canvas.clientHeight];
      state.map = map;
      state.moving = window.previewCamera()?.moving;
      state.pending = !!canvas?.closest('[data-map-drawing="pending"]');
      state.busy = window.previewBusy();
      if (innerWidth !== width || innerHeight !== height) return false;
      if (canvas?.clientWidth !== width || canvas.clientHeight !== height) return false;
      if (state.pending || state.busy || state.moving !== false || !map || map.quiet < 450) return false;
      if (map.ready) return true;
      if (!wk) return false;
      // Ask for one real render, forwarding it to the existing glass sampler.
      // A fresh style must still clear its pending flag via MapLibre's idle.
      if (!state.requested) {
        state.requested = true;
        window.appPathMapFrame = frame;
        window.dispatchEvent(new Event('apppath-map-repaint'));
        return false;
      }
      if (painted !== canvas || map.quiet < 2500) return false;
      const [details] = window.readPreviewMaps(true);
      state.map = details;
      return details.overlays > 0 && details.features > details.overlays;
    }
    function finish() {
      if (window.appPathMapFrame === frame) window.appPathMapFrame = backing;
      return state;
    }
    return { settled, finish };
  }, { ...page.viewportSize(), wk });
  try {
    await page.waitForFunction((probe) => probe.settled(), probe, { polling: 250 });
  } finally {
    const state = await probe.evaluate((probe) => probe.finish());
    records.push({ name: name + '-map', ...state });
    await probe.dispose();
  }
}

async function checkSheet(name, tablet = false) {
  await first.waitFor();
  if (name === 'small-phone' || tablet) await waitForSheetMap(name);
  await dialog.getByRole('link', { name: 'OpenStreetMap', exact: true }).waitFor();
  if (wk && await page.evaluate(() => !!document.querySelector('.ap-frost[data-source=map]'))) {
    await page.waitForFunction(() => {
      const surfaces = [...document.querySelectorAll('dialog.pg-credits[open] > [data-ios-material]')];
      return surfaces.length === 1 && surfaces.every(surface =>
        surface.querySelector(':scope > .ap-frost[data-source=map]:not([hidden]) canvas'));
    });
  }
  const state = await dialog.evaluate(async (el) => {
    await Promise.all(el.getAnimations().map((animation) => animation.finished));
    const { left, right, top, bottom } = el.getBoundingClientRect();
    const actions = [...el.querySelectorAll('a,button')];
    const materials = [...el.querySelectorAll(':scope > [data-ios-material]')];
    return {
      left,
      right,
      top,
      bottom,
      actions: actions.map((item) => item.textContent.trim()),
      links: actions
        .filter((item) => item.tagName === 'A')
        .map(({ href, target, rel }) => ({ href, target, rel })),
      glass: materials.map(
        (item) => getComputedStyle(item).backdropFilter || getComputedStyle(item).webkitBackdropFilter,
      ),
      reachable: actions.every((item) => {
        const r = item.getBoundingClientRect();
        return (
          r.height >= 44 && item.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
        );
      }),
    };
  });
  const { width, height } = page.viewportSize();
  assert(state.left >= 0 && state.right <= width && state.top > 45 && state.bottom <= height);
  // iOS shows the list beside its button, which stays in view.
  const button = await info.getByTestId('glass').boundingBox();
  const middle = button.y + button.height / 2;
  assert(
    state.right < button.x + button.width - 30 && state.right > button.x - 24 - button.width,
    'the credits should stand beside the button ' + JSON.stringify({ state, button }),
  );
  assert(state.top < middle && state.bottom > middle, 'the pointer should reach the button');
  assert(Math.abs(state.right - state.left - 239) < 1);
  assert.equal(state.glass.length, 1, 'the credits should have one glass surface');
  assert(state.glass.every((filter) => /blur\(/.test(filter)) && state.reachable, JSON.stringify(state));
  assert.deepEqual(state.actions, ['OpenFreeMap', '© OpenMapTiles', 'Data From', 'OpenStreetMap']);
  const [free, tiles, osm] = state.links;
  assert.equal(state.links.length, 3);
  assert.equal(free.href, 'https://openfreemap.org/');
  assert.match(tiles.href, /^https:\/\/(?:www\.)?openmaptiles\.org\/$/);
  assert.equal(osm.href, 'https://www.openstreetmap.org/copyright');
  for (const link of state.links) {
    assert.equal(link.target, '_blank');
    assert.deepEqual(link.rel.split(/\s+/).sort(), ['noopener', 'noreferrer']);
  }
  records.push({ name, ...state });
  await shot(name);
}

async function dismiss(action) {
  await action();
  await dialog.waitFor({ state: 'hidden', timeout: 5000 });
  await info.waitFor();
}

// A source can update its attribution after the sheet opens. Change only
// the test page's link metadata, keeping the provider text and live map.
async function checkSourceUpdates() {
  const source = page.locator('.maplibregl-ctrl-attrib-inner a').filter({ hasText: 'OpenFreeMap' }).first();
  const original = await source.getAttribute('href');
  const set = (href) => source.evaluate((el, value) => el.setAttribute('href', value), href);
  const free = { name: 'OpenFreeMap', exact: true };
  for (const href of ['javascript:void(0)', 'https://name@example.org/', '/relative']) {
    await set(href);
    await dialog.getByRole('button', free).waitFor({ timeout: 3000 });
    assert.equal(await dialog.getByRole('link').count(), 2);
    await set(original);
    await dialog.getByRole('link', free).waitFor({ timeout: 3000 });
  }
}

async function checkAngle(pitch) {
  await button(pitch ? 'Show in 2D' : 'Show in 3D').waitFor();
  await page.waitForFunction((angle) => {
    const camera = window.previewCamera();
    return camera && !camera.moving && Math.abs(camera.pitch - angle) < 0.1;
  }, pitch);
  const camera = await page.evaluate(() => window.previewCamera());
  records.push({ name: 'campus-angle', ...camera });
  return camera;
}

try {
  await start('explore');
  // The five-second label can disappear before the map reaches its first idle event.
  await page.waitForFunction(() => window.openingCredits);
  await shot('startup');
  await page.waitForFunction(() => window.openingCredits?.duration);
  const opening = await page.evaluate(() => window.openingCredits);
  records.push({ name:'opening', ...opening });
  const { duration } = opening;
  assert(duration > 3500, 'startup credits vanished after only ' + Math.round(duration) + ' ms');
  // React removes its label before the final opacity frames have painted.
  await expanded.waitFor({ state: 'hidden' });
  await checkMap('explore', 'explore');
  const closed = await checkInfo('collapsed');
  assert(opening.width > closed.width + 60 && Math.abs(opening.right - closed.right) < 2);
  assert(Math.abs(closed.width - closed.height) < 2, 'the collapsed control should be round');
  await info.press('Enter');
  await checkSheet('credits');
  assert(
    await first.evaluate((el) => el === document.activeElement && getComputedStyle(el).outlineStyle !== 'none'),
    'Opening credits with the keyboard should visibly focus the first source',
  );
  await checkSourceUpdates();
  await dismiss(() => page.keyboard.press('Escape'));
  assert(await info.evaluate((el) => el === document.activeElement), 'Escape lost information focus');
  await info.tap();
  await page.setViewportSize({ width: 320, height: 640 });
  await checkSheet('small-phone');
  await page.setViewportSize({ width: 768, height: 1024 });
  await checkSheet('tablet', true);
  await dismiss(outside);
  await page.setViewportSize(phone);
  await info.tap();
  await first.waitFor();
  await dismiss(() => page.touchscreen.tap(12, 100));
  assert(!(await expanded.isVisible()), 'dismissing credits restarted the timer');

  await start('layers');
  await by('dated-imagery').tap();
  await by('imagery-source').waitFor();
  await by('imagery-opacity').evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await checkMap('imagery', 'imagery');

  await start('open-unbc');
  await page.locator('iframe[data-widget="IndoorDOM"]').first().waitFor();
  await by('indoor-legend').waitFor();
  await page.waitForFunction(() => !/Opening (UNBC|floor)/.test(document.body.innerText));
  // The campus opens outdoors.
  await button('Floor, Campus').waitFor();
  await by('indoor-floor').tap();
  await by('indoor-floor-1').tap();
  await button('Floor, Floor 1').waitFor();
  await page.waitForFunction(() => !/Opening (UNBC|floor)/.test(document.body.innerText));
  await checkMap('open-unbc', 'indoor');
  await checkInfo('campus-info');
  await checkAngle(42);
  await info.tap();
  const sources = by('indoor-basemap-credits');
  await by('indoor-make-default').waitFor();
  await sources.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.getByText(/^Campus sources$/i).waitFor();
  await page.getByText(/Roads © OpenStreetMap contributors, ODbL 1.0/).waitFor();
  assert(!(await dialog.isVisible()), 'campus information must open before the basemap sheet');
  await shot('campus-sources');
  await sources.tap();
  await sources.waitFor({ state: 'hidden' });
  await checkSheet('campus-credits');
  await dismiss(outside);
  await by('indoor-legend').waitFor();
  await button('Floor, Floor 1').waitFor();
  await by('indoor-angle').tap();
  const flat = await checkAngle(0);
  await by('indoor-angle').tap();
  const raised = await checkAngle(42);
  assert(Math.abs(flat.zoom - raised.zoom) < 0.01, 'tilting changed the floor zoom');
  await page.setViewportSize({ width: 360, height: 780 });
  await by('indoor-floor').tap();
  await by('indoor-floor-campus').tap();
  await button('Floor, Campus').waitFor();
  await checkAngle(0);
  await checkMap('open-unbc', 'campus-outdoors');
  const outdoor = records.at(-1).maps.at(-1);
  assert(outdoor.zoom > 14 && outdoor.zoom < 16 && outdoor.overlays > 0, 'outside the UNBC campus');
  await checkInfo('campus-compact');
  await by('indoor-floor').tap();
  await by('indoor-floor-2').tap();
  await button('Floor, Floor 2').waitFor();
  await checkAngle(42);
  await checkMap('open-unbc', 'floor-2');

  await page.setViewportSize(phone);
  await start('add');
  await by('add-point').tap();
  await page.getByText('Tap the map to place a point.', { exact: true }).waitFor();
  await checkMap('add', 'placing-point');
  await checkInfo('placing-info');
  assert.deepEqual(errors, []);
  console.log('OK startup credits, the list beside the button, secure sources, dismissal, campus floors and camera pitch');
} catch (error) {
  await shot('failed').catch(() => {});
  console.error(errors, records.at(-1));
  throw error;
} finally {
  writeFileSync(out + '/positions.json', JSON.stringify({ records, errors }, null, 2) + '\n');
  await browser.close();
}
