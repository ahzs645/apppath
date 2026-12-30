// The five iPhones, languages, the fixed clock, the design checks and the
// VoiceOver list, on the apps as they run.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { devices, safeArea } from './views/devices.js';

const base = process.env.PAGES_URL;
if (!base) throw Error('Set PAGES_URL to a built Pages site');
const only = process.argv[2];
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  args: ['--enable-unsafe-swiftshader', '--mute-audio'],
});
const errors = [];
async function open(address, size = { width: 1440, height: 1120 }) {
  const page = await browser.newPage({ viewport: size });
  page.setDefaultTimeout(20000);
  page.on('pageerror', (error) => errors.push(address + ' ' + error.message));
  await page.goto(new URL(address, base).href);
  if (address.startsWith('AppPath'))
    await page.locator('#state[data-phase=ready]').waitFor({ timeout: 50000 });
  return page;
}
const phoneOf = (page) => page.locator('#phone iframe').contentFrame();
const bars = (view) =>
  view.locator('html').evaluate((page) => {
    const box = (name) => {
      const { x, y, width, height } = page.querySelector(name)?.getBoundingClientRect() || {};
      return [x, y, width, height].map(Math.round);
    };
    return {
      bar: box('.ap-tabs'),
      tabs: [...page.querySelectorAll('.ap-tabs [role=tab]')].map((el) =>
        Math.round(el.getBoundingClientRect().x),
      ),
      safe: window.appPathSafeArea,
      search: box('[aria-label="Search Cards"]'),
      cutout: page.dataset.cutout,
    };
  });

