// The board in the viewer: all views as pictures, one live phone in its place,
// notes, pictures for other settings, and versions of a screen's code.
//   node scripts/apps/test-board.js moves versions
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { answerForGithub } from './instant/test-github.js';

const base = process.env.PAGES_URL;
if (!base) throw Error('Set PAGES_URL to a built Pages site');
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  args: ['--enable-unsafe-swiftshader', '--mute-audio'],
});
const errors = [];
async function open(hash, { query = 'board=1&clock=test', details = 'hide', ...options } = {}) {
  const context = await browser.newContext({
    viewport: { width: 1360, height: 940 },
    permissions: ['clipboard-read', 'clipboard-write'],
    ...options,
  });
  await answerForGithub(context);
  // Most checks use the phone in its place on the board. Beside the details it
  // has another place, which has its own check.
  await context.addInitScript((shown) => {
    if (localStorage.getItem('apppath-details') === null) localStorage.setItem('apppath-details', shown);
  }, details);
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', (error) => errors.push(hash + ' ' + error.message));
  await page.goto(new URL(`AppPath-Views.html?${query}#${hash}`, base).href);
  await ready(page);
  return page;
}
const ready = (page) => page.locator('#state[data-phase=ready]').waitFor({ timeout: 60000 });
const frame = (page, id) => page.locator(`.frame[data-id="${id}"]`);
const pictured = (page, id, kind = 'exact') =>
  page.locator(`.frame[data-id="${id}"][data-picture=${kind}] img`).waitFor();
const box = (page, selector) => page.locator(selector).boundingBox();
// The live phone lies over its own frame.
async function inPlace(page, id) {
  await page.waitForFunction((name) => {
    const [a, b] = [`.frame[data-id="${name}"]`, '#phone'].map((at) =>
      document.querySelector(at)?.getBoundingClientRect(),
    );
    return a && b && ['x', 'y', 'width', 'height'].every((key) => Math.abs(a[key] - b[key]) < 1.5);
  }, id);
}
const zoom = async (page) => parseFloat(await page.locator('#board-zoom').innerText());
const rest = (page) => page.waitForTimeout(700);
const clipboard = (page) => page.evaluate(() => navigator.clipboard.readText());
const edit = (from, to) => `--- File: mobile-apps/ios/TCGer/TCGer/Views/DashboardView.swift
<<<<<<< SEARCH
${from}
=======
${to}
>>>>>>> REPLACE`;

const flow = `=== Flow: Two ways
=== Start: uikit-home
Home -> Search: tap "Search Cards"
Search -> Home: tap "Cancel"
Home -> Lost: tap "No such button"
`;
const at = async (page, id) => {
  const there = page.waitForFunction(
    (id) => location.hash === '#' + id && document.querySelector('#state').dataset.phase === 'ready',
    id,
    { timeout: 30000 },
  );
  await there.catch(async () => {
    const now = await page.evaluate(() => location.hash + ' ' + document.querySelector('#state').textContent);
    throw Error(`Wanted ${id}, but the page is at ${now}`);
  });
};

