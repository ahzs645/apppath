import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { runInNewContext } from 'node:vm';
import { buildViews, catalogue } from '../scripts/apps/views/build.js';
import { checkpoints, selectViews } from '../scripts/apps/views/batch.js';
import { isVisible } from '../scripts/apps/views/ready.js';
import inventory from '../scripts/apps/pgmaps/inventory.cjs';
import { fixture, screen } from '../scripts/apps/research/walk/uikit-picks-model.js';

function mapDocument(sheet, selectors = []) {
  const root = { childElementCount: 1, innerText: 'OpenFreeMap\n1 km' };
  return {
    documentElement: { dataset: {} },
    defaultView: { appPathUIKit: { name: 'UIKitWeb' } },
    getElementById: (id) => (id === 'mobile' ? root : null),
    querySelector: (selector) => (selectors.includes(selector) ? {} : null),
    querySelectorAll: () => [],
    body: { innerText: root.innerText + '\n' + sheet },
  };
}

test('Sample loops waits for the planner and its actual map before announcing a route', () => {
  const row = catalogue().find((r) => r.id === 'sample-loop');
  assert.equal(row.url, 'lab/pgmaps-uikit/?page=sample-loop');
  const text = 'Sample loops\nLoop 1\nLoop 2\n2.77 km · 41 min';
  const map = '.maplibregl-canvas';
  const planner = '.pg-sheet[aria-label="Plan a walk"]';
  const pending = '.maplibregl-map[data-map-drawing="pending"]';
  assert.equal(isVisible(mapDocument(text, [map]), row), undefined);
  assert.equal(isVisible(mapDocument(text, [planner]), row), undefined);
  assert.equal(isVisible(mapDocument('Sample loops', [planner, map]), row), undefined);
  assert.equal(isVisible(mapDocument(text, [planner, map, pending]), row), undefined);
  assert.equal(isVisible(mapDocument(text, [planner, map]), row), 'ready');
  assert.equal(isVisible(mapDocument('The Sample loops map could not be opened.'), row), 'manual');
});

test('PGMaps waits for a project sheet outside the map, even when the title arrives first', () => {
  const row = catalogue().find((entry) => entry.id === 'project-score-preset-deprived-far-from-jobs');
  const close = '[data-ios-navigation] [aria-label="Close"]';
  const check = (copy, selectors = [close]) =>
    isVisible(mapDocument(row.title + '\n' + copy, selectors), row);
  assert.equal(check('Loading…'), undefined);
  assert.equal(check('Still loading…\nRetry'), undefined);
  assert.equal(check('Overview\n' + 'data '.repeat(140) + 'Loading map…'), undefined);
  assert.equal(check('The source took too long. Retry or choose another record.\nRetry'), 'manual');
  assert.equal(check('No connection\nRetry'), 'manual');
  assert.equal(check('Retry map'), 'manual');
  assert.equal(check('Overview', []), undefined);
  assert.equal(check('Overview', [close, '[data-testid=result-0]']), undefined);
  assert.equal(isVisible(mapDocument('A different guide\nOverview', [close]), row), undefined);
  assert.equal(check('Overview\nStudy area\nProject map'), 'ready');
});

test('PGMaps reads the front sheet independently of the underlying catalogue', () => {
  const row = catalogue().find((entry) => entry.id === 'project-transit-equity-project');
  const behind = mapDocument(row.title + '\nStill loading…\nRetry', ['[data-testid=result-0]']);
  const panel = (innerText, hidden = false) => ({
    innerText,
    getClientRects: () => [{}],
    closest: () => (hidden ? {} : null),
    querySelector: (selector) => (selector.includes('Close') ? {} : null),
  });
  const active = panel('Other project\nOverview');
  behind.querySelectorAll = (selector) =>
    selector === '.pg-sheet' ? [panel(row.title), active, panel('Loading…', true)] : [];
  assert.equal(isVisible(behind, row), undefined);
  active.innerText = row.title + '\nOverview';
  assert.equal(isVisible(behind, row), 'ready');
});

test('PGMaps accepts a visible IEA snapshot prompt or loaded hub records and finds online workspaces in portals', () => {
  const find = (id) => catalogue().find((row) => row.id === id);
  const iea = find('project-iea-data-centres');
  const check = (content) => isVisible(mapDocument(iea.title + '\nDone\n' + content), iea);
  assert.equal(check('Project map'), undefined);
  assert.equal(check('Choose snapshot'), 'ready');
  assert.equal(check('42 hub records'), 'ready');
  const online = find('online-tools');
  assert.equal(isVisible(mapDocument(''), online), undefined);
  assert.equal(isVisible(mapDocument('', ['iframe[title="PGMaps online workspace"]']), online), 'ready');
});

