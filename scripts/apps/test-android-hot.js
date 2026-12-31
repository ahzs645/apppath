// Real edits in disposable copies. Use --preview to compare TCGer's Kotlin
// Source and Preview with Instant Swift. By default test APK reinstalls.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright-core';
import { androidCheckout } from './hot/android.js';
import { checkout } from './checkout.js';

const {
  values: { preview },
} = parseArgs({ options: { preview: { type: 'boolean' } } });
const project = await mkdtemp(join(tmpdir(), 'apppath-android-'));
let browser, server;
try {
  const args = preview
    ? ['scripts/apps/hot/server.js', '--app', 'tcger', '--android']
    : ['scripts/apps/wasmdroid/start.js', '--project', project];
  const env = { ...process.env };
  if (preview) {
    const main = 'mobile-apps/android/app/src/main';
    await cp(join(androidCheckout(), main), join(project, main), { recursive: true, dereference: true });
    for (const path of ['apps/mobile', 'packages', 'mobile-apps/ios/TCGer/TCGer', 'package.json']) {
      await cp(join(checkout('tcger'), path), join(project, path), {
        recursive: true,
        dereference: true,
        filter: (file) => !['.git', 'node_modules', 'build'].includes(basename(file)),
      });
    }
    env.APPPATH_TCGER = env.TCGER_ANDROID = project;
  } else {
    await cp('scripts/apps/android-sample', project, {
      recursive: true,
      filter: (path) => !['.gradle', '.kotlin', 'build', 'local.properties'].includes(basename(path)),
    });
  }
  server = spawn(process.execPath, [...args, '--port', '0'], {
    stdio: ['ignore', 'pipe', 'inherit'],
    env,
  });
  const site = await new Promise((done, fail) => {
    let output = '';
    server.once('error', fail);
    server.once('exit', () => fail(Error('Local server stopped')));
    server.stdout.on('data', (chunk) => {
      process.stdout.write(chunk);
      output += chunk;
      const url = output.match(/http:\/\/127\.0\.0\.1:\d+\//);
      if (url) done(url[0]);
    });
  });
  browser = await chromium.launchPersistentContext('', {
    executablePath: process.env.CHROME_PATH,
    viewport: { width: 1440, height: 960 },
    colorScheme: 'light',
    args: ['--enable-unsafe-swiftshader', '--mute-audio'],
  });
  const page = await browser.newPage();
  const errors = [];
  browser.on('weberror', (e) => errors.push(e.error().message));
  const picture = async (name) => {
    if (process.env.SCREENSHOTS)
      await page.screenshot({ path: join(process.env.SCREENSHOTS, name + '.png') });
  };
  if (preview) await dashboards(page, site, picture);
  else await counter(page, site, picture);
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  if (server && server.exitCode === null && server.signalCode === null) {
    const exit = once(server, 'exit');
    server.kill();
    await exit;
  }
  await rm(project, { recursive: true });
}

async function counter(page, site, picture) {
  const file = join(project, 'app/src/main/java/dev/apppath/counter/MainActivity.kt');
  const original = await readFile(file, 'utf8');
  const edit = (value) => writeFile(file, original.replace('"Card counter"', value));
  const at = (id) => page.locator('#' + id);
  const phone = at('apk-phone iframe');
  const guest = (command) =>
    phone.evaluate(async (el, cmd) => {
      const output = await el.contentWindow.vm.exec('/system/bin/sh', ['-c', cmd]);
      return output.stdout.trim();
    }, command);
  const pid = () => guest('pidof dev.apppath.counter');
  const installs = () => phone.evaluate((el) => el.contentWindow.android.apk.length);
  const waitForInstall = async (count) => {
    await page.waitForFunction(
      (n) => {
        const guest = document.querySelector('#apk-phone iframe')?.contentWindow.android;
        return (
          !document.getElementById('apk-error').hidden ||
          (guest?.apk.length === n && !document.getElementById('apk-window').hasAttribute('data-busy'))
        );
      },
      count,
      { timeout: 900000 },
    );
    assert.equal(await at('apk-error').textContent(), '');
    assert.equal(await installs(), count);
    assert.match(await at('apk-state').textContent(), /Watching edits/);
  };
  await page.goto(site + 'AppPath-Views.html?clock=test#android-home');
  await at('state[data-phase=ready]').waitFor({ timeout: 90000 });
  await at('apk-open').click();
  await at('apk-local').waitFor();
  await page.waitForFunction(
    () =>
      document.querySelector('#apk-run:not([hidden]):enabled') ||
      document.getElementById('apk-hint').textContent.includes('failed'),
    null,
    { timeout: 1200000 },
  );
  assert(
    (await at('apk-run').isVisible()) && (await at('apk-run').isEnabled()),
    await at('apk-hint').innerText(),
  );
  await picture('watch');
  await at('apk-run').click();
  await waitForInstall(1);
  const first = await pid();
  assert.match(first, /^\d+$/);
  await phone.evaluate((el) => (el.contentWindow.samePhone = true));
  // A foreground activity can still be blank. Compare three regions in
  // the guest's 1080 × 1920 frame. The two numerals change together on a
  // tap, then only the in-memory one should return to the original zero.
  const rendered = async (matches) => {
    let previous;
    for (const end = Date.now() + 90000; Date.now() < end; await page.waitForTimeout(350)) {
      const frame = await page.evaluate(
        async (data) => {
          const image = await createImageBitmap(new Blob([data], { type: 'image/png' }));
          const { width, height } = image;
          const ctx = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true });
          ctx.drawImage(image, 0, 0);
          image.close();
          // Wait for the teal button, below the two counts.
          const [r, g, b] = ctx.getImageData(width * 0.2, height * 0.7, 1, 1).data;
          if (r > 20 || Math.abs(g - 105) > 15 || Math.abs(b - 91) > 15) return;
          const rows = async (top, bottom) => {
            const area = ctx.getImageData(width * 0.06, height * top, width * 0.88, height * (bottom - top));
            const hash = await crypto.subtle.digest('SHA-256', area.data);
            return [...new Uint8Array(hash)].join('.');
          };
          return {
            title: await rows(0.29, 0.37),
            saved: await rows(0.47, 0.56),
            recent: await rows(0.57, 0.63),
          };
        },
        new Uint8Array(await phone.screenshot()),
      );
      if (frame && matches(frame) && JSON.stringify(previous) === JSON.stringify(frame)) return frame;
      previous = frame;
    }
    await picture('missing-screen');
    assert.fail('The counter did not draw the expected title and card counts.');
  };
  const initial = await rendered(() => true);
  const box = await phone.boundingBox();
  const tap = () => page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.7);
  await tap();
  const one = await rendered(
    (v) => v.title === initial.title && v.saved !== initial.saved && v.recent !== initial.recent,
  );
  await tap();
  const two = await rendered(
    (v) => v.title === initial.title && v.saved !== one.saved && v.recent !== one.recent,
  );
  const saved = async () => {
    const data = await guest('run-as dev.apppath.counter cat shared_prefs/collection.xml');
    assert.match(data, /name="total" value="2"/);
  };
  await saved();
  await picture('before');
  await edit('missingTitle');
  await at('apk-error').waitFor({ timeout: 300000 });
  assert.match(await at('apk-error').textContent(), /last app/);
  assert.equal(await installs(), 1);
  assert.equal(await pid(), first);
  await saved();
  await picture('broken');
  console.log('OK a compile error leaves the last working app and its state alone');

  await at('apk-preview').click();
  const start = Date.now();
  await edit('"My collection"');
  await page.waitForFunction(() => document.getElementById('apk-error').hidden, null, { timeout: 300000 });
  await waitForInstall(2);
  assert(!(await at('apk-window').isVisible()));
  await picture('background');
  await at('apk-resume').click();
  assert(await phone.evaluate((el) => el.contentWindow.samePhone));
  const second = await pid();
  assert.match(second, /^\d+$/);
  assert.notEqual(second, first);
  await rendered((v) => v.title !== initial.title && v.saved === two.saved && v.recent === initial.recent);
  await saved();
  await picture('after');
  console.log(
    'OK the updated APK reopened in the same phone with two saved cards and zero since launch,',
    Date.now() - start,
    'ms',
  );
  await at('apk-stop').click();
  await at('apk-end').click();
  await phone.waitFor({ state: 'detached' });
}

