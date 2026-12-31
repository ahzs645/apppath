// The instant Swift preview in the viewer: every sample opens, it reacts to
// touches and typing, and an edit shows without compiling.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { sampleScreens } from './instant/pack.js';
import { answerForGithub } from './instant/test-github.js';

const base = process.env.PAGES_URL;
if (!base) throw Error('Set PAGES_URL to a built Pages site');
const only = process.argv[2];
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--mute-audio'] });
const errors = [];
// The pages share one browser, so TCGer's files are read once. A check of where
// they come from has a browser of its own.
const shared = await browser.newContext();
await answerForGithub(shared);
async function open(query, size = { width: 402, height: 874 }, github) {
  const page = await (github ? browser : shared).newPage({ viewport: size });
  if (github) page.asked = await answerForGithub(page, github);
  else await page.setViewportSize(size);
  page.setDefaultTimeout(20000);
  page.on('pageerror', (error) => errors.push(query + ' ' + error.message));
  await page.goto(new URL('lab/instant/?' + query, base).href);
  await page.locator('html[data-instant=ready]').waitFor({ timeout: 40000 });
  return page;
}
// How much of the picture is not the background, so an empty screen fails.
const drawn = (page) =>
  page.evaluate(() => {
    const canvas = document.querySelector('canvas');
    const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
    const colours = new Set();
    for (let i = 0; i < data.length; i += 4 * 97)
      colours.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
    return colours.size;
  });
const title = (page) => page.evaluate(() => document.documentElement.dataset.screenTitle);

