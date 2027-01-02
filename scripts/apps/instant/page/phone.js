// A phone that draws SwiftUI from source, for a quick look at an edit. It is an
// estimate. The compiled app on the other TCGer screens is the closer match.
import { createEngine } from './engine.js';
import { choices, zonesIn } from './choices.js';
import { createPictures, readWeb } from './pictures.js';
import { versions } from './source.js';
import { applyVersion, savedVersions } from '../../board/versions.js';
import { createSettings } from '../../controls/settings.js';
import { addRailStyle, ring } from '../../controls/rail.js';
import { deviceOf, languageOf, rightToLeft, screenOf } from '../../views/devices.js';
import { textSizes } from './sizes.js';
import { createLook } from '../../packs/pack.js';

const $ = (selector) => document.querySelector(selector);
const page = document.documentElement;
const settings = createSettings(window);
window.AppPathDevice = { settings };
const query = new URLSearchParams(location.search);
const samples = 'TCGer/AppPathPreviews.swift';
const screen = $('#screen');
const canvas = $('canvas');
const layer = $('#controls');
const context = canvas.getContext('2d');

const unpack = async (path) => {
  const response = await fetch(path);
  if (!response.ok) throw Error('Could not load ' + path);
  return response.body.pipeThrough(new DecompressionStream('gzip'));
};

let engine, sources, size, version;
// A version of the code from the viewer's board, laid over TCGer's own.
const laid = savedVersions().find(({ key }) => key === query.get('version'));
let plain;

// Settings
// The engine has no phone with its status bar at the side, so the page adds it.
let side;
function drawRail(rail, camera) {
  if (rail) page.dataset.rail = rail;
  else delete page.dataset.rail;
  page.dataset.cutout = camera ? 'camera' : 'hidden';
  if (!rail || side) return;
  addRailStyle();
  side = document.createElement('div');
  side.className = 'ap-status';
  side.setAttribute('aria-hidden', 'true');
  side.innerHTML = '<div class="ap-clock">9:41</div><span class="ap-island"></span>' + ring;
  document.body.append(side);
}
const dark = matchMedia('(prefers-color-scheme: dark)');
// The test clock stands still, so that two pictures show the same minute.
const minute = () => Math.floor(Date.now() / 60000) * 60;
const still = minute();
let zones = new Set();
// The engine reads the files again after an edit, and they can name a new time zone.
const choose = () =>
  engine.call('settings', choices(settings.get(), { still, zones: (zones = zonesIn(sources)) }));
// The newest release of each that the values are for.
const releases = { 27: '27.2', 26: '26.5', 18: '18.7' };
function applySettings() {
  const { device, text, locale, ios, borders } = settings.get();
  const phone = deviceOf(device);
  const landscape = innerWidth > innerHeight;
  const { rail, turned } = screenOf(phone, innerWidth, innerHeight);
  const [cover, inner] = phone.screens ? [phone.screens.cover, phone.screens.inner] : [];
  const closed = cover && Math.max(innerWidth, innerHeight) < 800;
  const upright = phone.size || (closed ? cover : inner).size;
  size = landscape === upright[0] > upright[1] ? upright : [...upright].reverse();
  drawRail(rail && (turned ? 'turned' : 'upright'), closed);
  choose();
  engine.call('set_environment', {
    device: phone.engine + (cover ? (closed ? '-cover' : '-inner') : ''),
    orientation: landscape ? 'landscape' : 'portrait',
    appearance: dark.matches ? 'dark' : 'light',
    dynamic_type: textSizes[text],
    locale: languageOf(locale === 'auto' ? 'en-US' : locale).replace('-', '_'),
    theme: ios === '18' ? 'ios18' : 'ios26',
    layout_direction: rightToLeft(locale) ? 'rightToLeft' : 'leftToRight',
  });
  page.dataset.borders = borders;
  page.style.background = dark.matches ? '#000' : '#fff';
  page.style.color = dark.matches ? '#fff' : '#000';
  const scale = Math.min(1, innerWidth / size[0], innerHeight / size[1]);
  screen.style.width = size[0] + 'px';
  screen.style.height = size[1] + 'px';
  screen.style.transform = `translate(${(innerWidth - size[0] * scale) / 2}px, 0) scale(${scale})`;
  refresh();
}

