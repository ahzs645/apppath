// Swift source on a TV or a watch, drawn by the engine of the instant preview.
import { createEngine } from '../instant/page/engine.js';
import { languageOf, rightToLeft } from '../views/devices.js';
import { createMemory, firstFocus, nextFocus } from './focus.js';
import { readSample } from './samples.js';
import trails from './Trails.swift';

const system = { tv: 'tvOS', watch: 'watchOS' };
const presses = new Set([
  'button',
  'link',
  'tab',
  'toggle',
  'picker',
  'segment',
  'menu',
  'slider',
  'textField',
]);
/** The text sizes that Apple lists for a watch, by SwiftUI's names. */
export const textSizes = {
  xSmall: 'Extra small text',
  small: 'Small text',
  large: 'Large text',
  xLarge: 'Extra large text',
  xxLarge: 'XXL text',
  xxxLarge: 'XXXL text',
  accessibility1: 'Accessibility 1',
  accessibility2: 'Accessibility 2',
  accessibility3: 'Accessibility 3',
};
const panes = new Set(['alert', 'dialog', 'sheet', 'menu']);
const engineAt = '../instant/engine.wasm.gz';

async function program() {
  const response = await fetch(engineAt);
  if (!response.ok) throw Error('The Swift engine is not in this build. See INSTANT.md.');
  const plain = response.body.pipeThrough(new DecompressionStream('gzip'));
  return WebAssembly.compileStreaming(
    new Response(plain, { headers: { 'Content-Type': 'application/wasm' } }),
  );
}

/** AppPath's own sample, an app from GitHub, or the files that `npm run tv` found around a Swift file. */
async function source({ address, sample, on, told }) {
  if (sample) return readSample(sample, on, told);
  if (!address) return { files: { 'Trails.swift': trails }, open: 'Trails.swift' };
  const response = await fetch(address);
  if (!response.ok) throw Error('The Swift files could not be read');
  return response.json();
}

