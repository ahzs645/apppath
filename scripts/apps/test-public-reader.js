// Run against a served Pages directory. Fresh URL launches and subsequent
// reader gestures are counted separately. Never write test-views checkpoints.
// PAGES_URL=http://127.0.0.1:4677/ node scripts/apps/test-public-reader.js --all --resume
// --links-only checks the public index and all selected HTTP documents without a browser.
// --pair reopens each last chapter by URL. --fresh opens every chapter by URL.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium, request, webkit } from 'playwright-core';
import { chromePath } from '../../src/runtimes/web.js';
import { observeMaps } from './pgmaps/map-ready.js';
import { catalogue } from './views/build.js';
import {
  chapterBooks, chapterState, checkChapter, checkChapterLinks, digest,
} from './research/walk/public-reader.js';

const flag = { type: 'boolean' };
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { all: flag, resume: flag, pair: flag, fresh: flag, webkit: flag, 'links-only': flag },
});
assert(!(positionals.length && values.all), 'Choose story IDs or --all');
assert(!(values.pair && values.fresh), 'Choose --pair or --fresh');
const all = chapterBooks(catalogue());
const ids = values.all ? [...all.keys()] : positionals.length ? positionals : [
  'project-example-prague', 'project-example-scrolly',
  'project-air-quality-bylaws-bc', 'project-vital-connections-ferry',
];
const books = new Map(ids.map((id) => {
  assert(all.has(id), 'Unknown story ' + id);
  return [id, all.get(id)];
}));
const site = new URL(process.env.PAGES_URL || 'http://127.0.0.1:4677/');
const engine = values.webkit ? 'WebKit' : 'Chromium';
const mode = values.fresh ? 'fresh' : values.pair ? 'paired' : 'continuous';
const folder = process.env.PUBLIC_READER_OUT || 'dist/public-reader/' + engine + '-' + mode;
const proxy = process.env.LAB_PROXY ? { server: process.env.LAB_PROXY, bypass: 'localhost,127.0.0.1' } : undefined;
const file = join(folder, 'report.json');
mkdirSync(folder, { recursive: true });
function save(name, data) {
  writeFileSync(name + '.next', JSON.stringify(data, null, 2) + '\n');
  renameSync(name + '.next', name);
}

const http = await request.newContext({ proxy });
const links = await checkChapterLinks(books, async (path) => {
  const url = new URL(path, site).href;
  const response = await http.get(url, { maxRedirects: 0 });
  try {
    assert.equal(response.status(), 200, path);
    assert.equal(response.url(), url);
    return await response.text();
  } finally {
    await response.dispose();
  }
}).finally(() => http.dispose());
save(join(folder, 'links.json'), { site: site.href, ...links });
console.log('HTTP documents', Object.keys(links.urls).length, 'in', books.size, 'stories');
if (values['links-only']) process.exit(0);

const sources = [
  './test-public-reader.js', './research/walk/public-reader.js', './pgmaps/map-ready.js',
  './views/ready.js', '../pages/revision.txt',
].map((path) => digest(readFileSync(new URL(path, import.meta.url))));
const key = digest(JSON.stringify([site.href, engine, mode, links, [...books], sources]));
const old = values.resume && existsSync(file) && JSON.parse(readFileSync(file));
const report = old?.key === key ? old : { key, site: site.href, engine, mode, stories: {} };
const intact = (stop) => {
  const path = join(folder, stop.image);
  return existsSync(path) && digest(readFileSync(path)) === stop.sha256;
};