// The time in the status bar and in the app goes on. Nothing moves while somebody is
// touching the screen or choosing from a menu.
let shownMinute = minute();
setInterval(() => {
  const idle = !touch && page.dataset.presented !== 'menu' && !document.hidden;
  if (page.dataset.instant !== 'ready' || settings.get().clock === 'test' || !idle) return;
  if (shownMinute === (shownMinute = minute())) return;
  applySettings();
}, 1000);

// Drawing. A moving screen is drawn a little softer, then sharp once it rests.
let sharp, pending;
function draw(detail) {
  const picture = engine.draw(detail);
  if (!picture) return;
  if (canvas.width !== picture.width || canvas.height !== picture.height)
    Object.assign(canvas, { width: picture.width, height: picture.height });
  context.putImageData(picture, 0, 0);
}
function refresh() {
  pending ||= requestAnimationFrame(() => {
    pending = undefined;
    const best = Math.min(3, Math.max(1, devicePixelRatio));
    draw(Math.min(best, 1.5));
    clearTimeout(sharp);
    sharp = setTimeout(() => {
      if (best > 1.5) draw(best);
      describe();
      bringPictures();
    }, 90);
  });
}

// Two versions that are compared have placeholders on both sides, so that a
// slow connection is not a difference.
function* missingPictures() {
  if (version.given) return;
  for (const { code, message } of problems({ category: 'asset', severity: 'info' })) {
    if (code === 'view.web-picture') {
      const [name, url] = message.split(' ');
      if (url.startsWith('https://'))
        yield [name, async () => ({ ['TCGer/AppPathWeb/' + name + '.png']: await readWeb(url) })];
    } else if (code === 'asset.missing' || code === 'asset.unsupported') {
      const name = message.match(/^Image asset `([^`]+)`/)?.[1];
      const read = name && version.picture?.(name);
      if (read) yield ['asset ' + name, read];
    }
  }
}
const saved = new Set();
const bringPictures = createPictures(missingPictures, (files) => {
  // Reloading an image can close a menu between opening it and choosing an item.
  if (touch || page.dataset.presented === 'menu') return false;
  // A picture that was saved while its older copy was on the way is newer.
  engine.update(Object.fromEntries(Object.entries(files).filter(([path]) => !saved.has(path))));
  refresh();
});

// The engine has letters for Latin, Greek, Cyrillic, Arabic and Hebrew. It names the
// other fonts that a text needs: Chinese and Japanese, and the designs of a font.
let look;
const chosenPacks = () => {
  const { symbols, fonts } = settings.get();
  return { symbols: symbols === 'usual' ? '' : symbols, fonts: fonts === 'usual' ? '' : fonts };
};
let used = { symbols: '', fonts: '' };
async function usePacks() {
  const next = chosenPacks();
  if (next.symbols === used.symbols && next.fonts === used.fonts) return;
  used = next;
  if (!(await look.use(next))) console.warn('This pack is not here, so AppPath’s own symbols and letters are used.');
}
const startLook = () =>
  createLook({
    engine,
    usual: async (name) => new Uint8Array(await new Response(await unpack(`./fonts/${name}.ttf.gz`)).arrayBuffer()),
    waits(waiting) {
      if (waiting) page.dataset.fonts = 'loading';
      else delete page.dataset.fonts;
    },
    changed: () => page.dataset.instant === 'ready' && refresh(),
  });

// The controls. An element stays while its control does, so that a field keeps
// its focus.
const tags = { textField: 'input', secureField: 'input', searchField: 'input', textEditor: 'textarea' };
const roles = {
  button: 'button',
  menu: 'button',
  link: 'link',
  tab: 'tab',
  toggle: 'switch',
  slider: 'slider',
  picker: 'button',
  segment: 'radio',
  image: 'img',
};
let shown = new Map();
// Show borders: an outline round each part that the engine knows.
function drawBorders(boxes) {
  $('#borders').replaceChildren(
    ...boxes.map(([x, y, width, height]) => {
      const edge = document.createElement('i');
      Object.assign(edge.style, {
        left: x + 'px',
        top: y + 'px',
        width: width + 'px',
        height: height + 'px',
      });
      return edge;
    }),
  );
}
function describe() {
  const next = new Map();
  const rows = [];
  const edges = [];
  const visit = (node, hidden) => {
    const { ref, role, label, value, frame, offscreen, children } = node;
    const box = node.visibleFrame || frame;
    if (settings.get().borders && box && !offscreen) edges.push(box);
    if (hidden) return children?.forEach((child) => visit(child, true));
    const tag = tags[role] || (roles[role] ? 'div' : role === 'text' ? 'span' : '');
    if (tag && box && !offscreen && (label || value || tags[role])) {
      const key = tag + ref;
      const el = shown.get(key) || document.createElement(tag);
      if (tags[role]) {
        el.type = role === 'secureField' ? 'password' : 'text';
        el.setAttribute('aria-label', label || node.hint || 'Text field');
        if (document.activeElement !== el) el.value = value || '';
      } else if (role === 'text') el.textContent = label;
      else {
        el.setAttribute('role', roles[role]);
        el.setAttribute('aria-label', [label, value].filter(Boolean).join(', '));
        if (roles[role] !== 'img') el.tabIndex = 0;
        if (role === 'tab') el.setAttribute('aria-selected', String(!!node.selected));
        if (role === 'segment') el.setAttribute('aria-checked', String(!!node.selected));
        if (role === 'toggle') el.setAttribute('aria-checked', String(/^(?:1|on|true)$/i.test(value)));
      }
      if (node.enabled === false) el.setAttribute('aria-disabled', 'true');
      else el.removeAttribute('aria-disabled');
      const [x, y, width, height] = box;
      Object.assign(el.style, { left: x + 'px', top: y + 'px', width: width + 'px', height: height + 'px' });
      el.appPathNode = node;
      next.set(key, el);
      rows.push(el);
    }
    // A button says what is in it.
    children?.forEach((child) => visit(child, !!roles[role] && role !== 'image'));
  };
  const { data, state } = engine.call('get_ui_tree', { include: ['frames', 'source'] });
  data.elements?.forEach((node) => visit(node));
  drawBorders(edges);
  look.need(state.fonts);
  shown = next;
  for (const el of [...layer.children]) if (!rows.includes(el)) el.remove();
  rows.forEach((el, i) => layer.children[i] !== el && layer.insertBefore(el, layer.children[i] || null));
  for (const row of data.presentations || [])
    if (row.ref) page.dataset.presented = row.role || row.kind || 'yes';
  if (!data.presentations?.length) delete page.dataset.presented;
  page.dataset.screenTitle = data.title || '';
}

// Touches
const point = ({ clientX, clientY }) => {
  const box = screen.getBoundingClientRect();
  const scale = box.width / size[0];
  return [(clientX - box.left) / scale, (clientY - box.top) / scale];
};
function act(kind, [x, y], more) {
  const { state } = engine.call('input', { kind, x, y, ...more });
  refresh();
  return state;
}
function tapAt(at) {
  const { editing } = act('tap', at);
  describe();
  // A quick second tap can replace this screen before the delayed redraw.
  // Start fetching its pictures now, even if a sheet is about to cover it.
  bringPictures();
  // A sheet can put a new field on top of the previous screen's search box.
  // Trust the engine's focus first, then test the frontmost visible field.
  const fields = editing ? [...layer.querySelectorAll('input,textarea')] : [];
  const field =
    fields.findLast((el) => el.appPathNode.focused) ||
    fields.findLast(({ appPathNode: node }) => {
      const [x, y, width, height] = node.visibleFrame || node.frame;
      return at[0] >= x && at[0] <= x + width && at[1] >= y && at[1] <= y + height;
    });
  if (field) field.focus({ preventScroll: true });
  else if (document.activeElement?.matches('input,textarea')) document.activeElement.blur();
}
let touch,
  lifted = 0;
screen.addEventListener('pointerdown', (event) => {
  if (!event.isPrimary || event.button) return;
  const at = point(event);
  touch = { at, from: at, last: at, since: event.timeStamp, id: event.pointerId };
  touch.timer = setTimeout(() => {
    if (!touch || touch.moved) return;
    touch.held = true;
    act('hold', at, { held: 0.5 });
  }, 500);
  try {
    screen.setPointerCapture(event.pointerId);
  } catch {
    // A replayed touch has no pointer of its own.
  }
});
screen.addEventListener('pointermove', (event) => {
  if (!touch || event.pointerId !== touch.id || touch.held) return;
  const at = point(event);
  if (!touch.moved) {
    if (Math.hypot(at[0] - touch.at[0], at[1] - touch.at[1]) < 8) return;
    touch.moved = true;
    clearTimeout(touch.timer);
    engine.call('input', {
      kind: 'begin',
      x: touch.at[0],
      y: touch.at[1],
      held: (event.timeStamp - touch.since) / 1000,
    });
  }
  touch.last = at;
  touch.frame ||= requestAnimationFrame(moveTouch);
});
function moveTouch() {
  if (!touch) return;
  touch.frame = undefined;
  const { from, last } = touch;
  if (from === last) return;
  touch.from = last;
  act('move', last, { fromX: from[0], fromY: from[1] });
}
function endTouch(event) {
  if (!touch || event.pointerId !== touch.id) return;
  clearTimeout(touch.timer);
  const { moved, held, at } = touch;
  lifted = performance.now();
  if (moved) {
    cancelAnimationFrame(touch.frame);
    touch.last = point(event);
    moveTouch();
    act('end', touch.last);
  } else if (!held && event.type === 'pointerup') tapAt(at);
  touch = undefined;
}
screen.addEventListener('pointerup', endTouch);
screen.addEventListener('pointercancel', endTouch);
// Keyboards, screen readers and recordings press the control itself.
screen.addEventListener('click', (event) => {
  const node = event.target.appPathNode;
  if (!node || performance.now() - lifted < 60) return;
  const [x, y, width, height] = node.visibleFrame || node.frame;
  tapAt([x + width / 2, y + height / 2]);
});
let wheel;
screen.addEventListener(
  'wheel',
  (event) => {
    event.preventDefault();
    if (event.ctrlKey) return;
    if (wheel) {
      wheel.dx += event.deltaX;
      wheel.dy += event.deltaY;
      return;
    }
    wheel = { at: point(event), dx: event.deltaX, dy: event.deltaY };
    requestAnimationFrame(() => {
      const { at, dx, dy } = wheel;
      wheel = undefined;
      act('wheel', at, { dx, dy });
    });
  },
  { passive: false },
);

// Typing
layer.addEventListener('input', ({ target }) => {
  engine.call('type_text', { target: target.appPathNode.ref, text: target.value, replace: true });
  refresh();
});
layer.addEventListener('keydown', (event) => {
  const node = event.target.appPathNode;
  if (!node) return;
  if (event.target.matches('input,textarea')) {
    if (event.key === 'Escape' || (event.key === 'Enter' && event.target.localName === 'input')) {
      engine.call('press_key', { key: event.key === 'Enter' ? 'return' : 'escape' });
      event.target.blur();
      refresh();
    }
  } else if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    event.target.click();
  }
});

// For the viewer's tools
const problems = (args) => engine.call('get_diagnostics', args).data.diagnostics || [];
const named = { 'touch-target': 'touch', 'text-truncated': 'cut', 'safe-area': 'safe' };
const said = {
  'symbol-label': 'This is the name of a symbol. Add an accessibility label to be sure of the words.',
  'no-label': 'It has no name, so VoiceOver can only say what kind of control it is.',
};
const place = ({ file, range }) => file && file + ':' + (range?.start.line || 1);
window.appPathInstant = {
  // The design checks and what VoiceOver says, as the engine sees them.
  checks: () =>
    problems({ category: 'hig', severity: 'info' })
      .filter(({ frame }) => frame)
      .map((item) => ({
        kind: named[item.code.slice(4)] || item.code.slice(4),
        text: item.message,
        box: item.frame,
        place: place(item),
      })),
  speech: () =>
    engine.call('voiceover').data.map(({ box, speech, role, issues }) => ({
      box,
      speech,
      role,
      issues: issues.map((issue) => said[issue]).filter(Boolean),
    })),
  // Every spot on the screen knows its line.
  sourceAt(x, y) {
    const [px, py] = point({ clientX: x, clientY: y });
    const found = [];
    const visit = (node, above) => {
      const [left, top, width, height] = node.visibleFrame || node.frame || [];
      const inside = px >= left && px <= left + width && py >= top && py <= top + height;
      const trail = node.source ? [...above, node] : above;
      if (inside && node.source) found.push(trail);
      node.children?.forEach((child) => visit(child, trail));
    };
    engine
      .call('get_ui_tree', { include: ['frames', 'source'] })
      .data.elements?.forEach((node) => visit(node, []));
    const trail = found.at(-1);
    if (!trail) return null;
    const node = trail.at(-1);
    const [left, top, width, height] = node.visibleFrame || node.frame;
    const lines = trail.toReversed().map(({ source }) => source.replace(/:\d+$/, ''));
    return {
      box: { left, top, width, height },
      label: node.label || node.role,
      lines: [...new Set(lines)].filter((line) => !line.startsWith(samples)),
    };
  },
  // The views on the screen, each with its line and box.
  tree() {
    const short = (node) => ({
      ...node,
      source: node.source?.replace(/:\d+$/, ''),
      children: node.children?.map(short),
    });
    const { elements = [] } = engine.call('get_ui_tree', { include: ['frames', 'source'] }).data;
    return elements.map(short);
  },
  // Which TCGer this is, and where to read it.
  version: () => ({ name: version.name, url: version.url, ref: version.ref }),
  // What could not be drawn, for an honest label. `files` limits it to those
  // that draw the screen.
  missing: (files) => [
    ...new Set(
      problems({ severity: 'warning' })
        .filter(({ code }) => /^(?:view\.unsupported|runtime\.|asset\.missing)/.test(code))
        .filter(({ file }) => !files || files.has(file))
        .map(({ message }) => message.split('; it renders')[0]),
    ),
  ],
  // Another sample screen on the same phone, from its first state, as a picture.
  // Reading all the source again for each screen would take seconds. Without a
  // name it is the screen that is open. What the phone itself shows stays.
  picture(view, scale = 1) {
    if (view) {
      const place = { path: '/project/' + samples, root: '/project', preview: view };
      const answer = engine.call('open_preview', place);
      if (answer.error) return { error: answer.summary };
    }
    const picture = engine.draw(scale);
    return picture ? { picture } : { error: 'Nothing was drawn' };
  },
  // New text for files. A file that does not parse leaves the screen alone.
  update(files) {
    if (laid) {
      Object.assign(plain, files);
      try {
        files = { ...files, ...applyVersion(plain, laid) };
      } catch (error) {
        return { error: error.message };
      }
    }
    const before = Object.fromEntries(Object.keys(files).map((path) => [path, sources[path] ?? null]));
    const began = performance.now();
    const answer = engine.update(files);
    const wrong = problems({ category: 'syntax', severity: 'error' }).filter(({ file }) => file in files);
    if (wrong.length) {
      engine.update(before);
      return {
        error: wrong
          .map(({ message, ...item }) => place(item).replace('TCGer/', '') + '\n' + message)
          .join('\n\n'),
      };
    }
    for (const [path, text] of Object.entries(files)) {
      if (text === null) delete sources[path];
      else sources[path] = text;
      saved.add(path);
    }
    if ([...zonesIn(sources)].some((zone) => !zones.has(zone))) applySettings();
    refresh();
    return { ms: Math.round(performance.now() - began), used: !answer.unaffected };
  },
};

try {
  const compile = async () =>
    WebAssembly.compileStreaming(
      new Response(await unpack('./engine.wasm.gz'), { headers: { 'Content-Type': 'application/wasm' } }),
    );
  // The viewer compiles the engine once for all its phones.
  const shared = window.frameElement?.appPathSwift;
  const program = (shared?.app === 'Instant' && shared.program) || compile();
  // A sample screen by name, or any preview or view of a file.
  const file = query.get('file');
  const view = query.get('view');
  let failure;
  if (query.has('version') && !laid) throw Error('This browser does not have this version of the code');
  for await (version of versions()) {
    failure = undefined;
    try {
      sources = plain = { ...version.files };
      const changes = laid && applyVersion(plain, laid);
      if (laid) sources = { ...plain, ...changes };
      engine = await createEngine((await program) || (await compile()), sources);
      // First of all: it decides which parts of a file are read.
      engine.call('system', { name: 'iOS', version: releases[settings.get().ios] });
      choose();
      const answer = engine.call(
        'open_preview',
        file
          ? { path: '/project/TCGer/' + file, root: '/project', ...(view && { view }) }
          : { path: '/project/' + samples, root: '/project', preview: view || 'TCGer' },
      );
      if (answer.error) throw Error(answer.summary);
      if (!engine.draw(1)) throw Error('Nothing was drawn');
      const [wrong] = laid ? problems({ category: 'syntax', severity: 'error' }) : [];
      if (wrong) throw Error(place(wrong)?.split('/').at(-1) + ': ' + wrong.message);
      // The engine draws what it can. A release that it cannot read, or that
      // lacks something this screen needs, gives way to the tested version. A file
      // without SwiftUI draws nothing, so what cannot be read there does not matter.
      if (version.release) {
        const lost = problems({}).find(
          ({ category, severity, code, file }) =>
            (category === 'syntax' &&
              severity === 'error' &&
              /^\s*import SwiftUI\b/m.test(sources[file?.replace(/^\/project\//, '')] ?? 'import SwiftUI')) ||
            code === 'runtime.unknown-symbol',
        );
        if (lost) throw Error(lost.message);
      }
      break;
    } catch (error) {
      failure = error;
      console.warn(version.name + ' could not be drawn', error);
    }
  }
  if (failure) throw failure;
  look = startLook();
  await usePacks();
  page.dataset.version = version.name;
  settings.subscribe(applySettings);
  settings.subscribe(() => usePacks());
  for (const query of [
    dark,
    ...['reduced-motion: reduce', 'contrast: more', 'reduced-transparency: reduce'].map((text) =>
      matchMedia(`(prefers-${text})`),
    ),
  ])
    query.addEventListener('change', applySettings);
  addEventListener('resize', applySettings);
  screen.hidden = false;
  applySettings();
  await new Promise(requestAnimationFrame);
  describe();
  $('#status').remove();
  page.dataset.instant = 'ready';
} catch (error) {
  const status = $('#status');
  status.dataset.error = 'true';
  status.textContent =
    laid || version?.given || error.message.startsWith('Could not load')
      ? error.message
      : 'This screen could not be drawn from its source.';
  console.error(error);
}
