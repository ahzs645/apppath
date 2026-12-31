// With an ordinary PAGES_URL, test the switch and setup help without a VM.
// On the local viewer add --apk FILE or --configured to boot a real phone.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright-core';
import { editBinder } from './test-binder.js';

const { values } = parseArgs({
  options: {
    apk: { type: 'string' },
    configured: { type: 'boolean' },
    package: { type: 'string' },
    swift: { type: 'boolean' },
  },
});
const site = new URL(process.env.PAGES_URL || 'http://127.0.0.1:4688/');
const launch = values.apk || values.configured;
if ((values.package || values.swift) && !launch)
  throw Error('Pass --apk FILE or --configured to test the package.');
if (values.apk && values.configured) throw Error('Choose either --apk FILE or --configured.');
if (launch && !['127.0.0.1', 'localhost'].includes(site.hostname))
  throw Error('Test an APK on a local AppPath server only.');

// A temporary regular profile gives the system image and data disk room.
const desktop = { width: 1440, height: 960 };
const browser = await chromium.launchPersistentContext('', {
  executablePath: process.env.CHROME_PATH,
  viewport: desktop,
  colorScheme: 'light',
  args: ['--enable-unsafe-swiftshader', '--mute-audio'],
});
const errors = [];
const page = await browser.newPage();
const at = (id) => page.locator('#' + id);
const picture = async (name) => {
  if (process.env.SCREENSHOTS) await page.screenshot({ path: join(process.env.SCREENSHOTS, name + '.png') });
};
page.setDefaultTimeout(20000);
page.on('pageerror', (e) => errors.push(e.message));
const asked = [];
page.on('request', (request) => {
  const url = new URL(request.url());
  if (
    /^https?:$/.test(url.protocol) &&
    url.origin !== site.origin &&
    request.headers().referer?.startsWith(site.origin + '/wasmdroid')
  )
    errors.push('Guest requested ' + url.origin);
  if (url.origin === site.origin && /^(\/wasmdroid|\/lineage\/|\/files\/)/.test(url.pathname))
    asked.push(url.pathname);
  if (
    request.method() !== 'GET' &&
    !['HEAD', 'OPTIONS'].includes(request.method()) &&
    url.pathname !== '/session'
  )
    errors.push('Unexpected request ' + request.method() + ' ' + url.pathname);
});
const phone = at('apk-phone iframe');
const preview = at('phone iframe');
const loaded = () => at('state[data-phase=ready]').waitFor({ timeout: 60000 });
const click = (id) => at(id).click();

async function fits(width, height, name) {
  await page.setViewportSize({ width, height });
  assert(
    await at('apk-window').evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    'Overflow at ' + width,
  );
  const bounds = await at('apk-window').boundingBox();
  for (const control of await at('apk-window').locator('button:visible, a:visible, select:visible').all()) {
    const box = await control.boundingBox();
    assert(box.x >= bounds.x - 1 && box.x + box.width <= width + 1, await control.innerText());
  }
  if (await phone.count()) {
    const box = await phone.boundingBox();
    const holder = await at('apk-phone').boundingBox();
    assert(Math.abs(box.width - holder.width) < 1 && Math.abs(box.height - holder.height) < 1);
    assert(Math.abs((box.width * 16) / 9 - box.height) < 2);
  }
  await picture(name + '-' + width);
}

