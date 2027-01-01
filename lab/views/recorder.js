// Records what a person does on the phone and does it again. A step names the
// control that was used where it has a name, because names outlast layouts.
// Everything else is a place on the screen in hundredths of its size.
import { elementAt, find, readScreen } from '../atlas/screen.js';
import { readAloud } from './accessibility.js';
import { still } from './still.js';

const mostSteps = 200;
const scrolls = (el) => {
  const style = el.ownerDocument.defaultView.getComputedStyle(el);
  return (
    (el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(style.overflowY)) ||
    (el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(style.overflowX))
  );
};
const round = (n) => Math.round(n * 100) / 100;
const point = (view, x, y) => [round((100 * x) / view.innerWidth), round((100 * y) / view.innerHeight)];
const place = (view, [x, y]) => [(x * view.innerWidth) / 100, (y * view.innerHeight) / 100];
const named = ({ kind, name, nth }) => ({ kind, name, ...(nth && { nth }) });
export const isSecret = (el) =>
  el.type === 'password' || /password|one-time-code|cc-/.test(el.autocomplete || '');

// The smallest named control under a point. UIKitWeb draws on a canvas and
// lays its controls over it without taking touches, so look by position too.
function controlAt(doc, x, y) {
  const hit = elementAt(doc, x, y);
  return readScreen(doc)
    .filter(({ el, name, off, box: [left, top, width, height] }) => {
      if (off || !name || x < left || y < top || x > left + width || y > top + height) return false;
      return (
        el.contains(hit) ||
        doc.defaultView.getComputedStyle(el).pointerEvents === 'none' ||
        (el.getAttribute('role') === 'tab' && !!hit?.closest('.ap-tab-track'))
      );
    })
    .sort((a, b) => a.box[2] * a.box[3] - b.box[2] * b.box[3])[0];
}

// What is on the screen in words. A check looks for some of them.
const plain = (text) => (text || '').replace(/\s+/g, ' ').trim();
const itsText = ({ el, speech }) =>
  plain(el && (el.getAttribute('aria-label') || el.innerText || el.value || el.placeholder)) || plain(speech);
export const onScreen = (view) =>
  [
    ...readAloud(view).flatMap((item) => [itsText(item), plain(item.speech)]),
    ...readScreen(view.document).flatMap(({ el, name }) => [name, plain(el.value)]),
  ].join('\n');
// Compiled Swift reads the names of its symbols aloud. Nobody looks for those.
const symbols = 'Folder|Rectangle Stack Fill|Square On Square|Dollarsign Circle Fill|Forward|Backward';
const readable = (text) => text.replace(new RegExp(`^(?:(?:${symbols}) )+|(?: (?:${symbols}))+$`, 'g'), '');
// The text under a point that a check can look for, and where it is.
export function textAt(view, x, y) {
  const holds = ({ box: [left, top, width, height] }) =>
    x >= left && y >= top && x <= left + width && y <= top + height;
  const size = ({ box }) => box[2] * box[3];
  const controls = readScreen(view.document).map(({ el, name, box }) => ({
    text: plain(el.value) || name,
    box,
  }));
  const words = readAloud(view).map((item) => ({ text: itsText(item), box: item.box }));
  const [found] = [...words, ...controls]
    .filter((item) => item.text && holds(item))
    .sort((a, b) => size(a) - size(b));
  return found && { ...found, text: readable(found.text) };
}

