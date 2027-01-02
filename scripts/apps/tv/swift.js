// Swift source on a TV or a watch, drawn by the engine of the instant preview.
import { zonesIn } from '../instant/page/choices.js';
import { createEngine } from '../instant/page/engine.js';
import { languageOf, rightToLeft } from '../views/devices.js';
import { createMemory, firstFocus, nextFocus } from './focus.js';
import { createLook } from '../packs/pack.js';
import { readSample } from './samples.js';
import { forEngine } from './settings.js';
import ownSettings from './Settings.swift';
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
export const noPack = 'This pack is not here, so AppPath’s own symbols and letters are used.';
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
async function source({ address, sample, on, told, settings, locale = '' }) {
  if (sample === 'settings') {
    // What the app cannot ask the TV.
    const words = Object.entries({ ...settings, locale }).map((pair) => pair.join('='));
    return { files: { 'Settings.swift': ownSettings }, open: 'Settings.swift', arguments: words };
  }
  if (sample) return readSample(sample, on, told);
  if (!address) return { files: { 'Trails.swift': trails }, open: 'Trails.swift' };
  const response = await fetch(address);
  if (!response.ok) throw Error('The Swift files could not be read');
  const { pictures = {}, ...project } = await response.json();
  for (const [path, text] of Object.entries(pictures))
    project.files[path] = Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));
  return project;
}

