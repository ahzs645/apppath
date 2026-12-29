import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { catalogue } from '../scripts/apps/views/build.js';
import {
  chapterBooks,
  chapterState,
  checkChapter,
  checkChapterLinks,
} from '../scripts/apps/research/walk/public-reader.js';

const rows = catalogue();
const books = chapterBooks(rows);
const book = books.get('project-example-prague');

test('public chapter rows cover each book in order and have one exact destination per chapter', () => {
  assert.equal(books.size, 62);
  assert.equal([...books.values()].flat().length, 329);
  assert(!books.has('project-flight-paths'));
  assert.throws(() => chapterBooks(book.slice(1)), /chapter order/);
  assert.throws(() => chapterBooks(book.slice(0, -1)), /Incomplete/);
  assert.throws(() => chapterBooks([{ ...book[0], url: book[1].url }]));
});

test('HTTP checks visit each direct URL and reject stale menus and generic fallback documents', async () => {
  const selected = new Map([[book[0].parent, book]]);
  const requested = [];
  const resources = {
    'AppPath-Views.html': '<script src="./lab/views/views.js"></script>',
    'lab/views/catalogue.json': JSON.stringify(book),
  };
  const get = async (url) => {
    requested.push(url);
    return resources[url] ?? '<div id="mobile"></div><script src="../mobile/uikit-boot.js"></script>';
  };
  const links = await checkChapterLinks(selected, get);
  assert.deepEqual(Object.values(links.urls), book.map((r) => r.url));
  assert(book.every((r) => requested.includes(r.url)));
  resources[book[1].url] = '<h1>Missing</h1>';
  await assert.rejects(checkChapterLinks(selected, get), /Unexpected phone/);
  resources['lab/views/catalogue.json'] = JSON.stringify(book.map((r) => ({ ...r, title: r.title + '?' })));
  await assert.rejects(checkChapterLinks(selected, get), /differs/);
});

// Exercise the serialized probe, including hidden copies of the chapter
// that the app can leave mounted while calculating the narrative height.
function measure({ layout = 'tabs', active = true, hidden = false, delta = 0, ready = true, count = 20 } = {}) {
  const item = {
    innerText: 'Urban patterns of Prague\nA paragraph',
    getBoundingClientRect: () => ({ top: 200 + delta, height: 230 }),
    closest: () => hidden,
    opacity: '1',
  };
  const part = {
    narrative: { getBoundingClientRect: () => ({ top: 200, height: 300 }) },
    'chapter-1': item,
  };
  if (layout === 'tabs') {
    part['tab-0'] = {};
    part['tab-1'] = { borderBottomColor: active ? 'rgb(0, 0, 0)' : 'rgba(0, 0, 0, 0)' };
  } else if (layout === 'pages') {
    part['step-0'] = {};
    part['step-1'] = { ariaLabel: active ? '2, selected' : '2' };
  } else if (layout === 'panel') part.expand = {};
  return runInNewContext('(' + chapterState + ')({ chapter: 2, count: true })', {
    window: {
      appPathUIKit: { name: 'UIKitWeb' },
      previewBusy: () => false,
      readPreviewMaps: () => [{ ready, quiet: 850, features: count }],
    },
    document: {
      documentElement: { dataset: { appFont: 'inter' } },
      fonts: { status: 'loaded' },
      querySelector: (s) => part[/story-([^"]+)/.exec(s)?.[1]],
    },
    innerHeight: 874,
    performance: { timeOrigin: 100 },
    getComputedStyle: (node) => node,
  });
}

test('current paragraph, selected control and an idle, painted map are independent checks', () => {
  for (const layout of ['tabs', 'pages', 'panel', 'article']) assert.equal(measure({ layout }).layout, layout);
  assert.equal(measure({ hidden: true }), false);
  assert.equal(measure({ delta: 8 }), false);
  assert.equal(measure({ active: false }), false);
  assert.equal(measure({ layout: 'pages', active: false }), false);
  assert.equal(measure({ ready: false }), false);
  assert.equal(measure({ count: 0 }), false);
});

test('an in-reader gesture cannot count as a fresh launch, or a reload as a continuous visit', () => {
  const first = { ...measure(), entry: book[0].url };
  const fresh = { ...first, entry: book[1].url, origin: 120 };
  checkChapter(first, book[0], undefined, 'url');
  checkChapter(first, book[1], first, 'tab');
  checkChapter(fresh, book[1], first, 'url');
  assert.throws(() => checkChapter(first, book[1], first, 'url'));
  assert.throws(() => checkChapter(fresh, book[1], first, 'tab'), /restarted/);
  assert.throws(() => checkChapter({ ...fresh, origin: 100 }, book[1], first, 'url'), /new phone/);
  assert.throws(() => checkChapter({ ...first, font: 'sf-pro' }, book[1], first, 'tab'), /font/);
});
