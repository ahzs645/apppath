// Enter through the public hill map. Use the packaged hill and the running
// simulator throughout, including when the native sheets obscure the ride.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { decode } from 'fast-png';
import { chromium } from 'playwright-core';
import { chromePath } from '../../src/runtimes/web.js';
import { rideTestMode, watchRideEngine } from './pgmaps/test-ride-engine.js';

// --last-spike uses the named start and skis. Capture all four gallery
// states in one session so the hill, time and equipment stay consistent.
const base = new URL('lab/pgmaps-uikit/', process.env.PAGES_URL || 'http://127.0.0.1:4677/');
const { named, smart, software, launch } = rideTestMode(process.argv.slice(2), base);
const gallery = named ? {
  ride: 'ski-last-spike',
  'options-medium': 'ski-last-spike-options',
  'options-large': 'ski-last-spike-expanded',
  paused: 'ski-last-spike-paused',
} : {};
const out = process.env.RIDE_OUT || (smart ? 'dist/ride-webgpu' : 'dist/ride');
const scale = Number(process.env.PGMAPS_TEST_SCALE || 1);
assert(scale >= 1 && scale <= 6);
mkdirSync(out, { recursive: true, mode: 0o700 });
const browser = await chromium.launch({
  executablePath: chromePath(),
  ...launch,
  ...(process.env.LAB_PROXY ? { proxy: { server: process.env.LAB_PROXY, bypass: '127.0.0.1,localhost' } } : {}),
});
const page = await browser.newPage({
  viewport: { width: 402, height: 874 }, hasTouch: true, colorScheme: 'light', permissions: [], acceptDownloads: false,
});
page.setDefaultTimeout(40000 * scale);
const checks = { passed: false, start: named ? 'the-last-spike' : 'free', terrain: false, errors: 0 };
const mismatches = [];
const label = name => page.getByLabel(name, { exact: true });
const pause = label('Pause ride');
const options = label('Ride options and map credits');
const sheet = page.locator('.pg-sheet[data-ios-ride][aria-label="Ride options"]');
const lamp = sheet.getByRole('switch', { name: 'Headlamp', exact: true });
const skis = sheet.getByText('Switch to skis', { exact: true });
const board = sheet.getByText('Switch to snowboard', { exact: true });
const handle = sheet.getByRole('button', { name: 'Change panel height' });
const close = sheet.getByLabel('Close', { exact: true });
const shot = name => page.screenshot({
  path: out + '/' + (gallery[name] || name) + '.png', timeout: name === 'failure' ? 30000 : 60000 * scale,
});
const box = async locator => locator.evaluate(el => {
  const r = el.getBoundingClientRect();
  return [r.x, r.y, r.width, r.height].map(Math.round);
});
// The toolbar has a fixed position. Hit-test its actual centre, then send a
// touchscreen tap without asking the 3D renderer for extra stability frames.
async function tapToolbar(button) {
  const [x, y] = await button.evaluate(el => {
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (!el.contains(document.elementFromPoint(x, y))) throw Error('Ride toolbar is covered');
    return [x, y];
  });
  await page.touchscreen.tap(x, y);
}
// Save every state, even when an earlier frame is a few points out of place.
function near(actual, expected) {
  if (!actual.every((n, i) => Math.abs(n - expected[i]) <= 1)) mismatches.push({ actual, expected });
}
page.on('response', response => {
  const url = new URL(response.url());
  // Field reads each hill's files from PGMaps.
  if (/\/data\/ski-hills\/revelstoke\/[0-9a-f]+-terrain\.bin$/.test(url.pathname) && response.ok())
    checks.terrain = true;
});
page.on('pageerror', () => checks.errors++);
page.on('dialog', async dialog => { checks.errors++; await dialog.dismiss(); });

async function panel(detent, rect) {
  const card = page.locator('.pg-sheet[data-ios-ride][data-detent=' + detent + ']');
  await card.waitFor();
  // Avoid measuring a CSS transition in flight. Record the first resting
  // geometry before tapping a row or scrolling the list.
  await handle.click({ trial: true });
  const bounds = await box(card);
  const toggle = await box(lamp);
  const button = await box(close);
  checks[detent] = { bounds, toggle, close: button };
  console.log('Ride options', detent, JSON.stringify(checks[detent]));
  await shot('options-' + detent);
  near(bounds, rect);
  near(button, detent === 'medium' ? [23, 430, 42, 42] : [16, 78, 44, 44]);
  near(toggle, detent === 'medium' ? [301, 664, 60, 27] : [305, 321, 63, 28]);
  assert.equal(await card.getAttribute('data-ios-material'), detent === 'medium' ? 'sheet' : null);
}