// The two sample dashboards share a server but have independent reloads.
// Kotlin should replace the preview document and Swift should redraw in place.
async function dashboards(page, site, picture) {
  const main = 'mobile-apps/android/app/src/main/java/com/ahmadjalil/tcger/ui/screens/DashboardScreen.kt';
  const ios = 'mobile-apps/ios/TCGer/TCGer/Views/DashboardView.swift';
  const kotlin = await readFile(join(project, main), 'utf8');
  const swift = await readFile(join(project, ios), 'utf8');
  assert(kotlin.includes('ScreenTitle("TCGer",'), 'Use the TCGer revision in android-ui/revision.txt.');
  assert(swift.includes('.navigationTitle("Dashboard")'), 'Check the TCGer iOS dashboard title.');
  const built = async (after = 0) => {
    for (const end = Date.now() + 1200000; Date.now() < end; await page.waitForTimeout(500)) {
      const state = await (await page.request.get(site + 'lab/hot/state')).json();
      if (state.busy) continue;
      assert(!state.errors.android, state.errors.android);
      const update = state.changes.find((item) => item.app === 'android' && item.version > after);
      if (update) return update.version;
    }
    assert.fail('No Android Preview build arrived.');
  };
  const first = await built();
  await page.goto(site + 'AppPath-Views.html?clock=test#android-home');
  await page.evaluate(async () => {
    const { readAloud } = await import(new URL('./lab/views/accessibility.js', location.href).href);
    window.says = (value) => {
      const el = document.querySelector('#phone iframe');
      return (
        el?.contentDocument?.documentElement?.dataset.android === 'ready' &&
        readAloud(el.contentWindow).some((item) => item.speech === value)
      );
    };
  });
  const title = (heading) => page.waitForFunction((text) => window.says(text), heading, { timeout: 90000 });
  await title('TCGer');
  const android = page.locator('#phone iframe').contentFrame();
  await android.locator('html').evaluate((el) => (el.dataset.beforeEdit = 'yes'));
  const source = await page.context().newPage();
  await source.goto(site + 'lab/compose/?watch=1');
  const inferred = (title) => source.locator('#content').getByText(title, { exact: true });
  await inferred('TCGer').waitFor();
  await source.evaluate(() => (window.beforeEdit = true));
  const other = await page.context().newPage();
  await other.goto(site + 'lab/instant/?view=Home');
  const instant = (value) => other.locator('html[data-instant=ready][data-screen-title="' + value + '"]');
  await instant('Dashboard').waitFor({ timeout: 60000 });
  await other.evaluate(() => (window.beforeEdit = true));
  await picture('preview-initial');
  const start = Date.now();
  await writeFile(join(project, main), kotlin.replace('ScreenTitle("TCGer",', 'ScreenTitle("Local cards",'));
  await inferred('Local cards').waitFor();
  const sourceTime = Date.now() - start;
  assert(await source.evaluate(() => window.beforeEdit));
  assert(await instant('Dashboard').isVisible());
  // Exercise Instant while Gradle is busy, and check the original phone afterwards.
  await android.locator('html[data-hot=working]').waitFor({ timeout: 30000 });
  const edited = Date.now();
  await writeFile(
    join(project, ios),
    swift.replace('.navigationTitle("Dashboard")', '.navigationTitle("Local cards")'),
  );
  await instant('Local cards').waitFor();
  const swiftTime = Date.now() - edited;
  const version = await built(first);
  await title('Local cards');
  const previewTime = Date.now() - start;
  assert(await inferred('Local cards').isVisible());
  assert.equal(await android.locator('html').getAttribute('data-hot-version'), String(version));
  assert.equal(await android.locator('html').getAttribute('data-before-edit'), null);
  assert(await instant('Local cards').isVisible());
  assert(await other.evaluate(() => window.beforeEdit));
  const result = await other.evaluate(() => JSON.parse(document.documentElement.dataset.hotResult));
  assert(result.used && !result.error);
  const details = await page.request.get(
    site + 'lab/hot/source?app=android&path=' + encodeURIComponent(main),
  );
  assert(details.ok());
  assert((await details.text()).includes('Local cards'));
  await picture('preview-updated');
  console.log(
    'OK the TCGer dashboards changed independently. Kotlin source',
    sourceTime,
    'ms, Instant Swift',
    swiftTime,
    'ms, Android Preview',
    previewTime,
    'ms',
  );
}
