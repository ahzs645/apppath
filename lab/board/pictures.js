// The still pictures of the views, and this browser's copies of them. A picture
// is read once and then comes from the browser until the site has a new one.
// Pictures taken here, of other phones and settings, are kept in the same place.
import { deviceOf } from '../views/devices.js';
import { usesCover } from '../views/fold.js';
import { usual, usualFor, writeSettings } from '../views/settings.js';

const store = 'apppath-pictures';
// Taken here, a picture is about 20 kilobytes.
const most = 500;
const tiny = '&small=1';
const folder = new URL('../pictures/', import.meta.url);

// What of the settings can be seen on the screen. Nothing is left for a usual
// phone. The appearance is apart, because the site has a picture of each.
export function lookOf(row, settings, darkNow) {
  const { screens } = deviceOf(settings.device);
  const seen = {
    ...settings,
    scheme: usual.scheme,
    look: usual.look,
    clock: usual.clock,
    offline: usual.offline,
    slow: usual.slow,
    location: usual.location,
    hinge: screens && usesCover(settings.hinge) ? 0 : usual.hinge,
    device: settings.device === usualFor(row) ? usual.device : settings.device,
  };
  const query = new URLSearchParams();
  writeSettings(query, seen);
  const dark = settings.scheme === 'dark' || (settings.scheme === 'auto' && darkNow);
  return { scheme: dark ? 'dark' : 'light', rest: query.toString() };
}

