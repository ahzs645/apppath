// Phones that are ready before they are asked for. Two kinds wait here, out of
// sight and in full size: phones that someone looked at and did not touch, so
// that going back is instant, and phones that started for the view that is
// likely to come next. A phone that was used in any way is thrown away, so
// each view still opens as it would after a fresh start.
//
// A phone moves between here and its place without loading again. Browsers
// without `moveBefore` would load it again, so there the shelf stays empty.
import { isVisible } from './ready.js';
import { programOf } from './programs.js';
import { replay } from './recorder.js';
import { still } from './still.js';

// What one more phone takes, in megabytes, as measured with four of each.
const costs = { TCGer: 35, Android: 50, PGMaps: 240, iPhone: 60 };
export const costOf = ({ app }) => costs[app] || 60;
// What all of them may take. Nothing where the browser has little memory.
export function roomFor({ memory = 4, phone = false } = {}) {
  if (phone) return memory >= 8 ? 80 : 0;
  return memory >= 8 ? 500 : memory >= 4 ? 250 : 0;
}
// Which ones have to go, the longest unused first, to make room for another.
export function outgrown(items, cost, room, most = 6) {
  let used = items.reduce((sum, item) => sum + item.cost, cost);
  let count = items.length + 1;
  const out = [];
  for (const item of [...items].sort((a, b) => a.used - b.used)) {
    if (used <= room && count <= most) break;
    used -= item.cost;
    count--;
    out.push(item);
  }
  return out;
}
// How long a screen has to be at rest before it counts as there. PGMaps goes on
// after its first picture, for example to scroll to a chapter.
export const restOf = ({ app }) =>
  app === 'PGMaps' || app === 'iPhone' ? { quiet: 250, most: 1250 } : { quiet: 100, most: 320 };

const longest = 10 * 60000;
const used = ['pointerdown', 'mousedown', 'touchstart', 'click', 'keydown', 'input', 'wheel', 'scroll'];
// A ride is a whole game and keeps drawing.
const heavy = ({ id }) => id.startsWith('ski-last-spike');
const place = 'position:absolute;left:0;top:0;opacity:0;pointer-events:none;z-index:-2;overflow:hidden;';