try {
  const engine = smart && await watchRideEngine(page, checks, base, software);
  console.log('Opening Revelstoke from open-ski-hills');
  await page.goto(new URL('?page=open-ski-hills', base).href, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.appPathUIKit?.name === 'UIKitWeb');
  await page.getByText('Revelstoke Mountain Resort', { exact: true }).first().waitFor();
  if (engine) await engine.choose();
  if (named) {
    await label('Find runs and lifts').tap();
    await page.getByTestId('ski-the-last-spike').tap();
    await page.getByTestId('ski-details').getByText('The Last Spike', { exact: true }).waitFor();
  }
  const start = page.getByTestId('ski-ride');
  assert.equal(await start.getAttribute('aria-label'), named ? 'Ride this run' : 'Free ride');
  if (engine) engine.starting();
  await start.tap();
  console.log('Loading the simulator', checks.start);
  if (named) {
    // Observe the live loader when present. A warm start may skip it.
    checks.loading = await label('Back to trail map').evaluate(button => {
      const row = button.parentElement;
      const spinner = row.querySelector('[role=progressbar]');
      if (!spinner) return null;
      const bounds = node => {
        const r = node.getBoundingClientRect();
        return [r.x, r.y, r.width, r.height].map(Math.round);
      };
      return { spinner: bounds(spinner), panel: bounds(row), button: bounds(button) };
    });
    if (checks.loading) {
      console.log('Simulator loader', JSON.stringify(checks.loading));
      await shot('loading');
    }
  }
  const failed = page.getByText(/^Try (online|again)$/).or(page.getByTestId('ride-graphics-error'));
  await pause.or(failed).first().waitFor({ timeout: 320000 });
  assert(!await failed.first().isVisible(), 'The simulator could not start');
  console.log('Checking first playable frame');
  // Read the host and its same-origin canvas together. Cross-frame geometry
  // queries cost a compositor pass per control on a software renderer.
  const canvas = await page.evaluateHandle(() => {
    const doc = document.querySelector('iframe[data-widget=SkiRide]').contentDocument;
    return doc.querySelector('[data-engine] canvas') || doc.querySelector('canvas.ride-canvas');
  });
  const geometry = await canvas.evaluate(el => {
    const host = el.ownerDocument.defaultView.frameElement.ownerDocument;
    const bounds = id => {
      const node = host.querySelector('button[data-testid=ski-' + id + ']');
      if (!node) throw Error('Missing native ride control ' + id);
      const r = node.getBoundingClientRect();
      return [r.x, r.y, r.width, r.height].map(Math.round);
    };
    return {
      canvas: [el.clientWidth, el.clientHeight, el.width, el.height],
      thumbs: el.closest('[data-thumbs]').dataset.thumbs,
      toolbar: ['pause', 'retry', 'pack', 'options'].map(bounds),
      buttons: ['wing', 'grab', 'boost', 'jump'].map(bounds),
    };
  });
  Object.assign(checks, geometry);
  assert.equal(checks.thumbs, 'native');
  near(checks.canvas.slice(0, 2), [402, 874]);
  assert(checks.canvas[2] > 0 && checks.canvas[3] > 0);
  checks.toolbar.forEach((bounds, i) => near(bounds, [10 + 52 * i, 70, 48, 48]));
  checks.buttons.forEach((bounds, i) => near(bounds, [242 + 80 * (i % 2), i < 2 ? 678 : 758, 68, 68]));
  console.log('First playable geometry', JSON.stringify(geometry));
  if (named) {
    console.log('Selecting skis through Ride options');
    await tapToolbar(options);
    await skis.or(board).waitFor();
    if (engine) await engine.picture(canvas, sheet);
    if (await skis.isVisible()) await skis.tap();
    await board.waitFor();
    await close.tap();
    await pause.waitFor();
    // Let the simulator's own stillness timer replace Steer with Set off.
    await page.waitForFunction(() => {
      const doc = document.querySelector('iframe[data-widget=SkiRide]').contentDocument;
      return doc.querySelector('.school-title')?.textContent === 'Set off' &&
        !doc.querySelector('.ride-toast.is-visible') && doc.querySelector('.hud-gear-value')?.textContent === 'Skis';
    }, null, { polling: 250, timeout: Math.max(325000, 90000 * scale) });
  }
  console.log('Capturing the rendered slope');
  const { width, data, channels } = decode(await shot('ride'));
  // Check the rendered slope away from the minimap, readouts and controls.
  const colors = new Set();
  for (let y = 300; y < 640; y += 4) for (let x = 40; x < 360; x += 4) {
    const i = (y * width + x) * channels;
    colors.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
  }
  assert(colors.size > 40, 'The terrain behind the controls is blank');
  if (engine) {
    await engine.active(canvas);
    checks.smartimposter.picture = true;
  }
  console.log('Opening Ride options and checking the headlamp switch');
  await tapToolbar(options);
  await panel('medium', [8, 415, 386, 451]);
  const initial = await lamp.getAttribute('aria-checked');
  assert(['true', 'false'].includes(initial));
  const state = on => sheet.locator(
    '[role=switch][aria-label=Headlamp][aria-checked=' + on + '][data-on=' + on + ']',
  ).waitFor();
  await lamp.tap();
  await state(initial !== 'true');
  await lamp.press(initial === 'true' ? 'ArrowRight' : 'ArrowLeft');
  await state(initial);
  await handle.tap();
  await panel('large', [0, 62, 402, 812]);
  if (named) assert(await board.isVisible());
  await handle.press('Home');
  await page.locator('.pg-sheet[data-ios-ride][data-detent=medium]').waitFor();
  await handle.press('End');
  await page.locator('.pg-sheet[data-ios-ride][data-detent=large]').waitFor();
  await sheet.getByText('How to ride', { exact: true }).tap();
  await sheet.getByText(/Steer with your left thumb/).scrollIntoViewIfNeeded();
  await shot('controls');
  await sheet.getByText('Hide controls', { exact: true }).tap();
  await close.tap();
  await sheet.waitFor({ state: 'hidden' });

  console.log('Pausing and resuming the same ride');
  await tapToolbar(pause);
  const resume = page.getByTestId('ride-resume');
  await resume.waitFor();
  assert(await canvas.evaluate(el => !!el.closest('.field-paused')));
  const altitude = await resume.getByText(/Altitude .+ m · Drop .+ m/).textContent();
  checks.altitude = Number(altitude.match(/Altitude (\d+) m/)[1]);
  await shot('paused');
  // Hart's firstRun.ts puts Free ride on Greenhorn, the longest easy run that
  // starts on a slope, at 2,061 m. The named run's uppermost segment is at 2,224 m.
  assert(Math.abs(checks.altitude - (named ? 2224 : 2061)) < 5, 'Unexpected Revelstoke start altitude');
  await resume.tap();
  await resume.waitFor({ state: 'hidden' });
  await pause.waitFor();
  assert(await canvas.evaluate(el => el.isConnected && !el.closest('.field-paused')), 'Original ride did not resume');
  await shot('resumed');

  // Holding Space on the native Jump button should start one continuous
  // press. Releasing it clears the button.
  console.log('Checking the Jump keyboard hold and release');
  const jump = page.getByTestId('ski-jump');
  const held = page.locator('[data-testid=ski-jump][data-ride-held]');
  await jump.focus();
  await page.keyboard.down('Space');
  try {
    await held.waitFor();
  } finally {
    await page.keyboard.up('Space');
  }
  await held.waitFor({ state: 'hidden' });
  assert(await jump.isVisible(), 'Game hid the controls instead of releasing Jump');
  if (engine) await engine.active(canvas);
  assert(checks.terrain, 'Revelstoke terrain was not fetched');
  assert.deepEqual(mismatches, [], 'Unexpected ride layout');
  assert.equal(checks.errors, 0);
  checks.passed = true;
  console.log('Ride passed', JSON.stringify(checks));
} catch (error) {
  console.error('Ride check failed', error.name, JSON.stringify(checks));
  await shot('failure').catch(() => {});
  throw error;
} finally {
  writeFileSync(out + '/results.json', JSON.stringify(checks, null, 2) + '\n');
  await browser.close();
}