export function createPictures({ changed = () => {} } = {}) {
  const night = matchMedia('(prefers-color-scheme: dark)');
  let list = {};
  let cache;
  // Addresses of pictures in memory, by what they show.
  const shown = new Map();
  const taken = new Set();
  // Why a view could not be drawn, for as long as the page is open.
  const problems = new Map();
  // Where the arrows of a workflow start on its screens.
  let starts = {};
  try {
    starts = JSON.parse(localStorage.getItem('apppath-starts')) || {};
  } catch {}
  const nameOf = (row, { scheme, rest }) =>
    new URL(
      `taken/${row.id}?${new URLSearchParams({ for: row.stamp || list.build || '', scheme })}&${rest}`,
      folder,
    ).href;

  const ready = (async () => {
    [cache, list] = await Promise.all([
      globalThis.caches?.open(store).catch(() => undefined),
      fetch(new URL('list.json', folder), { cache: 'no-cache' })
        .then((response) => (response.ok ? response.json() : {}))
        .catch(() => ({})),
    ]);
    if (!cache) return;
    // An older build's pictures go.
    const wanted = new Set(
      ['light', 'dark'].flatMap((scheme) => Object.keys(list[scheme] || {}).map((id) => shipped(id, scheme))),
    );
    for (const request of await cache.keys()) {
      const small = request.url.endsWith(tiny);
      const url = small ? request.url.slice(0, -tiny.length) : request.url;
      const mine = url.startsWith(folder.href + 'taken/');
      // A code version has a stamp of its own.
      const old = mine
        ? new URL(url).searchParams.get('for') !== (list.build || '') && !/\/(?:instant-v|flow-my)-/.test(url)
        : !wanted.has(url);
      if (old) cache.delete(request);
      else if (mine && !small) taken.add(url);
    }
    while (taken.size > most) forget(taken.values().next().value);
  })();
  function forget(url) {
    taken.delete(url);
    for (const each of [url, url + tiny]) {
      shown.delete(each);
      cache?.delete(each);
    }
  }
  const shipped = (id, scheme) =>
    new URL(`${id}${scheme === 'dark' ? '.dark' : ''}.webp?v=${list[scheme][id]}`, folder).href;

  // Eight at a time, the latest wish first, because a moving board asks for
  // pictures that it no longer needs.
  const waiting = [];
  const wishing = new Map();
  let busy = 0;
  function next() {
    while (busy < 8 && waiting.length) {
      const { url, wishes, done } = waiting.pop();
      wishing.delete(url);
      if (!wishes.some((wanted) => wanted())) {
        shown.delete(url);
        done(undefined);
        continue;
      }
      busy++;
      read(url)
        .catch(() => {
          shown.delete(url);
          return undefined;
        })
        .then(done)
        .finally(() => {
          busy--;
          next();
        });
    }
  }
  // A small copy is made once and then kept like the picture itself.
  async function shrink(blob) {
    const picture = await createImageBitmap(blob);
    const canvas = document.createElement('canvas');
    canvas.width = 150;
    canvas.height = Math.round((150 * picture.height) / picture.width);
    const context = canvas.getContext('2d');
    context.imageSmoothingQuality = 'high';
    context.drawImage(picture, 0, 0, canvas.width, canvas.height);
    picture.close();
    return new Promise((done) => canvas.toBlob(done, 'image/webp', 0.75));
  }
  async function read(url) {
    if (url.endsWith(tiny)) {
      const kept = await cache?.match(url);
      if (kept) return URL.createObjectURL(await kept.blob());
      const blob = await shrink(await load(url.slice(0, -tiny.length)));
      await cache?.put(url, new Response(blob)).catch(() => {});
      return URL.createObjectURL(blob);
    }
    return URL.createObjectURL(await load(url));
  }
  async function load(url) {
    let response = await cache?.match(url);
    if (!response) {
      response = await fetch(url);
      if (!response.ok) throw Error('No picture');
      await cache?.put(url, response.clone()).catch(() => {});
    }
    return response.blob();
  }
  function get(url, wanted) {
    if (!shown.has(url))
      shown.set(
        url,
        new Promise((done) => {
          const wishes = [wanted];
          wishing.set(url, wishes);
          waiting.push({ url, wishes, done });
          queueMicrotask(next);
        }),
      );
    else wishing.get(url)?.push(wanted);
    return shown.get(url);
  }

  return {
    ready,
    // Set by inspect.js while the map shows how it was in an older version.
    past: undefined,
    // The best picture there is. `exact` means that it has these settings.
    async find(row, settings, wanted = () => true, small = false) {
      const size = small ? tiny : '';
      await ready;
      const look = lookOf(row, settings, night.matches);
      const old = this.past?.(row, look.scheme === 'dark');
      if (old) return old;
      const mine = nameOf(row, look);
      const id = row.same || row.id;
      if (problems.has(mine)) return { exact: true, problem: problems.get(mine) };
      if (taken.has(mine)) return { exact: true, src: await get(mine + size, wanted) };
      const scheme = list[look.scheme]?.[id] ? look.scheme : 'light';
      if (!list[scheme]?.[id]) return undefined;
      return {
        exact: !look.rest && scheme === look.scheme,
        src: await get(shipped(id, scheme) + size, wanted),
      };
    },
    async has(row, settings) {
      await ready;
      const look = lookOf(row, settings, night.matches);
      return (
        problems.has(nameOf(row, look)) ||
        taken.has(nameOf(row, look)) ||
        (!look.rest && !!list[look.scheme]?.[row.same || row.id])
      );
    },
    fail(row, settings, problem) {
      problems.set(nameOf(row, lookOf(row, settings, night.matches)), problem);
      changed(row);
    },
    // What was taken here, for Settings.
    async taken() {
      await ready;
      let bytes = 0;
      for (const url of taken)
        for (const each of [url, url + tiny]) bytes += (await (await cache?.match(each))?.blob())?.size || 0;
      return { count: taken.size, bytes };
    },
    clear() {
      for (const url of [...taken]) forget(url);
      changed();
    },
    starts: (row) => (row.own ? starts : list.starts)?.[row.id],
    async keep(row, settings, blob, from) {
      await ready;
      if (from && row.own) {
        starts[row.id] = from;
        try {
          localStorage.setItem('apppath-starts', JSON.stringify(starts));
        } catch {}
      }
      const url = nameOf(row, lookOf(row, settings, night.matches));
      const old = await shown.get(url);
      if (old) URL.revokeObjectURL(old);
      shown.set(url, Promise.resolve(URL.createObjectURL(blob)));
      taken.delete(url);
      taken.add(url);
      if (taken.size > most) forget(taken.values().next().value);
      shown.delete(url + tiny);
      await cache?.delete(url + tiny);
      await cache?.put(url, new Response(blob)).catch(() => {});
      changed(row);
    },
  };
}
