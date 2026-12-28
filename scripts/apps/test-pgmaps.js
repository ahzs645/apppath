// Exercise direct links and stateful screens in real PGMaps, and capture the guide images.
import { readFileSync, mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { chromePath } from '../../src/runtimes/web.js';
const pages = JSON.parse(readFileSync('scripts/apps/pgmaps/pages.json', 'utf8'));
const maps = JSON.parse(readFileSync('scripts/apps/pgmaps/catalogue.json', 'utf8'));
const projects = JSON.parse(readFileSync('scripts/apps/pgmaps/projects.json', 'utf8'));
const out = 'dist/pgmaps-views';
mkdirSync(out, { recursive: true });
const root = new URL('lab/pgmaps-uikit/', process.env.PAGES_URL || 'http://127.0.0.1:4677/');
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ['--enable-unsafe-swiftshader'],
  ...(process.env.LAB_PROXY
    ? { proxy: { server: process.env.LAB_PROXY, bypass: 'localhost,127.0.0.1' } }
    : {}),
});
const p = await browser.newPage({ viewport: { width: 402, height: 874 }, hasTouch: true });
p.setDefaultTimeout(15000);
let key;
const errors = [];
p.on('pageerror', (e) => {
  console.error(key, e.message);
  errors.push([key, e.message]);
});
p.on('dialog', async (d) => {
  errors.push([key, d.message()]);
  await d.dismiss();
});
p.on('response', (r) => {
  if (r.status() >= 400 && r.url().startsWith(root.origin + '/')) errors.push([key, r.status(), r.url()]);
});
const testId = (id) => p.getByTestId(id).first();
const text = (name) => p.getByText(name, { exact: true }).last();
const inside = () => p.getByRole('dialog').last();
const label = (name) => p.getByLabel(name, { exact: true }).last();
const marker = {
  explore: '@current-explore',
  maps: '@current-maps',
  saved: '@current-saved',
  field: '@current-field',
  add: '@add-point',
  layers: 'Appearance',
  packs: 'Packs and basemaps',
  observations: '@library-open',
  library: 'Every kind',
  measure: 'Record a GPS track',
  record: '@field-title',
  search: 'Search Explorer',
  results: '@result-0',
  detail: '@save-map',
  matches: '@match-0',
  legend: 'Map legend',
  tool: 'Park guide',
  table: '@table-source',
  settings: 'Maps layout',
  download: '@area-name',
  downloads: 'Storage on this device',
  data: '@area-name',
  mini: 'Mini maps',
  trip: '@trip-stage',
  forestry: '@forestry-tool',
  'open-ski-hills': 'Revelstoke Mountain Resort',
  'open-unbc': 'Floor 1',
  'open-cloudburst': 'Drain',
  'mode-projects': '@result-0',
};
async function visit(id, title, route) {
  key = id;
  await p.goto(new URL('?page=' + encodeURIComponent(route), root).href, {
    waitUntil: 'domcontentloaded',
    timeout: 45000,
  });
  await p.waitForFunction(() => window.appPathUIKit?.name === 'UIKitWeb', null, { timeout: 45000 });
  const expected = marker[route];
  if (route.startsWith('project-')) {
    // A match in the catalogue alone does not count. Wait for the reader or guide.
    await p.waitForFunction(
      (title) => {
        const copy = document.body.innerText;
        return (
          !document.querySelector('[data-testid="result-0"]') &&
          copy.includes(title) &&
          (document.querySelector('[data-testid="story-mode"]') ||
            (copy.includes('Done') && copy.length > 210))
        );
      },
      title,
      { timeout: 22000 },
    );
    if (route === 'project-flight-paths') await text('Flat map').waitFor();
    // The reader appears before the gridded climate values arrive.
    if (route.startsWith('project-bc-climate-')) {
      await text('Legend').waitFor({ timeout: 60000 });
      await p.waitForTimeout(1500);
    }
    await p.waitForTimeout(800);
  } else if (route.startsWith('online-')) {
    const frame = p.frameLocator('iframe[title="PGMaps online workspace"]');
    await frame.locator('body').waitFor({ timeout: 30000 });

    const destination = p.frames().find((f) => f.url().startsWith('https://pgmaps.ahmadjalil.com/dev/'));
    assert(destination);
    assert.equal(
      new URL(destination.url()).pathname,
      {
        'online-planner': '/dev/outdoors/',
        'online-tools': '/dev/',
        'online-forestry': '/dev/forestry/',
        'online-road': '/dev/forestry/road-design/',
        'online-blocks': '/dev/forestry/block-planning/',
      }[route],
    );
    await destination.waitForFunction(() => document.body.innerText.trim().length > 50, null, {
      timeout: 20000,
    });
    await p.waitForTimeout(3000);
    const workspace = await destination.locator('body').innerText();
    assert.doesNotMatch(workspace, /Page not found|Application error/i);
    if (root.hostname === 'projects.ahmadjalil.com') {
      assert.doesNotMatch(workspace, /could not read the (locally )?saved/i);
    }
  } else if (expected)
    await (expected.startsWith('@') ? testId(expected.slice(1)) : text(expected)).waitFor();
  else
    await p.waitForFunction(
      (title) =>
        [...document.querySelectorAll('[aria-label]')].some(
          (el) => el.ariaLabel?.startsWith(title + '. ') && !/loading/i.test(el.ariaLabel),
        ),
      title,
    );
  if (route === 'explore')
    await p
      .getByLabel(/Explorer\. .*results/)
      .first()
      .waitFor();
  if (route === 'table') await inside().getByText('Name', { exact: true }).first().waitFor();
  if (id.startsWith('unbc-')) {
    if (id === 'unbc-info') {
      await label('Map information').click();
      await testId('indoor-make-default').waitFor();
    } else if (id === 'unbc-search') {
      await label('Find a place').click();
      await text('Suggested places').waitFor();
    } else {
      await label('Directions').click();
      await testId('indoor-example-0').waitFor();
      if (['unbc-from', 'unbc-to', 'unbc-entrances'].includes(id)) {
        await testId('indoor-' + id.slice(5)).click();
        await text(
          id === 'unbc-from' ? 'Starting point' : id === 'unbc-to' ? 'Destination' : 'Entrances',
        ).waitFor();
      } else if (id !== 'unbc-directions') {
        await testId('indoor-example-0').click();
        await text('Start').waitFor();
        if (id === 'unbc-follow') {
          await text('Start').click();
          await testId('indoor-maneuver').waitFor();
        } else if (id === 'unbc-steps') {
          await text('Steps').click();
          await testId('indoor-step-0').waitFor();
        }
      }
    }
  } else if (id.startsWith('ski-')) {
    if (id === 'ski-hills') {
      await text('Revelstoke Mountain Resort').click();
      await testId('ski-hill-hart').waitFor();
    } else if (id === 'ski-runs' || id === 'ski-details') {
      await label('Find runs and lifts').click();
      await text('Runs and lifts').waitFor();
      if (id === 'ski-details') {
        await inside().locator('[data-testid^="ski-"]').first().click();
        await testId('ski-details').click();
        await inside().waitFor();
      }
    } else {
      await label('Map options and credits').click();
      await testId('ski-plan').waitFor();
      if (id === 'ski-route') {
        await testId('ski-plan').click();
        await testId('ski-swap').waitFor();
      } else if (id === 'ski-forecast') {
        await testId('ski-avalanche').click();
        await label('Close').click();
        await inside().waitFor({ state: 'hidden' });
        await p.getByText('Avalanche Canada', { exact: false }).last().click({ timeout: 30000 });
        await text('Avalanche forecast').waitFor();
        await p.waitForTimeout(1700);
      }
    }
  } else if (id === 'appearance') {
    await label('Appearance').click();
    await text('Accent colour').waitFor();
  } else if (id === 'regional') {
    await testId('regional-options').click();
    await text('Hide BC layers').waitFor();
    await p
      .locator('[data-testid^="regional-"]')
      .nth(1)
      .evaluate((el) => el.scrollIntoView({ block: 'center' }));
  } else if (id === 'forecast' || id === 'imagery') {
    await testId(id === 'forecast' ? 'forecast-toggle' : 'dated-imagery').click();
    await testId(id === 'forecast' ? 'forecast-layer' : 'imagery-source').waitFor();
    await p.waitForTimeout(1800);
    const opacity = testId(id + '-opacity');
    await opacity.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await opacity.press('Home');
    await opacity.press('ArrowRight');
    assert.equal(await opacity.inputValue(), '5');
    await opacity.press('End');
  } else if (id === 'trip-place') {
    await testId('trip-place').click();
    await text('Remove from trip').waitFor();
  } else if (id === 'trip-library') {
    await text('Add from library').click();
    await text('Saved places, routes and areas').waitFor();
  } else if (id === 'road' || id === 'blocks') {
    await text(id === 'road' ? 'Road' : 'Blocks').click();
    await testId('forestry-online-' + id).waitFor();
  } else if (id === 'maps-filter') {
    await label('Search maps').click();
    await p.getByPlaceholder('Find a map').fill('parks');
    await testId('mode-food').waitFor({ state: 'hidden' });
  } else if (id === 'query') {
    await p.getByPlaceholder('Search places and layers').fill('Park');
    await testId('match-place-0').waitFor();
  } else if (id === 'options') {
    await label('Map options').click();
    await inside().getByText('Manage downloads').waitFor();
  } else if (id === 'columns' || id === 'summary') {
    await text(id === 'columns' ? 'Columns' : 'Summary').click();
    await inside()
      .getByText(id === 'columns' ? 'Restore default columns' : 'Median', { exact: true })
      .first()
      .waitFor();
  } else if (id === 'favourite') {
    await testId('save-map').click();
    await testId('favourite-0').click();
    await testId('open-favourite').waitFor();
  } else if (id === 'downloadInfo') {
    await label('Download').click();
    await testId('download-0').click();
    await testId('open-download').waitFor();
  }
  await p.waitForTimeout(id.startsWith('mode-') || id.startsWith('open-') || id === 'explore' ? 2450 : 600);
  const content = await p.locator('body').innerText();
  assert.doesNotMatch(
    content,
    /PGMaps couldn’t display|Table unavailable|could not start|is not a function|Project unavailable|Couldn.t load (this |the )?(guide|project|story)/i,
  );
  await p.screenshot({ path: out + '/' + id + '.png' });
  console.log('OK', id, content.split('\n').slice(1, 5).join(' ').slice(0, 90));
}
try {
  const only = process.argv.slice(2).map((id) => (id === 'flight' ? 'project-flight-paths' : id));
  const checks = [...Object.values(pages).flat(), ...maps, ...Object.values(projects).flat()];
  assert.equal(new Set(checks.map(([id]) => id)).size, checks.length);
  for (const id of only)
    assert(
      checks.some(([key]) => key === id),
      'Unknown PGMaps view ' + id,
    );
  for (const [id, title, , route = id] of checks) {
    if (only.length && !only.includes(id)) continue;
    try {
      await visit(id, title, route);
    } catch (e) {
      console.error('Failed', id, e.message.slice(0, 140));
      errors.push([id, e.message.slice(0, 140)]);
      await p.screenshot({ path: 'dist/pgmaps-failed-' + id + '.png' }).catch(() => {});
    }
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
