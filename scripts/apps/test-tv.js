// The TV and the watch: npm run test:tv
// It starts its own server with a small React Native TV project. TV_PROJECT also opens a
// project of yours, and saves pictures of all of them in dist/tv.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { chromium } from 'playwright-core';
import { chromePath } from '../../src/runtimes/web.js';
import { packSymbols, writePack } from './packs/format.js';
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

// The files of the sample apps, read from GitHub once and kept in .runtimes.
const run = promisify(execFile);
async function fromGitHub(route) {
  const url = route.request().url();
  const file = join('.runtimes/tv-samples', decodeURIComponent(new URL(url).pathname));
  if (!existsSync(file)) {
    mkdirSync(dirname(file), { recursive: true });
    await run('curl', ['-sSfL', '--retry', '3', '--create-dirs', '-o', file, url]);
  }
  await route.fulfill({ body: await readFile(file), headers: { 'Access-Control-Allow-Origin': '*' } });
}
// The Swift file of the page in `controls`.
const controlsSource = { files: {}, open: 'Main.swift' };

async function open(address, size = { width: 1280, height: 760 }, colorScheme = 'light') {
  const page = await browser.newPage({ viewport: size, colorScheme });
  page.setDefaultTimeout(15000);
  page.on('pageerror', (error) => errors.push(address + ' ' + error.message));
  await page.route('https://raw.githubusercontent.com/**', fromGitHub);
  await page.route('**/controls.json', (route) => route.fulfill({ json: controlsSource }));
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

/** What is drawn where: how much of a box of the glass, in points, is not black. */
const inked = (page, box) =>
  page.evaluate(([x, y, width, height]) => {
    const canvas = document.querySelector('#glass > canvas');
    const scale = canvas.width / parseFloat(document.querySelector('#glass').style.width);
    const { data } = canvas
      .getContext('2d')
      .getImageData(x * scale, y * scale, width * scale, height * scale);
    let ink = 0;
    for (let i = 0; i < data.length; i += 4) ink += data[i] > 100;
    return ink / (data.length / 4);
  }, box);

// The text size of a watch, and both from right to left.
async function choices() {
  const small = { width: 620, height: 760 };
  const box = (page) =>
    page
      .locator('.controls > *')
      .first()
      .evaluate(({ style }) => [style.left, style.top, style.width, style.height].map(parseFloat));
  const page = await open(base + 'lab/tv/?on=watch', small);
  assert.equal(await page.locator('#text option').count(), 10, "The usual size and Apple's nine");
  // Between the time and the title under it.
  const gap = [80, 18, 50, 16];
  assert.equal(await inked(page, gap), 0);
  const usual = await box(page);
  const larger = [];
  for (const size of ['xxxLarge', 'accessibility1', 'accessibility3']) {
    await Promise.all([page.waitForURL('**text=' + size + '*'), page.selectOption('#text', size)]);
    await page.locator('html[data-screen=ready]').waitFor();
    larger.push((await box(page))[3]);
    assert.equal(await inked(page, gap), 0, size + ': the title reaches the time');
  }
  assert(usual[3] < larger[0] && larger[0] < larger[1] && larger[1] < larger[2], `${usual[3]} ${larger}`);
  // In Arabic the time and the title change sides, and neither covers the other.
  await Promise.all([page.waitForURL('**locale=ar*'), page.selectOption('#locale', 'ar')]);
  await page.locator('html[data-screen=ready]').waitFor();
  assert.match(page.url(), /text=accessibility3/);
  assert.equal(await inked(page, gap), 0, 'The time and the title overlap');
  for (const side of [
    [15, 18, 50, 16],
    [130, 32, 62, 22],
  ])
    assert((await inked(page, side)) > 0.02, 'Nothing at ' + side);
  await page.screenshot({ path: out + '/watch-arabic.png' });
  // The choices stay with another app or watch.
  await Promise.all([page.waitForURL('**device=watch-40*'), page.selectOption('#device', 'watch-40')]);
  await page.locator('html[data-screen=ready]').waitFor();
  assert.match(page.url(), /locale=ar/);

  const tv = await open(base + 'lab/tv/?on=tv');
  assert(await tv.locator('#text').isHidden(), 'The text size of a TV is in its settings');
  await Promise.all([tv.waitForURL('**locale=rtl*'), tv.selectOption('#locale', 'rtl')]);
  await tv.locator('html[data-screen=ready]').waitFor();
  // The first card is at the right, and the next one is to its left.
  await focusIs(tv, 'River Loop 4.2 km');
  const [left] = await tv.locator('[data-focused]').evaluate(({ style }) => [parseFloat(style.left)]);
  assert(left > 1300, 'The first card is at ' + left);
  await press(tv, 'ArrowLeft');
  await focusIs(tv, 'Lookout 7.8 km');
  await press(tv, 'ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft');
  await focusIs(tv, 'Ridge 12.4 km');
  const x = await tv.locator('[data-focused]').evaluate(({ style }) => parseFloat(style.left));
  assert(x >= 79, 'The last card is inside the safe area: ' + x);
  await tv.screenshot({ path: out + '/tv-right-to-left.png' });
}

// Real apps from GitHub, each with something that only it has.
async function sampleApps() {
  const small = { width: 620, height: 760 };
  const at = (query, size) => open(base + 'lab/tv/?' + query, size);
  const swipe = async (page, dx, dy) => {
    const box = await page.locator('#glass').boundingBox();
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx / 2, y + dy / 2);
    await page.mouse.move(x + dx, y + dy);
    await page.mouse.up();
  };
  const tap = async (page, label) => {
    // Measured in one step, because a running clock draws the buttons again.
    const at = await page.waitForFunction((label) => {
      const box = document.querySelector(`.controls [aria-label="${label}"]`)?.getBoundingClientRect();
      return box?.width ? [box.x + box.width / 2, box.y + box.height / 2] : null;
    }, label);
    await page.mouse.click(...(await at.jsonValue()));
  };
  const parts = {
    async timerOnTv() {
      const page = await at('on=tv&sample=wodrounds');
      await focusIs(page, 'EMOM');
      await page.screenshot({ path: out + '/wodrounds-tv.png' });
      await press(page, 'ArrowDown', 'ArrowDown', 'ArrowDown', 'Enter');
      // The screen under the count-in is off, so the focus is on the only button of it.
      await focusIs(page, 'Cancel');
      const before = await page
        .locator('canvas')
        .first()
        .evaluate((el) => el.toDataURL());
      await page.waitForFunction(
        (before) => document.querySelector('canvas').toDataURL() !== before,
        before,
        { polling: 300 },
      );
      await page.screenshot({ path: out + '/wodrounds-start.png' });
      // The list goes to an app that is only for the watch.
      await page.locator('#app').selectOption({ label: 'OpenHikes' });
      await page.waitForURL(/on=watch&sample=hikes/);
    },
    async timerOnWatch() {
      const page = await at('on=watch&sample=wodrounds', small);
      await tap(page, 'EMOM');
      await focusIs(page, 'Intervals');
      await page.screenshot({ path: out + '/wodrounds-watch.png' });
    },
    async controlLists() {
      const page = await at('on=tv&sample=swiftuikit');
      await focusIs(page, 'Buttons');
      await press(page, 'ArrowDown', 'Enter', 'Escape');
      await focusIs(page, 'Colors');
      await page.screenshot({ path: out + '/swiftui-kit.png' });
    },
    async films() {
      const page = await at('on=tv&sample=localmedia');
      // Its own examples: the third choice keeps one film of two.
      await press(page, 'ArrowDown', 'ArrowRight', 'ArrowRight', 'Enter');
      await focusIs(page, '课程');
      await page.screenshot({ path: out + '/localmedia.png' });
    },
    async shelves() {
      const page = await at('on=tv&sample=tvfocus');
      await focusIs(page, 'Northern Lights S2 · E4');
      await press(page, 'ArrowDown', 'ArrowRight');
      await focusIs(page, 'Afterglow Movie · 2024');
      await page.screenshot({ path: out + '/tvfocus.png' });
    },
    async hikes() {
      const page = await at('on=watch&sample=hikes', small);
      await page.waitForFunction(() => window.appPathTV.state().title === 'Trails');
      assert.ok((await state(page)).parts.length >= 6, 'Its own sample hikes are in the list');
      await page.screenshot({ path: out + '/openhikes.png' });
      // The crown goes through the list, then to the next page.
      for (let i = 0; i < 40 && (await state(page)).title === 'Trails'; i++) await press(page, 'ArrowDown');
      await page.waitForFunction(() => window.appPathTV.state().title !== 'Trails');
      await page.screenshot({ path: out + '/openhikes-record.png' });
    },
    async controls() {
      // It is only for the watch, whatever the address says.
      const page = await at('on=tv&sample=watchkit', small);
      await tap(page, 'Text');
      await page.waitForFunction(() => window.appPathTV.state().parts.length === 1);
      await press(page, 'Escape');
      await page.waitForFunction(() => window.appPathTV.state().parts.length > 20);
      await page.screenshot({ path: out + '/watchkit.png' });
    },
    async faces() {
      const page = await at('on=watch&sample=complications', small);
      const look = () =>
        page
          .locator('canvas')
          .first()
          .evaluate((el) => el.toDataURL());
      const first = await look();
      const differs = (from) =>
        page.waitForFunction((from) => document.querySelector('canvas').toDataURL() !== from, from);
      await swipe(page, 0, -90);
      await differs(first);
      const second = await look();
      await press(page, 'ArrowDown', 'ArrowDown');
      await differs(second);
      await page.screenshot({ path: out + '/complications.png' });
      await press(page, 'ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowUp');
      await page.waitForFunction((first) => document.querySelector('canvas').toDataURL() === first, first);
    },
  };
  await Promise.all(Object.values(parts).map((part) => part()));
  // An address of another site, or a script, is not opened.
  for (const app of ['javascript:parent.hacked=1', 'https://example.com/']) {
    const page = await at('app=' + encodeURIComponent(app), small);
    assert.equal(await page.locator('iframe').count(), 0);
  }
}