async function switchModes() {
  await page.goto(new URL('AppPath-Views.html?clock=test#android-home', site).href);
  await loaded();
  assert.equal(await at('apk-preview').getAttribute('aria-pressed'), 'true');
  assert.deepEqual(asked, [], 'Preview should not contact the optional server');
  await preview.evaluate((el) => (el.contentWindow.kept = 'same Android preview'));
  await picture('preview');
  await at('compose-open').focus();
  await page.keyboard.press('Enter');
  const source = at('compose-window');
  const quick = source.contentFrame();
  await quick.locator('html[data-compose=ready]').waitFor();
  assert.equal(await at('compose-open').getAttribute('aria-pressed'), 'true');
  const bounds = await source.boundingBox();
  assert.equal(Math.round(bounds.x + bounds.width), desktop.width);
  assert.equal(bounds.height, desktop.height);
  await quick.locator('#screen').selectOption({ label: 'Collection' });
  await quick.getByRole('button', { name: 'Add a card' }).click();
  await quick.locator('#content').getByText('1 card', { exact: true }).waitFor();
  assert.deepEqual(asked, [], 'Source should not start Android');
  await quick.locator('#back').click();
  await source.waitFor({ state: 'hidden' });
  assert.equal(await preview.evaluate((el) => el.contentWindow.kept), 'same Android preview');
  await click('compose-open');
  await quick.locator('#content').getByText('1 card', { exact: true }).waitFor();
  await picture('source-kept');
  await click('apk-preview');
  console.log('OK Source and Preview kept independent state without starting Android');
  await at('apk-open').focus();
  await page.keyboard.press('Enter');
  await at('apk-window').waitFor();
  await page.locator('#apk-local:visible, #apk-setup:visible').waitFor();
  const available = await at('apk-local').isVisible();
  assert.equal(await at('apk-open').getAttribute('aria-pressed'), 'true');
  assert(await at('phone').evaluate((el) => !!el.closest('[inert]')));
  assert.equal(await phone.count(), 0);
  assert(asked.every((path) => path === '/wasmdroid/config'));
  if (!available) {
    assert(await at('apk-setup').isVisible());
    assert.equal(await at('apk-choose').isVisible(), false);
    if (!(await page.evaluate(() => crossOriginIsolated))) assert.deepEqual(asked, []);
    if (await at('apk-copy').isVisible()) {
      await page.evaluate(() => {
        Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
      });
      await click('apk-copy');
      await at('apk-error').waitFor();
      assert.equal(await page.evaluate(() => getSelection().toString()), 'npm run wasmdroid');
      await page.evaluate(() => delete navigator.clipboard);
      await picture('copy-manually');
    }
    console.log('OK setup help without WasmDroid');
  } else {
    const theme = at('apk-theme');
    assert.equal(await theme.inputValue(), 'browser');
    assert(await theme.evaluate((el) => el.getBoundingClientRect().height >= 44));
    assert.deepEqual(await theme.locator('option').evaluateAll((items) => items.map((el) => el.value)), [
      'browser',
      'light',
      'dark',
    ]);
    const notice = await at('apk-licenses').evaluate(async (link) => (await fetch(link.href)).text());
    assert.match(notice, /Aditya Salunkhe/);
    await at('apk-space').evaluate((el) => {
      const dataTransfer = new DataTransfer();
      for (const name of ['one.apk', 'two.apk']) dataTransfer.items.add(new File(['broken'], name));
      el.dispatchEvent(new DragEvent('drop', { dataTransfer, bubbles: true, cancelable: true }));
    });
    assert.match(await at('apk-error').innerText(), /one APK/);
    await at('apk-file').setInputFiles({
      name: 'bad.apk',
      mimeType: 'text/plain',
      buffer: Buffer.from('broken'),
    });
    await at('apk-error').waitFor();
    assert.match(await at('apk-error').innerText(), /signed Android/);
    assert.equal(await phone.count(), 0);
    console.log('OK bad file rejected without a boot');
  }
  await page.keyboard.press('Escape');
  await at('apk-window').waitFor({ state: 'hidden' });
  assert(await preview.evaluate((el) => el.contentWindow.kept === 'same Android preview'));
  assert.equal(await at('phone').evaluate((el) => !!el.closest('[inert]')), false);
  // Reopen the catalogue on a narrow phone, then go back using the header.
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({
      colorScheme,
      reducedMotion: colorScheme === 'dark' ? 'reduce' : 'no-preference',
    });
    await page.setViewportSize({ width: 320, height: 640 });
    await click('browse');
    await click('apk-open');
    await fits(320, 640, colorScheme);
    await fits(390, 844, colorScheme);
    await fits(1440, 960, colorScheme);
    await click('apk-return');
  }
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'no-preference' });
  await click('apk-open');
  // A completed Swift build uses this hook. A catalogue choice made while
  // Android is up must win over the pending restart.
  await preview.evaluate((el) => el.appPathReload());
  assert(await at('apk-window').isVisible(), 'A preview rebuild interrupted Full APK');
  await click('items a[data-id="android-binders"]');
  await loaded();
  assert(!(await at('apk-window').isVisible()));
  assert.equal(new URL(page.url()).hash, '#android-binders');
  await click('apk-open');
  await preview.evaluate((el) => {
    el.contentWindow.outdated = true;
    el.appPathReload();
    el.appPathReload();
  });
  assert(await at('apk-window').isVisible());
  assert(await preview.evaluate((el) => el.contentWindow.outdated));
  await click('apk-return');
  await loaded();
  assert(!(await preview.evaluate((el) => el.contentWindow.outdated)));
  assert.equal(new URL(page.url()).hash, '#android-binders');
  await click('apk-open');
  console.log('OK rebuilds wait for Preview and respect a new catalogue choice');
  if (launch) assert(available, 'Use a WasmDroid server and a browser with WebGL 2 and JSPI.');
  console.log('OK keyboard, Preview state, catalogue links, both themes and three viewport widths');
}