export function createRecorder(onstep = () => {}) {
  let steps = [],
    last = Date.now(),
    release = () => {};
  function add(step, replaces) {
    if (replaces && steps.at(-1) === replaces) steps.pop();
    else {
      step.wait = Math.min(Date.now() - last, 60000);
      if (steps.length >= mostSteps) return step;
    }
    if (replaces) step.wait = replaces.wait;
    last = Date.now();
    steps.push(step);
    onstep(step, replaces);
    return step;
  }

  function attach(frame) {
    release();
    const doc = frame.contentDocument;
    const view = frame.contentWindow;
    const stop = new AbortController();
    release = () => stop.abort();
    const listen = (target, type, handler) =>
      target.addEventListener(type, handler, { capture: true, passive: true, signal: stop.signal });
    let down,
      scroll,
      typed,
      touched = 0;
    const positions = new WeakMap();
    listen(doc, 'pointerdown', (event) => {
      if (!event.isTrusted || !event.isPrimary || event.button) return;
      touched = Date.now();
      scroll = undefined;
      down = undefined;
      if (event.target.closest?.('.ap-keyboard')) return;
      const { clientX: x, clientY: y } = event;
      down = {
        x,
        y,
        at: Date.now(),
        control: controlAt(doc, x, y),
        path: [],
        touch: event.pointerType !== 'mouse',
      };
    });
    listen(doc, 'pointermove', (event) => {
      if (!event.isTrusted || !down) return;
      touched = Date.now();
      down.path.push([event.clientX, event.clientY, Date.now() - down.at]);
    });
    // The browser took the touch over to scroll. The scroll is the step.
    listen(doc, 'pointercancel', () => (down = undefined));
    listen(doc, 'pointerup', (event) => {
      if (!event.isTrusted || !down) return;
      const { x, y, at, control, path, touch } = down;
      down = undefined;
      const ms = Date.now() - at;
      const far = Math.max(0, ...path.map(([a, b]) => Math.hypot(a - x, b - y)));
      const step = { at: point(view, x, y), ...(control && named(control)) };
      if (far >= 10) {
        if (scroll) return;
        // A few points along the way keep the shape and the speed at the end.
        const every = Math.max(1, Math.ceil(path.length / 12));
        const kept = path.filter((_, i) => i % every === 0 || i >= path.length - 2);
        add({
          do: 'drag',
          at: step.at,
          path: [...kept, [event.clientX, event.clientY, ms]].map(([a, b, t]) => [...point(view, a, b), t]),
          ...(touch && { touch }),
        });
      } else add({ do: ms >= 500 ? 'hold' : 'tap', ...step, ...(ms >= 500 && { ms }) });
      typed = undefined;
    });
    listen(doc, 'wheel', (event) => {
      if (!event.isTrusted) return;
      touched = Date.now();
      // The page scrolls by itself. A canvas has to be told how far.
      if (event.composedPath()[0].localName !== 'canvas') return;
      const zoom = event.ctrlKey;
      const joins = scroll && steps.at(-1) === scroll && Date.now() - last < 600 && !!scroll.zoom === zoom;
      const [dx, dy] = joins ? scroll.by : [0, 0];
      scroll = add(
        {
          do: 'scroll',
          at: joins ? scroll.at : point(view, event.clientX, event.clientY),
          by: [Math.round(dx + event.deltaX), Math.round(dy + event.deltaY)],
          ...(zoom && { zoom }),
        },
        joins ? scroll : undefined,
      );
    });
    listen(doc, 'scroll', ({ target }) => {
      const el = target === doc ? doc.scrollingElement : target;
      const [left, top] = positions.get(el) || [0, 0];
      positions.set(el, [el.scrollLeft, el.scrollTop]);
      if (Date.now() - touched > 1500 || el.closest?.('.ap-keyboard')) return;
      touched = Math.max(touched, Date.now() - 1200);
      const box = el.getBoundingClientRect();
      const at = point(
        view,
        (Math.max(box.left, 0) + Math.min(box.right, view.innerWidth)) / 2,
        (Math.max(box.top, 0) + Math.min(box.bottom, view.innerHeight)) / 2,
      );
      const joins = scroll?.target === el && steps.at(-1) === scroll;
      const by = joins ? scroll.by : [0, 0];
      const step = {
        do: 'scroll',
        at,
        by: [Math.round(by[0] + el.scrollLeft - left), Math.round(by[1] + el.scrollTop - top)],
        to: [Math.round(el.scrollLeft), Math.round(el.scrollTop)],
      };
      Object.defineProperty(step, 'target', { value: el });
      scroll = add(step, joins ? scroll : undefined);
    });
    listen(doc, 'input', (event) => {
      const el = event.target;
      if (!event.isTrusted && Date.now() - touched > 1500) return;
      if (!/^(?:input|textarea)$/.test(el.localName) || /^(?:range|checkbox|radio)$/.test(el.type)) return;
      const item = readScreen(doc).find((row) => row.el === el);
      const again = typed?.target === el && steps.at(-1) === typed;
      const step = {
        do: 'type',
        // A field's name can be the text in it. Keep the first one.
        ...(again ? named(typed) : item ? named({ ...item, name: fieldName(el, item) }) : {}),
        ...(isSecret(el) ? { secret: true } : { text: el.value.slice(0, 500) }),
      };
      Object.defineProperty(step, 'target', { value: el });
      typed = add(step, again ? typed : undefined);
    });
    listen(doc, 'keydown', (event) => {
      if (event.isTrusted) touched = Date.now();
      if (event.isTrusted && ['Enter', 'Escape'].includes(event.key)) add({ do: 'key', key: event.key });
    });
  }
  return {
    attach,
    start(from = []) {
      steps = [...from];
      last = Date.now();
    },
    detach: () => release(),
    check: (text) => add({ do: 'see', text }),
    steps: () => [...steps],
  };
}
const fieldName = (el, item) => el.getAttribute('aria-label') || el.placeholder || item.name;

