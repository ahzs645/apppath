// Every iPhone, the one that folds, languages, the fixed clock, the design
// checks, the VoiceOver list and what the Send panel sends, on the apps as they
// run.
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
    // One of each size.
    const seen = new Set();
    const each = Object.entries(devices).filter(
      ([, { size, cutout }]) => size && !seen.has(size + cutout) && seen.add(size + cutout),
    );
    const next = async () => {
      for (let item = each.shift(); item; item = each.shift()) {
        const [id, device] = item;

        const page = await open('AppPath-Views.html?device=' + id + '#uikit-home');
        const [width, height] = device.size;
        const { bar, tabs, safe, search, cutout } = await bars(phoneOf(page));
        assert.deepEqual(safe, safeArea(device, width, height), id);
        assert.deepEqual(bar, [(width - 274) / 2, height - 83, 274, 62].map(Math.round), id + ' tab bar');
        assert.deepEqual(
          tabs.map((x) => x - tabs[0]),
          [0, 86, 172],
          id,
        );
        assert.equal(search[1], device.top, id + ' search button');
        assert.equal(cutout, device.cutout);
        await page.close();
      }
    };
    await Promise.all([next(), next()]);
  },
  async duo() {
    const page = await open('AppPath-Views.html?device=duo&hinge=0#uikit-home');
    await page.click('#tab-device');
    const inside = () =>
      page.locator('#phone iframe').evaluate(({ contentWindow: view }) => ({
        size: [view.innerWidth, view.innerHeight],
        rail: view.document.documentElement.dataset.rail,
        safe: view.appPathSafeArea,
        bar: (({ x, y, width, height }) => [x, y, width, height].map(Math.round))(
          view.document.querySelector('.ap-tabs').getBoundingClientRect(),
        ),
        tab: view.document.querySelector('.ap-tabs [aria-selected=true]').ariaLabel,
        mark: (view.mark ??= Math.random()),
      }));
    const settled = (angle) =>
      page.waitForFunction((n) => document.querySelector('#hinge-angle').textContent === n + '°', angle);
    const closed = await inside();
    assert.deepEqual(closed.size, [466, 678]);
    assert.equal(closed.rail, 'upright');
    assert.deepEqual(closed.safe, { top: 20, bottom: 34, left: 0, right: 77 });
    assert.deepEqual(closed.bar, [393, 491, 50, 164]);
    // A tab under the finger, on a bar that stands.
    await phoneOf(page).locator('.ap-tabs [data-tab=collections]').click();
    await page.waitForTimeout(600);
    // Opened, the same running app is on the other screen.
    await page.click('#posture [value=open]');
    await settled(180);
    await page.waitForTimeout(700);
    const opened = await inside();
    assert.deepEqual(opened.size, [951, 669]);
    assert.equal(opened.mark, closed.mark, 'The app started again');
    assert.equal(opened.tab, 'Collections');
    assert.equal(await page.locator('#model-size').innerText(), '951 × 669 pt');
    assert(!new URL(page.url()).search.includes('hinge'), 'Open is the usual posture');
    // At rest nothing is blurred, and the phone is in the middle.
    await page.click('#posture [value=partial]');
    await settled(120);
    await page.waitForFunction(() =>
      [...document.querySelectorAll('.fold-shade')].every(
        (el) => el.style.display === 'none' || !el.style.backdropFilter,
      ),
    );
    const off = await page.evaluate(() => {
      const stage = document.querySelector('#stage').getBoundingClientRect();
      const body = document.querySelector('.fold-body').getBoundingClientRect();
      // The panel stands over the end of the stage.
      const end = document.querySelector('#details').getBoundingClientRect().left || stage.right;
      return Math.abs(stage.left + end - body.left - body.right) / 2;
    });
    assert(off < 2, 'Off the middle by ' + off);
    assert(new URL(page.url()).search.includes('hinge=120'));
    // Playing folds and opens it until it is stopped.
    await page.click('#fold-play');
    await page.waitForFunction(() => document.querySelector('.device').dataset.fold === 'cover');
    await page.click('#fold-play');
    await settled(120);
    // Turned, the inside screen has its bars where other iPhones have them.
    await page.click('#turn [value=landscape]');
    await page.click('#posture [value=open]');
    await settled(180);
    await page.waitForTimeout(500);
    const turned = await inside();
    assert.deepEqual(turned.size, [669, 951]);
    assert.equal(turned.rail, undefined);
    assert.deepEqual([turned.bar[2], turned.bar[3]], [274, 62]);
    // Another phone leaves nothing of the fold behind.
    await page.selectOption('#model', '17-pro');
    assert.equal(await page.locator('.fold-body,.fold-shade').count(), 0);
    await page.close();
  },
  // At rest the app lies on the bent half, and a touch there reaches what is
  // drawn under it. The same goes for the phone in 3D.
  async bent() {
    await Promise.all(
      [
        ['', 'flat'],
        ['&look=3d', '3D'],
      ].map(async ([query, name]) => {
        const page = await open('AppPath-Views.html?device=duo&hinge=120' + query + '#maps');
        await page.locator('.fold-touch').waitFor({ timeout: 20000 });
        const at = await page.evaluate(async () => {
          const { appPoint } = await import('./lab/views/bend.js');
          const { foldShape } = await import('./lab/views/fold.js');
          const { devices } = await import('./lab/views/devices.js');
          const frame = document.querySelector('#phone iframe');
          const tile = [...frame.contentDocument.querySelectorAll('[role=button]')].find((el) =>
            /^Food Safety/.test(el.getAttribute('aria-label') || el.innerText),
          );
          const box = tile.getBoundingClientRect();
          const wanted = [box.x + box.width / 2, box.y + box.height / 2];
          const touch = document.querySelector('.fold-touch').getBoundingClientRect();
          // Look for the point that shows the middle of the tile, as an eye does.
          const { lie } = window.appPathBent || foldShape(devices.duo, 120);
          const glass = document.querySelector('#phone').getBoundingClientRect();
          const scale = Number(
            getComputedStyle(document.querySelector('#stage')).getPropertyValue('--scale'),
          );
          let best = [Infinity];
          for (let x = touch.left + 1; x < touch.right; x += 3)
            for (let y = touch.top + 1; y < touch.bottom; y += 3) {
              const p = lie.toApp ? lie.toApp(x, y) : [(x - glass.left) / scale, (y - glass.top) / scale];
              const q = appPoint(lie, ...p);
              const away = Math.hypot(q[0] - wanted[0], q[1] - wanted[1]);
              if (away < best[0]) best = [away, x, y, Math.hypot(p[0] - wanted[0], p[1] - wanted[1])];
            }
          return best;
        });
        assert(at[0] < 8, name + ': the tile is not on the bent half ' + at);
        assert(at[3] > 15, name + ': the picture did not move ' + at);
        await page.mouse.click(at[1], at[2]);
        await phoneOf(page)
          .getByText(/Inspection|food safety/i)
          .first()
          .waitFor();
        assert.match(await page.locator('#phone iframe').evaluate((el) => el.style.filter), /fold-bend/);
        await page.close();
      }),
    );
  },
  async solid() {
    const page = await open('AppPath-Views.html?device=duo#uikit-home');
    await page.click('#tab-device');
    await page.click('#look [value="3d"]');
    await page.locator('.solid-body').waitFor({ state: 'attached' });
    assert.match(page.url(), /look=3d/);
    const buttons = () => page.evaluate(() => window.appPathBent.buttons.join());
    assert.equal(await buttons(), 'side,up,down,camera');
    const matrix = () => page.locator('.device').evaluate((el) => el.style.transform);
    const settled = async () => {
      let last;
      for (let now = await matrix(); now !== last; now = await matrix()) {
        last = now;
        await page.waitForTimeout(250);
      }
      return last;
    };
    const first = await settled();
    // Dragging beside the phone turns it.
    const stage = await page.locator('#stage').boundingBox();
    await page.mouse.move(stage.x + 12, stage.y + stage.height - 14);
    await page.mouse.down();
    await page.mouse.move(stage.x + 90, stage.y + stage.height - 14, { steps: 5 });
    await page.mouse.up();
    assert.notEqual(await settled(), first);
    // From behind there is no screen to see or touch.
    await page.click('#sides [value=back]');
    await settled();
    assert.equal(await page.locator('.device').evaluate((el) => el.style.visibility), 'hidden');
    await page.click('#sides [value=front]');
    await settled();
    // The app on it is still the live one, on either screen.
    await page.click('#posture [value=closed]');
    await page.waitForFunction(() => document.querySelector('#hinge').value === '0');
    await settled();
    assert.equal(await page.locator('#phone iframe').evaluate((el) => el.contentWindow.innerWidth), 466);
    await phoneOf(page).getByRole('tab', { name: 'Collections' }).click({ timeout: 8000 });
    await phoneOf(page).locator('[role=tab][aria-label=Collections][aria-selected=true]').waitFor();
    // An iPhone that does not fold, and back to the flat drawing.
    await page.selectOption('#model', '17-pro');
    await settled();
    assert.equal(await page.locator('#phone iframe').evaluate((el) => el.contentWindow.innerWidth), 402);
    assert.equal(await buttons(), 'side,up,down,action,camera');
    // The phone before stays until the model of the next one is there.
    let send;
    const asked = new Promise((done) => {
      page.route('**/iphone-se-3rd-generation.glb', (route) => done((send = () => route.continue())));
    });
    await page.selectOption('#model', 'se');
    await asked;
    assert.equal(await page.locator('.solid-body').count(), 1);
    assert.equal(await buttons(), 'side,up,down,action,camera');
    await send();
    await page.waitForFunction(() => window.appPathBent.buttons.join() === 'side,up,down,silent');
    // Without its model a phone is flat, and another one can still be solid.
    await page.route('**/iphone-air.glb', (route) => route.abort());
    await page.selectOption('#model', 'air');
    await page.getByText('This browser could not draw the phone in 3D.').waitFor();
    assert.equal(await page.locator('.solid-body').count(), 0);
    await page.selectOption('#model', '17-pro');
    await page.click('#look [value="3d"]');
    await page.locator('.solid-body').waitFor({ state: 'attached' });
    await page.waitForFunction(() => window.appPathBent?.buttons.length === 5);
    await page.click('#look [value=flat]');
    assert.equal(await page.locator('.solid-body').count(), 0);
    assert.equal(await matrix(), '');
    await page.close();
  },
  // Pressing Open moves the phone there, also when it was opened from a link.
  async hinge() {
    const page = await open('AppPath-Views.html?device=duo&hinge=0#uikit-home');
    const angles = await page.evaluate(
      () =>
        new Promise((done) => {
          const seen = new Set();
          document.querySelector('#posture [value=open]').click();
          const look = () => {
            const at = Number(document.querySelector('#hinge').value);
            seen.add(at);
            if (at === 180) done([...seen]);
            else requestAnimationFrame(look);
          };
          look();
        }),
    );
    assert(
      angles.some((at) => at > 0 && at < 180),
      'It jumped: ' + angles,
    );
    await page.close();
  },
  // The app's own clock runs slower, and so does all that moves by it.
  async slowly() {
    const page = await open('AppPath-Views.html?slowmo=1#uikit-home');
    const speed = () =>
      phoneOf(page)
        .locator('html')
        .evaluate(async () => {
          const [real, app] = [document.timeline.currentTime, performance.now()];
          await new Promise((done) => parent.setTimeout(done, 1000));
          return (performance.now() - app) / (document.timeline.currentTime - real);
        });
    assert((await speed()) > 0.9, 'It opens at its usual speed');
    await phoneOf(page).locator('.ap-tabs [data-tab=settings]').click();
    const slow = await speed();
    assert(slow > 0.05 && slow < 0.15, 'Ran at ' + slow);
    const rate = await phoneOf(page)
      .locator('html')
      .evaluate(async () => {
        const moving = document.body.animate([{ opacity: 1 }, { opacity: 0.9 }], 200);
        await new Promise((done) => parent.setTimeout(done, 100));
        return moving.playbackRate;
      });
    assert.equal(rate, 0.1);
    await page.locator('#tab-device').click();
    await page.locator('#slowmo').uncheck();
    assert((await speed()) > 0.9, 'It is quick again');
    await page.context().close();
  },
  async options() {
    const page = await open(
      'AppPath-Views.html?device=17-pro&contrast=more&transparency=reduce&zone=Asia/Tokyo&filter=grey&borders=1#maps',
    );
    const read = await phoneOf(page)
      .locator('html')
      .evaluate((el) => ({
        contrast: matchMedia('(prefers-contrast: more)').matches,
        transparency: matchMedia('(prefers-reduced-transparency: reduce)').matches,
        offset: new Date().getTimezoneOffset(),
        filter: getComputedStyle(el).filter,
        border: getComputedStyle(document.querySelector('[data-testid=tab-saved]')).outlineStyle,
        bar: getComputedStyle(document.querySelector('.pg-platter')).backgroundColor,
      }));
    assert.deepEqual(
      [read.contrast, read.transparency, read.offset, read.border],
      [true, true, -540, 'solid'],
    );
    assert.match(read.filter, /url/);
    assert(!/, 0\.|\/ 0/.test(read.bar), 'The tab bar is still see-through: ' + read.bar);
    await page.click('#tab-device');
    // Tinted glass covers as much as you ask.
    const wash = (tint) =>
      page.evaluate((n) => {
        document.querySelector('#glass [value=tinted]').click();
        const el = document.querySelector('#tint');
        el.value = n;
        el.dispatchEvent(new Event('input'));
        const { contentDocument } = document.querySelector('#phone iframe');
        return contentDocument.documentElement.style.getPropertyValue('--ap-tint-amount');
      }, tint);
    assert.deepEqual([await wash(20), await wash(95)], ['20%', '95%']);
    assert(new URL(page.url()).search.includes('tint=95'));
    // Off again without starting the app again.
    for (const id of ['contrast', 'transparency', 'borders']) await page.click('#' + id);
    await page.selectOption('#filter', 'none');
    const after = await phoneOf(page)
      .locator('html')
      .evaluate((el) => [
        matchMedia('(prefers-contrast: more)').matches,
        el.style.filter,
        el.dataset.borders,
      ]);
    assert.deepEqual(after, [false, '', 'false']);
    await page.close();
  },
  // PGMaps marks a part inside the page as dark too, which must not undo these.
  async bar() {
    const look = async (more) => {
      const page = await open('AppPath-Views.html?scheme=dark' + more + '#maps');
      const found = await phoneOf(page)
        .locator('.pg-tabs')
        .evaluate((bar) => [
          getComputedStyle(bar.querySelector('.pg-platter')).boxShadow,
          getComputedStyle(bar.querySelector('.pg-selector')).getPropertyValue('--ios-selection').trim(),
        ]);
      await page.close();
      return found;
    };
    const [usual, bright, none, light] = await Promise.all(
      ['', '&rim=bright', '&rim=none', '&tabs=light'].map(look),
    );
    assert.equal(
      new Set([usual[0], bright[0], none[0]]).size,
      3,
      'The edge: ' + [usual[0], bright[0], none[0]],
    );
    assert.notEqual(light[1], usual[1], 'The selected tab');
  },
  async send() {
    const page = await open('AppPath-Views.html?location=unbc#maps');
    const where = () =>
      phoneOf(page)
        .locator('html')
        .evaluate(
          () =>
            new Promise((done) =>
              navigator.geolocation.getCurrentPosition(
                ({ coords }) => done([coords.latitude, coords.longitude]),
                ({ code }) => done(code),
              ),
            ),
        );
    assert.deepEqual(await where(), [53.8925, -122.8136]);
    await page.click('#tab-device');
    await page.click('#tab-send');
    await page.selectOption('#place', 'spot');
    await page.fill('#spot-text', '49.5, -120.25');
    await page.click('#spot button');
    assert.deepEqual(await where(), [49.5, -120.25]);
    // The map sets it too, and the running app hears of it.
    await page.locator('#place-map .maplibregl-marker').waitFor();
    await page.locator('#place-map').scrollIntoViewIfNeeded();
    const map = await page.locator('#place-map').boundingBox();
    await page.mouse.click(map.x + 60, map.y + 120);
    await page.waitForFunction(() => document.querySelector('#spot-text').value !== '49.5, -120.25');
    const [latitude, longitude] = await where();
    assert(Math.abs(latitude - 49.5) < 0.2 && longitude < -120.25, latitude + ',' + longitude);
    const pin = await page.locator('#place-map .maplibregl-marker').boundingBox();
    await page.mouse.move(pin.x + pin.width / 2, pin.y + pin.height / 2);
    await page.mouse.down();
    await page.mouse.move(pin.x + 90, pin.y + pin.height / 2, { steps: 6 });
    await page.mouse.up();
    assert((await where())[1] > longitude, 'The pin was not dragged');
    await page.selectOption('#place', 'off');
    await page.locator('#state[data-phase=ready]').waitFor({ timeout: 40000 });
    assert.equal(await where(), 1, 'Not allowed');
    // PGMaps opens its own link.
    await page.fill('#link-text', 'pgmaps-field://map/transit');
    await page.click('#link-form button');
    await phoneOf(page).getByText('Transit layers').first().waitFor();
    await page.fill('#notice-title', 'Bus 15 is late');
    await page.fill('#notice-body', 'About 6 minutes');
    await page.click('#notice-form button');
    const notice = phoneOf(page).locator('.ap-notice');
    await notice.waitFor();
    assert.match(await notice.innerText(), /Bus 15 is late/);
    await notice.click();
    await notice.waitFor({ state: 'detached' });
    await page.close();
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
    await page.click('#tab-device');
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
    await page.click('#tab-device');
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
    const page = await open('lab/variants/?view=instant-home&set=se,max,cover,folded,rtl');
    await page.waitForFunction(
      () => document.querySelectorAll('figure[data-state=ready]').length === 5,
      undefined,
      { timeout: 45000 },
    );
    assert.deepEqual(
      await page.locator('iframe').evaluateAll((all) => all.map((el) => el.contentWindow.innerWidth)),
      [375, 440, 466, 951, 402],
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
