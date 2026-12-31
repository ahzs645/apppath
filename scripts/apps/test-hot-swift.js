// Edit TCGer's Swift files under `npm run hot -- --swift` and check the compiled app.
// It needs Swift 6.4.4 with its WebAssembly SDK and a checkout that was built once:
// npm run build:uikitweb -- ios. Every file is put back afterwards.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';

const port = Number(process.env.HOT_PORT || 4692);
const views = resolve(process.env.MOBILE_SOURCES || '.sources/mobile', 'tcger/mobile-apps/ios/TCGer/TCGer');
const originals = new Map();
function edit(path, from, to) {
  const file = resolve(views, path);
  const text = readFileSync(file, 'utf8');
  if (!originals.has(file)) originals.set(file, text);
  assert(text.includes(from), 'Not in ' + path + ': ' + from);
  writeFileSync(file, text.replace(from, to));
}
const restore = () => originals.forEach((text, file) => writeFileSync(file, text));
const out = process.env.HOT_OUT || 'dist/hot-swift';
mkdirSync(out, { recursive: true });

const server = spawn(
  'node',
  ['scripts/apps/hot/server.js', '--app', 'tcger', '--swift', '--port', String(port)],
  { stdio: ['ignore', 'pipe', 'inherit'] },
);
let log = '';
const until = (find, most = 60000) =>
  new Promise((done, fail) => {
    const from = log.length;
    const late = setTimeout(
      () => stop(fail, Error('Not in the log: ' + find + '\n' + log.slice(from))),
      most,
    );
    const look = () => {
      const found = find.exec(log.slice(from));
      if (found) stop(done, found);
    };
    const stop = (act, value) => {
      clearTimeout(late);
      server.stdout.off('data', look);
      act(value);
    };
    server.stdout.on('data', look);
  });
server.stdout.on('data', (text) => (log += text));
// The first build is a whole one. It can take minutes on a new checkout.
await until(/Swift [\d.]+ s\n|did not compile[^]*/, 15 * 60000);
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  args: ['--enable-unsafe-swiftshader', '--mute-audio'],
});
try {
  const page = await browser.newPage({ viewport: { width: 402, height: 874 } });
  page.setDefaultTimeout(30000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${port}/lab/tcger-ios/`);
  const has = (text) => page.getByText(text, { exact: false }).first().waitFor({ state: 'attached' });
  await has('Overview');
  const dashboard = 'Views/DashboardView.swift';
  const took = async (act, text) => {
    const start = Date.now();
    act();
    await has(text);
    return Date.now() - start;
  };
  // The first edit compiles all of TCGer's files, the next ones only what changed.
  const first = await took(() => edit(dashboard, 'Text("Overview")', 'Text("Summary")'), 'Summary');
  const next = await took(() => edit(dashboard, 'Text("Summary")', 'Text("At a glance")'), 'At a glance');
  await page.screenshot({ path: out + '/edited.png' });
  // A mistake shows its line, and the app that worked stays.
  let line = until(/did not compile[^]*?DashboardView\.swift:\d+:\d+: .*error/);
  edit(dashboard, 'Text("At a glance")', 'Text(glance)');
  await line;
  await page.getByText(/cannot find 'glance' in scope/).waitFor();
  await has('At a glance');
  await took(() => edit(dashboard, 'Text(glance)', 'Text("Back again")'), 'Back again');
  // A file that the preview leaves out does not start the app again.
  await page.evaluate(() => (window.unbroken = true));
  line = until(/is not in the preview/);
  edit('SettingsView.swift', 'import SwiftUI', 'import SwiftUI // still');
  await line;
  assert.equal(await page.evaluate(() => window.unbroken), true);
  // What two files share is compiled in both.
  await took(() => edit('Models/AppTab.swift', 'return "Collections"', 'return "Binders"'), 'Binders').catch(
    (error) => {
      throw Error('A change in another file: ' + error.message);
    },
  );
  assert.deepEqual(errors, []);
  console.log(`First edit ${first} ms, next edit ${next} ms, on the screen`);
} finally {
  restore();
  await browser.close();
  server.kill();
}