const checks = {
  async samples() {
    const names = sampleScreens();
    const work = async () => {
      for (let name = names.shift(); name; name = names.shift()) {
        const page = await open('view=' + encodeURIComponent(name));
        assert((await drawn(page)) > 5, name + ' is empty');
        await page.close();
      }
    };
    await Promise.all([work(), work()]);
  },
  // Sizes read from the same views in the iOS 27.2 Simulator.
  async layout() {
    const page = await shared.newPage();
    await page.setViewportSize({ width: 402, height: 874 });
    page.on('pageerror', (error) => errors.push('layout ' + error.message));
    const source = `import SwiftUI
struct Probe: View {
    var body: some View {
        VStack(alignment: .leading, spacing: 20) {
            VStack(alignment: .leading) { Text("Side one").padding(.horizontal); Text("Side two").padding(.horizontal) }
            VStack(alignment: .leading) { Text("Padded one").padding(.bottom, 8); Text("Padded two").padding(.top, 8) }
            VStack(alignment: .leading) { Text("Over line").font(.largeTitle); Divider(); Text("Under line") }
            Text("Hidden words").redacted(reason: .placeholder)
        }
    }
}`;
    await page.route('**/lab/instant/source.json*', (route) =>
      route.fulfill({ json: { sources: { 'TCGer/Probe.swift': source } } }),
    );
    await page.goto(new URL('lab/instant/?file=Probe.swift', base).href);
    await page.locator('html[data-instant=ready]').waitFor({ timeout: 40000 });
    const boxes = await page.evaluate(() => {
      const found = {};
      const visit = (node) => {
        if (node.label && node.frame) found[node.label] ??= node.frame;
        node.children?.forEach(visit);
      };
      window.appPathInstant.tree().forEach(visit);
      return found;
    });
    const gap = (above, below) => boxes[below][1] - boxes[above][1] - boxes[above][3];
    const near = (value, want) => assert(Math.abs(value - want) < 0.8, value + ' is not ' + want);
    near(gap('Side one', 'Side two'), 2);
    near(gap('Padded one', 'Padded two'), 24);
    near(gap('Over line', 'Under line'), 20.6 + 6.7 + 0.5);
    // A bar has one colour, where words have many shades.
    const [x, y, width, height] = boxes['Hidden words'];
    const shades = await page.evaluate(
      ([x, y, width, height]) => {
        const canvas = document.querySelector('canvas');
        const scale = canvas.width / 402;
        const { data } = canvas
          .getContext('2d')
          .getImageData((x + 4) * scale, (y + height / 2) * scale, (width - 8) * scale, 1);
        return new Set(Array.from({ length: data.length / 4 }, (_, i) => data[i * 4])).size;
      },
      [x, y, width, height],
    );
    assert.equal(shades, 1, 'Redacted words show');
    await page.close();
  },
  async touch() {
    const page = await open('view=TCGer');
    assert.equal(await page.locator('#controls [role=tab]').count(), 5);
    await page.mouse.click(145, 820);
    await page.waitForFunction(() => document.documentElement.dataset.screenTitle === 'Binders');
    // A keyboard and a recording press the control itself.
    await page.locator('#controls [role=tab]').first().click({ force: true, noWaitAfter: true });
    await page.waitForFunction(() => document.documentElement.dataset.screenTitle !== 'Binders');
    await page.close();
  },
  // A list follows the finger and the wheel.
  async scrolling() {
    const page = await open('view=Settings');
    const first = await page.evaluate(() => document.querySelector('#controls [role=button]').ariaLabel);
    const moved = (low, high) =>
      page.waitForFunction(
        ([name, from, to]) => {
          const el = [...document.querySelectorAll('#controls [role]')].find(
            (item) => item.ariaLabel === name,
          );
          const y = el ? el.getBoundingClientRect().y : -Infinity;
          return y >= from && y <= to;
        },
        [first, low, high],
      );
    const start = await page.evaluate(
      () => document.querySelector('#controls [role=button]').getBoundingClientRect().y,
    );
    await page.mouse.move(200, 600);
    await page.mouse.down();
    await page.mouse.move(200, 560, { steps: 8 });
    await page.mouse.up();
    await moved(-Infinity, start - 20);
    await page.mouse.wheel(0, -900);
    await moved(start - 1, start + 1);
    await page.close();
  },
  async typing() {
    const page = await open('view=Collections');
    const field = page.locator('#controls input').first();
    const { x, y, width, height } = await field.boundingBox();
    await page.mouse.click(x + width / 2, y + height / 2);
    assert(await field.evaluate((el) => el === document.activeElement), 'The field did not take the focus');
    await page.keyboard.type('trade');
    await page.waitForFunction(
      () =>
        ![...document.querySelectorAll('#controls [aria-label]')].some((el) =>
          /Favorites/.test(el.ariaLabel),
        ),
    );
    assert(await page.locator('#controls [aria-label*="Trade"]').count());
    await page.close();
  },
  async settings() {
    const page = await open('view=Home&ap-device=se&ap-scheme=dark&ap-locale=rtl', {
      width: 375,
      height: 667,
    });
    const state = () =>
      page.evaluate(() => {
        const at = (label) => {
          const el = [...document.querySelectorAll('#controls *')].find((item) =>
            (item.ariaLabel || item.textContent).startsWith(label),
          );
          return el.getBoundingClientRect();
        };
        const canvas = document.querySelector('canvas');
        return {
          title: at('Dashboard').right,
          size: [parseFloat(canvas.parentElement.style.width), parseFloat(canvas.parentElement.style.height)],
          corner: [...canvas.getContext('2d').getImageData(3, canvas.height / 2, 1, 1).data],
          text: at('Overview').height,
        };
      });
    const first = await state();
    assert.deepEqual(first.size, [375, 667]);
    assert(first.title > 340, 'The title stays on the left');
    assert(first.corner[0] < 40, 'Dark mode is light');
    await page.evaluate(() => window.AppPathDevice.settings.set({ text: 'AXL', scheme: 'light' }));
    await page.waitForTimeout(500);
    const next = await state();
    assert(next.text > first.text * 1.4 && next.corner[0] > 200);
    await page.close();
  },
  async tools() {
    const page = await open('view=Collections');
    const found = await page.evaluate(() => {
      const { checks, speech, sourceAt } = window.appPathInstant;
      return { checks: checks(), speech: speech(), source: sourceAt(200, 300) };
    });
    assert(
      found.checks.some(
        ({ kind, place }) => kind === 'contrast' && /CollectionCardView\.swift:\d+$/.test(place),
      ),
    );
    assert(found.speech.some(({ speech }) => /Favorites Binder/.test(speech)));
    assert.match(found.source.lines[0], /^TCGer\/Views\/.+\.swift:\d+$/);
    await page.close();
  },
  // TCGer comes from its own repository: its newest release, else the commit
  // that this site was tested with.
  async versions() {
    const phone = { width: 402, height: 874 };
    const version = (page) => page.evaluate(() => window.appPathInstant.version());
    const tested = await open('view=TCGer', phone, {});
    assert.match((await version(tested)).name, /^TCGer [0-9a-f]{7}$/);
    const count = tested.asked.filter((path) => path.endsWith('.swift')).length;
    assert(count > 100, count + ' Swift files');
    // A second visit has them already.
    tested.asked.length = 0;
    await tested.reload();
    await tested.locator('html[data-instant=ready]').waitFor({ timeout: 40000 });
    assert.deepEqual(tested.asked, []);
    await tested.close();

    const edit = (name, text) =>
      name.endsWith('/CollectionsView.swift')
        ? text.replaceAll('.navigationTitle("Binders")', '.navigationTitle("My shelves")')
        : text;
    const released = await open('view=TCGer', phone, { release: 'v2.0', edit });
    assert.equal((await version(released)).name, 'TCGer v2.0');
    assert.match((await version(released)).url, /\/releases\/tag\/v2\.0$/);
    await released.mouse.click(145, 820);
    await released.waitForFunction(() => document.documentElement.dataset.screenTitle === 'My shelves');
    await released.close();

    // A release that this engine cannot draw.
    const broken = await open('view=TCGer', phone, { release: 'v3.0', edit: () => 'struct {' });
    assert.match((await version(broken)).name, /^TCGer [0-9a-f]{7}$/);
    assert((await drawn(broken)) > 5);
    await broken.close();

    const page = await browser.newPage({ viewport: phone });
    await answerForGithub(page, { down: true });
    await page.goto(new URL('lab/instant/?view=TCGer', base).href);
    await page.locator('#status[data-error]').waitFor();
    assert.match(await page.locator('#status').textContent(), /Could not load TCGer's source from GitHub/);
    await page.close();
  },
  async edits() {
    const page = await open('view=TCGer');
    const worth = () =>
      page.evaluate(
        () =>
          [...document.querySelectorAll('#controls *')].filter((el) =>
            /\$[1-9]/.test(el.ariaLabel || el.textContent),
          ).length,
      );
    const before = await worth();
    assert(before > 0);
    const kept = await page.evaluate(async () => {
      const { own } = await (await fetch('./source.json')).json();
      const [[path, text]] = Object.entries(own);
      return window.appPathInstant.update({ [path]: text + '\n// An edit' });
    });
    assert(!kept.error, kept.error);
    await page.waitForTimeout(600);
    assert.equal(await worth(), before, 'The edit lost the sample cards');
    await page.mouse.click(145, 820);
    const result = await page.evaluate(async () => {
      const { repo, path: folder, commit, files: names } = await (await fetch('./source.json')).json();
      const name = names.find((name) => name.endsWith('/CollectionsView.swift'));
      const path = 'TCGer/' + name;
      const address = `https://raw.githubusercontent.com/${repo}/${commit}/${folder}/${name}`;
      const files = { [path]: await (await fetch(address)).text() };
      const { update } = window.appPathInstant;
      const good = update({
        [path]: files[path].replace('.navigationTitle("Binders")', '.navigationTitle("My shelves")'),
      });
      const bad = update({
        [path]: files[path].replace('var body: some View {', 'var body: some View { VStack( {'),
      });
      return { changed: files[path].includes('.navigationTitle("Binders")'), good, bad };
    });
    assert(result.changed, 'The sample edit no longer matches TCGer');
    assert(result.good.used && result.good.ms < 3000, JSON.stringify(result.good));
    assert.match(result.bad.error, /CollectionsView\.swift:\d+\n/);
    await page.waitForTimeout(500);
    // The mistake leaves the last good screen, still on the same tab.
    assert.equal(await title(page), 'My shelves');
    console.log('  An edit took', result.good.ms, 'ms');
    await page.close();
  },
};
try {
  // The first page keeps the files for the others.
  await (await open('view=Home')).close();
  const waiting = Object.entries(checks).filter(([name]) => !only || name === only);
  const run = async () => {
    for (let next; (next = waiting.shift());) {
      const [name, check] = next;
      await check().catch((error) => {
        throw Object.assign(error, { message: name + ': ' + error.message });
      });
      console.log('OK', name);
    }
  };
  // Each page runs an engine, so only a few are open at once.
  await Promise.all([run(), run()]);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