async function boot() {
  if (values.configured) await click('apk-run');
  else {
    const [picker] = await Promise.all([page.waitForEvent('filechooser'), click('apk-choose')]);
    await picker.setFiles(values.apk, { timeout: 120000 });
  }
  await phone.waitFor({ state: 'attached', timeout: 60000 });
}
async function stop() {
  await click('apk-stop');
  await at('apk-confirm').waitFor();
  await click('apk-end');
  await phone.waitFor({ state: 'detached' });
  assert.equal(await at('apk-elapsed').textContent(), '');
  assert(!(await at('apk-resume').isVisible()));
  assert(!(await at('apk-stop').isVisible()));
}

// Android can report a foreground activity before it paints. Check the
// screenshot inside the system bars and below the install notification.
async function painted() {
  for (const end = Date.now() + 90000; Date.now() < end; await page.waitForTimeout(500)) {
    const shot = await phone.screenshot();
    const visible = await page.evaluate(async (data) => {
      const bitmap = await createImageBitmap(new Blob([data], { type: 'image/png' }));
      const ctx = new OffscreenCanvas(100, 180).getContext('2d');
      ctx.drawImage(bitmap, 0, 0, 100, 180);
      bitmap.close();
      const { data: pixels } = ctx.getImageData(5, 36, 90, 117);
      let different = 0;
      for (let i = 4; i < pixels.length; i += 4)
        if (
          Math.abs(pixels[i] - pixels[0]) +
            Math.abs(pixels[i + 1] - pixels[1]) +
            Math.abs(pixels[i + 2] - pixels[2]) >
          60
        )
          different++;
      return different > 50;
    }, new Uint8Array(shot));
    if (visible) return;
  }
  assert.fail('The foreground app did not paint any visible content.');
}