// The field that a step types into. Without a name it is the one with the cursor.
export function fieldOf(doc, step) {
  const items = readScreen(doc).filter(({ el }) => /^(?:input|textarea)$/.test(el.localName));
  return (
    items.filter((item) => fieldName(item.el, item) === step.name)[step.nth || 0]?.el ||
    (step.name &&
      items.filter((item) => fieldName(item.el, item).toLowerCase().includes(step.name.toLowerCase()))[
        step.nth || 0
      ]?.el) ||
    items.find(({ el }) => el === doc.activeElement)?.el
  );
}

const pause = (ms) => new Promise((done) => setTimeout(done, ms));
async function until(check, ms) {
  for (const end = Date.now() + ms; ; await pause(80)) {
    const found = check();
    if (found || Date.now() > end) return found;
  }
}

const under = (doc, x, y) => elementAt(doc, x, y) || doc.body;

// An event made here has a pointer the browser does not know, so capturing it
// would throw in the app.
const patched = new WeakSet();
function allowCapture(view) {
  if (patched.has(view)) return;
  patched.add(view);
  const { prototype } = view.Element;
  for (const name of ['setPointerCapture', 'releasePointerCapture']) {
    const native = prototype[name];
    prototype[name] = function (id) {
      try {
        return native.call(this, id);
      } catch (error) {
        if (id !== 9001) throw error;
      }
    };
  }
}
export function pointer(view, touch) {
  const doc = view.document;
  let target, swift;
  const send = (type, [x, y], buttons) => {
    if (type === 'down') {
      target = under(doc, x, y);
      // In the whole phone this can be an app inside it.
      view = target.ownerDocument.defaultView;
      allowCapture(view);
      swift = !!view.document.querySelector('#app canvas');
    }
    const init = {
      bubbles: true,
      cancelable: true,
      composed: true,
      view,
      clientX: x,
      clientY: y,
      button: type === 'move' ? -1 : 0,
      buttons,
      detail: 1,
    };
    target.dispatchEvent(
      new view.PointerEvent('pointer' + type, {
        ...init,
        pointerId: 9001,
        isPrimary: true,
        pointerType: touch && swift ? 'touch' : 'mouse',
      }),
    );
    target.dispatchEvent(new view.MouseEvent('mouse' + type, { ...init, button: 0 }));
  };
  return {
    down: (at) => send('down', at, 1),
    move: (at) => send('move', at, 1),
    up: (at) => send('up', at, 0),
    click: (at) =>
      target.dispatchEvent(
        new view.MouseEvent('click', {
          bubbles: true,
          cancelable: true,
          view,
          clientX: at[0],
          clientY: at[1],
          // A key has 0 here. Apps can tell them apart.
          detail: 1,
        }),
      ),
  };
}

// A named control is pressed without a finger. Show where one would be.
async function showFinger(frame, el) {
  const { left, top, width, height } = el.getBoundingClientRect();
  const { innerWidth, innerHeight } = frame.contentWindow;
  const send = (phase) =>
    frame.appPathFeedback?.({
      type: 'touch',
      phase,
      id: 'step',
      x: (left + width / 2) / innerWidth,
      y: (top + height / 2) / innerHeight,
    });
  send('down');
  await pause(180);
  return () => send('up');
}

