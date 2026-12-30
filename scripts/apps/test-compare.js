// The page that compares two versions of TCGer, and the comparison of two
// folders of pictures. GitHub's answers are made up here: TCGer's files come
// from this computer, with a few lines changed for each version.
//   node scripts/apps/test-compare.js changes refusals
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { readChanges } from './board/changes.js';
import { sourceList, swiftSource } from './instant/pack.js';

const base = process.env.PAGES_URL;
if (!base) throw Error('Set PAGES_URL to a built Pages site');
const list = JSON.parse(sourceList());
const tested = list.commit;
const sha = (letter) => letter.repeat(40);
const [main, side, broken, web, old, foreign] = ['a', 'b', 'c', 'd', 'e', 'f'].map(sha);
const nasty = '<img src=x onerror="window.broken=1">';

// What each version changes. `base` is where it leaves the tested version.
const edit = (find, replace) => (text) => {
  assert(text.includes(find), 'TCGer no longer has ' + find);
  return text.replace(find, () => replace);
};
const versions = {
  [tested]: { edits: {} },
  [main]: {
    title: nasty,
    edits: {
      'Views/DashboardView.swift': edit('Text("Overview")', 'Text("At a glance")\n            Text("Today")'),
      'Views/ProfileView.swift': edit(
        'Text("Account Information")',
        'Text("Account Information").foregroundStyle(.red)',
      ),
    },
    // A file that is not a part of any screen, with a name that tries something.
    more: ['apps/web/' + nasty + '.ts'],
  },
  [side]: {
    title: 'Another heading',
    status: 'diverged',
    edits: { 'Views/DashboardView.swift': edit('Text("Recent Binders")', 'Text("My shelves")') },
  },
  [broken]: { title: 'Broken', edits: { 'Views/PricesView.swift': () => 'struct {' } },
  [web]: { title: 'Only the web app', edits: {}, more: ['apps/web/index.ts'] },
};
const branches = { main, 'feature/other-heading': side, broken, 'web-only': web };

async function answer(target, { limit = false } = {}) {
  const asked = [];
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Expose-Headers': 'x-ratelimit-remaining, x-ratelimit-reset',
  };
  await target.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = decodeURIComponent(url.pathname);
    asked.push({ path, host: url.host, method: request.method(), headers: await request.allHeaders() });
    const json = (value) => route.fulfill({ json: value, headers });
    const none = () => route.fulfill({ status: 404, json: { message: 'Not Found' }, headers });
    if (url.host === 'api.github.com') {
      if (limit)
        return route.fulfill({
          status: 403,
          json: { message: 'API rate limit exceeded' },
          headers: {
            ...headers,
            'x-ratelimit-remaining': '0',
            'x-ratelimit-reset': String(Math.floor(Date.now() / 1000) + 1800),
          },
        });
      const at = path.replace('/repos/ahzs645/TCGer/', '');
      if (at === 'branches')
        return json(Object.entries(branches).map(([name, code]) => ({ name, commit: { sha: code } })));
      if (at === 'tags') return json([{ name: 'v1.0', commit: { sha: tested } }]);
      if (at === 'commits/' + old.slice(0, 8)) return json({ sha: old });
      if (at === 'commits/' + foreign) return json({ sha: foreign });
      const [, from, to] = at.match(/^compare\/([0-9a-f]{40})\.\.\.([0-9a-f]{40})$/) || [];
      if (!from) return none();
      const note = (code) => ({
        sha: code,
        commit: {
          message: (versions[code]?.title || 'Tested') + '\n\nMore',
          committer: { date: '2026-12-30T10:00:00Z' },
        },
      });
      // Someone else's commit is on none of the branches.
      if (from === foreign)
        return json({ status: 'diverged', merge_base_commit: note(tested), commits: [], files: [] });
      if (from === old || to === tested)
        return json({
          status: from === old ? 'ahead' : 'behind',
          ahead_by: 0,
          behind_by: 1,
          merge_base_commit: note(from === old ? old : tested),
          commits: [],
          files: [],
        });
      const { status = 'ahead', edits, more = [] } = versions[to];
      return json({
        status: from === tested ? 'ahead' : status,
        ahead_by: 1,
        behind_by: from === tested ? 0 : 1,
        merge_base_commit: note(tested),
        commits: [note(to)],
        files: [...Object.keys(edits).map((name) => list.path + '/' + name), ...more].map((filename) => ({
          filename,
          status: 'modified',
          additions: 2,
          deletions: 1,
        })),
      });
    }
    const [, code, name] =
      path.match(/^\/ahzs645\/TCGer\/([0-9a-f]{40})\/mobile-apps\/ios\/TCGer\/TCGer\/(.+)$/) || [];
    if (url.host !== 'raw.githubusercontent.com' || !versions[code] || !list.files.includes(name))
      return none();
    const file = join(swiftSource, name);
    if (!existsSync(file)) return none();
    const text = readFileSync(file, 'utf8');
    return route.fulfill({
      body: (versions[code].edits[name] || ((same) => same))(text),
      headers: { ...headers, 'Content-Type': 'text/plain; charset=utf-8' },
    });
  });
  return asked;
}

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  args: ['--enable-unsafe-swiftshader', '--mute-audio'],
});
const errors = [];
// The first page keeps TCGer's files for the others.
const shared = await browser.newContext({ viewport: { width: 1360, height: 900 } });
const asked = await answer(shared);
const settled = (page) =>
  page.locator('body[data-state=done],body[data-state=problem]').waitFor({ timeout: 80000 });
