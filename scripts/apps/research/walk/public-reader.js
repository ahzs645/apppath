// Public chapter checks share the gallery catalogue and its real readiness
// rules. They never consume the private comparison's captures or assets.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

export const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');

export function chapterBooks(rows) {
  const books = new Map();
  for (const row of rows.filter((r) => r.chapter)) {
    const { parent, chapter } = row;
    assert(row.app === 'PGMaps' && /^project-[a-z0-9_-]+$/.test(parent));
    const book = books.get(parent) || [];
    assert.equal(chapter, book.length + 1, parent + ' chapter order');
    assert.equal(row.id, parent + '--chapter-' + chapter);
    assert.equal(row.url, 'lab/pgmaps-uikit/?page=' + parent + '&chapter=' + chapter);
    assert(row.title.startsWith(chapter + ' · ') && row.story);
    book.push(row);
    books.set(parent, book);
  }
  for (const book of books.values()) {
    assert(book.every((r) => r.total === book.length && r.story === book[0].story), 'Incomplete book');
  }
  return books;
}

// Each hash goes to one gallery document. Check its published row and the
// actual GET for each phone URL. An HTTP response alone is never a render.
export async function checkChapterLinks(books, get) {
  const gallery = await get('AppPath-Views.html');
  assert.match(gallery, /src="\.\/lab\/views\/views\.js"/);
  const rows = JSON.parse(await get('lab/views/catalogue.json'));
  const published = chapterBooks(rows);
  const shell = await get('lab/pgmaps-uikit/');
  assert.match(shell, /id="mobile"/);
  assert.match(shell, /src="\.\.\/mobile\/uikit-boot\.js"/);
  const urls = {};
  for (const [id, book] of books) {
    assert.deepEqual(published.get(id), book, id + ' differs from the public catalogue');
    for (const row of book) {
      assert((await get(row.url)) === shell, 'Unexpected phone document for ' + row.id);
      urls[row.id] = row.url;
    }
  }
  return { urls, shell: digest(shell), gallery: digest(gallery) };
}

// Playwright serializes this function into the phone. Check the same
// paragraph, selected tab or step, and chapter placement as the private
// reader. A transparent measuring copy is not a displayed chapter.
export function chapterState({ chapter, count = false }) {
  const find = (key) => document.querySelector('[data-testid="story-' + key + '"]');
  const index = chapter - 1;
  const panel = find('narrative')?.getBoundingClientRect();
  const item = find('chapter-' + index);
  if (!item || !panel || panel.height <= 75 || panel.height >= innerHeight) return false;
  if (item.closest('[aria-hidden=true],[hidden],[inert]') || getComputedStyle(item).opacity === '0' ||
      item.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) === false) return false;
  const block = item.getBoundingClientRect();
  const delta = block.top - panel.top;
  if (Math.abs(delta) >= 6 || block.height <= 15 || !item.innerText.trim()) return false;
  const layout = find('tab-0') ? 'tabs' : find('step-0') ? 'pages' : find('expand') ? 'panel' : 'article';
  if (layout === 'tabs') {
    const tab = find('tab-' + index);
    if (!tab || getComputedStyle(tab).borderBottomColor === 'rgba(0, 0, 0, 0)') return false;
  }
  if (layout === 'pages' && !find('step-' + index)?.ariaLabel?.endsWith(', selected')) return false;
  if (document.querySelector('dialog[open]') || window.previewBusy() || document.fonts.status !== 'loaded')
    return false;
  const maps = window.readPreviewMaps(count);
  if (!maps.length || !maps.every((m) => m.ready && m.quiet >= 650)) return false;
  if (count && !maps.some((m) => m.features > 0)) return false;
  return {
    origin: performance.timeOrigin,
    font: document.documentElement.dataset.appFont,
    engine: window.appPathUIKit?.name,
    layout,
    delta: Math.round(delta),
    height: Math.round(block.height),
    narrative: Math.round(panel.height),
    heading: item.innerText.trim().split('\n')[0].slice(0, 120),
    maps,
  };
}

export function checkChapter(state, row, first, method) {
  assert(state, 'Chapter or map changed during capture');
  assert.equal(state.engine, 'UIKitWeb');
  assert(['inter', 'native'].includes(state.font), 'Unexpected public font');
  assert(Number.isFinite(state.origin));
  if (method === 'url') {
    assert.equal(state.entry, row.url);
    if (first) assert.notEqual(state.origin, first.origin, 'Expected a new phone document');
  } else {
    assert(first && state.origin === first.origin && state.entry === first.entry, 'Reader restarted');
    assert.equal(state.layout, first.layout, 'Reader layout changed');
    assert.equal(method, { tabs: 'tab', pages: 'next', panel: 'next', article: 'contents' }[state.layout]);
  }
}