test('View batches preserve catalogue order, default smoke checks and explicit selections', () => {
  const rows = catalogue();
  const select = (...args) => selectViews(rows, args).requested.map((row) => row.id);
  assert.deepEqual(select(), [
    'uikit-home',
    'uikit-search-card',
    'explore',
    'project-example-sidecar-slideshow--chapter-1',
  ]);
  assert.deepEqual(select('explore', '--webkit', 'uikit-home'), ['explore', 'uikit-home']);
  assert.deepEqual(
    select('--all'),
    rows.map((row) => row.id),
  );
  assert.deepEqual(
    select('--app', 'PGMaps'),
    rows.filter((row) => row.app === 'PGMaps').map((row) => row.id),
  );
  assert.equal(select('--app', 'TCGer', '--section', 'Card picker').length, 72);
  for (const args of [
    ['--all', '--section', 'Tabs'],
    ['--all', 'explore'],
    ['--app', 'other'],
    ['unknown-id'],
    ['--section', 'Tabs', '--app', 'TCGer'],
    ['--limit', '0'],
    ['--limit', '1.5'],
    ['--list', '--resume'],
  ])
    assert.throws(() => select(...args));
});

test('Only reuse checked screenshots for a matching engine, catalogue, test and site', (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'apppath-progress-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const site = new URL('https://example.org/apppath/');
  const rows = catalogue().slice(0, 3);
  const ids = rows.map((row) => row.id);
  const plan = selectViews(rows, ['--all', '--resume', '--limit', '2']);
  const load = () => checkpoints(folder, plan, site, rows);
  const record = (batch, id) => {
    writeFileSync(join(folder, id + '.png'), 'pixels from ' + id);
    batch.record(id);
  };
  const first = load();
  assert.equal(first.remaining, 1);
  first.start();
  record(first, ids[0]);
  assert.deepEqual(load().ids, ids.slice(1));
  record(first, ids[1]);
  first.finish();
  const last = load();
  assert.deepEqual(last.ids, [ids[2]]);
  last.start();
  record(last, ids[2]);
  assert.deepEqual(load().ids, [ids[2]], 'repeat the last view if mobile controls were never checked');
  last.finish();
  assert.deepEqual(load().ids, []);
  for (const other of [
    checkpoints(folder, { ...plan, webkit: true }, site, rows),
    checkpoints(folder, { ...plan, resume: false }, site, rows),
    checkpoints(folder, plan, new URL('/other/', site), rows),
    checkpoints(folder, plan, site, rows.slice().reverse()),
  ])
    assert.deepEqual(other.ids, ids.slice(0, 2));
  writeFileSync(join(folder, ids[1] + '.png'), 'changed');
  rmSync(join(folder, ids[2] + '.png'));
  assert.deepEqual(load().ids, ids.slice(1));
});

test('Public routes stay under the site root and use fixed starter actions', () => {
  const root = new URL('https://example.org/apppath/');
  const rows = catalogue();
  assert.equal(new Set(rows.map((r) => r.id)).size, rows.length);
  assert.equal(new Set(rows.map((r) => r.url)).size, rows.length);
  const routes = new Map(inventory.all.map(([key, , , via]) => [key, via]));
  const seen = new Set();
  for (const row of rows) {
    const target = new URL(row.url, root);
    const params = target.searchParams;
    assert.equal(target.origin, root.origin);
    assert.equal(target.hash, '');
    if (row.app === 'TCGer') {
      assert.equal(target.pathname, '/apppath/lab/tcger-ios/');
      assert.deepEqual([...params], [['ap-view', row.id]]);
    } else {
      assert.equal(row.app, 'PGMaps');
      assert.equal(target.pathname, '/apppath/lab/pgmaps-uikit/');
      const key = row.parent || row.id;
      assert(routes.has(key));
      assert.equal(params.get('page'), routes.get(key) || key);
      assert.equal(params.get('ap-view'), routes.get(key) ? key : null);
      assert([...params.keys()].every((k) => ['page', 'ap-view', 'chapter', 'map'].includes(k)));
      if (!row.parent) seen.add(key);
    }
  }
  assert.deepEqual(seen, new Set(routes.keys()));
});