const browser = await (values.webkit ? webkit : chromium).launch({
  ...(values.webkit ? { executablePath: process.env.WEBKIT_PATH }
    : { executablePath: chromePath(), args: ['--enable-unsafe-swiftshader', '--mute-audio'] }),
  proxy,
});
const context = await browser.newContext({
  viewport: { width: 1280, height: 1080 }, hasTouch: true, permissions: [], acceptDownloads: false,
});
let page;
let errors;
const timeout = 365000;
const elapsed = (start) => Math.round(performance.now() - start);
async function open(row, book) {
  if (!page) {
    page = await context.newPage();
    page.setDefaultTimeout(180000);
    await observeMaps(page, true);
    page.on('pageerror', (e) => errors.push(e.message.slice(0, 150)));
    page.on('response', (r) => {
      if (r.url().startsWith(site.href) && r.status() >= 400) errors.push(r.status() + ' ' + r.url().split('?')[0]);
    });
  }
  const gallery = new URL('AppPath-Views.html#' + row.id, site).href;
  const direct = new URL(row.url, site).href;
  await page.goto(gallery, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(({ id, direct }) => {
    const phone = document.querySelector('#phone iframe');
    return document.querySelector('#items a[aria-current]')?.dataset.id === id &&
      phone?.contentDocument?.URL === direct &&
      ['ready', 'manual'].includes(document.querySelector('#state').dataset.phase);
  }, { id: row.id, direct }, { timeout, polling: 280 });
  assert.equal(page.url(), gallery);
  assert.equal(await page.locator('#state').getAttribute('data-phase'), 'ready');
  assert.equal(await page.locator('#open-app').evaluate((a) => a.href), direct);
  assert.equal(await page.locator('#title').innerText(), row.title);
  const entries = await page.locator('#items a[data-id^="' + row.parent + '--chapter-"]').evaluateAll(
    (nodes) => nodes.map((el) => [el.getAttribute('href'), el.querySelector('span').lastChild.textContent]),
  );
  assert.deepEqual(entries, book.map((r) => ['#' + r.id, r.title]));
  return (await page.locator('#phone iframe').elementHandle()).contentFrame();
}

async function advance(phone, row, layout) {
  const part = (name) => phone.getByTestId('story-' + name);
  if (layout === 'tabs') {
    await part('tab-' + (row.chapter - 1)).tap();
    return 'tab';
  }
  if (layout === 'article') {
    await part('chapters').tap();
    const named = { name: row.title, exact: true };
    await phone.getByRole('menuitem', named)
      .or(phone.getByRole('menuitemradio', named)).or(phone.getByRole('button', named)).tap();
    return 'contents';
  }
  await part('next').tap();
  return 'next';
}

async function inspect(phone, row, first, method, start, suffix = '') {
  const navigationMs = elapsed(start);
  const selected = await phone.waitForFunction(chapterState, { chapter: row.chapter }, { timeout, polling: 280 });
  await selected.dispose();
  // Reuse the deployed gallery checks, including both panes of Prague's
  // comparison. The outer gallery remains on the book's entry after a tap.
  const ready = await page.waitForFunction(async (row) => {
    const { isVisible } = await import(new URL('lab/views/ready.js', document.baseURI).href);
    return isVisible(document.querySelector('#phone iframe').contentDocument, row);
  }, row, { timeout, polling: 280 });
  assert.equal(await ready.jsonValue(), 'ready');
  await ready.dispose();
  const check = async () => {
    const state = await phone.evaluate(chapterState, { chapter: row.chapter, count: true });
    assert(state, 'Map not stable at ' + row.id);
    const entry = method === 'url' ? row.url : first.entry;
    assert.equal(phone.url(), new URL(entry, site).href);
    checkChapter({ ...state, entry }, row, first, method);
    return { ...state, entry };
  };
  const before = await check();
  const readyMs = elapsed(start);
  const boot = method === 'url' ? await phone.evaluate(() => {
    const navigation = performance.getEntriesByType('navigation')[0];
    const resources = performance.getEntriesByType('resource')
      .filter((r) => /\/(uikit-boot|uikit|maplibre-gl|bundle)\.js$/.test(r.name))
      .map((r) => [new URL(r.name).pathname.split('/').at(-1), Math.round(r.startTime), Math.round(r.responseEnd), r.transferSize]);
    return { domMs: Math.round(navigation.domContentLoadedEventEnd), resources };
  }) : undefined;
  const rect = await page.locator('#phone iframe').boundingBox();
  assert(rect && rect.width === 402 && rect.height === 874, 'Unexpected phone dimensions');
  const image = row.id + suffix + '.png';
  const bytes = await page.screenshot({
    path: join(folder, image), scale: 'css',
    clip: { ...rect, x: Math.round(rect.x), y: Math.round(rect.y) },
  });
  const state = await check();
  assert.equal(state.origin, before.origin);
  assert.equal(state.heading, before.heading);
  assert.deepEqual(errors, []);
  return { id: row.id, method, ...state, boot, navigationMs, readyMs, totalMs: elapsed(start), image, sha256: digest(bytes) };
}

try {
  for (const [id, book] of books) {
    const paired = values.pair && book.length > 1;
    const previous = report.stories[id];
    if (previous?.passed && previous.stops.length === book.length && previous.stops.every(intact) &&
        (!paired || (previous.pair && intact(previous.pair)))) continue;
    const result = report.stories[id] = { passed: false, stops: [] };
    errors = [];
    let phone;
    try {
      for (const row of book) {
        console.log('Opening', row.id);
        const start = performance.now();
        const first = result.stops[0];
        let method = 'url';
        if (!first || values.fresh) phone = await open(row, book);
        else method = await advance(phone, row, first.layout);
        const stop = await inspect(phone, row, first, method, start);
        result.stops.push(stop);
        save(file, report);
        console.log(row.id, method, stop.totalMs + 'ms');
      }
      if (paired) {
        const last = book.at(-1);
        const start = performance.now();
        phone = await open(last, book);
        result.pair = await inspect(phone, last, result.stops[0], 'url', start, '-pair');
        assert.equal(result.pair.heading, result.stops.at(-1).heading);
        console.log(last.id, 'fresh comparison', result.pair.totalMs + 'ms');
      }
      result.passed = true;
    } catch (error) {
      result.error = error.message.slice(0, 320);
      result.errors = errors.slice(0, 4);
      console.error(id, result.error);
      await page?.close().catch(() => {});
      page = null;
    }
    save(file, report);
  }
  const passed = Object.values(report.stories).filter((r) => r.passed);
  const stops = passed.flatMap((r) => r.stops);
  const fresh = stops.filter((s) => s.method === 'url').length;
  console.log({ stories: passed.length, fresh, readerGestures: stops.length - fresh, pairs: passed.filter((r) => r.pair).length });
  assert.equal(passed.length, books.size);
} finally {
  await browser.close();
}