async function open(query, context = shared) {
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', (error) => errors.push(query + ' ' + error.message));
  await page.goto(new URL('lab/compare/' + query, base).href);
  await settled(page);
  return page;
}
const row = (page, id) => page.locator(`#screens button[value="instant-${id}"]`);
const inside = (page, id) =>
  page.evaluate((name) => {
    const button = document.querySelector(`#screens button[value="instant-${name}"]`);
    return button.closest('ul').getAttribute('aria-labelledby');
  }, id);
const details = (page) => page.locator('#details').innerText();
const nasties = (page) => page.evaluate(() => [window.broken, document.querySelector('img[src="x"]')]);

const checks = {
  async changes() {
    const page = await open('');
    assert.match(page.url(), new RegExp(`from=${tested.slice(0, 7)}&to=main`));
    assert.equal(await page.locator('#screens button').count(), 27);
    assert.match(await page.locator('#counts').innerText(), /^3 changed, 24 the same$/);
    for (const id of ['tcger', 'home', 'profile']) assert.equal(await inside(page, id), 'group-changed', id);
    assert.equal(await inside(page, 'settings'), 'group-same');

    // Only the changed files were read, on top of the tested version.
    const read = asked.filter(({ path }) => path.includes('/' + main + '/'));
    assert.deepEqual(read.map(({ path }) => path.split('/').at(-1)).sort(), [
      'DashboardView.swift',
      'ProfileView.swift',
    ]);
    assert(asked.filter(({ host }) => host === 'api.github.com').length <= 3);
    for (const { host, method, headers } of asked) {
      assert(['api.github.com', 'raw.githubusercontent.com'].includes(host));
      assert.equal(method, 'GET');
      assert(!headers.referer && !headers.cookie && !headers.authorization);
    }

    await row(page, 'home').click();
    const text = await details(page);
    assert.match(text, /New text “Today”/);
    assert.match(text, /Text changed from “Overview” to “At a glance”/);
    assert.match(text, /\d+ things moved \d+ points down/);
    assert.match(text, /DashboardView\.swift\s+Draws a part of this screen · 2 lines added, 1 removed/);
    assert.doesNotMatch(text, /ProfileView/);
    // Text from GitHub stays text.
    assert(text.includes(nasty));
    assert.deepEqual(await nasties(page), [undefined, null]);
    const link = page.locator('#details a.row', { hasText: 'DashboardView.swift' });
    await page.waitForFunction(() =>
      /#diff-[0-9a-f]{64}$/.test(document.querySelector('#details a.row').href),
    );
    assert(
      (await link.getAttribute('href')).startsWith(
        `https://github.com/ahzs645/TCGer/compare/${tested}...${main}#`,
      ),
    );

    // Marks lie on the changed heading, and a row of the list points at its place.
    const near = (at) =>
      page.evaluate((selector) => {
        const image = document.querySelector('figure[data-side=after] .phone').getBoundingClientRect();
        const box = document.querySelector(`figure[data-side=after] ${selector}`).getBoundingClientRect();
        return ((box.y - image.y) / image.height) * 874;
      }, at);
    assert((await near('.changed rect')) > 150 && (await near('.changed rect')) < 240);
    assert(await page.locator('figure[data-side=after] .moved path').count());
    await page.getByRole('button', { name: 'New text “Today”' }).click();
    await page.locator('figure[data-side=after] .pointer rect').waitFor();
    assert.equal(await page.locator('figure[data-side=before] .pointer').count(), 0);
    await page.keyboard.press('m');
    assert.equal(await page.locator('.moved, .changed').count(), 0);
    await page.keyboard.press('m');

    // A new colour has no words, but it is found.
    await row(page, 'profile').click();
    assert.match(await details(page), /look|further down/);
    await page.close();
  },
  async ways() {
    const page = await open('?from=v1.0&to=main&screen=home');
    assert.equal(await row(page, 'home').getAttribute('aria-current'), 'true');
    // Keys go through the list and turn the picture over.
    await row(page, 'home').focus();
    await page.keyboard.press('ArrowDown');
    assert.equal(await row(page, 'profile').getAttribute('aria-current'), 'true');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('2');
    await page.locator('figure[data-side=after] #flip').click();
    await page.locator('figure[data-side=before] #flip').waitFor();
    await page.keyboard.press('Space');
    await page.locator('figure[data-side=after] #flip').waitFor();
    // Live on both sides. A press on one is a press on the other.
    await row(page, 'tcger').click();
    await page.locator('#modes [value=live]').click();
    await page.waitForFunction(() => document.querySelectorAll('figure[data-live=ready]').length === 2);
    const [before, after] = ['before', 'after'].map((name) =>
      page.frameLocator(`figure[data-side=${name}] iframe`),
    );
    await before.getByText('Overview').waitFor();
    await after.getByText('At a glance').waitFor();
    const place = await after.getByRole('tab', { name: 'Collections' }).boundingBox();
    await page.mouse.click(place.x + place.width / 2, place.y + place.height / 2);
    await page.waitForFunction(() =>
      [...document.querySelectorAll('figure iframe')].every(
        ({ contentDocument: doc }) => doc.documentElement.dataset.screenTitle === 'Binders',
      ),
    );
    assert.match(page.url(), /from=v1\.0&to=main&screen=tcger&show=live/);
    await page.close();
  },
  async refusals() {
    const page = await open('?from=main&to=main');
    assert.match(await details(page), /Both names stand for the same commit/);
    const compare = async (from, to) => {
      await page.fill('#from', from);
      await page.fill('#to', to);
      await page.click('#versions #run');
      const wrong = await page.evaluate(() =>
        ['from', 'to'].map((id) => document.getElementById(id).validationMessage).join(''),
      );
      if (wrong) return wrong;
      await settled(page);
      return details(page);
    };
    // Not a name of this repository.
    for (const name of [
      'someone:main',
      '../../x',
      'a b',
      '-x',
      'x.lock',
      'https://github.com/other/TCGer/tree/main',
    ])
      assert.match(await compare('main', name), /cannot be the name|Only versions of ahzs645\/TCGer/, name);
    const before = asked.length;
    assert.match(await compare('main', 'nothing-here'), /has no branch, tag or commit “nothing-here”/);
    assert.match(await compare('main', nasty), /cannot be the name/);
    assert(asked.slice(before).every(({ path }) => !/nothing-here|onerror/.test(path)));
    // A commit that is only in someone else's copy.
    assert.match(await compare(tested, foreign), /has no branch, tag or commit/);
    assert(!asked.some(({ host, path }) => host.startsWith('raw') && path.includes(foreign)));
    // One that is older, by its short code.
    assert.match(await compare('main', tested.slice(0, 9)), /is older than main[\s\S]*Swap the two/);
    await page.getByRole('button', { name: 'Swap the two', exact: true }).click();
    await page.waitForFunction(() => document.body.dataset.state === 'working');
    await settled(page);
    assert.match(await page.locator('#counts').innerText(), /^3 changed/);
    assert.match(await compare(tested, 'web-only'), /Nothing in the iPhone app changed/);
    await page.close();

    const limited = await browser.newContext();
    await answer(limited, { limit: true });
    const page2 = await open('', limited);
    assert.match(await details(page2), /limited number of questions an hour[\s\S]*Try again after \d+:\d\d/);
    await limited.close();
  },
  // Two branches that both went on, and a screen that cannot be drawn.
  async branches() {
    const page = await open('?from=main&to=https://github.com/ahzs645/TCGer/tree/feature/other-heading');
    assert.match(await details(page), /Both versions went on after they split/);
    await row(page, 'home').click();
    const text = await details(page);
    assert.match(text, /Text changed from “Recent Binders” to “My shelves”/);
    assert.doesNotMatch(text, /At a glance/);
    await page.close();

    const wrong = await open('?to=broken');
    assert.match(await wrong.locator('#counts').innerText(), /^0 changed, 26 the same, 1 not drawn$/);
    assert.equal(await inside(wrong, 'prices'), 'group-failed');
    assert.equal(await inside(wrong, 'home'), 'group-same');
    await row(wrong, 'prices').click();
    assert.match(await details(wrong), /could not draw the version after/);
    await wrong.locator('figure[data-side=before] img').waitFor();
    await wrong.getByText('This side could not be drawn').waitFor();
    await wrong.close();
  },
  async phone() {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
      colorScheme: 'dark',
    });
    await answer(context);
    const page = await open('', context);
    const wide = () => page.evaluate(() => document.documentElement.scrollWidth);
    assert.equal(await wide(), 390);
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).colorScheme), 'light dark');
    await row(page, 'home').tap();
    await page.locator('figure[data-side=after] img').waitFor();
    assert.equal(await wide(), 390);
    assert(!(await page.locator('#screens').isVisible()));
    await page.goBack();
    await page.locator('#screens').waitFor();
    await row(page, 'home').tap();
    await page.locator('#close').tap();
    assert(await page.locator('#screens').isVisible());
    await context.close();
  },
  // Two folders of kept pictures.
  async folders() {
    const { compareFolders } = await import('./compare/folders.js');
    const folder = mkdtempSync(join(tmpdir(), 'apppath-compare-'));
    const page = await browser.newPage();
    const picture = async (heading, y, quality) =>
      Buffer.from(
        await page.evaluate(
          ([heading, y, quality]) => {
            const canvas = Object.assign(document.createElement('canvas'), { width: 402, height: 874 });
            const context = canvas.getContext('2d');
            context.fillStyle = '#f2f2f7';
            context.fillRect(0, 0, 402, 874);
            context.fillStyle = '#111';
            context.font = '600 22px sans-serif';
            context.fillText(heading, 20, 120);
            context.font = '16px sans-serif';
            for (const [i, text] of ['First binder', 'Trade binder', 'Old cards'].entries())
              context.fillText(text, 20, y + i * 60);
            return canvas.toDataURL('image/webp', quality).split(',')[1];
          },
          [heading, y, quality],
        ),
        'base64',
      );
    const measured = (name, y) => ({ controls: [['button', name, 0, [20, y, 200, 44]]] });
    try {
      const [from, to] = ['from', 'to'].map((name) => join(folder, name));
      for (const where of [from, to]) mkdirSync(where);
      const write = (where, name, bytes) => writeFileSync(join(where, name + '.webp'), bytes);
      write(from, 'same', await picture('Binders', 200, 0.62));
      write(to, 'same', await picture('Binders', 200, 0.5));
      write(from, 'moved', await picture('Binders', 200, 0.62));
      write(to, 'moved', await picture('Shelves', 224, 0.62));
      write(from, 'old', await picture('Old', 200, 0.62));
      write(to, 'new', await picture('New', 200, 0.62));
      writeFileSync(join(from, 'inspections.json'), JSON.stringify({ moved: measured('Trade binder', 236) }));
      writeFileSync(join(to, 'inspections.json'), JSON.stringify({ moved: measured('Trade binder', 260) }));
      const changes = await compareFolders(from, to);
      assert.deepEqual(changes.counts, { added: 1, gone: 1, changed: 1, same: 1 });
      const read = readChanges(JSON.stringify(changes));
      assert.deepEqual([...read.keys()].sort(), ['moved', 'new', 'old']);
      const { kind, boxes, share, words } = read.get('moved');
      assert.equal(kind, 'changed');
      assert.deepEqual(words, ['The button “Trade binder” moved 24 points down']);
      assert(share > 0 && share < 0.1);
      assert(boxes[0][1] > 95 && boxes[0][1] < 125, 'The heading');
      assert(
        boxes.length === 2 && boxes[1][1] > 200 && boxes[1][3] > 100,
        'The rows ' + JSON.stringify(boxes),
      );
      assert.deepEqual(
        changes.screens.moved.light.moved[0].box[1] - changes.screens.moved.light.moved[0].from[1],
        24,
      );
    } finally {
      rmSync(folder, { recursive: true, force: true });
      await page.close();
    }
  },
};
const wanted = process.argv.slice(2);
try {
  for (const [name, check] of Object.entries(checks)) {
    if (wanted.length && !wanted.includes(name)) continue;
    await check().catch((error) => {
      throw Object.assign(error, { message: name + ': ' + error.message });
    });
    console.log('OK', name);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