async function realPhone() {
  assert.equal(await at('apk-theme').inputValue(), 'browser');
  await at('apk-theme').selectOption('dark');
  await boot();
  assert.equal(new URL(await phone.getAttribute('src')).searchParams.get('dark'), '1');
  await stop();
  // Cover both paths to a light Android screen. A configured APK uses an
  // explicit override in a dark browser. The picker follows a light browser.
  if (values.configured) await page.emulateMedia({ colorScheme: 'dark' });
  await at('apk-theme').selectOption(values.configured ? 'light' : 'browser');
  await picture('selected-theme');
  console.log('OK cancelled startup');
  const start = Date.now();
  await boot();
  await click('apk-return');
  await at('apk-resume[data-busy]').waitFor();
  await picture('boot-in-background');
  await click('apk-resume');
  await at('apk-elapsed').waitFor();
  await picture('starting');
  assert.equal(new URL(await phone.getAttribute('src')).searchParams.get('dark'), '0');
  await page.waitForFunction(
    () => {
      const pane = document.querySelector('#apk-window');
      return !pane.hasAttribute('data-busy') || !document.querySelector('#apk-error').hidden;
    },
    null,
    { timeout: 620000 },
  );
  assert.equal(await at('apk-error').textContent(), '');
  assert.equal(await at('apk-elapsed').textContent(), '');
  assert.match(await at('apk-state').textContent(), /App opened/);
  const info = await phone.evaluate(async (iframe) => {
    const { android, vm } = iframe.contentWindow;
    const { pkg, opened, at } = android.apk.at(-1);
    const cmd = 'getprop ro.build.version.sdk; dumpsys activity activities | grep -m1 topResumedActivity';
    const output = await vm.exec('/system/bin/sh', ['-c', cmd]);
    return { pkg, installMs: opened - at, activity: output.stdout };
  });
  console.log('Guest reported', info, 'Total', Date.now() - start, 'ms');
  assert.match(info.activity, /^37\s/);
  assert(info.activity.includes(info.pkg + '/'));
  if (values.package) assert.equal(info.pkg, values.package);
  await painted();
  console.log('App visible after', Date.now() - start, 'ms');
  await phone.evaluate((el) => (el.contentWindow.kept = 'same phone'));
  await fits(1440, 960, 'apk');
  await page.emulateMedia({ colorScheme: 'dark' });
  await fits(390, 844, 'apk-dark');
  await fits(320, 640, 'apk-dark');
  await click('apk-stop');
  await picture('confirm-dark');
  await page.keyboard.press('Escape');
  await at('apk-confirm').waitFor({ state: 'hidden' });
  await page.setViewportSize(desktop);
  await page.emulateMedia({ colorScheme: 'light' });
  // Browser appearance should not trigger an Android activity restart.
  assert.match(await phone.evaluate((el) => el.contentWindow.android.state.look), /\?dark=0/);
  await click('apk-preview');
  await click('system [value=TCGer]');
  await loaded();
  assert.equal(new URL(page.url()).hash, '#uikit-collections');
  await click('items a[data-id="uikit-home"]');
  await loaded();
  assert(!(await at('android-runtime').isVisible()));
  const swift = page.url();
  assert.match(swift, /#uikit-home$/);
  await preview.evaluate((el) => (el.contentWindow.kept = 'same Swift preview'));
  await picture('swift-with-apk');
  if (values.swift) {
    await editBinder(page, preview.contentFrame());
    await picture('swift-edited');
  }
  await click('apk-resume');
  assert(await phone.evaluate((el) => el.contentWindow.kept === 'same phone'));
  await click('apk-return');
  assert.equal(page.url(), swift);
  assert(await at('apk-resume').evaluate((el) => document.activeElement === el), 'Lost keyboard focus');
  assert(await preview.evaluate((el) => el.contentWindow.kept === 'same Swift preview'));
  if (values.swift) {
    const totals = preview.contentFrame().locator('[aria-label="Square On Square TOTAL COPIES 13"]');
    await totals.waitFor({ state: 'attached' });
    console.log('OK Swift binder and card edit survived visiting Android');
  }
  await click('apk-resume');
  await painted();
  const resumed = await phone.evaluate(async (iframe) => {
    const { vm } = iframe.contentWindow;
    const cmd = 'cmd uimode night; dumpsys activity activities | grep -m1 topResumedActivity';
    return (await vm.exec('/system/bin/sh', ['-c', cmd])).stdout;
  });
  assert.match(resumed, /Night mode: no/);
  assert(resumed.includes(info.pkg + '/'), resumed);
  await picture('resumed');
  await stop();
  await page.waitForFunction(
    async () => !(await navigator.locks.query()).held.some((l) => l.name === 'kwdisk:android'),
  );
  await page.waitForFunction(
    async () => !(await indexedDB.databases()).some((db) => db.name === 'kwdisk:android-gpu1'),
  );
  console.log('OK Android 17, APK foreground, resizes, Swift round trip, confirmed stop and disk cleanup');
}

try {
  await switchModes();
  if (launch) await realPhone();
  assert.deepEqual(errors, []);
} catch (error) {
  await picture('failure');
  throw error;
} finally {
  await browser.close();
}