export function createShelf({ stage, phone, prepare, addressOf, sizeOf, room }) {
  const works = 'moveBefore' in Element.prototype;
  let items = [];
  let soon, later;
  let expected;
  let turn = 0;
  let live;
  // Phones that were taken from here before they were ready, and those that are.
  const taken = new WeakMap();
  // How a phone in its place came to its screen.
  const settledAs = new WeakMap();
  // Someone types in the viewer while a phone starts here, so a view that puts
  // the cursor in a field cannot start here.
  const wantFocus = new Set();

  const keyOf = (row) => JSON.stringify([row.id, row.stamp, addressOf(row), sizeOf(row)]);
  const can = (row) => works && !heavy(row) && !wantFocus.has(row.id) && costOf(row) <= room();
  const find = (row) => {
    const key = keyOf(row);
    return items.find((item) => item.key === key);
  };
  function drop(item) {
    item.gone = true;
    items = items.filter((other) => other !== item);
    item.box.remove();
  }
  function add(row, iframe, { key = keyOf(row), size: [width, height] = sizeOf(row) } = {}) {
    const cost = costOf(row);
    outgrown(items, cost, room()).forEach(drop);
    const box = document.createElement('div');
    box.setAttribute('aria-hidden', 'true');
    const size = `width:${width}px;height:${height}px;`;
    box.style.cssText = place + size;
    iframe.style.cssText = size + 'transform:none';
    iframe.tabIndex = -1;
    iframe.appPathFeedback = () => {};
    iframe.appPathReload = clear;
    iframe.showCredits = (credits) => {
      iframe.appPathCredits = credits;
      return true;
    };
    stage.append(box);
    const item = { row, iframe, box, cost, key, used: performance.now(), state: 'opening' };
    items.push(item);
    return item;
  }
  // It keeps its size and its screen, and the browser does not draw it.
  function rest(item) {
    item.state = 'ready';
    item.box.style.contentVisibility = 'hidden';
  }
  // The settings changed, or the app's code. The phone in use has lived through
  // that, so it is not one for the shelf either.
  function clear() {
    forget();
    const how = settledAs.get(live?.iframe);
    if (how) how.clean = false;
    [...items].forEach(drop);
  }

  const forget = () => {
    clearTimeout(soon);
    clearTimeout(later);
    turn++;
  };

  async function bring(item) {
    const { iframe, row } = item;
    const until = performance.now() + 60000;
    const over = () => item.gone || !iframe.isConnected || item.state === 'failed';
    const fail = () => {
      item.state = 'failed';
      item.release?.();
      if (!taken.has(iframe)) drop(item);
    };
    try {
      for (let doc; ; await new Promise((next) => setTimeout(next, 60))) {
        if (over()) return;
        const now = iframe.contentDocument;
        if (performance.now() > until) return fail();
        if (!now?.documentElement || now.URL === 'about:blank') continue;
        if (now !== doc) {
          doc = now;
          const { prototype } = doc.defaultView.HTMLElement;
          const { focus } = prototype;
          prototype.focus = function () {
            wantFocus.add(row.id);
            fail();
          };
          item.release = () => (prototype.focus = focus);
          if (taken.has(iframe)) item.release();
        }
        const state = isVisible(doc, row.view || row);
        if (state === 'manual') return fail();
        if (state !== 'ready') continue;
        await still(iframe, restOf(row));
        if (over()) return;
        if (isVisible(doc, row.view || row) === 'ready') break;
      }
      if (row.steps?.length) {
        const { done, since } = await replay(iframe, row.steps, { quick: true });
        if (over()) return;
        if (!done) return fail();
        await still(iframe, { since });
        if (over()) return;
      }
      if (taken.has(iframe)) item.state = 'ready';
      else rest(item);
    } catch (error) {
      console.warn('Could not prepare ' + row.title, error);
      fail();
    }
  }

  function warm(row) {
    if (!row || !can(row) || row.id === live?.row.id || find(row)) return;
    // One at a time. They all share the page's thread.
    for (const item of items) if (item.state === 'opening') drop(item);
    const iframe = document.createElement('iframe');
    if (matchMedia('(hover: hover)').matches) iframe.appPathPictures = true;
    prepare(iframe, row);
    const item = add(row, iframe);
    iframe.src = addressOf(row);
    item.box.append(iframe);
    bring(item);
  }
  // A start is work for the page's thread, which the phone in use needs too.
  function stop() {
    forget();
    for (const item of items) if (item.state === 'opening') drop(item);
  }

  // A pointer that rests on a view in the list, or on the next button, is a
  // sign that comes a moment before the press.
  const sameProgram = (row) => live && programOf(row.view || row) === programOf(live.row.view || live.row);
  function hint(row) {
    clearTimeout(soon);
    if (!row || navigator.connection?.saveData || !can(row) || !sameProgram(row)) return;
    soon = setTimeout(() => warm(row), row.app === 'PGMaps' ? 250 : 100);
  }

  let away;
  document.addEventListener('visibilitychange', () => {
    clearTimeout(away);
    if (document.hidden) away = setTimeout(clear, 60000);
  });
  // A dialog takes the focus by itself. Give it back.
  let focused = document.body;
  addEventListener('focusin', ({ target }) => (focused = target));
  addEventListener('blur', () => {
    const item = items.find(({ iframe }) => iframe === document.activeElement);
    if (!item) return;
    wantFocus.add(item.row.id);
    drop(item);
    focused.focus?.({ preventScroll: true });
  });

  return {
    warm,
    hint,
    stop,
    clear,
    get rows() {
      return items.map(({ row, state }) => [row.id, state]);
    },
    // The phone for this view if one waits here.
    take(row) {
      forget();
      const item = find(row);
      if (!item) return undefined;
      items = items.filter((other) => other !== item);
      if (performance.now() - item.used > longest) return void drop(item);
      taken.set(item.iframe, item);
      item.release?.();
      return item.iframe;
    },
    // Undefined for a phone that was not from here. Otherwise its state, which
    // is 'again' when the view needs a new start.
    progress(iframe) {
      const item = taken.get(iframe);
      return item && { ready: 'ready', failed: 'again' }[item.state];
    },
    from: (iframe) => taken.has(iframe),
    // Puts a phone in its place.
    show(iframe) {
      const tell = iframe.showCredits;
      const item = taken.get(iframe);
      if (tell)
        iframe.showCredits = (credits) => {
          iframe.appPathCredits = credits;
          return tell(credits);
        };
      if (!item) return phone.prepend(iframe);
      iframe.removeAttribute('tabindex');
      phone.moveBefore(iframe, phone.firstChild);
      iframe.style.cssText = '';
      item.box.remove();
      if (iframe.appPathCredits) iframe.showCredits?.(iframe.appPathCredits);
    },
    // The view is there. `clean` says that nobody touched it on the way.
    settled(now, clean) {
      live = now;
      const { iframe, row } = now;
      if (settledAs.has(iframe)) return;
      const how = { row, key: keyOf(row), size: sizeOf(row), clean };
      settledAs.set(iframe, how);
      const spoil = () => {
        how.clean = false;
        if (live?.iframe === iframe) stop();
      };
      // A step of a recording makes these events too.
      for (const type of used)
        iframe.contentDocument.addEventListener(type, spoil, { capture: true, passive: true });
    },
    // The phone goes from its place, to here if it can be used again. A view
    // that starts again starts fresh the next time too.
    leave(iframe, next) {
      if (!iframe) return;
      const how = settledAs.get(iframe);
      const doc = iframe.contentDocument;
      taken.delete(iframe);
      const good =
        how?.clean &&
        live?.iframe === iframe &&
        live.row.id === how.row.id &&
        how.row.id !== next.id &&
        can(how.row) &&
        !items.some(({ key }) => key === how.key) &&
        (!doc?.activeElement || doc.activeElement === doc.body);
      settledAs.delete(iframe);
      if (how?.row.id === next.id) items.filter(({ row }) => row.id === next.id).forEach(drop);
      if (!good) return iframe.remove();
      const item = add(how.row, iframe, how);
      item.box.moveBefore(iframe, null);
      rest(item);
    },
    // The next one in the list. PGMaps takes longer and more memory, so it only
    // starts for someone who goes through the list one by one.
    expect(row, sure) {
      const follows = expected && live?.row === expected;
      expected = row;
      clearTimeout(later);
      if (!row || !can(row) || !sameProgram(row) || navigator.connection?.saveData) return;
      if (row.app === 'PGMaps' && !sure && !follows) return;
      // Not while a phone starts that someone pointed at.
      const mine = turn;
      const start = () => mine === turn && !items.some(({ state }) => state === 'opening') && warm(row);
      later = setTimeout(() => (window.requestIdleCallback || setTimeout)(start), 600);
    },
  };
}
