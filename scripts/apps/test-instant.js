// The instant Swift preview in the viewer: every sample opens, it reacts to
// touches and typing, and an edit shows without compiling.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { sampleScreens } from './instant/pack.js';

const base = process.env.PAGES_URL;
if (!base) throw Error('Set PAGES_URL to a built Pages site');
const only = process.argv[2];
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--mute-audio'] });
const errors = [];
async function open(query, size = { width: 402, height: 874 }) {
  const page = await browser.newPage({ viewport: size });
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
    await Promise.all([work(), work(), work()]);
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
  async edits() {
    const page = await open('view=TCGer');
    await page.mouse.click(145, 820);
    const result = await page.evaluate(async () => {
      const response = await fetch('./source.json.gz');
      const files = await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json();
      const path = Object.keys(files).find((name) => name.endsWith('/CollectionsView.swift'));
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
  await Promise.all(
    Object.entries(checks)
      .filter(([name]) => !only || name === only)
      .map(async ([name, check]) => {
        await check().catch((error) => {
          throw Object.assign(error, { message: name + ': ' + error.message });
        });
        console.log('OK', name);
      }),
  );
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