export async function openSwift({
  placed,
  glass,
  on,
  id,
  device,
  scheme,
  settings,
  locale,
  crown,
  address,
  sample,
  view,
  told,
  follow,
  symbols,
  fonts,
}) {
  const canvas = glass.appendChild(document.createElement('canvas'));
  const layer = glass.appendChild(document.createElement('div'));
  layer.className = 'controls';
  const context = canvas.getContext('2d');
  const [compiled, { files, open, arguments: words = [] }] = await Promise.all([
    program(),
    source({ address, sample, on, told, settings, locale }),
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
  const zones = zonesIn(files);
  /** Bold text, contrast, the time and so on, as a person has them now. */
  function apply(settings) {
    engine.call('settings', forEngine(settings, zones));
    return engine.call('set_environment', {
      device: id,
      appearance: scheme,
      dynamic_type: settings.text || device.text || 'large',
      ...(locale && {
        locale: languageOf(locale).replace('-', '_'),
        layout_direction: mirrored ? 'rightToLeft' : 'leftToRight',
      }),
    });
  }
  const set = apply(settings);
  if (set.error) throw Error(set.summary);
  // It opened as large as a phone. What it does first, such as a scroll, is for this screen.
  engine.call('reset_state');

  // While the list at the left is open, the page beside it is out of reach.
  const aside = (part) => !!side?.open && !part.side;
  const first = (tabs = true) => {
    // The tab that is open, what the app prefers, and the first letter of a keyboard.
    const wanted = [
      ({ role, node }) => tabs && role === 'tab' && node.selected,
      ({ preferred }) => preferred,
      ({ node }) => node.path?.endsWith('/key/a'),
    ].map((is) => parts.findIndex((part) => !aside(part) && is(part)));
    // The buttons of the bar come after what is on the screen.
    const screen = on === 'tv' && parts.some((part) => !part.bar && !aside(part));
    return wayInto(
      firstFocus(
        parts.map(({ box: [x, y, width], bar, ...part }) =>
          aside(part) || (bar && screen) || (!tabs && part.role === 'tab')
            ? [Infinity, 0]
            : // A watch has no focus: there it is the highest.
              [(mirrored ? device.size[0] - x - width : x) / (on === 'tv' ? 1 : 999), y],
        ),
        wanted.find((at) => at >= 0),
      ),
    );
  };
  let parts = [];
  // What an arrow finds as one thing: the tabs, a screen, and what the app names a section.
  let sections = [];
  // The list at the left: open, with what is in it, or folded away. `path` is the view's.
  let side;
  // Where the bars at the top end.
  let bars = 60;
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
  // Where the focus was on each page, for a part that has another name now.
  const places = new Map();
  const at = (path) => (path ? parts.findIndex(({ node }) => node.path === path) : -1);

  // The engine names the designs of a font that a text asks for.
  const packs = createLook({
    engine,
    watch: on === 'watch',
    async usual(name) {
      const answer = await fetch(`../instant/fonts/${name}.ttf.gz`);
      if (!answer.ok) throw Error('There is no font ' + name);
      const plain = answer.body.pipeThrough(new DecompressionStream('gzip'));
      return new Uint8Array(await new Response(plain).arrayBuffer());
    },
    changed: () => refresh(),
  });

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
    packs.need(state.fonts);
    let groups = [];
    side = undefined;
    bars = 60;
    const visit = (node, around) => {
      const box = node.frame;
      // Only what is in the alert or the sheet on top can have the focus.
      if (on === 'tv' && panes.has(node.role)) ((found = []), (groups = []), open++);
      // Each part of a picker can have the focus.
      const parts = node.role === 'picker' && node.children?.some(({ role }) => role === 'segment');
      const control = presses.has(node.role) && node.enabled !== false && !parts;
      if (control && box) {
        for (const section of around.sections) section.has.push(found.length);
        found.push({
          box,
          role: node.role,
          label: node.label || node.value || '',
          node,
          scrolls: around.scrolls,
          ...around.what,
        });
        return;
      }
      let inside = around;
      if (node.role === 'sidePane' || node.role === 'sideClosed') {
        side = { path: node.path.replace(/\|(pane|closed)$/, ''), open: node.role === 'sidePane' };
        bars = 120;
        if (side.open) inside = { ...inside, what: { ...inside.what, side: true } };
      }
      if (parts || ['focusSection', 'tabBar', 'navigationBar'].includes(node.role)) {
        const section = { box, has: [], one: parts };
        groups.push(section);
        inside = { ...around, sections: [...around.sections, section] };
      }
      if (node.role === 'scrollView' || node.role === 'list')
        inside = {
          ...inside,
          scrolls: [...inside.scrolls, { box, axes: node.axes, list: node.role === 'list' }],
        };
      // The tabs may have scrolled away.
      if (node.role === 'tabBar') bars = 158;
      if (node.role === 'preferredFocus') inside = { ...inside, what: { ...inside.what, preferred: true } };
      if (node.role === 'navigationBar') inside = { ...inside, what: { ...inside.what, bar: true } };
      node.children?.forEach((child) => visit(child, inside));
    };
    data.elements?.forEach((node) => visit(node, { sections: [], scrolls: [], what: {} }));
    sections = groups;
    const seen = {};
    for (const part of found) {
      const name = part.role + ' ' + part.label;
      part.key = name + ' ' + (seen[name] = (seen[name] ?? 0) + 1);
    }
    const before = parts[focus]?.key;
    if (data.title) bars += side ? 152 : 85;
    // A page is its title and where it is in the navigation.
    const deep = found.find(({ role, bar }) => role !== 'tab' && !bar)?.node.path ?? '';
    const next = (data.title || '') + (deep.match(/[/|]screen\d*/g)?.join('') ?? '');
    const was = parts[focus]?.node.path;
    if (title !== undefined && next !== title) {
      memory.leave(title, before);
      if (was) places.set(title, was);
    }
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
      let known = memory.find(next, names());
      // `Appearance Dark` may be `Appearance Light` by now.
      if (known < 0) known = at(places.get(next));
      // A page that something else than a tab opened has the focus itself.
      focus = known >= 0 ? known : first(!before || before.startsWith('tab '));
    } else {
      // The same thing, or what is in its place now.
      let same = names().indexOf(before);
      if (same < 0) same = at(was);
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
  // What was scrolled to already.
  let revealed;
  const refresh = () => {
    look();
    if (on === 'tv' && parts[focus] && parts[focus].node.path !== revealed) reveal();
    waiting ??= requestAnimationFrame(() => ((waiting = undefined), draw()));
  };
  const middle = ([x, y, width, height]) => [x + width / 2, y + height / 2];
  const input = (kind, [x, y], more) => send({ kind, x, y, ...more });
  /** Does something to the app. The links that it opens are followed when the picture is right again. */
  function send(what) {
    const answer = engine.call('input', what);
    if (answer.opened?.length) queueMicrotask(() => answer.opened.forEach((link) => follow?.(link)));
    return answer;
  }

  /**
   * Scrolls as a TV does. What has the focus stays 180 points from the top and the bottom of
   * what scrolls, and 80 from its sides (a tab 110 from the ends of its bar). What is larger is in the middle. Up and down it goes on
   * to the end, if the focus can still be seen there and the step is a large one.
   */
  function reveal(way) {
    revealed = parts[focus].node.path;
    const [width, height] = device.size;
    // In a list it is the row that has to be seen.
    const row = parts[focus].scrolls.at(-1)?.list;
    const now = () => {
      const [x, y, w, h] = parts[focus].box;
      const high = row ? Math.max(66, h + 12) : h;
      return [x, y - (high - h) / 2, w, high];
    };
    const by = (dx, dy, scroll) => {
      const { key, node } = parts[focus];
      const at = middle(now());
      const [x, y, w, h] = scroll;
      input(
        'wheel',
        [Math.min(x + w - 2, Math.max(x + 2, at[0])), Math.min(y + h - 2, Math.max(y + 2, at[1]))],
        {
          dx,
          dy,
        },
      );
      look(false);
      const same = parts.findIndex((part) => part.node.path === node.path);
      focus = Math.max(0, same >= 0 ? same : names().indexOf(key));
    };
    /** How far to go along an axis, so that `box` is well inside `from` to `to`. */
    const need = (at, size, from, to) =>
      size > to - from
        ? at + size / 2 - (from + to) / 2
        : at < from
          ? at - from
          : Math.max(0, at + size - to);
    const { scrolls } = parts[focus];
    const beside = scrolls.findLast(({ axes }) => axes);
    const down = scrolls.findLast(({ axes }) => axes !== 'horizontal');
    if (beside) {
      const [x, , w] = beside.box;
      const left = x <= 81 ? 0 : x;
      const right = x + w >= width - 81 ? width : x + w;
      const space = parts[focus].role === 'tab' ? 110 : 80;
      const dx = need(now()[0], now()[2], left + space, right - space);
      if (Math.abs(dx) > 1) by(dx, 0, beside.box);
    }
    if (!down) return;
    const [, y, , h] = down.box;
    // Under a bar it goes on behind the bar.
    const top = y <= bars + 1 ? 0 : y;
    const bottom = y + h >= height - 61 ? height : y + h;
    const dy = need(now()[1], now()[3], top + 180, bottom - 180);
    if (Math.abs(dy) <= 1) return;
    const before = now()[1];
    if (!top && bottom === height && ((way === 'up' && dy < -115) || (way === 'down' && dy > 115))) {
      by(0, dy < 0 ? -1e5 : 1e5, down.box);
      if (now()[1] >= Math.max(60, y) - 1 && now()[1] + now()[3] <= height - 59) return;
      by(0, dy - (before - now()[1]), down.box);
    } else by(0, dy, down.box);
  }
  const command = (name, side = '') => send({ kind: 'command', name, side }).data.reacted;
  const openTab = () => parts.findIndex(({ role, node }) => role === 'tab' && node.selected);
  /** The tabs are at the top of the page, which may have scrolled. */
  function toTabs() {
    const { role, box } = parts[focus];
    if (role !== 'tab' || box[1] > 40) return;
    input('wheel', middle([0, 0, ...device.size]), { dx: 0, dy: -1e5 });
    look(false);
  }
  function back() {
    if (editing) return engine.call('press_key', { key: 'escape' });
    if (on === 'tv' && command('exit')) return;
    if (engine.call('navigate_back').data.reacted) return;
    if (side) return side.open || turnSide(true);
    // At the first screen of a tab it goes up to the tabs.
    const tab = on === 'tv' ? openTab() : -1;
    if (tab >= 0) ((focus = tab), point(), toTabs());
  }
  const act = {
    playPause() {
      if (on !== 'tv' || command('playPause')) return;
      // Over a keyboard it shows the other keys.
      const keys = parts.find(({ node }) => /\/key\/(123|abc)$/.test(node.path));
      if (keys) input('tap', middle(keys.box));
    },
    select() {
      if (!parts[focus]) return;
      const leads = side?.open && parts[focus].side && ['tab', 'link'].includes(parts[focus].role);
      input('tap', middle(parts[focus].box));
      // What was chosen in the list at the left has the focus then.
      if (leads) turnSide(false);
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
  /** Opens the list at the left, or folds it away. The focus goes along. */
  function turnSide(open) {
    engine.call('input', { kind: 'focus', path: side.path + (open ? '|side' : '|page') });
    look(false);
    focus = first();
    point();
    look(false);
  }
  function press(name) {
    if (['up', 'down', 'left', 'right'].includes(name)) {
      if (on === 'watch') return turn(name === 'up' ? -40 : name === 'down' ? 40 : 0);
      // A view can listen to the arrows, such as a slider that the app draws.
      if (command('move', name)) look();
      const within = side?.open && parts[focus]?.side;
      let next = parts[focus]
        ? nextFocus(
            focus,
            parts.map((part) => (within && aside(part) ? [-1e6, -1e6, 0, 0] : part.box)),
            name,
            within ? [] : sections,
          )
        : first();
      if (next < 0 && side && (within ? name === 'right' : name === 'left' || name === 'up'))
        turnSide(!side.open);
      if (next < 0) return refresh();
      if (parts[focus]?.role !== parts[next].role) next = wayInto(next);
      focus = next;
      point();
      look(false);
      toTabs();
      reveal(name);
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
  // Before the first picture, so that nothing changes before one's eyes.
  const found = (!symbols && !fonts) || (await packs.use({ symbols, fonts }));
  refresh();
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
    warning: !found ? noPack : wrong && `${wrong.file?.split('/').at(-1) ?? open}: ${wrong.message}`,
    press,
    turn,
    /** Other symbols and letters, while the app runs. */
    async use(next) {
      const found = await packs.use(next);
      refresh();
      return found;
    },
    /** Other settings, while the app runs. */
    set(settings, look) {
      scheme = look;
      apply(settings);
      revealed = undefined;
      refresh();
    },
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