const checks = {
  // Apple's own numbers for the iOS 26 Simulator.
  async sizes() {
    await Promise.all(
      Object.entries(devices).map(async ([id, device]) => {
        const page = await open('AppPath-Views.html?device=' + id + '#uikit-home');
        const [width, height] = device.size;
        const { bar, tabs, safe, search, cutout } = await bars(phoneOf(page));
        assert.deepEqual(safe, safeArea(device, false), id);
        assert.deepEqual(bar, [(width - 274) / 2, height - 83, 274, 62].map(Math.round), id + ' tab bar');
        assert.deepEqual(
          tabs.map((x) => x - tabs[0]),
          [0, 86, 172],
          id,
        );
        assert.equal(search[1], device.top, id + ' search button');
        assert.equal(cutout, device.cutout);
        await page.close();
      }),
    );
  },
  async landscape() {
    const page = await open('AppPath-Views.html?turn=landscape#uikit-home');
    const { bar, safe, search } = await bars(phoneOf(page));
    assert.deepEqual(safe, { top: 0, bottom: 20, left: 62, right: 62 });
    assert.deepEqual([bar[1] + bar[3], bar[3]], [382, 44]);
    assert.equal(search[1], 24);
    assert(search[0] + search[2] <= 874 - 62, 'The search button is under the rounded end');
    await page.close();
  },
  async panel() {
    const page = await open('AppPath-Views.html#maps');
    await page.click('#open-tools');
    await page.selectOption('#model', 'air');
    await page.waitForFunction(
      () => document.querySelector('#phone iframe').contentWindow.innerWidth === 420,
    );
    assert.equal(await page.locator('#model-size').innerText(), '420 × 912 pt');
    // Another language starts the app again.
    await page.selectOption('#locale', 'ar');
    await page.locator('#state[data-phase=loading]').waitFor();
    await page.locator('#state[data-phase=ready]').waitFor({ timeout: 40000 });
    const facts = await phoneOf(page)
      .locator('html')
      .evaluate((el) => {
        const search = el.querySelector('[aria-label="Search maps"]').getBoundingClientRect();
        const heading = [...el.querySelectorAll('[dir=auto]')]
          .find((item) => item.innerText === 'Around town')
          .getBoundingClientRect();
        return {
          dir: el.dir,
          language: navigator.language,
          search: search.x,
          heading: heading.right,
          number: new Intl.DateTimeFormat().resolvedOptions().locale,
        };
      });
    assert.equal(facts.dir + facts.language + facts.number, 'rtlarar');
    assert(facts.search > 300, 'The search button did not change sides');
    assert(new URL(page.url()).search.includes('locale=ar'));
    await page.close();
  },
  async clock() {
    const read = () => {
      const now = new Date();
      return [
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
        now.getHours(),
        Date.now() - new Date('2026-06-09T09:41:00').getTime(),
        now instanceof Date,
        now.constructor === Date,
      ];
    };
    for (const address of [
      'lab/pgmaps-uikit/?page=maps&ap-clock=test',
      'lab/tcger-ios/?ap-view=uikit-home&ap-clock=test',
    ]) {
      const page = await open(address, { width: 402, height: 874 });
      const [year, month, day, hour, passed, same, made] = await page.evaluate(read);
      assert.deepEqual([year, month, day, hour, same, made], [2026, 5, 9, 9, true, true]);
      assert(passed >= 0 && passed < 60000);
      await page.locator('.ap-clock').waitFor();
      assert.match(await page.locator('.ap-clock').innerText(), /^9:4[12]$/);
      await page.close();
    }
  },
  // A page with one of each fault, and the same page without them.
  async design() {
    const page = await open('AppPath-Views.html#maps');
    const run = (html) =>
      page.evaluate(async (body) => {
        const { checkScreen } = await import(new URL('./lab/views/checks.js', location.href).href);
        const frame = document.createElement('iframe');
        frame.style.cssText = 'position:fixed;left:0;top:0;width:402px;height:874px';
        document.body.append(frame);
        frame.contentDocument.body.innerHTML = body;
        const { items, notes } = checkScreen(frame.contentWindow, { device: '17-pro' });
        frame.remove();
        return { found: items.map(({ kind, text }) => kind + ' ' + text), notes };
      }, '<style>*{font:16px Arial}button{position:absolute;border:0;padding:0;background:#fff;color:#000}</style>' + html);
    const wrong = await run(`
      <button style="left:20px;top:200px;width:28px;height:28px">Go</button>
      <button style="left:20px;top:20px;width:60px;height:44px">Top</button>
      <button style="left:370px;top:300px;width:80px;height:44px">Edge</button>
      <button style="left:20px;top:400px;width:100px;height:44px">One</button>
      <button style="left:90px;top:400px;width:100px;height:44px">Two</button>
      <p style="position:absolute;top:500px;width:60px;overflow:hidden;white-space:nowrap;margin:0">Much too long to fit</p>
      <p style="position:absolute;top:560px;color:#aaa;margin:0">Pale words</p>`);
    for (const [kind, name] of [
      ['touch', 'Go'],
      ['safe', 'Top'],
      ['offscreen', 'Edge'],
      ['overlap', 'One'],
      ['cut', 'Much'],
      ['contrast', 'Pale'],
    ])
      assert(
        wrong.found.some((text) => text.startsWith(kind) && text.includes(name)),
        kind + '\n' + wrong.found.join('\n'),
      );
    const right = await run(`
      <button style="left:20px;top:200px;width:28px;height:28px"><span style="position:absolute;inset:-10px"></span>Go</button>
      <button style="left:20px;top:400px;width:100px;height:44px">One</button>
      <button style="left:140px;top:400px;width:100px;height:44px">Two</button>
      <p style="position:absolute;top:560px;color:#555;margin:0">Dark words</p>`);
    assert.deepEqual(right.found, []);
    // PGMaps' labels are painted over the text they stand for.
    const real = await page.evaluate(async () => {
      const { checkScreen } = await import(new URL('./lab/views/checks.js', location.href).href);
      const { items } = checkScreen(document.querySelector('#phone iframe').contentWindow, {
        device: '17-pro',
      });
      return items.map(({ kind, text }) => kind + ' ' + text);
    });
    assert(
      real.some((text) => /^contrast “Around town”/.test(text)),
      real.join('\n'),
    );
    // The marks follow the list.
    await page.click('#open-tools');
    await page.click('#tab-checks');
    await page.click('#check-kind [value=speech]');
    const rows = await page.locator('#findings li').count();
    assert(rows > 15 && rows === (await page.locator('#marks i').count()));
    const spoken = await page.locator('#findings').innerText();
    assert.match(spoken, /Search maps, button/);
    assert.match(spoken, /selected, Maps, tab, 2 of 4/);
    await page.close();
  },
  async together() {
    const page = await open('lab/variants/?view=instant-home&set=se,max,rtl');
    await page.waitForFunction(
      () => document.querySelectorAll('figure[data-state=ready]').length === 3,
      undefined,
      { timeout: 45000 },
    );
    assert.deepEqual(
      await page.locator('iframe').evaluateAll((all) => all.map((el) => el.contentWindow.innerWidth)),
      [375, 440, 402],
    );
    await page.close();
  },
};
const queue = Object.entries(checks).filter(([name]) => !only || name === only);
const problems = [];
const work = async () => {
  for (let item = queue.shift(); item; item = queue.shift())
    await item[1]().then(
      () => console.log('OK', item[0]),
      (error) => problems.push(item[0] + ': ' + error.message),
    );
};
await Promise.all([work(), work(), work()]);
await browser.close();
if (errors.length || problems.length) {
  console.error([...problems, ...errors].join('\n'));
  process.exit(1);
}
