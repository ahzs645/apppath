import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { buildViews, catalogue } from '../scripts/apps/views/build.js';
import inventory from '../scripts/apps/pgmaps/inventory.cjs';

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

test('The public catalogue is reproducible without any private stages or traces', (t) => {
  const site = mkdtempSync(join(tmpdir(), 'apppath-views-'));
  t.after(() => rmSync(site, { recursive: true, force: true }));
  buildViews(site);
  const read = (name) => readFileSync(join(site, name), 'utf8');
  assert.deepEqual(JSON.parse(read('lab/views/catalogue.json')), catalogue());
  assert.match(read('AppPath-Views.html'), /lab\/views\/views\.js/);
  for (const name of ['views.js', 'open-library.js', 'open-panel.js']) {
    const content = read('lab/views/' + name);
    assert.doesNotMatch(content, /__NAVIGATION__|dist\/new|APPPATH_PRIVATE_REFERENCE|data:font/);
  }
});