// The TV and the watch as a solid, with the app on it in use.
async function solid() {
  const at = (query, size) => open(base + 'lab/tv/?' + query, size);
  const small = { width: 620, height: 760 };
  const view = (page) => page.evaluate(() => window.appPathTV.view());
  const settled = async (page, yaw) =>
    page.waitForFunction((yaw) => window.appPathTV.view()?.[0] === yaw, yaw);
  const parts = {
    async watch() {
      const page = await at('on=watch', small);
      await page.locator('#solid').click();
      await settled(page, -32);
      assert.match(page.url(), /look=3d/);
      const first = (await state(page)).parts[0];
      // A tap goes through the turned glass to what is under the finger.
      const spot = await page.evaluate(() => {
        const row = document.querySelector('.controls > *').getBoundingClientRect();
        return [row.x + row.width / 2, row.y + row.height / 2];
      });
      await page.screenshot({ path: out + '/watch-3d.png' });
      await page.mouse.click(...spot);
      await page.waitForFunction((first) => window.appPathTV.state().parts[0] !== first, first);
      await press(page, 'Escape');
      // From behind there is no screen, and a drag turns it back.
      await page.locator('[data-look=back]').click();
      await settled(page, -160);
      assert.equal(await page.locator('#glass').evaluate((el) => el.style.visibility), 'hidden');
      await page.screenshot({ path: out + '/watch-3d-back.png' });
      const box = await page.locator('#stage').boundingBox();
      await page.mouse.move(box.x + 20, box.y + 20);
      await page.mouse.down();
      await page.mouse.move(box.x + 420, box.y + 20, { steps: 4 });
      await page.mouse.up();
      assert.deepEqual(await view(page), [0, 10]);
      assert.equal(await page.locator('#glass').evaluate((el) => el.style.visibility), '');
      // Flat again, and everything is where it was.
      await page.locator('#solid').click();
      assert.equal(await page.locator('.solid').count(), 0);
      assert.equal(await page.locator('#glass').evaluate((el) => el.style.transform), '');
      assert.ok(!page.url().includes('look='));
    },
    async crown() {
      const page = await at('on=watch&sample=watchkit&look=3d', small);
      await page.locator('[data-look=side]').click();
      await settled(page, -72);
      // The crown is where the pointer says that it can be turned.
      const box = await page.locator('#stage').boundingBox();
      let crown;
      for (let y = 0.25; y < 0.6 && !crown; y += 0.03)
        for (let x = 0.1; x < 0.7 && !crown; x += 0.02) {
          const spot = [box.x + box.width * x, box.y + box.height * y];
          await page.mouse.move(...spot);
          if ((await page.locator('#stage').evaluate((el) => el.style.cursor)) === 'ns-resize') crown = spot;
        }
      assert.ok(crown, 'The crown can be found');
      const look = () =>
        page
          .locator('canvas')
          .first()
          .evaluate((el) => el.toDataURL());
      const before = await look();
      await page.mouse.down();
      await page.mouse.move(crown[0], crown[1] - 60, { steps: 4 });
      await page.mouse.up();
      await page.waitForFunction((before) => document.querySelector('canvas').toDataURL() !== before, before);
      assert.equal((await view(page))[0], -72, 'The crown turned, not the watch');
    },
    async tv() {
      const page = await at('on=tv&look=3d');
      const first = (await state(page)).focus;
      await press(page, 'ArrowRight');
      await page.waitForFunction((first) => window.appPathTV.state().focus !== first, first);
      await page.screenshot({ path: out + '/tv-3d.png' });
    },
    async sizes() {
      // All of them are known to the engine, and each has the shape of its glass.
      const ids = await (
        await at('on=watch', small)
      )
        .locator('#device option')
        .evaluateAll((all) => all.map(({ value }) => value));
      assert.equal(ids.length, 8);
      const shapes = new Set();
      for (const id of ids) {
        const page = await at(`on=watch&look=3d&device=${id}`, small);
        assert.equal(await page.locator('#device').inputValue(), id);
        shapes.add(await page.locator('#glass').evaluate((el) => el.style.width + el.style.height));
        await page.close();
      }
      assert.equal(shapes.size, 8);
    },
  };
  await Promise.all(Object.values(parts).map((part) => part()));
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
// A watch has controls of its own. Each view here says what its control changed.
async function controls() {
  controlsSource.files['Main.swift'] = `import SwiftUI
struct Count: View {
    @State private var count = 3
    var body: some View {
        VStack { Stepper("\\(count)", value: $count, in: 0...4); Button("Count \\(count)") {} }
    }
}
struct Level: View {
    @State private var level = 2.0
    var body: some View {
        VStack { Slider(value: $level, in: 0...5, step: 1); Button("Level \\(Int(level))") {} }
    }
}
struct Choice: View {
    @State private var choice = 0
    var body: some View {
        VStack {
            Picker("Trail", selection: $choice) { ForEach(0..<4, id: \\.self) { Text("Trail \\($0)").tag($0) } }
            Button("Choice \\(choice)") {}
        }
    }
}
struct Over: View {
    @State private var sheet = false
    @State private var alert = false
    @State private var said = "nothing"
    var body: some View {
        VStack {
            Button("Sheet") { sheet = true }
            Button("Alert \\(said)") { alert = true }
        }
        .sheet(isPresented: $sheet) { Button("Inside") {} }
        .alert("Stop?", isPresented: $alert) {
            Button("Cancel", role: .cancel) { said = "no" }
            Button("Stop", role: .destructive) { said = "yes" }
        }
    }
}
struct Lower: View {
    var body: some View {
        ScrollViewReader { list in
            List(1..<30) { row in Button("Row \\(row)") {} }.onAppear { list.scrollTo(15, anchor: .center) }
        }
    }
}
`;
  const show = async (view, device = 'watch-46') => {
    const address = base + `lab/tv/?on=watch&device=${device}&source=/controls.json&view=${view}`;
    const page = await open(address, { width: 620, height: 760 });
    const glass = await page.locator('#glass').boundingBox();
    const scale = glass.width / 208;
    return {
      page,
      has: (part) =>
        page.waitForFunction(
          (part) => window.appPathTV.state().parts.some((one) => one.includes(part)),
          part,
        ),
      lacks: (part) =>
        page.waitForFunction(
          (part) => !window.appPathTV.state().parts.some((one) => one.includes(part)),
          part,
        ),
      tap: (x, y) => page.mouse.click(glass.x + x * scale, glass.y + y * scale),
      parts: async () => (await state(page)).parts,
    };
  };
  const count = await show('Count');
  const row =
    (await count.page
      .locator('.controls > *')
      .first()
      .evaluate(({ style }) => parseFloat(style.top))) + 16;
  await count.tap(177, row);
  await count.has('Count 4');
  // It is at its end.
  await count.tap(177, row);
  await count.has('Count 4');
  await count.tap(31, row);
  await count.tap(31, row);
  await count.has('Count 2');
  await count.page.screenshot({ path: out + '/watch-stepper.png' });
  const level = await show('Level');
  await level.tap(181, 105);
  await level.has('Level 3');
  await level.tap(26, 105);
  await level.tap(26, 105);
  await level.has('Level 1');
  const choice = await show('Choice');
  await press(choice.page, 'ArrowDown');
  await choice.has('Choice 1');
  await press(choice.page, 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown');
  await choice.has('Choice 3');
  await choice.page.screenshot({ path: out + '/watch-picker.png' });
  const over = await show('Over');
  await over.tap(104, 100);
  await over.has('Inside');
  await over.tap(32, 35);
  await over.lacks('Inside');
  await over.tap(104, 158);
  await over.has('Stop');
  await over.page.screenshot({ path: out + '/watch-alert.png' });
  // The one that cancels is the last.
  assert.match((await over.parts()).join(), /Stop.*Cancel/);
  await over.tap(104, 140);
  await over.has('Alert yes');
  const lower = await show('Lower');
  assert.match((await lower.parts()).join(), /Row 15/, 'It scrolled for another screen');
}

// What only the remote of a TV does. Each view says what happened.
async function remote() {
  controlsSource.files['Main.swift'] = `import SwiftUI
struct Ask: View {
    @State private var shown = false
    @State private var said = "nothing"
    var body: some View {
        VStack { Button("Said \\(said)") { shown = true }; Button("Other") { shown = true } }
        .alert("Stop?", isPresented: $shown) {
            Button("Stop", role: .destructive) { said = "yes" }
            Button("Cancel", role: .cancel) { said = "no" }
        }
    }
}
struct Tabs: View {
    var body: some View {
        TabView {
            Button("One") {}.tabItem { Text("First") }
            Button("Two") {}.tabItem { Text("Second") }
        }
    }
}
struct Find: View {
    @State private var text = ""
    var body: some View {
        NavigationStack {
            List(["Cab", "Dog"].filter { text.isEmpty || $0.lowercased().contains(text) }, id: \\.self) { name in
                Button(name) {}
            }
            .searchable(text: $text)
        }
    }
}
struct Name: View {
    @State private var name = ""
    var body: some View {
        VStack { TextField("Name", text: $name); Button("Hello \\(name)") {} }.frame(width: 900)
    }
}
struct Pick: View {
    @State private var trail = 1
    var body: some View {
        VStack {
            Button("Trail \\(trail)") {}
            Picker("Trail", selection: $trail) { Text("River").tag(0); Text("Lookout").tag(1); Text("Cedar").tag(2) }
                .pickerStyle(.segmented)
        }
        .frame(width: 900)
    }
}
struct Listen: View {
    @State private var heard = "nothing"
    var body: some View {
        Button("Heard \\(heard)") {}
            .onMoveCommand { side in heard = side == .left ? "left" : "other" }
            .onPlayPauseCommand { heard = "play" }
            .onExitCommand { heard = "exit" }
    }
}
struct Begin: View {
    @FocusState private var at: Int?
    var body: some View {
        VStack { Button("First") {}; Button("Last \\(at ?? 0)") {}.focused($at, equals: 2) }
            .defaultFocus($at, 2)
    }
}
struct Split: View {
    @State private var chosen: Int? = 1
    var body: some View {
        NavigationSplitView {
            List(1..<5, selection: $chosen) { n in NavigationLink("Trail \\(n)", value: n) }
        } detail: { Button("Walk \\(chosen ?? 0)") {} }
    }
}
struct Side: View {
    var body: some View {
        TabView {
            Tab("Home", systemImage: "house") { Button("In home") {} }
            TabSection("Library") {
                Tab("Films", systemImage: "film") {
                    NavigationStack { NavigationLink("A film") { Button("Play") {} }.navigationTitle("Films") }
                }
            }
        }
        .tabViewStyle(.sidebarAdaptable)
    }
}
struct Sections: View {
    var body: some View {
        VStack(spacing: 60) {
            HStack { Button("Left") {}; Spacer(); Button("Right") {} }.frame(width: 1400)
            HStack { Button("Low") {}; Spacer() }.frame(width: 1400).focusSection()
        }
    }
}
struct Long: View {
    var body: some View {
        ScrollView { VStack(spacing: 40) { ForEach(0..<14) { n in Button("Row \\(n)") {} } } }
    }
}
struct Options: View {
    @State private var size = 1
    @State private var asks = false
    var body: some View {
        NavigationStack {
            Form {
                Section("Quality") {
                    Picker("Size", selection: $size) { Text("Small").tag(0); Text("Medium").tag(1); Text("Large").tag(2) }
                    Button("Clear \\(size)") { asks = true }
                }
                Section { Text("Text") } footer: { Text("More about it") }
            }
            .confirmationDialog("Clear?", isPresented: $asks, titleVisibility: .visible) {
                Button("Today", role: .destructive) {}
                Button("All", role: .destructive) {}
            }
        }
    }
}
struct Loose: View {
    var body: some View {
        List { NavigationLink("No stack") { Text("There") }; Button("Works") {} }
    }
}
struct Many: View {
    var body: some View {
        TabView { ForEach(0..<14) { n in Button("In \\(n)") {}.tabItem { Text("A long tab \\(n)") } } }
    }
}
`;
  const show = (view, scheme = 'dark') =>
    open(base + `lab/tv/?on=tv&scheme=${scheme}&source=/controls.json&view=${view}`);
  /** The brightness of the glass in a spot of the focused part, from 0 to 255. */
  const plate = (page) =>
    page.evaluate(() => {
      const canvas = document.querySelector('#glass > canvas');
      const { left, top, height } = document.querySelector('[data-focused]').style;
      const scale = canvas.width / 1920;
      const spot = [parseFloat(left) + 14, parseFloat(top) + parseFloat(height) / 2];
      const { data } = canvas.getContext('2d').getImageData(spot[0] * scale, spot[1] * scale, 1, 1);
      return (data[0] + data[1] + data[2]) / 3;
    });
  const has = (page, part) =>
    page.waitForFunction((part) => window.appPathTV.state().parts.some((one) => one.includes(part)), part);
  const lacks = (page, part) =>
    page.waitForFunction((part) => !window.appPathTV.state().parts.some((one) => one.includes(part)), part);
  const parts = {
    async alert() {
      const page = await show('Ask');
      await focusIs(page, 'Said nothing');
      assert((await plate(page)) > 200, 'What has the focus is white: ' + (await plate(page)));
      await press(page, 'Enter');
      // The one that is safe has the focus, and what is under the alert cannot have it.
      await focusIs(page, 'Cancel');
      await lacks(page, 'Other');
      await page.screenshot({ path: out + '/tv-alert.png' });
      await press(page, 'ArrowRight', 'Enter');
      // Back at the button that opened it, which is not in the same place as Stop.
      await focusIs(page, 'Said yes');
      await press(page, 'ArrowDown', 'Enter');
      await focusIs(page, 'Cancel');
      await press(page, 'Enter');
      await focusIs(page, 'Other');
      await has(page, 'Said no');
    },
    async tabs() {
      const page = await show('Tabs');
      await focusIs(page, 'First');
      await press(page, 'ArrowRight');
      // A tab opens when the focus is on it.
      await has(page, 'button Two');
      await press(page, 'ArrowDown');
      await focusIs(page, 'Two');
      await page.screenshot({ path: out + '/tv-tabs.png' });
      await press(page, 'Escape');
      await focusIs(page, 'Second');
      await press(page, 'ArrowDown', 'ArrowUp');
      await focusIs(page, 'Second');
    },
    async search() {
      const page = await show('Find');
      await focusIs(page, 'a');
      await press(page, 'Enter', 'ArrowRight', 'Enter');
      await lacks(page, 'Dog');
      await has(page, 'Cab');
      await page.screenshot({ path: out + '/tv-search.png' });
      // The play button shows the other keys.
      await press(page, 'Space');
      await has(page, 'button 7');
    },
    async field() {
      const page = await show('Name');
      await focusIs(page, 'Name');
      await press(page, 'Enter');
      await has(page, 'Done');
      await press(page, 'l', 'e', 'o', 'n', 'Backspace');
      await page.screenshot({ path: out + '/tv-typing.png' });
      await press(page, 'Escape');
      await has(page, 'Hello leo');
      await lacks(page, 'Done');
    },
    async picker() {
      const page = await show('Pick');
      // It is nearer to the top left corner than the button, as on Apple's TV.
      await focusIs(page, 'Lookout');
      await press(page, 'ArrowUp');
      await focusIs(page, 'Trail 1');
      await press(page, 'ArrowDown');
      // The way in leads to what is chosen, and the focus chooses.
      await focusIs(page, 'Lookout');
      await press(page, 'ArrowRight');
      await has(page, 'Trail 2');
    },
    async commands() {
      const page = await show('Listen');
      await press(page, 'ArrowLeft');
      await focusIs(page, 'Heard left');
      await press(page, 'Space');
      await focusIs(page, 'Heard play');
      await press(page, 'Escape');
      await focusIs(page, 'Heard exit');
    },
    async begin() {
      const page = await show('Begin', 'light');
      await focusIs(page, 'Last 2');
      await press(page, 'ArrowUp');
      await has(page, 'Last 0');
      await page.screenshot({ path: out + '/tv-begin-light.png' });
    },
    async split() {
      const page = await show('Split');
      await focusIs(page, 'Trail 1');
      await press(page, 'ArrowDown', 'Enter');
      await has(page, 'Walk 2');
      // The list folds away, and Back brings it again with the focus on its first row.
      await focusIs(page, 'Walk 2');
      await page.screenshot({ path: out + '/tv-split.png' });
      await press(page, 'Escape');
      await focusIs(page, 'Trail 1');
      await press(page, 'ArrowRight');
      await focusIs(page, 'Walk 2');
      await press(page, 'ArrowLeft');
      await focusIs(page, 'Trail 1');
    },
    async side() {
      const page = await show('Side');
      await focusIs(page, 'Home');
      // Another tab opens with Select only, and what is beside the list is out of reach.
      await press(page, 'ArrowDown');
      await focusIs(page, 'Films');
      await press(page, 'Enter');
      await focusIs(page, 'A film');
      await page.screenshot({ path: out + '/tv-side.png' });
      await press(page, 'Enter');
      await focusIs(page, 'Play');
      // Back leaves the pushed page first, then opens the list.
      await press(page, 'Escape');
      await focusIs(page, 'A film');
      await press(page, 'Escape');
      await focusIs(page, 'Films');
      await page.screenshot({ path: out + '/tv-side-open.png' });
      await press(page, 'ArrowUp', 'Enter');
      await focusIs(page, 'In home');
    },
    async sections() {
      const page = await show('Sections');
      await focusIs(page, 'Left');
      await press(page, 'ArrowRight');
      await focusIs(page, 'Right');
      // Nothing is straight below it. The section is as wide as the row, so it takes the move.
      await press(page, 'ArrowDown');
      await focusIs(page, 'Low');
    },
    async scrolls() {
      const page = await show('Long');
      const top = () => page.locator('[data-focused]').evaluate(({ style }) => parseFloat(style.top));
      await focusIs(page, 'Row 0');
      // As in Apple's simulator: what has the focus stays 180 points from the bottom.
      for (const row of [8, 10]) {
        await press(page, ...Array(row === 8 ? 8 : 2).fill('ArrowDown'));
        await focusIs(page, 'Row ' + row);
        const at = await top();
        assert(Math.abs(at - 834) < 6, `Row ${row} is at ${at}, and on Apple's at 834`);
      }
    },
    async options() {
      const page = await show('Options');
      await focusIs(page, 'Size Medium');
      // A picker of a form has a page of its own. It opens on the first choice, and a choice goes back.
      await press(page, 'Enter');
      await focusIs(page, 'Small');
      await page.screenshot({ path: out + '/tv-options.png' });
      await press(page, 'ArrowDown', 'ArrowDown', 'Enter');
      await focusIs(page, 'Size Large');
      await press(page, 'ArrowDown', 'Enter');
      // Three choices are under each other, and the safe one is last and has the focus.
      await focusIs(page, 'Cancel');
      await page.screenshot({ path: out + '/tv-question.png' });
      await press(page, 'ArrowUp');
      await focusIs(page, 'All');
      await press(page, 'Enter');
      await focusIs(page, 'Clear 2');
    },
    async loose() {
      // A link that has nowhere to go cannot have the focus.
      const page = await show('Loose');
      await focusIs(page, 'Works');
      await press(page, 'ArrowUp');
      await focusIs(page, 'Works');
    },
    async many() {
      const page = await show('Many');
      const left = () => page.locator('[data-focused]').evaluate(({ style }) => parseFloat(style.left));
      await focusIs(page, 'A long tab 0');
      await press(page, ...Array(13).fill('ArrowRight'));
      await focusIs(page, 'A long tab 13');
      // The bar scrolls under its own edge and stays in the middle of the screen.
      assert((await left()) < 1600, 'The last tab is at ' + (await left()));
      await page.screenshot({ path: out + '/tv-many-tabs.png' });
    },
  };
  await Promise.all(Object.values(parts).map((part) => part()));
}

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

// Symbols and letters change under a running app, from a pack of the site and from a file.
async function packs() {
  const page = await open(base + 'lab/tv/?on=tv');
  await focusIs(page, 'River Loop 4.2 km');
  await press(page, 'ArrowRight');
  await focusIs(page, 'Lookout 7.8 km');
  const picture = () => page.locator('#glass canvas').evaluate((canvas) => canvas.toDataURL());
  const changes = async (act) => {
    const before = await picture();
    await act();
    await page.waitForFunction(
      (before) => document.querySelector('#glass canvas').toDataURL() !== before,
      before,
    );
    return picture();
  };
  const usual = await picture();
  await page.click('#more');
  await page.locator('#settings option[value=material]').first().waitFor({ state: 'attached' });
  await changes(() => page.selectOption('#settings [name=symbols]', 'material'));
  await changes(() => page.selectOption('#settings [name=fonts]', 'material'));
  assert.match(page.url(), /symbols=material&fonts=material/);
  assert.equal(await page.locator('#settings small').innerText(), 'Material: Apache 2.0 and OFL 1.1');
  await page.screenshot({ path: out + '/packs-material.png' });
  await focusIs(page, 'Lookout 7.8 km');
  await page.selectOption('#settings [name=fonts]', '');
  await page.selectOption('#settings [name=symbols]', '');
  await page.waitForFunction((usual) => document.querySelector('#glass canvas').toDataURL() === usual, usual);

  // A file of one's own, in which a symbol that it lacks does not exist.
  const box = { name: 'tree.fill', frames: [[1, 1, 0.2, 0, 0, 1, 1]], shapes: [['M0 0L1 0L1 1L0 1Z']] };
  const mine = join(folder, 'mine.apppack');
  writePack(mine, { name: 'Mine' }, { symbols: packSymbols([box], { complete: true }) });
  await changes(() => page.setInputFiles('#settings input[type=file]', mine));
  assert.equal(await page.inputValue('#settings [name=symbols]'), 'own');
  await page.screenshot({ path: out + '/packs-own.png' });
  const { diagnostics } = (await state(page)).problems;
  assert(
    diagnostics.some(({ message }) => message.includes('iOS has no SF Symbol `mountain.2.fill`')),
    JSON.stringify(diagnostics),
  );
  await page.setInputFiles('#settings input[type=file]', {
    name: 'a.apppack',
    mimeType: '',
    buffer: Buffer.from('no'),
  });
  await page.getByText('This file is not a pack.').waitFor();
  // Escape closes the panel and is not Back.
  await page.keyboard.press('Escape');
  assert(!(await page.locator('#settings').isVisible()));
  await focusIs(page, 'Lookout 7.8 km');
  await page.reload();
  await page.locator('html[data-screen=ready]').waitFor();
  assert.equal(await page.locator('#status').innerText(), '');
  await page.close();
}

// AppPath's own Settings on the TV changes the TV, and the panel of the page follows.
async function settingsApp() {
  const page = await open(base + 'lab/tv/?on=tv&sample=settings');
  const keys = async (...all) => {
    for (const key of all) await press(page, key);
  };
  const search = () => page.evaluate(() => location.search);
  const row = (name) => page.locator(`#settings [name=${name}]`);
  await focusIs(page, 'General');
  await keys('ArrowDown', 'Enter');
  await focusIs(page, 'Display & Text Size');
  await keys('Enter');
  await focusIs(page, 'Bold Text Off');
  await keys('Enter');
  await focusIs(page, 'Bold Text On');
  assert((await search()).includes('bold=1'));
  assert(await row('bold').isChecked(), 'The panel shows what the TV chose');
  // And the other way round.
  await page.locator('#more').click();
  await row('bold').uncheck();
  await focusIs(page, 'Bold Text Off');
  await page.keyboard.press('Escape');
  await page.locator('#glass').focus();
  await keys('ArrowDown', 'Enter');
  await focusIs(page, 'Text Size');
  await keys('ArrowLeft', 'ArrowRight', 'ArrowRight');
  await page.waitForFunction(() => location.search.includes('text=xxLarge'));
  assert.equal(await row('text').inputValue(), 'xxLarge');
  await keys('Escape');
  for (const name of ['Reduce Transparency', 'Increase Contrast', 'Differentiate Without Colour']) {
    await keys('ArrowDown');
    await focusIs(page, name + ' Off');
    await keys('Enter');
    await focusIs(page, name + ' On');
  }
  for (const part of ['transparency=reduce', 'contrast=more', 'colour=1'])
    assert((await search()).includes(part), part);
  await keys('ArrowDown', 'Enter');
  await focusIs(page, 'Off');
  await keys('ArrowDown', 'Enter');
  assert.equal(await row('filter').inputValue(), 'grey');
  assert.match(await page.locator('#glass').evaluate((el) => getComputedStyle(el).filter), /url|gray/);
  await page.screenshot({ path: out + '/tv-settings-app.png' });
  // Light and dark change while it runs. Another language starts it again.
  await keys('Escape', 'Escape', 'Escape', 'ArrowUp', 'Enter', 'ArrowDown', 'Enter', 'ArrowUp', 'Enter');
  await page.waitForFunction(() => location.search.includes('scheme=light'));
  assert.equal(await page.locator('#light').innerText(), 'Dark');
  await keys('Escape', 'ArrowDown', 'Enter', 'ArrowDown', 'ArrowDown');
  await focusIs(page, 'French');
  await keys('Enter');
  await page.waitForURL(/locale=fr-FR/);
  // Another app cannot change the TV.
  controlsSource.files['Main.swift'] = `import SwiftUI
struct Link: View {
    @Environment(\\.openURL) private var openURL
    @State private var count = 0
    var body: some View { Button("Count \\(count)") { count += 1; openURL(URL(string: "apppath:bold=1")!) } }
}
`;
  const other = await open(base + 'lab/tv/?on=tv&source=/controls.json&view=Link');
  await press(other, 'Enter');
  await focusIs(other, 'Count 1');
  assert(!(await other.evaluate(() => location.search)).includes('bold'));
  for (const one of [page, other]) await one.close();
}

// The Home Screen opens the apps, and Home and Back come back to it.
async function home() {
  const page = await open(base + 'lab/tv/?on=tv&sample=home&bold=1');
  const ready = () => page.waitForFunction(() => document.documentElement.dataset.screen === 'ready');
  const arrive = async (url) => {
    await page.waitForURL(url);
    await ready();
  };
  const openOne = async (name, url) => {
    await focusIs(page, name);
    await press(page, 'Enter');
    await arrive(url);
  };
  await page.screenshot({ path: out + '/tv-home.png' });
  await openOne('Settings', /sample=settings/);
  await focusIs(page, 'General');
  assert(page.url().includes('bold=1'), 'What was chosen for the TV stays');
  // Back goes up in an app first, then out of it.
  await press(page, 'Enter', 'Escape');
  await focusIs(page, 'General');
  await press(page, 'Escape');
  await arrive(/sample=home&from=settings/);
  await focusIs(page, 'Settings');
  await press(page, 'ArrowRight');
  await openOne('Trails', (url) => !url.search.includes('sample'));
  await page.locator('[data-press=home]').click();
  await arrive(/from=trails/);
  // At home it goes to the first app.
  await focusIs(page, 'Trails');
  await press(page, 'KeyH');
  await focusIs(page, 'Settings');
  // A name that is not an app of the list does nothing.
  await page.goto(base + 'lab/tv/?on=tv&sample=home&from=constructor');
  await ready();
  await focusIs(page, 'Settings');
  // Every app of the list for a TV is there.
  const apps = await page.locator('#app option').evaluateAll((all) => all.map((one) => one.value));
  const onTv = apps.filter((one) => one.includes('on=tv') && !/sample=home|lab\/tv/.test(one));
  for (let at = 1; at < onTv.length; at++) await press(page, 'ArrowRight');
  const last = (await state(page)).focus;
  await press(page, 'ArrowRight');
  assert.equal((await state(page)).focus, last, 'The last app is the last one');
  // A watch and your own project have none.
  await page.goto(base + 'lab/tv/?on=watch');
  await ready();
  assert(await page.locator('[data-press=home]').isHidden());
  await page.close();
}

// The settings of a TV. The view says what the app reads of them.
async function settings() {
  controlsSource.files['Main.swift'] = `import SwiftUI
struct Told: View {
    @Environment(\\.legibilityWeight) private var weight
    @Environment(\\.dynamicTypeSize) private var size
    @Environment(\\.colorSchemeContrast) private var contrast
    @Environment(\\.accessibilityReduceTransparency) private var solid
    @Environment(\\.accessibilityDifferentiateWithoutColor) private var shapes
    @Environment(\\.accessibilityReduceMotion) private var still
    @Environment(\\.timeZone) private var zone
    @State private var count = 0
    var body: some View {
        VStack {
            Button("Count \\(count)") { count += 1 }
            Text("A word").font(.body).accessibilityIdentifier("word")
            Button("weight \\(weight == .bold) large \\(size.isAccessibilitySize)") {}
            Button("contrast \\(contrast == .increased) solid \\(solid) shapes \\(shapes) still \\(still)") {}
            Button("zone \\(zone.identifier)") {}
        }
    }
}
`;
  const at = base + 'lab/tv/?on=tv&source=/controls.json&view=Told';
  const page = await open(at);
  const has = (text) =>
    page.waitForFunction((text) => window.appPathTV.state().parts.some((part) => part.includes(text)), text);
  const look = () => page.locator('#glass > canvas').evaluate((el) => el.toDataURL());
  const search = () => page.evaluate(() => location.search);
  await has('weight false large false');
  await has('contrast false solid false shapes false still false');
  while ((await state(page)).focus !== 'Count 0') await press(page, 'ArrowUp');
  await press(page, 'Enter');
  await focusIs(page, 'Count 1');
  await page.locator('#more').click();
  const row = (name) => page.locator(`#settings [name=${name}]`);
  // Each one changes the app while it runs, and the picture too.
  for (const [name, text, address] of [
    ['bold', 'weight true large false', 'bold=1'],
    ['contrast', 'contrast true solid false', 'contrast=more'],
    ['transparency', 'contrast true solid true', 'transparency=reduce'],
    ['colour', 'solid true shapes true still false', 'colour=1'],
    ['motion', 'shapes true still true', 'motion=reduce'],
  ]) {
    const before = await look();
    await row(name).check();
    await has(text);
    assert((await search()).includes(address), name);
    assert.notEqual(await look(), before, name);
  }
  const height = () => page.locator('[data-focused]').evaluate(({ style }) => parseFloat(style.height));
  const usual = await height();
  await row('text').selectOption('accessibility3');
  await has('weight true large true');
  assert((await height()) > usual + 10, 'A button is higher with large text');
  await row('zone').selectOption('Asia/Tokyo');
  await has('zone Asia/Tokyo');
  await page.screenshot({ path: out + '/tv-settings.png' });
  // The colours are of the screen, and the app does not know.
  await row('filter').selectOption('grey');
  assert.match(await page.locator('#glass').evaluate((el) => getComputedStyle(el).filter), /url|gray/);
  // What the app did is still there, and so is the focus.
  assert.equal((await state(page)).focus, 'Count 1');
  await row('bold').uncheck();
  await has('weight false large true');
  assert(!(await search()).includes('bold='));
  // The address keeps them, and a wrong one is left out.
  const again = await open(base + 'lab/tv/' + (await search()).replace('text=accessibility3', 'text=huge'));
  assert((await state(again)).parts.some((part) => part.includes('contrast true solid true shapes true')));
  assert((await state(again)).parts.some((part) => part.includes('weight false large false')));
  assert.equal(await again.locator('#settings [name=text]').inputValue(), '');
  assert(await again.locator('#settings [name=contrast]').isChecked());
  // A watch has them too. Its text size is beside the picture.
  const small = await open(at.replace('on=tv', 'on=watch') + '&contrast=more', { width: 620, height: 760 });
  assert((await state(small)).parts.some((part) => part.includes('contrast true')));
  assert.equal(await small.locator('#settings [name=text]').count(), 0);
  for (const one of [page, again, small]) await one.close();
}

const only = process.argv[2];
const all = {
  swiftTv,
  settings,
  settingsApp,
  home,
  packs,
  watch,
  controls,
  choices,
  sampleApps,
  solid,
  remote,
  reactNative,
  yourSwift,
  ...(process.env.TV_PROJECT && { yours }),
};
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