const checks = {
  // The panel beside the board: the live phone, the way to a screen, and where
  // it leads.
  async details() {
    const page = await open('flow-tcger-app-map-home', {
      details: 'show',
      viewport: { width: 1440, height: 900 },
    });
    await rest(page);
    await page.locator('#stage[data-docked]').waitFor();
    const within = async () => {
      const [phone, slot] = [await box(page, '#phone'), await box(page, '#details-phone')];
      assert(phone.x >= slot.x - 1 && phone.y >= slot.y - 1, JSON.stringify([phone, slot]));
      assert(phone.x + phone.width <= slot.x + slot.width + 1);
      assert(phone.y + phone.height <= slot.y + slot.height + 1 && phone.height > 350);
    };
    await within();
    // The iframe stays the same one all along.
    const mark = () =>
      page.locator('#phone iframe').evaluate((el) => (el.contentWindow.stillHere ||= Math.random()));
    const first = await mark();
    await page.locator('#board-tree').click();
    await frame(page, 'flow-tcger-app-map-new-binder').waitFor();
    const to = (name) => page.locator('#details-body button.row', { hasText: name });
    await page
      .locator('#details-body h3:has-text("Goes to") + ul button', { hasText: 'Collections' })
      .first()
      .click();
    await at(page, 'flow-tcger-app-map-collections');
    assert.equal(await mark(), first, 'The app goes on along the line');
    assert.equal(await page.locator('#details-title').innerText(), 'Collections');
    await page.locator('.spot').first().waitFor();
    assert((await page.locator('.frame[data-aside]').count()) > 0, 'The other screens step back');
    await to('New Binder').first().click();
    await at(page, 'flow-tcger-app-map-new-binder');
    assert.equal(await page.locator('#details-body ol li').count(), 3);
    // The phone shows the whole way, from the first screen on.
    await page.locator('.details-button').click();
    await page.locator('#sheet[data-way]').waitFor({ state: 'attached' });
    await at(page, 'flow-tcger-app-map-home');
    await at(page, 'flow-tcger-app-map-new-binder');
    await page.locator('.details-button', { hasText: 'Show me the way' }).waitFor();
    await page.locator('#details-body button', { hasText: 'Findings' }).click();
    await page.locator('body[data-lens=redline]').waitFor();
    await page.locator('#lens [value=screens]').click();
    await page.locator('#stage').click({ position: { x: 8, y: 300 } });
    assert.equal(await page.locator('.frame[data-aside]').count(), 0);
    // Closed, the phone is on the board again. Then it is alone.
    await page.locator('#close-details').click();
    await inPlace(page, 'flow-tcger-app-map-new-binder');
    await page.locator('#open-details').click();
    await within();
    // A tool is in the same panel, and leaves the phone more than its own room.
    await page.locator('#tab-device').click();
    await page.locator('#panel-device').waitFor();
    const [small, tool] = [await box(page, '#phone'), await box(page, '#tools')];
    assert(small.y + small.height < tool.y && tool.height > 250, JSON.stringify([small, tool]));
    await page.locator('#tab-details').click();
    await within();
    const last = await mark();
    await page.locator('#open-phone').click();
    await rest(page);
    const [phone, stage, panel] = [
      await box(page, '#phone'),
      await box(page, '#stage'),
      await box(page, '#details'),
    ];
    assert(Math.abs(phone.x + phone.width / 2 - (stage.x + panel.x) / 2) < 2, 'Beside the details');
    assert.equal(await mark(), last);
    await page.context().close();
  },
  // Without a view in the address, the map of the app comes first.
  async front() {
    const page = await open('', {
      query: 'clock=test',
      details: 'show',
      viewport: { width: 1440, height: 900 },
    });
    await page.locator('#board-tree[aria-pressed=true]').waitFor();
    await page.locator('.arrows path[marker-end]').first().waitFor({ state: 'attached' });
    await page.keyboard.press('f');
    await rest(page);
    const count = await page.locator('.frame').count();
    assert(count > 5);
    await page.keyboard.press('j');
    await page.waitForFunction(() => location.hash.length > 1);
    await page.context().close();
  },
  // Arrows between the screens of a workflow, which the live phone follows.
  async flows() {
    const page = await open('flow-tcger-find-a-card-home');
    await rest(page);
    await page.locator('#group').selectOption({ label: 'Workflow: Find a card' });
    await page.waitForFunction(() => document.querySelectorAll('.arrows path[marker-end]').length === 4);
    await pictured(page, 'flow-tcger-find-a-card-results');
    await rest(page);
    // The app goes on without starting again.
    const started = () =>
      page.locator('#phone iframe').evaluate((el) => (el.contentWindow.stillHere ||= Math.random()));
    const first = await started();
    await page.locator('.arrow-label', { hasText: 'Search Cards' }).click();
    await at(page, 'flow-tcger-find-a-card-search');
    await page.frameLocator('#phone iframe').getByText('Trade binder').first().waitFor();
    assert.equal(await started(), first);
    // The board still moves to the screen, and draws its arrows again after that.
    await rest(page);
    await page.locator('.arrow-label', { hasText: 'zzz' }).click();
    await at(page, 'flow-tcger-find-a-card-no-results');
    assert.equal(await started(), first);
    // A press in the app itself moves along the arrow too.
    await page.goto(
      new URL('AppPath-Views.html?board=1&clock=test#flow-tcger-find-a-card-search', base).href,
    );
    await at(page, 'flow-tcger-find-a-card-search');
    await rest(page);
    // The glass of the button lies over its text.
    const cancel = await page
      .frameLocator('#phone iframe')
      .getByRole('button', { name: 'Cancel' })
      .boundingBox();
    await page.mouse.click(cancel.x + cancel.width / 2, cancel.y + cancel.height / 2);
    await at(page, 'flow-tcger-find-a-card-home');
    await inPlace(page, 'flow-tcger-find-a-card-home');
    await page.goBack();
    await at(page, 'flow-tcger-find-a-card-search');

    // Ask an agent, and paste its answer.
    await page.locator('#tab-device').click();
    await page.locator('#tab-record').click();
    await page.locator('#flows summary').click();
    await page.locator('#flow-idea').fill('Finding things');
    await page.locator('#flow-ask button').click();
    await page.waitForFunction(() =>
      navigator.clipboard.readText().then((text) => /=== Start: uikit-home/.test(text)),
    );
    assert.match(await clipboard(page), /Finding things[\s\S]*mark_screen/);
    await page.locator('#flow-answer').fill(flow);
    await page.locator('#flow-text button').click();
    await at(page, 'flow-my-tcger-two-ways-home');
    // A step that does not work says so in its frame.
    await page
      .locator('.frame[data-id="flow-my-tcger-two-ways-lost"] .frame-problem', { hasText: 'No such button' })
      .waitFor({ timeout: 40000 });
    await pictured(page, 'flow-my-tcger-two-ways-search');
    await page.reload();
    await at(page, 'flow-my-tcger-two-ways-home');
    await page.getByRole('button', { name: 'Remove Two ways' }).click();
    await at(page, 'uikit-home');
    assert.equal(await page.getByRole('button', { name: 'Two ways', exact: true }).count(), 0);
    await page.context().close();
  },
  // Pointing at a screen shows all of its arrows.
  async points() {
    const page = await open('flow-tcger-app-map-home');
    await page.locator('#group').selectOption({ label: 'App tree' });
    await rest(page);
    assert.match(await page.locator('#board-arrows').innerText(), /^Point at a screen/);
    const over = () => page.locator('.arrows.over path[marker-end]').count();
    const before = await over();
    await frame(page, 'flow-tcger-app-map-add-card').hover();
    await page.locator('.frame[data-aside]').first().waitFor();
    assert.notEqual(await over(), before);
    await page.mouse.move(420, 700);
    await page.waitForFunction(() => !document.querySelector('.frame[data-aside]'));
    assert.equal(await over(), before);
    // The section stays after a reload, and Escape in an open list only closes the list.
    await page.reload();
    await ready(page);
    assert.match(await page.locator('#count').innerText(), /^8 views/);
    await page.locator('#board-in').click();
    await rest(page);
    const size = await zoom(page);
    await page.locator('.ways button').first().click();
    await page.locator('#ways:popover-open').waitFor();
    await page.keyboard.press('Escape');
    await page.locator('#ways:popover-open').waitFor({ state: 'detached' });
    assert.equal(await zoom(page), size);
    // A branch says its name when the pointer rests on it.
    const name = page.locator('.arrow-label[data-joined]').first();
    const shown = () => name.evaluate((el) => +getComputedStyle(el).opacity);
    assert.equal(await shown(), 0);
    await name.hover();
    await rest(page);
    assert.equal(await shown(), 1);
    // The ways on from one screen share a line, unless each has its own.
    assert((await page.locator('.arrows .shared path[marker-end]').count()) > 1);
    await page.evaluate(() => document.querySelector('#lines [value=all]').click());
    await page.waitForFunction(() => !document.querySelector('.arrows .shared'));
    await page.context().close();
  },
  // The other sides of the list, for both apps.
  async sides() {
    for (const [id, part] of [
      ['maps', /^MapEntry$/],
      ['instant-home', /^StatsSection$/],
    ]) {
      const page = await open(id);
      const side = (name) => page.locator('#lens button', { hasText: name }).click();
      await side('Redline');
      await page.locator('.lens-findings button').first().click();
      const found = await page.locator('.lens-findings li').count();
      assert.equal(await page.locator('#lens-marks .lens-mark').count(), found);
      assert.equal(await page.locator('#lens-marks [data-on]').count(), 1);
      // The measurements of the other screens.
      await page.locator('.lens-note', { hasText: /measured screens, on the usual phone/ }).waitFor();
      await page.locator('.lens-group').first().locator('> summary').click();
      await page.getByRole('button', { name: 'Copy for your agent' }).click();
      await page.waitForFunction(() =>
        navigator.clipboard.readText().then((text) => /^Look at these findings/.test(text)),
      );
      await side('Components');
      await page.locator('.lens-part b', { hasText: part }).click();
      assert((await page.locator('#lens-marks .lens-mark').count()) > 0);
      assert.match(await page.locator('.lens-code').getAttribute('href'), /^https:\/\/github\.com\/.+#L\d+$/);
      await page.waitForFunction(() => document.querySelector('.lens-show .lens-crop').style.backgroundImage);
      // The list can be wider, and the browser remembers it.
      const width = () => page.locator('#library').evaluate((el) => el.offsetWidth);
      const usual = await width();
      await page.locator('.sizer[data-side=side]').focus();
      for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
      const wide = await width();
      assert(wide > usual, `${usual} ${wide}`);
      await page.locator('.sizer[data-side=side]').dblclick();
      assert.equal(await width(), usual);
      await page.getByLabel('Search components').fill('zzz');
      await page.getByText('No component matches.').waitFor();
      await side('Screens');
      assert.equal(await page.locator('#lens-marks .lens-mark').count(), 0);
      await page.context().close();
    }
  },
  // The kept versions, with two that this test makes up.
  async history() {
    const [old, now] = ['a'.repeat(16), 'b'.repeat(16)];
    const row = (light) => ({ title: 'Saved', group: 'Tabs', app: 'PGMaps', at: '1234567', light });
    const files = {
      'index.json': {
        version: 1,
        versions: [
          { id: 'new', date: '2026-02-02T12:00:00Z', commit: '2'.repeat(40), apps: {} },
          { id: 'old', date: '2026-01-01T12:00:00Z', commit: '1'.repeat(40), apps: {} },
        ],
      },
      'old.json': { version: 1, id: 'old', views: { saved: row(old), left: row(old) }, unseen: [] },
      'new.json': {
        version: 1,
        id: 'new',
        views: { saved: row(now), search: { ...row(now), title: 'Search' } },
        unseen: ['field'],
        since: {
          screens: {
            saved: { kind: 'changed', words: ['New button “Sort”'], light: { boxes: [[20, 100, 200, 60]] } },
          },
        },
      },
    };
    const page = await open('saved');
    const site = (path) => fetch(new URL('lab/pictures/' + path, base));
    const [any] = Object.keys((await (await site('list.json')).json()).light);
    const body = Buffer.from(await (await site(any + '.webp')).arrayBuffer());
    await page.route('**/lab/history/**', (route) => {
      const name = new URL(route.request().url()).pathname.split('/history/')[1];
      return files[name]
        ? route.fulfill({ json: files[name] })
        : route.fulfill({ contentType: 'image/webp', body });
    });
    await page.locator('#lens button', { hasText: 'History' }).click();
    const strip = page.locator('.past-strip button');
    await strip.nth(1).click();
    assert.match(await page.locator('#lens-marks .past-over').getAttribute('src'), new RegExp(old));
    await strip.nth(1).click();
    assert.equal(await page.locator('.past-over').count(), 0);
    const kinds = page.locator('.past-kinds button');
    assert.deepEqual(await kinds.allTextContents(), ['Changed1', 'New1', 'Gone1']);
    await kinds.nth(2).click();
    assert(await page.locator('.past-list button').isDisabled());
    await kinds.nth(0).click();
    await page.getByText('New button “Sort”').waitFor();
    const saved = frame(page, 'saved');
    await saved.locator('.past-name', { hasText: 'Changed' }).waitFor();
    assert.equal(await saved.locator('.lens-mark').count(), 1);
    assert.equal(await page.locator('.frame[data-id=field] .past-name').count(), 0);
    // The map as it was then, also when the newer picture arrives late.
    await page.locator('.past-before input').check();
    await page.waitForTimeout(2500);
    assert.match(await saved.locator('img').getAttribute('src'), new RegExp(old));
    assert.equal(await page.locator('.past-name').count(), 0);
    assert.equal(await page.locator('.frame[data-id=search] img').count(), 0);
    await page.locator('#lens button', { hasText: 'Screens' }).click();
    await page.waitForFunction(() => /^blob:/.test(document.querySelector('.frame[data-id=saved] img')?.src));
    await page.context().close();
  },
  // A link between two screens: by hand, by drawing, as text, and tried out.
  async links() {
    for (const [first, second, control, title] of [
      ['uikit-home', 'uikit-collections', 'Tap “Collections”', 'Collections'],
      ['explore', 'saved', 'Tap “Saved”', 'Saved'],
    ]) {
      const page = await open(first);
      await page.locator('#lens button', { hasText: 'Links' }).click();
      await page.getByLabel('To', { exact: true }).selectOption(second);
      await page.getByLabel('What leads there').selectOption({ label: control });
      await page.getByRole('button', { name: 'Add the link' }).click();
      const mine = page.locator('.lens-links li', { hasText: '→ ' + title });
      await mine.waitFor();
      await mine.getByRole('button', { name: 'Try ' + control }).click();
      await mine.locator('em', { hasText: 'It works.' }).waitFor({ timeout: 40000 });
      // The arrow is on the board after a reload too, and the phone goes along it.
      await page.goto(new URL('AppPath-Views.html?board=1&again#' + first, page.url()).href);
      await at(page, first);
      await page.locator('.arrow-label[data-drawn]', { hasText: title }).first().waitFor();
      await page.context().close();
    }
    const page = await open('flow-tcger-app-map-home', { query: 'board=1' });
    await page.locator('#board-tree').click();
    await page.locator('#lens button', { hasText: 'Links' }).click();
    await rest(page);
    const [handle, target] = [
      await frame(page, 'flow-tcger-app-map-settings').locator('.link-handle').boundingBox(),
      await frame(page, 'flow-tcger-app-map-add-card').boundingBox(),
    ];
    await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
    await page.mouse.down();
    await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 6 });
    await page.locator('.frame[data-target]').waitFor();
    await page.mouse.up();
    assert.equal(await page.getByLabel('From', { exact: true }).inputValue(), 'flow-tcger-app-map-settings');
    assert.equal(await page.getByLabel('To', { exact: true }).inputValue(), 'flow-tcger-app-map-add-card');
    await page.getByLabel('What leads there').selectOption({ label: 'Nothing to press' });
    await page.getByPlaceholder(/^What happens/).fill('After a card is shared');
    await page.getByRole('button', { name: 'Add the link' }).click();
    await page.locator('.arrows .drawn.note').first().waitFor();
    // As text.
    await page.getByText('All links as text', { exact: true }).click();
    const text = page.getByLabel('All links as text');
    assert.match(await text.inputValue(), /note "After a card is shared"/);
    await text.fill('=== Links\nuikit-home -> nowhere: tap "A"');
    await page.getByRole('button', { name: 'Save the text' }).click();
    await page.locator('#message', { hasText: 'There is no view “nowhere”.' }).waitFor();
    await text.fill('=== Links\n');
    await page.getByRole('button', { name: 'Save the text' }).click();
    await page.getByText('None yet.').waitFor();
    await page.context().close();
  },
  // Record with a check, change the steps, and film it.
  async records() {
    const page = await open('uikit-home', { query: 'clock=test', acceptDownloads: true });
    const app = page.frameLocator('#phone iframe');
    const press = async (name) => {
      const spot = await app.getByRole('button', { name }).boundingBox();
      await page.mouse.click(spot.x + spot.width / 2, spot.y + spot.height / 2);
    };
    await page.locator('#tab-device').click();
    await page.locator('#tab-record').click();
    await page.locator('#record').click();
    await page.locator('#live-bar').waitFor();
    await press('Search Cards');
    await app.getByText('Trade binder').first().waitFor();
    await rest(page);
    assert.match(await page.locator('#live-note').innerText(), /^0:\d\d · 1 step$/);
    await page.locator('#live-check').click();
    const words = await app.getByText('Trade binder').first().boundingBox();
    await page.mouse.click(words.x + 8, words.y + words.height / 2);
    await page.locator('#steps li', { hasText: /Check that “.*Trade binder/ }).waitFor();
    await press('Cancel');
    await page.locator('#live-stop').click();
    assert.equal(await page.locator('#steps li').count(), 3);
    assert.equal(await page.locator('#live-bar').isVisible(), false);
    // Without the last step it ends on the search screen.
    await page.getByRole('button', { name: /^Remove step 3/ }).click();
    await page.getByRole('button', { name: /^Do only step 2/ }).click();
    await page
      .locator('#record-note', { hasText: /^Step 2: “.*Trade binder.*” is not on the screen/ })
      .waitFor();
    await page.locator('#replay').click();
    await page.locator('#panel-record[data-result=done]').waitFor({ timeout: 40000 });
    // The agent gets the steps, and the workflow keeps the check.
    await page.locator('#name-steps').click();
    await page.waitForFunction(() => navigator.clipboard.readText().then((text) => /see "/.test(text)));
    await page.locator('#save-flow').click();
    await page.waitForFunction(() => location.hash.startsWith('#flow-my-'));
    await page.context().close();
  },
  // The viewer does what an agent does, but only after a person agrees.
  async watches() {
    const page = await open('uikit-settings', { query: 'clock=test' });
    const news = (id, steps) =>
      page.evaluate((detail) => dispatchEvent(new CustomEvent('apppath-agent', { detail })), {
        id,
        view: 'uikit-home',
        steps,
        time: Date.now(),
      });
    const steps = [
      { do: 'tap', name: 'Collections' },
      { do: 'tap', name: 'New Binder' },
      { do: 'type', name: 'Binder Name', text: 'By an agent' },
    ];
    await news('a', steps.slice(0, 1));
    await rest(page);
    assert.match(page.url(), /#uikit-settings$/, 'It took the phone without asking');
    await page.locator('#message button', { hasText: 'Watch' }).click();
    await at(page, 'uikit-home');
    await page.locator('#live-bar[data-who=agent]').waitFor();
    const app = page.frameLocator('#phone iframe');
    await app.getByRole('button', { name: 'New Binder' }).waitFor();
    await news('a', steps);
    await page.waitForFunction(() =>
      [...document.querySelector('#phone iframe').contentDocument.querySelectorAll('input')].some(
        ({ value }) => value === 'By an agent',
      ),
    );
    await page.locator('#live-note', { hasText: 'By an agent' }).waitFor();
    // Another view of the same agent is followed too.
    await news('b', [{ do: 'tap', name: 'Search Cards' }]);
    await app.getByText('Trade binder').first().waitFor();
    await page.locator('#live-note', { hasText: 'Search Cards' }).waitFor();
    await page.locator('#live-stop').click();
    await page.locator('#live-bar').waitFor({ state: 'hidden' });
    await page.context().close();
  },
  // Play a frame, use the app in it, and go on to another one.
  async plays() {
    const page = await open('uikit-home');
    await rest(page);
    await inPlace(page, 'uikit-home');
    await page.waitForFunction(() => document.querySelectorAll('.frame[data-picture=exact]').length > 5);
    await page.locator('#search').fill('instant swift');
    await page.waitForFunction(() => document.querySelectorAll('.frame').length === 27);
    // The phone's own screen is not on this board.
    await page.locator('.device[data-away]').waitFor({ state: 'attached' });
    await frame(page, 'instant-tcger').click();
    await ready(page);
    await rest(page);
    await inPlace(page, 'instant-tcger');
    assert.equal(await page.locator('.device[data-away]').count(), 0);
    assert((await zoom(page)) > 60);
    assert.match(page.url(), /board=1.*#instant-tcger/);
    const phone = await box(page, '#phone');
    const scale = phone.width / 402;
    await page.mouse.click(phone.x + 145 * scale, phone.y + 820 * scale);
    await page
      .frameLocator('#phone iframe')
      .locator('html[data-screen-title=Binders]')
      .waitFor({ state: 'attached' });
    // Escape inside the app shows the whole board.
    await page.keyboard.press('Escape');
    await rest(page);
    assert((await zoom(page)) < 30);
    await inPlace(page, 'instant-tcger');
    // Far out, a press on the live phone goes to it and does nothing in it.
    const small = await box(page, '#phone');
    await page.mouse.click(small.x + small.width / 2, small.y + small.height / 2);
    await rest(page);
    assert((await zoom(page)) > 60);
    assert.equal(
      await page.evaluate(
        () => document.querySelector('#phone iframe').contentDocument.documentElement.dataset.screenTitle,
      ),
      'Binders',
    );
    await page.locator('#open-phone').click();
    assert.equal(await page.locator('#sheet').isVisible(), false);
    assert.doesNotMatch(page.url(), /board/);
    // Without the board the phone is in the middle again.
    const [stage, now] = [await box(page, '#stage'), await box(page, '#phone')];
    const strip = await box(page, '#panel-tabs');
    assert(Math.abs((stage.x + strip.x) / 2 - now.x - now.width / 2) < 1);
    await page.context().close();
  },
  // The wheel, a drag, the keys, and a pinch over the live app.
  async moves() {
    const page = await open('instant-home', { reducedMotion: 'reduce' });
    await rest(page);
    const before = await frame(page, 'instant-home').boundingBox();
    const stage = await box(page, '#stage');
    const empty = [stage.x + 12, stage.y + 12];
    await page.mouse.move(...empty);
    await page.mouse.wheel(60, 40);
    await rest(page);
    const after = await frame(page, 'instant-home').boundingBox();
    assert(Math.abs(before.x - 60 - after.x) < 1 && Math.abs(before.y - 40 - after.y) < 1);
    await page.mouse.down();
    await page.mouse.move(empty[0] + 90, empty[1] + 30, { steps: 4 });
    await inPlace(page, 'instant-home');
    await page.mouse.up();
    await rest(page);
    const dragged = await frame(page, 'instant-home').boundingBox();
    assert(Math.abs(dragged.x - after.x - 90) < 1, 'The drag moved by ' + (dragged.x - after.x));
    // A drag that ends on a screen does not play it.
    assert.match(page.url(), /#instant-home$/);
    const phone = await box(page, '#phone');
    const point = [phone.x + phone.width / 2, phone.y + phone.height / 2];
    const was = await zoom(page);
    await page.mouse.move(...point);
    await page.keyboard.down('Control');
    await page.mouse.wheel(0, -60);
    await page.keyboard.up('Control');
    await rest(page);
    assert((await zoom(page)) > was * 1.2, 'A pinch over the app zooms the board');
    const large = await box(page, '#phone');
    assert(Math.abs((point[0] - large.x) / large.width - 0.5) < 0.02, 'The zoom keeps its place');
    // Two fingers.
    await page.evaluate(() => {
      const stageElement = document.querySelector('#stage');
      const edge = stageElement.getBoundingClientRect();
      const send = (type, id, x) =>
        document.querySelector('#sheet').dispatchEvent(
          new PointerEvent(type, {
            pointerId: id,
            pointerType: 'touch',
            clientX: edge.x + x,
            clientY: edge.y + 200,
            bubbles: true,
          }),
        );
      stageElement.setPointerCapture = () => {};
      send('pointerdown', 11, 200);
      send('pointerdown', 12, 400);
      send('pointermove', 12, 300);
      send('pointerup', 11, 200);
      send('pointerup', 12, 300);
    });
    await rest(page);
    const pinched = (await box(page, '#phone')).width / large.width;
    assert(Math.abs(pinched - 0.5) < 0.03, 'The pinch gave ' + pinched);
    await page.locator('#title').focus();
    await page.keyboard.press('Escape');
    await rest(page);
    const out = await zoom(page);
    await page.keyboard.press('+');
    await rest(page);
    assert((await zoom(page)) > out);
    // Previous and next move the board along.
    await page.locator('#next').click();
    await ready(page);
    await rest(page);
    await inPlace(page, (await page.evaluate(() => location.hash)).slice(1));
    await page.context().close();
  },
  // Other settings: the old picture is marked, and a new one can be taken.
  async pictures() {
    const page = await open('instant-home', { query: 'board=1&text=AXL' });
    await page.locator('#search').fill('instant swift preview home');
    await pictured(page, 'instant-home', 'other');
    const take = page.locator('#take-pictures');
    await take.waitFor();
    assert.match(await take.innerText(), /^Take \d+ new pictures?$/);
    await take.click();
    // It opens a phone for each view that is new.
    await take.waitFor({ state: 'hidden', timeout: 50000 });
    await pictured(page, 'instant-home');
    assert.equal(await page.locator('.picture-phone').count(), 0);
    // They come from this browser after a reload, and the site's own do too.
    const asked = [];
    page.on('request', (request) => /lab\/pictures\/.*webp/.test(request.url()) && asked.push(request.url()));
    await page.reload();
    await ready(page);
    await page.locator('#search').fill('instant swift preview home');
    await pictured(page, 'instant-home');
    await page.locator('#tab-device').click();
    await page.locator('#usual').click();
    await rest(page);
    await pictured(page, 'instant-home');
    assert.deepEqual(asked, [], 'A kept picture was asked for again');
    // A larger phone needs a new place and has no picture yet.
    await page.locator('#model').selectOption('17-pro-max');
    await page.locator('#close-details').click();
    await rest(page);
    await inPlace(page, 'instant-home');
    await pictured(page, 'instant-home', 'other');
    // The solid phone has the stage for itself.
    await page.locator('#tab-device').click();
    await page.locator('#look [value="3d"]').click();
    await page.locator('#stage[data-board]').waitFor({ state: 'detached' });
    await page.context().close();
  },
  // A picture that the page takes looks like the one that a browser took.
  async capture() {
    const page = await open('uikit-collections', { query: 'clock=test' });
    const difference = await page.evaluate(async () => {
      const { takePicture } = await import(new URL('./lab/board/capture.js', location.href).href);
      const list = await (await fetch('./lab/pictures/list.json')).json();
      const site = await (
        await fetch('./lab/pictures/uikit-collections.webp?v=' + list.light['uikit-collections'])
      ).blob();
      const mine = await takePicture(document.querySelector('#phone iframe'));
      const read = async (blob) => {
        const canvas = new OffscreenCanvas(100, 217);
        const context = canvas.getContext('2d');
        context.drawImage(await createImageBitmap(blob), 0, 0, 100, 217);
        return context.getImageData(0, 0, 100, 217).data;
      };
      const [a, b] = await Promise.all([mine, site].map(read));
      return a.reduce((sum, value, i) => sum + Math.abs(value - b[i]), 0) / a.length;
    });
    assert(difference < 4, 'The pictures differ by ' + difference);
    await page.context().close();
  },
  // Pick, keep a note, see its pin, and copy prompts.
  async notes() {
    const page = await open('instant-home');
    await rest(page);
    await page.locator('#tab-device').click();
    await page.locator('#tab-code').click();
    await rest(page);
    await page.locator('#pick').click();
    const phone = await box(page, '#phone');
    const scale = phone.width / 402;
    await page.mouse.click(phone.x + 110 * scale, phone.y + 236 * scale);
    await page.locator('#keep-note').waitFor();
    await page.locator('#ask').fill('Make this larger');
    await page.locator('#keep-note').click();
    await frame(page, 'instant-home').locator('.pin').waitFor({ state: 'attached' });
    await page.locator('#copy-notes').click();
    const text = await clipboard(page);
    assert.match(text, /^Make this larger\n\nApp: TCGer, view: Home\nPicked: /);
    assert.match(text, /DashboardView\.swift:\d+ https:\/\/github\.com\/ahzs645\/TCGer\/blob\//);
    assert.doesNotMatch(text, /board=1/);
    // Two screens at once.
    await page.locator('#board-overview').click();
    await page.locator('#search').fill('instant swift');
    await rest(page);
    for (const id of ['instant-sets', 'instant-search'])
      await frame(page, id).click({ modifiers: ['Shift'] });
    await page.locator('#chosen-ask').fill('Use one margin');
    await page.locator('#copy-chosen').click();
    assert.match(await clipboard(page), /^Use one margin\n\nApp: TCGer\. 2 screens:\n- .*#instant-/);
    await page.locator('#clear-chosen').click();
    assert.equal(await page.locator('.frame[data-chosen]').count(), 0);
    // The note is still there after a reload.
    await page.reload();
    await ready(page);
    assert.equal(await page.locator('#note-list li').count(), 1);
    await page.context().close();
  },
  // An agent's versions, side by side and live.
  async versions() {
    const page = await open('instant-home', { query: 'clock=test' });
    await page.locator('#tab-device').click();
    await page.locator('#tab-code').click();
    await page.locator('#idea').fill('Another title');
    await page.locator('#version-count [value="2"]').click();
    await page.locator('#version-ask .main').click();
    // The checks beside this one use the same clipboard, so it is read once.
    const copied = await page.waitForFunction(async () => {
      const text = await navigator.clipboard.readText();
      return text.startsWith('Write 2') && text;
    });
    const request = await copied.jsonValue();
    assert.match(request, /=== Screen: instant-home/);
    assert.match(request, /DashboardView\.swift:\d+/);
    await page.locator('#answer').fill('Nothing useful');
    await page.locator('#version-answer .main').click();
    assert.match(await page.locator('#version-note').innerText(), /No version was found/);
    await page.locator('#answer').fill(
      `=== Screen: instant-home
=== Version: Your cards
${edit('            .navigationTitle("Dashboard")', '            .navigationTitle("Your cards")')}
=== Version: Wide gaps
${edit('            VStack(spacing: 20) {', '            VStack(spacing: 64) {')}
=== Version: Old code
${edit('            .navigationTitle("Something else")', '')}`,
    );
    await page.locator('#version-answer .main').click();
    await ready(page);
    assert.deepEqual(await page.locator('.frame .frame-name').allInnerTexts(), [
      'Now',
      'Your cards',
      'Wide gaps',
      'Old code',
    ]);
    assert.equal(
      await page.evaluate(
        () => document.querySelector('#phone iframe').contentDocument.documentElement.dataset.screenTitle,
      ),
      'Your cards',
    );
    // Each one that can be drawn gets its picture without being asked for.
    await page.waitForFunction(
      () => document.querySelectorAll('.frame[data-picture=exact]').length === 3,
      undefined,
      { timeout: 45000 },
    );
    // The one that does not fit the code says so, and nothing more is offered.
    await page.locator('.frame-problem', { hasText: 'not in DashboardView.swift' }).waitFor();
    await rest(page);
    assert.equal(await page.locator('#take-pictures').isVisible(), false);
    await page.screenshot({
      path: process.env.SCREENSHOTS ? process.env.SCREENSHOTS + '/versions.png' : undefined,
    });
    await page.locator('.frame', { hasText: 'Old code' }).click();
    await page.locator('#state[data-phase=manual]').waitFor();
    assert.match(await page.locator('#message').innerText(), /not in DashboardView\.swift/);
    // The same taps in all of them.
    const compare = await page.locator('#version-run').getAttribute('href');
    await page.goto(new URL(compare, base).href);
    await page.locator('figure[data-variant=now]').waitFor();
    assert.equal(await page.locator('figure').count(), 4);
    await page.waitForFunction(() =>
      [...document.querySelectorAll('figure iframe')]
        .map((item) => item.contentDocument?.documentElement?.dataset.screenTitle)
        .includes('Your cards'),
    );
    await page.context().close();
  },
  // A phone's own browser: the board opens and one finger can move it.
  async small() {
    const page = await open('instant-home', {
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    await rest(page);
    await page.locator('#browse').click();
    await page.locator('#open-board').waitFor();
    await page.locator('#close').click();
    const [bar, stage] = [await box(page, '#board-bar'), await box(page, '#stage')];
    assert(bar.x >= 0 && bar.x + bar.width <= 390 && bar.y + bar.height <= stage.y + stage.height);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    if (process.env.SCREENSHOTS)
      await page.screenshot({ path: process.env.SCREENSHOTS + '/board-small.png' });
    await page.context().close();
  },
  // The phone that folds, dark, and Android.
  async phones() {
    const page = await open('instant-home', { query: 'board=1&device=duo&hinge=0&scheme=dark' });
    await rest(page);
    await inPlace(page, 'instant-home');
    await page.locator('#tab-device').click();
    await page.locator('#posture [value=open]').click();
    await page.locator('#close-details').click();
    await page.waitForTimeout(1600);
    await inPlace(page, 'instant-home');
    const android = page.locator('#system [value=Android]');
    if (await android.count()) {
      await android.click();
      await ready(page);
      await rest(page);
      await inPlace(page, (await page.evaluate(() => location.hash)).slice(1));
      await page.locator('.frame[data-picture=exact]').first().waitFor();
    }
    await page.context().close();
  },
};

const only = process.argv.slice(2);
const names = Object.keys(checks).filter((name) => !only.length || only.includes(name));
const failed = [];
const work = async () => {
  for (let name = names.shift(); name; name = names.shift()) {
    const began = Date.now();
    try {
      await checks[name]();
      console.log(name, ((Date.now() - began) / 1000).toFixed(1) + ' s');
    } catch (error) {
      failed.push(name);
      console.error(name, 'failed\n', error);
    }
  }
};
await Promise.all([work(), work(), work()]);
await browser.close();
assert.deepEqual(errors, []);
assert.deepEqual(failed, []);
console.log('The board passed');