test('The public picker covers each first choice and each ordered second choice', () => {
  const read = (path) => readFileSync(new URL('../scripts/apps/' + path, import.meta.url), 'utf8');
  const labels = [
    'Moon Twilight Magic Add',
    'Star North Star Magic Add',
    'Cloud Tempest Magic Add',
    'Sun Sunburst Pokémon Add',
    'Bolt Fill Thunder Pokémon Add',
    'Leaf Fill Forest Pokémon Add',
    'Drop Fill Tide Pokémon Add',
    'Flame Fill Flame Pokémon Add',
  ];
  const model = fixture(read('ios/App.swift'), { id: 'uikit-samples', labels });
  const entries = JSON.parse(read('views/library.json')).filter(([id]) => id.startsWith('uikit-pick-'));
  const cases = [];
  for (let first = 1; first <= model.cards.length; first++) {
    for (let next = 0; next <= model.cards.length; next++) {
      const picks = next ? [first, next] : [first];
      const { id, title } = screen(model, picks);
      cases.push([id, title, 'Card picker', { picks }]);
    }
  }
  assert.equal(cases.length, 72);
  assert.deepEqual(entries, cases);
});

test('Each PGMaps reader has a map and an ordered set of chapter links', () => {
  const all = catalogue();
  const stories = all.filter((row) => row.group === 'Map stories' && !row.parent);
  for (const { id, title } of stories) {
    const links = all.filter((row) => row.parent === id);
    const [map, ...chapters] = links;
    assert.equal(map.story, title);
    assert(map.url.endsWith(id === 'project-flight-paths' ? '&map=flat' : '&map=map'));
    assert.equal(chapters.length === 0, id === 'project-flight-paths');
    for (const [i, chapter] of chapters.entries()) {
      assert.equal(chapter.story, title);
      assert.equal(chapter.chapter, i + 1);
      assert.equal(chapter.total, chapters.length);
      assert(chapter.url.endsWith('&chapter=' + (i + 1)));
      assert(chapter.title.startsWith(i + 1 + ' · '));
    }
  }
});

test('The public catalogue is reproducible without any private stages or traces', async (t) => {
  const site = mkdtempSync(join(tmpdir(), 'apppath-views-'));
  t.after(() => rmSync(site, { recursive: true, force: true }));
  await buildViews(site);
  const read = (name) => readFileSync(join(site, name), 'utf8');
  assert.deepEqual(JSON.parse(read('lab/views/catalogue.json')), catalogue());
  assert.match(read('AppPath-Views.html'), /lab\/views\/views\.js/);
  for (const name of ['views.js', 'ready.js', 'open-library.js', 'open-panel.js']) {
    const content = read('lab/views/' + name);
    assert.doesNotMatch(content, /__NAVIGATION__|dist\/new|APPPATH_PRIVATE_REFERENCE|data:font/);
  }
});

test('Cloudburst waits for the terrain portal and reports renderer failures', () => {
  const row = catalogue().find((entry) => entry.id === 'open-cloudburst');
  const canvas = { clientWidth: 402, clientHeight: 560 };
  const widget = {
    contentDocument: { querySelector: (key) => (key === 'canvas[data-cloud-terrain]' ? canvas : null) },
    sandbox: new Set(['allow-scripts']),
  };
  widget.sandbox.contains = widget.sandbox.has;
  const check = (text, mounted = true) => {
    const doc = mapDocument('Explorer\n2,365 results\n' + 'catalogue '.repeat(90) + '\n' + text);
    doc.querySelector = (key) => (mounted && key === 'iframe[data-widget="TerrainDOM"]' ? widget : null);
    return isVisible(doc, row);
  };
  assert.equal(check('Loading terrain…\nDrain'), undefined);
  assert.equal(check('0 m³\nDrain'), undefined);
  assert.equal(check('550 m – 930 m', false), undefined);
  assert.equal(check('Could not load terrain. Check your connection and retry.'), 'manual');
  assert.equal(check('3D terrain requires WebGL 2. Check hardware acceleration.'), 'manual');
  assert.equal(check('Map detail unavailable.\nRetry\n550 m – 930 m'), 'ready');
  assert.equal(check('1,804 ft – 3,051 ft'), 'ready');
  canvas.clientHeight = 0;
  assert.equal(check('550 m – 930 m'), undefined);
});

