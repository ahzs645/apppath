// The TV and the watch: npm run test:tv
// It starts its own server with a small React Native TV project. TV_PROJECT also opens a
// project of yours, and saves pictures of all of them in dist/tv.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { chromePath } from '../../src/runtimes/web.js';
import { buildTv } from './tv/build.js';
import { serveSwift, serveTv } from './tv/server.js';

const site = resolve('dist/pages');
const out = 'dist/tv';
mkdirSync(out, { recursive: true });
await buildTv(site);
const folder = mkdtempSync(join(tmpdir(), 'apppath-tv-'));
mkdirSync(join(folder, 'node_modules'));
writeFileSync(
  join(folder, 'package.json'),
  JSON.stringify({ name: 'tv-sample', dependencies: { 'react-native': 'npm:react-native-tvos@0.84.1-0' } }),
);
const sample = join(folder, 'index.js');
writeFileSync(sample, readFileSync(new URL('./tv/sample.jsx', import.meta.url), 'utf8'));
const listen = async (server) => {
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  return `http://127.0.0.1:${server.address().port}/`;
};
const servers = [await serveTv({ folder, site })];
const base = await listen(servers[0]);
const browser = await chromium.launch({ executablePath: chromePath() });
const errors = [];

async function open(address, size = { width: 1280, height: 760 }, colorScheme = 'light') {
  const page = await browser.newPage({ viewport: size, colorScheme });
  page.setDefaultTimeout(15000);
  page.on('pageerror', (error) => errors.push(address + ' ' + error.message));
  await page.goto(address);
  await page.locator('html[data-screen=ready]').waitFor({ timeout: 40000 });
  return page;
}
const press = async (page, ...keys) => {
  for (const key of keys) await page.keyboard.press(key);
};
const state = (page) => page.evaluate(() => window.appPathTV.state());
const focusIs = (page, text) => page.waitForFunction((text) => window.appPathTV.state().focus === text, text);

async function swiftTv() {
  const page = await open(base + 'lab/tv/?on=tv');
  await focusIs(page, 'River Loop 4.2 km');
  await page.screenshot({ path: out + '/swift-dark.png' });
  await press(page, 'ArrowRight');
  await focusIs(page, 'Lookout 7.8 km');
  // The last card of a row is off the screen until the focus is there.
  await press(page, 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight');
  await focusIs(page, 'Ridge 12.4 km');
  const [, , right] = await page.locator('[data-focused]').evaluate((el) => {
    const { left, width } = el.style;
    return [left, width, parseFloat(left) + parseFloat(width)];
  });
  assert.ok(right <= 1841, 'The card with the focus is inside the safe area: ' + right);
  await press(page, 'ArrowDown');
  const bottom = await page
    .locator('[data-focused]')
    .evaluate(({ style }) => parseFloat(style.top) + parseFloat(style.height));
  assert.ok(bottom <= 1021, 'The lower row scrolled up: ' + bottom);
  const { focus } = await state(page);
  await press(page, 'Enter');
  await focusIs(page, 'Start');
  assert.deepEqual((await state(page)).parts, ['button Start 1', 'button Save 1'], 'No back button on a TV');
  await press(page, 'Enter');
  await focusIs(page, 'Walked 1');
  await press(page, 'ArrowRight', 'Enter');
  await focusIs(page, 'Saved');
  await page.screenshot({ path: out + '/swift-trail.png' });
  await press(page, 'Escape');
  await focusIs(page, focus);
  // The remote on the page does the same.
  await page.getByRole('button', { name: 'Left', exact: true }).click();
  await page.waitForFunction((was) => window.appPathTV.state().focus !== was, focus);
  const light = await open(base + 'lab/tv/?on=tv&scheme=light', undefined, 'dark');
  await light.screenshot({ path: out + '/swift-light.png' });
}

async function watch() {
  for (const device of ['watch-46', 'watch-42', 'watch-49', 'watch-40']) {
    const page = await open(base + 'lab/tv/?on=watch&device=' + device, { width: 600, height: 760 });
    const names = (await state(page)).parts;
    assert.equal(names[0], 'link River Loop 4.2 km 1');
    await page.screenshot({ path: `${out}/${device}.png` });
    if (device !== 'watch-46') continue;
    const top = () =>
      page
        .locator('.controls > *')
        .first()
        .evaluate((el) => parseFloat(el.style.top));
    const before = await top();
    await page.locator('#crown').hover();
    await page.mouse.wheel(0, 60);
    await page.waitForFunction(
      (was) => parseFloat(document.querySelector('.controls > *').style.top) < was - 30,
      before,
    );
    await press(page, 'ArrowUp', 'ArrowUp', 'ArrowUp');
    await page.waitForFunction(
      (was) => parseFloat(document.querySelector('.controls > *').style.top) === was,
      before,
    );
    const box = await page.locator('#glass').boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.3);
    await page.waitForFunction(() => window.appPathTV.state().title === 'River Loop');
    await page.screenshot({ path: out + '/watch-trail.png' });
    await press(page, 'Escape');
    await page.waitForFunction(() => window.appPathTV.state().title === 'Trails');
  }
}

