// Looks at the phone for a run: what VoiceOver would say, what the app has
// stored, what it asked for, and where a step presses. Runs in the viewer.
import { find } from '../atlas/screen.js';
import { readAloud } from '../views/accessibility.js';
import { fieldOf, isSecret } from '../views/recorder.js';
import { limits } from './format.js';
import { maskText, maskValue } from './mask.js';

const mark = (text) => {
  let n = 5381;
  for (let i = 0; i < text.length; i++) n = (n * 33) ^ text.charCodeAt(i);
  return text.length + ' ' + (n >>> 0).toString(36);
};
// The viewer and the app share one store. These are the viewer's.
const ours = (name) => /^apppath/i.test(name);
const within = (promise, ms) =>
  Promise.race([promise, new Promise((_, stop) => setTimeout(() => stop(Error('It took too long')), ms))]);
const asked = (request) =>
  new Promise((done, stop) => {
    request.onsuccess = () => done(request.result);
    request.onerror = () => stop(request.error);
  });

const texts = (area, store) =>
  Object.keys(store)
    .filter((name) => !ours(name))
    .slice(0, 200)
    .map((name) => {
      const value = store.getItem(name) || '';
      return {
        area,
        name: maskText(name).slice(0, 200),
        mark: mark(value),
        value: maskValue(name, value.slice(0, 20000)).slice(0, 300),
      };
    });
async function database(view, { name }) {
  const request = view.indexedDB.open(name);
  // It was deleted a moment ago. Opening must not make it again.
  request.onupgradeneeded = () => request.transaction.abort();
  const db = await asked(request);
  try {
    const stores = [...db.objectStoreNames].slice(0, 30);
    if (!stores.length) return [{ area: 'IndexedDB', name, mark: '', value: 'empty' }];
    const all = db.transaction(stores, 'readonly');
    return await Promise.all(
      stores.map(async (store) => {
        const count = await asked(all.objectStore(store).count());
        // A record that changed in its place shows only in a small store.
        const inside = count && count <= 50 && (await asked(all.objectStore(store).getAll()));
        let same = '';
        try {
          same = inside ? mark(JSON.stringify(inside).slice(0, 200000)) : '';
        } catch {
          // It holds something that is no text.
        }
        return {
          area: 'IndexedDB',
          name: maskText(name + ' / ' + store).slice(0, 200),
          mark: count + ' ' + same,
          value: count === 1 ? '1 record' : count + ' records',
        };
      }),
    );
  } finally {
    db.close();
  }
}
export async function readStored(view) {
  const rows = [];
  try {
    rows.push(...texts('localStorage', view.localStorage), ...texts('sessionStorage', view.sessionStorage));
  } catch {
    // The browser keeps nothing for this page.
  }
  try {
    const names = (await view.indexedDB.databases()).filter(({ name }) => !ours(name)).slice(0, 20);
    const all = await within(Promise.all(names.map((item) => database(view, item).catch(() => []))), 1200);
    rows.push(...all.flat());
  } catch {
    // Not every browser lists its databases.
  }
  return rows;
}

const hundredths = (view, [left, top, width, height]) => {
  const { innerWidth: w, innerHeight: h } = view;
  return [(100 * left) / w, (100 * top) / h, (100 * width) / w, (100 * height) / h].map(
    (n) => Math.round(n * 10) / 10,
  );
};
// Where a finger goes for a step, in hundredths of the screen.
function pressOf(view, step) {
  const doc = view.document;
  let box;
  if (step.do === 'type') {
    const el = fieldOf(doc, step);
    if (!el) return undefined;
    const { x, y, width, height } = el.getBoundingClientRect();
    box = [x, y, width, height];
  } else if (step.name && ['tap', 'hold'].includes(step.do)) {
    box = find(doc, { nth: 0, ...step })?.box;
    if (!box) return undefined;
  }
  if (box) {
    const [left, top, width, height] = hundredths(view, box);
    const at = [left + width / 2, top + height / 2];
    // It scrolls into view only when it is pressed.
    return at.every((n) => n >= 0 && n <= 100) ? { at, box: [left, top, width, height] } : undefined;
  }
  if (!step.at) return undefined;
  const to = step.path?.at(-1)?.slice(0, 2);
  return { at: step.at.slice(0, 2), ...(to && { to }) };
}

export async function lookAt(frame, step) {
  const view = frame.contentWindow;
  let press;
  try {
    press = step && pressOf(view, step);
  } catch {
    // The step itself will say what is wrong.
  }
  const { width, height } = frame.getBoundingClientRect();
  const round = parseFloat(getComputedStyle(frame.parentElement).borderTopLeftRadius);
  return {
    size: [view.innerWidth, view.innerHeight],
    // How round the screen is, in hundredths of its width.
    corner: width && height && round ? Math.round((1000 * round) / width) / 10 : 0,
    words: readAloud(view)
      .slice(0, limits.words)
      .map(({ box, speech }) => [...box.map(Math.round), maskText(speech).slice(0, 240)]),
    stored: await readStored(view),
    press,
    requests: (view.AppPathDevice?.settings?.network?.rows() || []).map(
      ({ id, url, method, type, started, status, failed, ms, size, source }) => ({
        ...{ id, url, method, type, status, failed, ms, size },
        from: source,
        time: started,
      }),
    ),
  };
}

// Does this text go into a field for a password?
export const typesSecret = (frame, step) => {
  const el = fieldOf(frame.contentDocument, step);
  return !!el && isSecret(el);
};

// What the app writes to its console, for a replay in the viewer. True the
// first time for this page.
const heard = new WeakSet();
export function listen(view, report) {
  if (heard.has(view.document)) return false;
  heard.add(view.document);
  const say = (value) => {
    if (typeof value === 'string') return value;
    try {
      return value?.stack || value?.message || JSON.stringify(value) || String(value);
    } catch {
      return String(value);
    }
  };
  const tell = (kind, values) =>
    report({ kind, text: values.map(say).join(' ').slice(0, 1500), time: Date.now() });
  const { console } = view;
  for (const [name, kind] of [
    ['error', 'error'],
    ['warn', 'warning'],
    ['log', 'info'],
    ['info', 'info'],
  ]) {
    const native = console[name];
    console[name] = function (...values) {
      tell(kind, values);
      return native.apply(this, values);
    };
  }
  view.addEventListener('error', (event) => event.message && tell('error', [event.message]));
  view.addEventListener('unhandledrejection', ({ reason }) => tell('error', ['Unhandled', reason]));
  return true;
}