test('Ski destinations wait for the in-ride canvas and the selected control or detent', () => {
  const rows = catalogue();
  const check = (id, { width = 402, height = 874, menu, playing, paused, blocked, minimapOnly } = {}) => {
    const doc = mapDocument('Revelstoke Mountain Resort');
    doc.documentElement.dataset.shortcut = 'ready';
    const canvas = { width, height, clientWidth: width, clientHeight: height };
    doc.querySelector = (selector) => {
      if (selector === 'iframe[data-widget="SkiRide"]') return {
        sandbox: { contains: (token) => !blocked && token === 'allow-scripts' },
        contentDocument: {
          querySelector: (key) => key === (minimapOnly ? 'canvas' : 'canvas.ride-canvas') ? canvas : null,
        },
      };
      if (selector === '[aria-label="Pause ride"]') return playing;
      if (selector === '[data-testid="ride-resume"]') return paused;
      if (selector === '.pg-sheet[aria-label="Ride options"]') return { dataset: { detent: menu } };
    };
    return isVisible(doc, rows.find(row => row.id === 'ski-last-spike' + id));
  };
  assert.equal(check('', { playing: true, width: 0 }), undefined);
  assert.equal(check('', { playing: true, blocked: true }), undefined);
  assert.equal(check('', { playing: true, minimapOnly: true }), undefined);
  assert.equal(check('', { playing: true }), 'ready');
  assert.equal(check('-paused', { playing: true }), undefined);
  assert.equal(check('-paused', { paused: true }), 'ready');
  assert.equal(check('-options', { menu: 'medium' }), 'ready');
  assert.equal(check('-expanded', { menu: 'medium' }), undefined);
  assert.equal(check('-expanded', { menu: 'large' }), 'ready');
});

test('A graphics failure pauses playback even if the ski shortcut has yet to finish', () => {
  const row = catalogue().find(r => r.id === 'ski-last-spike');
  const doc = mapDocument('Revelstoke Mountain Resort');
  doc.querySelector = (selector) => selector === '[data-testid="ride-graphics-error"]';
  assert.equal(isVisible(doc, row), 'manual');
  doc.documentElement.dataset.shortcut = 'ready';
  assert.equal(isVisible(doc, row), 'manual');
});

test('The renderer preference belongs to one confirmed start and does not travel in a link', () => {
  const source = readFileSync(new URL('../scripts/apps/views/open-panel.js', import.meta.url), 'utf8');
  const frame = {};
  function visit(id, page = 'open-ski-hills') {
    const window = { frameElement: frame };
    const location = { href: 'https://example.test/?page=' + page + '&ap-view=' + id + '&preferSmartImposter=true' };
    const document = { documentElement: { dataset: {} } };
    const panels = { 'ski-last-spike': 'open-ski-hills', 'ski-last-spike-options': 'open-ski-hills' };
    runInNewContext(source, { window, document, URL, location, panels });
    return window.previewDestination.preferSmartImposter;
  }
  assert.equal(visit('ski-last-spike'), false);
  frame.appPathRidePreference = 'smartimposter';
  assert.equal(visit('ski-last-spike'), true);
  assert.equal(visit('ski-last-spike'), false);
  frame.appPathRidePreference = 'smartimposter';
  assert.equal(visit('ski-last-spike-options'), false);
  assert.equal(visit('ski-last-spike'), false);
  frame.appPathRidePreference = 'smartimposter';
  assert.equal(visit('ski-last-spike', 'open-unbc'), undefined);
  assert.equal(visit('ski-last-spike'), false);
});

test('An unpainted WebGPU surface cannot borrow readiness from the original ski canvas', () => {
  const row = catalogue().find(r => r.id === 'ski-last-spike');
  const doc = mapDocument('Revelstoke Mountain Resort');
  doc.documentElement.dataset.shortcut = 'ready';
  const standby = { width: 402, height: 874, clientWidth: 402, clientHeight: 874 };
  const active = { ...standby, width: 0 };
  const widget = {
    sandbox: { contains: token => token === 'allow-scripts' },
    contentDocument: {
      querySelector: key => key === '[data-engine="smartimposter"]' ? { querySelector: () => active } : standby,
    },
  };
  doc.querySelector = key => key === 'iframe[data-widget="SkiRide"]' ? widget : key === '[aria-label="Pause ride"]';
  assert.equal(isVisible(doc, row), undefined);
  active.width = 201;
  active.height = 437;
  assert.equal(isVisible(doc, row), 'ready');
});