async function reactNative() {
  const page = await open(base);
  const app = page.frameLocator('iframe');
  const focused = (text) => app.locator(':focus').filter({ hasText: text }).waitFor();
  // What it prefers, not the first.
  await focused('Two');
  await press(page, 'ArrowLeft');
  await focused('One');
  await press(page, 'ArrowDown');
  await focused('Three');
  await press(page, 'Enter');
  await app.getByText('pressed Three').waitFor();
  await app.getByText('last select').waitFor();
  await press(page, 'Space');
  await app.getByText('last playPause').waitFor();
  await page.keyboard.down('Enter');
  await app.getByText('last longSelect').waitFor();
  await page.keyboard.up('Enter');
  await app.getByText('last longSelect').waitFor();
  await app.getByText('tv true').waitFor();
  // A saved file shows, and a mistake says where it is.
  const code = readFileSync(sample, 'utf8');
  writeFileSync(sample, code.replace('Hello TV', 'Hello again'));
  await app.getByText('Hello again').waitFor();
  writeFileSync(sample, code.replace('<View', '<View <'));
  await app.getByText('index.js').waitFor();
  writeFileSync(sample, code);
  await app.getByText('Hello TV').waitFor();
  await page.screenshot({ path: out + '/react-native.png' });
}

// A Swift file of a project, with a part of its own in another file.
async function yourSwift() {
  const project = join(folder, 'swift');
  mkdirSync(join(project, 'Shared'), { recursive: true });
  const part = (text) => `import SwiftUI
struct Part: View {
    var body: some View {
        #if os(watchOS)
        Button("${text} watch") {}
        #elseif os(tvOS)
        Button("${text} TV") {}
        #else
        Button("${text} phone") {}
        #endif
    }
}
`;
  writeFileSync(join(project, 'Package.swift'), '// swift-tools-version:5.9\n');
  writeFileSync(join(project, 'Shared/Part.swift'), part('Hello'));
  const file = join(project, 'Main.swift');
  writeFileSync(
    file,
    'import SwiftUI\nstruct Main: View { var body: some View { Part() } }\n#Preview { Main() }\n',
  );
  for (const [on, word] of [
    ['watch', 'watch'],
    ['tv', 'TV'],
  ]) {
    const server = serveSwift({ file, site, on });
    servers.push(server);
    const page = await open(await listen(server), { width: 900, height: 700 });
    await focusIs(page, 'Hello ' + word);
    writeFileSync(join(project, 'Shared/Part.swift'), part('Changed'));
    await page.waitForFunction((text) => window.appPathTV?.state()?.focus === text, 'Changed ' + word);
    writeFileSync(join(project, 'Shared/Part.swift'), part('Hello'));
  }
}

async function yours() {
  const server = await serveTv({ folder: process.env.TV_PROJECT, site });
  servers.push(server);
  const page = await open(await listen(server));
  await page.waitForTimeout(3000);
  await page.screenshot({ path: out + '/project.png' });
  await press(page, 'Space');
  await page.waitForTimeout(800);
  await page.screenshot({ path: out + '/project-play.png' });
}

const only = process.argv[2];
const all = { swiftTv, watch, reactNative, yourSwift, ...(process.env.TV_PROJECT && { yours }) };
try {
  for (const [name, run] of Object.entries(all)) {
    if (only && only !== name) continue;
    await run();
    console.log(name + ' is right');
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  for (const server of servers) await server.end();
  rmSync(folder, { recursive: true });
}