// Do one step. Returns an explanation if it cannot be done.
// Whether a text is on the screen now.
export const shows = (view, text) => onScreen(view).toLowerCase().includes(plain(text).toLowerCase());
export async function perform(frame, step, { patience = 8000, fingers = false } = {}) {
  const view = frame.contentWindow;
  const doc = frame.contentDocument;
  if (step.do === 'see') {
    const seen = await until(() => shows(view, step.text), patience);
    return seen ? undefined : '“' + step.text + '” is not on the screen.';
  }
  let at = step.at && place(view, step.at);
  let control;
  if (step.name && step.do !== 'type') {
    control = await until(() => {
      const found = find(doc, { nth: 0, ...step });
      return found && !found.off && found;
    }, patience);
    if (!control) return 'Could not find “' + step.name + '”.';
  }
  if (step.do === 'tap' && control) {
    control.el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const lift = fingers && (await showFinger(frame, control.el));
    if (/^(?:field)$/.test(control.kind)) control.el.focus();
    control.el.click();
    if (lift) lift();
  } else if (step.do === 'tap' || step.do === 'hold') {
    if (control) {
      control.el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const box = control.el.getBoundingClientRect();
      at = [box.x + box.width / 2, box.y + box.height / 2];
    }
    const finger = pointer(view);
    finger.down(at);
    await pause(step.do === 'hold' ? Math.min(step.ms, 3000) : 60);
    finger.up(at);
    finger.click(at);
  } else if (step.do === 'drag') {
    const finger = pointer(view, step.touch);
    finger.down(at);
    let before = 0;
    for (const [x, y, ms] of step.path) {
      await pause(Math.max(0, Math.min(ms - before, 400)));
      before = ms;
      finger.move(place(view, [x, y]));
    }
    finger.up(place(view, step.path.at(-1)));
  } else if (step.do === 'scroll' && step.to) {
    const scroller = await until(() => {
      for (let el = elementAt(doc, ...at); el; el = el.parentElement)
        if (scrolls(el) && el.scrollHeight - el.clientHeight >= step.to[1] - 1) return el;
      return undefined;
    }, 1500);
    // A shorter list, for example with smaller text, has less to scroll.
    if (!scroller) return undefined;
    scroller.scrollTo({ left: step.to[0], top: step.to[1], behavior: 'smooth' });
    await until(() => Math.abs(scroller.scrollTop - step.to[1]) < 2, 900);
    scroller.scrollTo(...step.to);
  } else if (step.do === 'scroll') {
    const target = under(doc, ...at);
    const parts = Math.max(1, Math.min(40, Math.ceil(Math.max(...step.by.map(Math.abs)) / 60)));
    for (let i = 0; i < parts; i++) {
      target.dispatchEvent(
        new view.WheelEvent('wheel', {
          bubbles: true,
          cancelable: true,
          view,
          clientX: at[0],
          clientY: at[1],
          deltaX: step.by[0] / parts,
          deltaY: step.by[1] / parts,
          ctrlKey: !!step.zoom,
        }),
      );
      await pause(16);
    }
  } else if (step.do === 'type') {
    if (step.secret) return 'Type the password on the phone, then continue.';
    const el = await until(() => fieldOf(doc, step), patience);
    if (!el) return 'Could not find the field “' + (step.name || '') + '”.';
    const lift = fingers && (await showFinger(frame, el));
    if (lift) lift();
    el.focus();
    const type = el.localName === 'input' ? view.HTMLInputElement : view.HTMLTextAreaElement;
    Object.getOwnPropertyDescriptor(type.prototype, 'value').set.call(el, step.text);
    el.dispatchEvent(
      new view.InputEvent('input', { bubbles: true, inputType: 'insertText', data: step.text }),
    );
  } else if (step.do === 'key') {
    const target = doc.activeElement || doc.body;
    for (const type of ['keydown', 'keyup'])
      target.dispatchEvent(
        new view.KeyboardEvent(type, { key: step.key, code: step.key, bubbles: true, cancelable: true }),
      );
  }
  return undefined;
}

// `around` does the step, and can look at the phone before and after it.
export async function replay(
  frame,
  steps,
  { signal, onstep = () => {}, quick = false, around = (step, act) => act() } = {},
) {
  let since;
  for (const [i, step] of steps.entries()) {
    // A named control is looked for, so the next step can come as soon as the
    // screen is at rest. A place on the screen needs the full wait.
    if (!quick) await pause(Math.max(350, Math.min(step.wait || 0, 2500)));
    else if (step.name || step.do === 'see') await still(frame, { quiet: 80, most: 250, since });
    else await pause(250);
    if (signal?.aborted || !frame.isConnected) return { done: false, stopped: true, at: i };
    onstep(i, step);
    if (step.do !== 'see') since = performance.now();
    const problem = await around(step, () => perform(frame, step, { fingers: !quick }));
    if (problem) return { done: false, problem, at: i };
  }
  return { done: true, since };
}