export async function openSwift({
  placed,
  glass,
  on,
  id,
  device,
  scheme,
  text,
  locale,
  crown,
  address,
  sample,
  view,
  told,
}) {
  const canvas = glass.appendChild(document.createElement('canvas'));
  const layer = glass.appendChild(document.createElement('div'));
  layer.className = 'controls';
  const context = canvas.getContext('2d');
  const [compiled, { files, open, arguments: words = [] }] = await Promise.all([
    program(),
    source({ address, sample, on, told }),
  ]);
  const engine = await createEngine(compiled, files);
  // First of all: it decides which parts of a file are read.
  if (engine.call('system', { name: system[on], arguments: words }).error)
    throw Error('The Swift engine is older than this page. Build it again.');
  const mirrored = !!locale && rightToLeft(locale);
  const opened = engine.call('open_preview', {
    path: '/project/' + open,
    root: '/project',
    ...(view && { view }),
  });
  if (opened.error) throw Error(opened.summary);
  const set = engine.call('set_environment', {
    device: id,
    appearance: scheme,
    ...((text || device.text) && { dynamic_type: text || device.text }),
    ...(locale && {
      locale: languageOf(locale).replace('-', '_'),
      layout_direction: mirrored ? 'rightToLeft' : 'leftToRight',
    }),
  });
  if (set.error) throw Error(set.summary);
  // It opened as large as a phone. What it does first, such as a scroll, is for this screen.
  engine.call('reset_state');

  const first = () =>
    wayInto(
      firstFocus(
        mirrored
          ? parts.map(({ box: [x, ...rest] }) => [-x - rest[1], ...rest])
          : parts.map(({ box }) => box),
        // The tab that is open, and the first letter of a keyboard.
        parts.findIndex(({ role, node }) => role === 'tab' && node.selected) >= 0
          ? parts.findIndex(({ role, node }) => role === 'tab' && node.selected)
          : parts.findIndex(({ node }) => node.path?.endsWith('/key/a')),
      ),
    );
  let parts = [];
  let focus = -1;
  let title;
  // Something on the screen follows the time.
  let clock;
  // The text of a field is typed.
  let editing;
  // What had the focus under each alert or sheet, and how many there are.
  const under = [];
  let covered = 0;
  const memory = createMemory();
  const names = () => parts.map(({ key }) => key);

  // The engine names the designs of a font that a text asks for.
  const fonts = new Set();
  function bringFonts(names = []) {
    for (const name of names) {
      if (fonts.has(name)) continue;
      fonts.add(name);
      fetch(`../instant/fonts/${name}.ttf.gz`)
        .then((answer) => (answer.ok ? answer.body.pipeThrough(new DecompressionStream('gzip')) : ''))
        .then((body) => new Response(body).arrayBuffer())
        // Without it the letters stay as they are.
        .catch(() => new ArrayBuffer(0))
        .then((file) => {
          engine.addFont(name, new Uint8Array(file));
          refresh();
        });
    }
  }

  /** Tells the engine what the remote points at, which draws it. */
  function point() {
    const { node } = parts[focus] ?? {};
    if (!node?.path || node.focused) return false;
    engine.call('input', { kind: 'focus', path: node.path });
    return true;
  }

  function look(again = true) {
    let found = [];
    let open = 0;
    const { data, state } = engine.call('get_ui_tree', { include: ['frames'] });
    clock = state.clock;
    editing = state.editing;
    bringFonts(state.fonts);
    const visit = (node) => {
      const box = node.frame;
      // Only what is in the alert or the sheet on top can have the focus.
      if (on === 'tv' && panes.has(node.role)) ((found = []), open++);
      // Each part of a picker can have the focus.
      const parts = node.role === 'picker' && node.children?.some(({ role }) => role === 'segment');
      const control = presses.has(node.role) && node.enabled !== false && !parts;
      if (control && box) found.push({ box, role: node.role, label: node.label || node.value || '', node });
      else node.children?.forEach(visit);
    };
    data.elements?.forEach(visit);
    const seen = {};
    for (const part of found) {
      const name = part.role + ' ' + part.label;
      part.key = name + ' ' + (seen[name] = (seen[name] ?? 0) + 1);
    }
    const before = parts[focus]?.key;
    const next = data.title || '';
    if (title !== undefined && next !== title) memory.leave(title, before);
    const was = parts[focus]?.node.path;
    parts = found;
    // When an alert closes, the focus is again on what opened it.
    while (under.length < open) under.push(was);
    const closed = under.length > open ? under.splice(open)[0] : undefined;
    const from = closed ? parts.findIndex(({ node }) => node.path === closed) : -1;
    const pointed = parts.findIndex(({ node }) => node.path && node.focused);
    if (pointed >= 0) {
      focus = pointed;
    } else if (from >= 0) {
      focus = from;
    } else if (open > covered) {
      focus = first();
    } else if (next !== title) {
      const known = memory.find(next, names());
      focus = known >= 0 ? known : first();
    } else {
      // The same thing, or what is in its place now.
      const same = names().indexOf(before);
      focus = same >= 0 ? same : Math.min(focus, parts.length - 1);
      if (focus < 0) focus = first();
    }
    title = next;
    covered = open;
    if (on === 'tv' && again && point()) look(false);
  }

  function draw() {
    const picture = engine.draw(device.scale * (on === 'watch' ? Math.min(2, devicePixelRatio || 1) : 1));
    if (!picture) return;
    if (canvas.width !== picture.width)
      Object.assign(canvas, { width: picture.width, height: picture.height });
    context.putImageData(picture, 0, 0);
    const rows = parts.map(({ box: [x, y, width, height], label, role }, i) => {
      const el = document.createElement('div');
      el.setAttribute(
        'role',
        role === 'link' || role === 'tab' ? role : role === 'toggle' ? 'switch' : 'button',
      );
      el.setAttribute('aria-label', label);
      Object.assign(el.style, { left: x + 'px', top: y + 'px', width: width + 'px', height: height + 'px' });
      if (on === 'tv' && i === focus) el.dataset.focused = '';
      return el;
    });
    layer.replaceChildren(...rows);
  }
  let waiting;
  const refresh = () => {
    look();
    waiting ??= requestAnimationFrame(() => ((waiting = undefined), draw()));
  };
  const middle = ([x, y, width, height]) => [x + width / 2, y + height / 2];
  const input = (kind, [x, y], more) => engine.call('input', { kind, x, y, ...more });

  /** Scrolls until the focused thing is where a TV shows everything. */
  function reveal() {
    for (let i = 0; i < 6; i++) {
      const { box } = parts[focus];
      const [width, height] = device.size;
      const over = (at, size, most, edge) =>
        at < edge ? at - edge : at + size > most - edge ? at + size - most + edge : 0;
      const dx = over(box[0], box[2], width, 80);
      const dy = over(box[1], box[3], height, 60);
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
      const [x, y] = middle(box);
      const { key } = parts[focus];
      const { path } = parts[focus].node;
      input('wheel', [Math.min(width - 90, Math.max(90, x)), Math.min(height - 70, Math.max(70, y))], {
        dx,
        dy,
      });
      look(false);
      const same = parts.findIndex(({ node }) => node.path === path);
      focus = Math.max(0, same >= 0 ? same : names().indexOf(key));
      const [nx, ny] = parts[focus].box;
      // It is at the end already.
      if (nx === box[0] && ny === box[1]) return;
    }
  }
  const command = (name, side = '') => engine.call('input', { kind: 'command', name, side }).data.reacted;
  const openTab = () => parts.findIndex(({ role, node }) => role === 'tab' && node.selected);
  function back() {
    if (editing) return engine.call('press_key', { key: 'escape' });
    if (on === 'tv' && command('exit')) return;
    if (engine.call('navigate_back').data.reacted) return;
    // At the first screen of a tab it goes up to the tabs.
    const tab = on === 'tv' ? openTab() : -1;
    if (tab >= 0) ((focus = tab), point());
  }
  const act = {
    playPause() {
      if (on !== 'tv' || command('playPause')) return;
      // Over a keyboard it shows the other keys.
      const keys = parts.find(({ node }) => /\/key\/(123|abc)$/.test(node.path));
      if (keys) input('tap', middle(keys.box));
    },
    select() {
      if (parts[focus]) input('tap', middle(parts[focus].box));
    },
    menu: back,
    longSelect() {
      if (parts[focus]) input('hold', middle(parts[focus].box), { held: 0.6 });
    },
  };
  /** The way into tabs, or into the parts of a picker, leads to the one that is open. */
  function wayInto(to) {
    const { role, box } = parts[to] ?? {};
    if (role !== 'tab' && role !== 'segment') return to;
    const beside = (part) => part.role === role && Math.abs(part.box[1] - box[1]) < 9;
    const open = parts.findIndex((part) => beside(part) && part.node.selected);
    return open < 0 ? to : open;
  }
  function press(name) {
    if (['up', 'down', 'left', 'right'].includes(name)) {
      if (on === 'watch') return turn(name === 'up' ? -40 : name === 'down' ? 40 : 0);
      // A view can listen to the arrows, such as a slider that the app draws.
      if (command('move', name)) look();
      let next = parts[focus]
        ? nextFocus(
            parts[focus].box,
            parts.map(({ box }) => box),
            name,
          )
        : first();
      if (next < 0) return refresh();
      if (parts[focus]?.role !== parts[next].role) next = wayInto(next);
      focus = next;
      reveal();
      point();
    } else act[name]?.();
    refresh();
  }

  // A watch: a finger on the glass, and the crown.
  function turn(by) {
    if (!by) return;
    input('crown', [0, 0], { by });
    crown.style.setProperty('--turned', (turned += by) + 'px');
    spin?.(turned);
    refresh();
  }
  let turned = 0;
  let spin;
  if (on === 'watch') {
    let from;
    const place = ({ clientX, clientY }) => {
      // In 3D the glass is not upright.
      const solid = placed?.(clientX, clientY);
      if (solid) return solid;
      const box = glass.getBoundingClientRect();
      const scale = box.width / device.size[0];
      return [(clientX - box.left) / scale, (clientY - box.top) / scale];
    };
    glass.addEventListener('pointerdown', (event) => {
      if (!event.isPrimary || event.button) return;
      glass.setPointerCapture(event.pointerId);
      const at = place(event);
      from = { at, last: at, moved: false, used: false };
    });
    glass.addEventListener('pointermove', (event) => {
      if (!from) return;
      const at = place(event);
      if (!from.moved && Math.hypot(at[0] - from.at[0], at[1] - from.at[1]) < 6) return;
      if (!from.moved) input('begin', from.at, { held: 0 });
      from.moved = true;
      from.used = input('move', at, { fromX: from.last[0], fromY: from.last[1] }).data.reacted || from.used;
      from.last = at;
      refresh();
    });
    const end = (event) => {
      if (!from) return;
      if (from.moved) {
        input('end', from.last);
        // Nothing took the swipe, so it is for the next page.
        const [dx, dy] = [from.last[0] - from.at[0], from.last[1] - from.at[1]];
        const vertical = Math.abs(dy) > Math.abs(dx);
        const far = vertical ? dy : dx;
        if (!from.used && Math.abs(far) > 30)
          input('page', from.at, { vertical, forward: mirrored && !vertical ? far > 0 : far < 0 });
      } else if (event.type === 'pointerup') input('tap', from.at);
      from = undefined;
      refresh();
    };
    glass.addEventListener('pointerup', end);
    glass.addEventListener('pointercancel', end);
    const wheel = (event) => (event.preventDefault(), turn(event.deltaY));
    glass.addEventListener('wheel', wheel, { passive: false });
    crown.addEventListener('wheel', wheel, { passive: false });
    let y;
    crown.addEventListener(
      'pointerdown',
      (event) => ((y = event.clientY), crown.setPointerCapture(event.pointerId)),
    );
    crown.addEventListener('pointermove', (event) => {
      if (y === undefined) return;
      turn((y - event.clientY) * 1.5);
      y = event.clientY;
    });
    for (const kind of ['pointerup', 'pointercancel']) crown.addEventListener(kind, () => (y = undefined));
  }
  look();
  draw();
  let before = performance.now();
  setInterval(() => {
    const now = performance.now();
    const ms = Math.min(5000, now - before);
    before = now;
    if (!clock || document.hidden) return;
    input('wait', [0, 0], { ms });
    refresh();
  }, 1000);
  const wrong = engine
    .call('get_diagnostics', {})
    .data.diagnostics?.find(({ severity }) => severity === 'error');
  /** A key of a real keyboard, while the text of a field is typed. */
  function type(key) {
    if (!editing || on !== 'tv') return false;
    if (key === 'Backspace') engine.call('press_key', { key: 'backspace' });
    else input('text', [0, 0], { text: key });
    refresh();
    return true;
  }
  return {
    type,
    warning: wrong && `${wrong.file?.split('/').at(-1) ?? open}: ${wrong.message}`,
    press,
    turn,
    set spin(next) {
      spin = next;
    },
    state: () => ({
      title,
      focus: parts[focus]?.label,
      parts: names(),
      problems: engine.call('get_diagnostics', {}).data,
    }),
  };
}
