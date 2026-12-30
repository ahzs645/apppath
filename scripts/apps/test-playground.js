// Edit an app in the playground and check that the phone keeps its state,
// reports mistakes, and stays shut off from the site around it.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const base = process.env.PAGES_URL;
if (!base) throw Error('Set PAGES_URL to a built Pages site');
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  args: ['--enable-unsafe-swiftshader', '--mute-audio'],
});
const out = process.env.SCREENSHOTS;

async function open(renderer) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 960 } });
  await context.addInitScript((renderer) => {
    window.chrome ??= {};
    try {
      localStorage.setItem('apppath-playground-renderer', renderer);
    } catch {
      // The preview has no storage.
    }
  }, renderer);
  // The preview has no origin, so canvas mode loads its files across origins.
  // GitHub Pages allows that. A plain local server does not.
  await context.route('**/lab/mobile/**', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, headers: { ...response.headers(), 'access-control-allow-origin': '*' } });
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(new URL('lab/playground/', base).href);
  const status = page.locator('#status');
  const says = (text) => status.filter({ hasText: text }).waitFor({ timeout: 30000 });
  // Replace text in the editor as one edit.
  const edit = (from, to) =>
    page.evaluate(
      ([from, to]) => {
        const view = document.querySelector('.cm-content').cmTile.view;
        const at = view.state.doc.toString().indexOf(from);
        if (at < 0) throw Error('Not in the editor: ' + from);
        view.dispatch({ changes: { from: at, to: at + from.length, insert: to } });
      },
      [from, to],
    );
  await says('Up to date');
  return { page, app: page.frameLocator('#phone iframe'), says, edit, errors, context };
}

async function pageMode() {
  const { page, app, says, edit, errors, context } = await open('page');
  const add = app.getByRole('button', { name: 'Add' });
  const color = () =>
    app.getByText('cards in', { exact: false }).evaluate((node) => getComputedStyle(node).color);
  await add.click();
  await add.click();
  await app.getByText('5', { exact: true }).waitFor();
  if (out) await page.screenshot({ path: out + '/playground-page.png' });

  // A style change keeps the count.
  await edit("color: '#636366' }", "color: 'rgb(200, 0, 0)' }");
  await app.getByText('cards in this binder').waitFor();
  await page.waitForFunction(() => document.querySelector('#status').textContent === 'Up to date');
  await assert.doesNotReject(async () => {
    for (let i = 0; (await color()) !== 'rgb(200, 0, 0)'; i++) {
      if (i > 50) throw Error('The edit did not reach the phone');
      await page.waitForTimeout(100);
    }
  });
  assert.equal(await app.getByText('5', { exact: true }).count(), 1, 'the count survives an edit');

  // A syntax error leaves the last good version running, and names the line.
  await edit('<Text style={styles.count}>{cards}</Text>', '<Text style={styles.count}>{cards}<Text>');
  await page.locator('#status[data-error]').waitFor();
  assert.equal(await app.getByText('5', { exact: true }).count(), 1);
  await edit('{cards}<Text>', '{cards}</Text>');
  await says('Up to date');

  // A package that is not here is named. An error while drawing can be repaired.
  await edit("from 'expo-haptics'", "from 'left-pad'");
  await says('"left-pad" is not available here');
  await edit("from 'left-pad'", "from 'expo-haptics'");
  await says('Up to date');
  await edit('{cards}</Text>', '{cards.missing.value}</Text>');
  await page.locator('#status[data-error]').waitFor();
  await edit('{cards.missing.value}</Text>', '{cards}</Text>');
  await says('Up to date');
  await add.waitFor();

  // A new hook starts the component again instead of breaking React.
  await edit('  function add() {', '  const [extra] = useState(9);\n  function add() {');
  await edit('{cards}</Text>', '{cards + extra}</Text>');
  await app.getByText('12', { exact: true }).waitFor();

  // The preview has no access to the site.
  const frame = page.frames().find((frame) => frame.url().includes('preview.html'));
  const reach = await frame.evaluate(() => {
    const attempt = (read) => {
      try {
        read();
        return 'open';
      } catch {
        return 'closed';
      }
    };
    return [attempt(() => localStorage.length), attempt(() => parent.document.body)];
  });
  assert.deepEqual(reach, ['closed', 'closed']);
  assert.deepEqual(errors, []);

  // The other sample loads into the same editor, and the code outlives a reload.
  await page.selectOption('#sample', 'list');
  await app.getByText('Spruceland').first().waitFor();
  await page.reload();
  await app.getByText('Spruceland').first().waitFor({ timeout: 30000 });
  await context.close();
}

async function canvasMode() {
  const skia = await open('skia');
  await skia.app.locator('canvas').first().waitFor({ state: 'attached' });
  const mode = await skia.page
    .frames()
    .find((frame) => frame.url().includes('preview.html'))
    .evaluate(() => document.documentElement.dataset.rendererError || 'canvas');
  assert.equal(mode, 'canvas');
  await skia.app.getByRole('button', { name: 'Add' }).click();
  await skia.app.getByText('4', { exact: true }).waitFor({ state: 'attached' });
  assert.equal(await skia.page.locator('#status').textContent(), 'Up to date');
  if (out) {
    await skia.page.waitForTimeout(1500);
    await skia.page.screenshot({ path: out + '/playground-skia.png' });
  }
  assert.deepEqual(skia.errors, []);
}

await Promise.all([pageMode(), canvasMode()]);
await browser.close();
console.log('Playground keeps state, reports errors and runs in both renderers');