// Steps can come from a link that someone else made. Keep only what a
// recording can hold.
export function cleanSteps(list) {
  if (!Array.isArray(list)) return [];
  const number = (n, low, high) => (Number.isFinite(n) ? Math.min(high, Math.max(low, n)) : 0);
  const text = (value, most) => (typeof value === 'string' ? value.slice(0, most) : '');
  const spot = (value) => [number(value?.[0], 0, 100), number(value?.[1], 0, 100)];
  const pair = (value) => [number(value?.[0], -1e6, 1e6), number(value?.[1], -1e6, 1e6)];
  return list
    .slice(0, mostSteps)
    .filter((step) => ['tap', 'hold', 'drag', 'scroll', 'type', 'key', 'see'].includes(step?.do))
    .map((step) => ({
      do: step.do,
      ...(step.name && { kind: text(step.kind, 20), name: text(step.name, 90) }),
      ...(step.nth && { nth: number(step.nth, 0, 500) }),
      ...(step.at && { at: spot(step.at) }),
      ...(step.do === 'hold' && { ms: number(step.ms, 500, 5000) }),
      ...(step.do === 'drag' && {
        path: (Array.isArray(step.path) ? step.path : [])
          .slice(0, 20)
          .map((stop) => [...spot(stop), number(stop?.[2], 0, 60000)]),
        ...(step.touch && { touch: true }),
      }),
      ...(step.do === 'scroll' && {
        by: pair(step.by),
        ...(step.to && { to: pair(step.to) }),
        ...(step.zoom && { zoom: true }),
      }),
      ...(step.do === 'type' && (step.secret ? { secret: true } : { text: text(step.text, 500) })),
      ...(step.do === 'see' && { text: plain(text(step.text, 200)) }),
      ...(step.do === 'key' && { key: step.key === 'Enter' ? 'Enter' : 'Escape' }),
      wait: number(step.wait, 0, 60000),
    }))
    .filter(
      (step) =>
        (step.do === 'see'
          ? step.text
          : step.do === 'type' ||
            step.do === 'key' ||
            step.at ||
            (step.name && ['tap', 'hold'].includes(step.do))) &&
        (step.do !== 'drag' || step.path.length),
    );
}

export function sayStep(step) {
  const what = step.name
    ? '“' + step.name + '”'
    : step.at
      ? `at ${step.at.map(Math.round).join('%, ')}%`
      : '';
  if (step.do === 'see') return 'Check that “' + step.text + '” is there';
  if (step.do === 'tap') return 'Tap ' + what;
  if (step.do === 'hold') return 'Hold ' + what;
  if (step.do === 'drag') return 'Drag';
  if (step.do === 'key') return 'Press ' + step.key;
  if (step.do === 'type') return step.secret ? 'Type a password (not saved)' : 'Type “' + step.text + '”';
  if (step.zoom) return step.by[1] < 0 ? 'Zoom in' : 'Zoom out';
  const [x, y] = step.by;
  if (Math.abs(x) > Math.abs(y)) return 'Scroll ' + (x < 0 ? 'left' : 'right');
  return 'Scroll ' + (y < 0 ? 'up' : 'down');
}

// A recording travels after the # of a link, which browsers never send to a
// server.
async function through(stream, bytes) {
  const out = new Response(new Blob([bytes]).stream().pipeThrough(stream));
  return new Uint8Array(await out.arrayBuffer());
}
export async function packSteps(steps) {
  const bytes = await through(
    new CompressionStream('deflate-raw'),
    new TextEncoder().encode(JSON.stringify(steps)),
  );
  return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
}
export async function unpackSteps(text) {
  try {
    if (text.length > 40000) return [];
    const bytes = Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) =>
      c.charCodeAt(0),
    );
    const json = await through(new DecompressionStream('deflate-raw'), bytes);
    return json.length > 400000 ? [] : cleanSteps(JSON.parse(new TextDecoder().decode(json)));
  } catch {
    return [];
  }
}
