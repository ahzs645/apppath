// The page in a browser, with answers for GitHub from stand-in.js.
//   CHROME_PATH=… PAGES_URL=http://127.0.0.1:4677/ node scripts/apps/github/test-github.js
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { add, commit } from './stand-in.js';

const base = process.env.PAGES_URL;
if (!base) throw Error('Set PAGES_URL to a built Pages site');
const pictures = process.env.SCREENSHOTS;
if (pictures) mkdirSync(pictures, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--mute-audio'] });
const errors = [];

async function visit(query = '', { size = [1280, 900], state, ...options } = {}) {
  const context = await browser.newContext({ viewport: { width: size[0], height: size[1] }, ...options });
  const github = await add(context, state);
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(new URL('lab/github/' + query, base).href);
  return { page, github, close: () => context.close() };
}
const ready = (page) => page.locator('#device[data-on=ready]').waitFor();
const enter = async (page, link) => {
  await page.fill('#link', link);
  await page.press('#link', 'Enter');
};
const wrong = async (page, link) => {
  await enter(page, link);
  await page.locator('#state[data-wrong]').waitFor();
  return page.locator('#state').innerText();
};
// The canvas takes the touches, so a control of the app is pressed by keyboard.
const press = (control) => control.press('Enter');
const phone = (page) => page.frameLocator('#device iframe');
const picture = (page, name) => pictures && page.screenshot({ path: join(pictures, `github-${name}.png`) });

// A link, the app on the phone, and an address that always means the same.
{
  const { page, github, close } = await visit();
  await picture(page, 'start');
  await enter(page, 'https://github.com/someone/orchard');
  await ready(page);
  await phone(page).getByText('Fruit in the basket: 3').waitFor({ state: 'attached' });
  const url = new URL(page.url());
  assert.equal(url.searchParams.get('repo'), 'someone/orchard@' + commit);
  assert.equal(url.searchParams.get('screen'), 'Whole app');
  assert.match(await page.locator('#found').innerText(), /MIT/);
  await page.click('#found summary');
  assert.match(await page.locator('#found').innerText(), /PackageFromElsewhere/);
  // The picture of the app comes when the screen wants it.
  await page.waitForTimeout(1200);
  assert(github.asked.some((path) => path.endsWith('/pear.png')));
  await picture(page, 'app');

  // The app reacts.
  await press(phone(page).getByRole('link', { name: 'Apples' }));
  await page.waitForFunction(
    () => document.querySelector('iframe').contentDocument.documentElement.dataset.screenTitle === 'Apples',
  );

  // A screen by itself has what the app gives it. Back goes to the one before.
  const asked = github.asked.length;
  await page.click('#screens a:has-text("Home view")');
  await ready(page);
  await phone(page).getByText('Fruit in the basket: 3').waitFor({ state: 'attached' });
  await page.goBack();
  assert.equal(await page.locator('#screen').inputValue(), 'Whole app');
  await ready(page);
  assert(
    github.asked.slice(asked).every((path) => /pear\.png$/.test(path)),
    'Nothing is read twice',
  );

  // A widget is a screen too, with what its own preview gives it.
  await page.click('#screens a:has-text("Fruit left, small")');
  await ready(page);
  await phone(page).getByText('Fruit left: 7').waitFor({ state: 'attached' });
  await picture(page, 'widget');
  await page.click('#screens a:has-text("Whole app")');
  await ready(page);

  // Dark and another phone change the phone that is there.
  await page.click('#scheme [value=dark]');
  await page.waitForFunction(
    () =>
      document.querySelector('iframe').contentDocument.documentElement.style.background === 'rgb(0, 0, 0)',
  );
  assert.equal(new URL(page.url()).searchParams.get('scheme'), 'dark');
  await page.selectOption('#model', 'se');
  assert.match(await page.locator('#device').evaluate((el) => el.style.cssText), /--w: 375px/);
  await picture(page, 'dark-se');

  // The same version again needs no network at all.
  github.down = true;
  await page.reload();
  await ready(page);
  await page.click('#found .title button');
  assert.match(await page.locator('#recent').innerText(), /someone\/orchard/);
  await page.click('#recent a');
  await ready(page);
  await page.click('#found .title button');
  await page.click('[aria-label="Forget someone/orchard"]');
  await page.locator('#recent').waitFor({ state: 'hidden' });
  assert.deepEqual(
    await page.evaluate(async () => [
      localStorage.getItem('apppath-github-recent'),
      (await (await caches.open('apppath-github')).keys()).length,
    ]),
    [null, 0],
  );
  assert.match(await wrong(page, 'someone/orchard'), /could not be reached/);
  github.down = false;
  await page.click('#ways button');
  await ready(page);
  await close();
}

// Words from a repository stay words, and its addresses are not asked.
{
  const { page, github, close } = await visit(
    `?repo=someone/orchard@${commit}&screen=${encodeURIComponent('<img src=x onerror=window.hacked=1>')}`,
  );
  await ready(page);
  await press(phone(page).getByRole('button', { name: '<b onclick' }));
  await phone(page).getByText('Pressed').waitFor({ state: 'attached' });
  await page.waitForTimeout(1500);
  const found = await page.evaluate(() => {
    const inside = document.querySelector('iframe');
    return [
      window.hacked,
      inside.contentWindow.hacked,
      document.querySelectorAll('img').length,
      inside.contentDocument.querySelectorAll('img, b').length,
    ];
  });
  assert.deepEqual(found, [undefined, undefined, 0, 0]);
  assert(!github.asked.some((path) => path.includes('tracker.example')), 'An address of the app was asked');
  assert(
    github.asked.every((path) => /^(?:api\.github\.com|raw\.githubusercontent\.com)\/.*orchard/.test(path)),
  );
  await close();
}

// Links of other forms.
{
  const { page, close } = await visit();
  for (const [link, version, screen] of [
    [
      'https://github.com/someone/branches/tree/try/new-home/Orchard',
      /from try\/new-home[\s\S]*Orchard/,
      'Whole app',
    ],
    ['https://github.com/someone/branches/tree/main', /from main/, 'Whole app'],
    ['https://github.com/someone/branches/blob/main/Orchard/Views/HomeView.swift', /from main/, 'Home view'],
  ]) {
    await enter(page, link);
    await page.locator('#device[data-on=loading]').waitFor();
    await ready(page);
    assert.match(await page.locator('#found').innerText(), version);
    assert.equal(await page.locator('#screen').inputValue(), screen, link);
  }
  await close();
}

// What can go wrong, in plain words.
{
  const { page, github, close } = await visit();
  assert.match(await wrong(page, 'https://gitlab.com/a/b'), /gitlab\.com is not GitHub/);
  assert.match(await wrong(page, 'someone/nothing'), /no public repository “someone\/nothing”/);
  assert.match(await wrong(page, 'someone/orchard@nope'), /no branch, tag or commit “nope”/);
  assert.match(
    await wrong(page, 'https://github.com/someone/orchard/tree/main/Nowhere'),
    /no folder “Nowhere”/,
  );
  assert.match(await wrong(page, 'someone/words'), /no Swift in it/);
  assert.match(await wrong(page, 'someone/expo'), /This is a React Native project/);
  assert.match(await wrong(page, 'someone/uikit'), /made with UIKit/);
  assert.match(await wrong(page, 'someone/large'), /too large[\s\S]*1,301 Swift files[\s\S]*Small/);
  await picture(page, 'large');
  await page.click('#ways .row:has-text("Small")');
  await ready(page);
  assert.equal(new URL(page.url()).searchParams.get('path'), 'Small');

  // GitHub's limit: a time to try again, and a commit that works all the same.
  github.limit = true;
  assert.match(await wrong(page, 'someone/orchard'), /60 questions an hour[\s\S]*Try again after \d/);
  await picture(page, 'limit');
  await enter(page, 'someone/orchard@' + commit);
  await ready(page);
  assert.match(await page.locator('#found').innerText(), /jsDelivr/);
  assert(github.asked.some((path) => path.startsWith('data.jsdelivr.com/')));
  await close();
}

// On a phone: nothing is wider than it, and the app is in view.
for (const width of [390, 320]) {
  const { page, close } = await visit(`?repo=someone/orchard@${commit}`, {
    size: [width, 800],
    hasTouch: true,
    isMobile: true,
    colorScheme: 'dark',
  });
  await ready(page);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
  assert((await page.locator('#bar').boundingBox()).y < 100, 'The phone is not in view');
  const small = await page.evaluate(() =>
    [...document.querySelectorAll('button, select, input')]
      .filter((el) => el.offsetParent && el.getBoundingClientRect().height < 40)
      .map((el) => el.id || el.textContent),
  );
  assert.deepEqual(small, []);
  await picture(page, 'phone-' + width);
  await page.click('#next');
  await ready(page);
  await close();
}
assert.deepEqual(errors, []);
await browser.close();
console.log('A link to a repository shows its app, and what can go wrong is said.');