test('Campus waits for its map controls and permits the maneuver card in place of the legend', () => {
  const rows = catalogue();
  const widget = 'iframe[data-widget="IndoorDOM"]';
  const legend = '[data-testid="indoor-legend"]';
  const maneuver = '[data-testid="indoor-maneuver"]';
  const check = (id, selectors, status = 'Floor 1') => {
    const doc = mapDocument('', selectors);
    doc.documentElement.dataset.shortcut = 'ready';
    doc.getElementById('mobile').innerText = status;
    return isVisible(doc, rows.find((row) => row.id === id));
  };
  assert.equal(check('open-unbc', [widget]), undefined);
  assert.equal(check('open-unbc', [legend]), undefined);
  assert.equal(check('open-unbc', [widget, legend], 'Opening floor…'), undefined);
  assert.equal(check('open-unbc', [widget, legend]), 'ready');
  assert.equal(check('unbc-follow', [widget, legend]), undefined);
  assert.equal(check('unbc-follow', [widget, maneuver]), 'ready');
});

test('The UNBC desk requires a selected directory destination after the search closes', () => {
  const row = catalogue().find((entry) => entry.id === 'unbc-library-desk');
  assert.equal(row.url, 'lab/pgmaps-uikit/?page=open-unbc&ap-view=unbc-library-desk');
  const controls = ['iframe[data-widget="IndoorDOM"]', '[data-testid="indoor-legend"]',
    '[aria-label="Floor, Floor 1"]', '[aria-label="Start here"]', '[aria-label="Clear place"]'];
  const card = 'Library desk · 05-136\nLibrary and archives · 05-136 · Floor 1';
  const check = (body, selectors = controls, shortcut = 'ready') => {
    const doc = mapDocument(body, selectors);
    doc.documentElement.dataset.shortcut = shortcut;
    return isVisible(doc, row);
  };
  assert.equal(check(card, controls, 'opening'), undefined);
  assert.equal(check(card, [...controls, '[data-testid="indoor-search"]']), undefined);
  assert.equal(check('05-136\nMap location only. Directions unavailable.'), undefined);
  assert.equal(check('Floor 1 · Library Services Desk'), undefined);
  for (const missing of controls)
    assert.equal(check(card, controls.filter((control) => control !== missing)), undefined, missing);
  assert.equal(check(card), 'ready');
});

test('Map views wait for the requested map or tab and recognize a failed data load', () => {
  const rows = catalogue();
  const canvas = '.maplibregl-canvas';
  const check = (id, selectors, ariaLabel = '') => {
    const doc = mapDocument('', selectors);
    doc.getElementById('mobile').innerText = ariaLabel;
    doc.querySelectorAll = (key) => (key === '[aria-label]' ? [{ ariaLabel }] : []);
    return isVisible(doc, rows.find((row) => row.id === id));
  };
  assert.equal(check('maps', ['[data-testid="current-field"]']), undefined);
  assert.equal(check('maps', ['[data-testid="current-maps"]']), 'ready');
  assert.equal(check('explore', ['[data-testid="current-explore"]'], 'Explorer. 3 results'), undefined);
  assert.equal(check('explore', ['[data-testid="current-explore"]', canvas], 'Explorer. 3 results'), 'ready');
  assert.equal(check('mode-food', [canvas], 'Explorer. 3 results'), undefined);
  assert.equal(check('mode-food', [canvas], 'Food Safety. Loading…'), undefined);
  assert.equal(check('mode-food', [canvas], 'Food Safety. Tap to retry'), 'manual');
  assert.equal(check('mode-food', [canvas], 'Food Safety. 95 results'), 'ready');
  assert.equal(check('mode-food', [canvas, '.maplibregl-map[data-map-drawing="pending"]'], 'Food Safety. 95 results'), undefined);
  assert.equal(check('mode-parcelmap', [canvas], 'ParcelMap. Tap a parcel for details'), 'ready');
  assert.equal(check('mode-projects', [canvas, '[data-testid="result-0"]']), 'ready');
});

test('The credits routes wait for a real attribution link even after shortcut completion', () => {
  const list = catalogue();
  const check = (id, extras) => {
    const selectors = ['iframe[data-widget="IndoorDOM"]','[data-testid="indoor-legend"]',...extras];
    const doc = mapDocument('', selectors);
    doc.documentElement.dataset.shortcut = 'ready';
    return isVisible(doc, list.find((row) => row.id === id));
  };
  for (const id of ['map-credits', 'unbc-credits']) {
    assert.equal(check(id, []), undefined);
    const link = 'dialog.pg-credits[open] a[href]';
    assert.equal(check(id, [link, '.maplibregl-map[data-map-drawing="pending"]']), undefined);
    assert.equal(check(id, [link]), 'ready');
  }
});
