import { isVisible } from './ready.js';
import { createMapCredits } from './credits.js';
import { galleryPrograms, programOf } from './programs.js';
import { galleryRide } from './ride.js';
import { createFeedback } from './feedback.js';
import {
  fitsApp,
  phoneAddress,
  phoneSize,
  readSettings,
  startsAgain,
  usualFor,
  writeSettings,
} from './settings.js';
import { createFold, createHinge, foldShape, placeFold, postureOf } from './fold.js';
import { deviceOf, isAndroid } from './devices.js';
import { createTools } from './tools.js';

const $ = (id) => document.getElementById(id);
const small = matchMedia('(max-width:750px)');
const phone = $('phone');
const prepareSwift = galleryPrograms();
const setCreditFrame = createMapCredits($('stage'));
const rideDialog = $('ride-dialog');
const prepareRide = galleryRide({
  button: $('prefer-smartimposter'),
  dialog: rideDialog,
  pause,
  restart: (preference) => {
    open(selected, preference);
    // The one-use trigger is now hidden. Keep keyboard focus in the header.
    $('title').focus({ preventScroll: true });
  },
});
const device = phone.parentElement;
const feedback = createFeedback(device, { shake: device });
const saved = (key, value) => {
  try {
    if (value === undefined) return localStorage.getItem('apppath-' + key);
    localStorage.setItem('apppath-' + key, value);
  } catch {
    // Storage can be off. The switches then last until the page closes.
  }
};
// Both renderers run the same app. A link carries the choice, and the browser
// remembers it for links without one.
let renderer = new URLSearchParams(location.search).get('renderer') || saved('renderer');
if (renderer !== 'skia') renderer = 'page';
function showRenderer() {
  for (const button of $('renderer').children)
    button.setAttribute('aria-pressed', String(button.dataset.renderer === renderer));
}
$('renderer').onclick = (event) => {
  const next = event.target.closest('button')?.dataset.renderer;
  if (!next || next === renderer) return;
  renderer = next;
  saved('renderer', next);
  const url = new URL(location.href);
  if (next === 'skia') url.searchParams.set('renderer', next);
  else url.searchParams.delete('renderer');
  history.replaceState(null, '', url);
  showRenderer();
  pause();
  if (selected) open(selected);
};
function showTouches(shown) {
  feedback.enabled = shown;
  $('touches').setAttribute('aria-pressed', String(shown));
}
$('touches').onclick = () => {
  showTouches(!feedback.enabled);
  saved('touches', feedback.enabled ? 'show' : 'hide');
};
// A narrow header has no room for the screen options, so they move to the list.
const options = document.querySelector('.screen-options');
const narrow = matchMedia('(max-width: 960px)');
function placeOptions() {
  if (narrow.matches) document.querySelector('.filters').append(options);
  else $('reload').before(options);
}
narrow.addEventListener('change', placeOptions);
placeOptions();
showRenderer();
showTouches(saved('touches') !== 'hide');
const menu = $('items');
const group = $('group');
const search = $('search');
const button = $('play');
const state = $('state');
let catalogue = [],
  selected,
  filtered = [],
  currentIndex = -1;
let playing = false,
  advance,
  wait,
  toast;
const normalized = (s) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();

let tools;
const settings = readSettings(new URLSearchParams(location.search));
const fold = createFold(device, phone);
const stillness = matchMedia('(prefers-reduced-motion: reduce)');
// The hinge goes to its setting as if by hand, and the phone is drawn on the way.
const hinge = createHinge(
  (angle) => {
    fit();
    tools?.folded(angle, hinge.playing);
  },
  () => stillness.matches || settings.motion === 'reduce',
);
// The solid phone and its drawing code load when they are first asked for.
let solid, solidLoading;
async function loadSolid() {
  solidLoading ||= import('./solid.js').then(({ createSolid }) => {
    solid = createSolid($('stage'), device, phone, () => stillness.matches || settings.motion === 'reduce');
    solid.repaint = fit;
    // Where the bent half lies, for a check of the touches on it.
    Object.defineProperty(window, 'appPathBent', { get: () => (settings.look === '3d' ? solid : undefined) });
    solid.look('angle', true);
  });
  try {
    await solidLoading;
  } catch (error) {
    console.error(error);
    settings.look = 'flat';
    tell('This browser could not draw the phone in 3D.');
    tools.draw();
    fit();
  }
}
function fitSolid(model, angle) {
  if (!solid) return void loadSolid();
  const size = phoneSize({ ...settings, hinge: angle });
  const { style } = $('stage');
  fold.remove();
  device.style.left = device.style.top = '';
  for (const [name, value] of Object.entries({
    '--w': size[0] + 'px',
    '--h': size[1] + 'px',
    '--phone-w': size[0] + 'px',
    '--phone-h': size[1] + 'px',
    '--scale': 1,
    '--corner': '0px',
  }))
    style.setProperty(name, value);
  solid.draw(model, angle, settings.turn === 'landscape', size, {
    moving: hinge.moving,
    still: hinge.still,
    level: tools?.marking,
  });
}
function fit() {
  const stage = $('stage');
  const model = deviceOf(settings.device);
  const angle = hinge.angle ?? settings.hinge;
  if (settings.look === '3d') {
    fitSolid(model, angle);
    if (solid) return;
  } else solid?.remove();
  const [width, height] = phoneSize({ ...settings, hinge: angle });
  const room = [stage.clientWidth - 36, stage.clientHeight - 40];
  let scale = Math.max(0.1, Math.min(1, room[0] / width, room[1] / height)),
    x = 0,
    y = 0;
  if (model.screens) {
    // Measure first, because the drawing is made for one scale.
    const turned = settings.turn === 'landscape';
    const flat = tools?.flat && hinge.moving === 0;
    ({ scale, x, y } = placeFold(
      foldShape(model, flat && postureOf(angle) === 'partial' ? 180 : angle, turned),
      ...room,
    ));
    fold.draw(model, angle, turned, scale, {
      moving: hinge.moving,
      still: hinge.still,
      flat,
      level: tools?.marking,
    });
  } else fold.remove();
  device.style.left = model.screens ? (stage.clientWidth - width * scale) / 2 + x + 'px' : '';
  device.style.top = model.screens ? (stage.clientHeight - height * scale) / 2 + y + 'px' : '';
  stage.style.setProperty('--w', width * scale + 'px');
  stage.style.setProperty('--h', height * scale + 'px');
  stage.style.setProperty('--phone-w', width + 'px');
  stage.style.setProperty('--phone-h', height + 'px');
  stage.style.setProperty('--scale', scale);
  stage.style.setProperty('--corner', Math.max(5, model.corner) + 'px');
}
// WebKit can centre the old phone at a new width before it delivers the
// stage observer. Fit on the viewport change as well as on layout changes.
window.addEventListener('resize', fit);
new ResizeObserver(fit).observe($('stage'));
fit();

function tell(text, ms = 3700) {
  clearTimeout(toast);
  $('message').textContent = text;
  $('message').hidden = !text;
  if (text && ms) toast = setTimeout(() => tell(''), ms);
}

tools = createTools({
  settings,
  hinge,
  turnTo: (side) => solid?.look(side),
  fit,
  tell,
  remember: (name) => saved('tools', name),
  restart: (row) => navigate(row, 'replace'),
  // The app takes new settings while it runs. The address keeps them.
  change(changed, before) {
    const url = new URL(location.href);
    writeSettings(url.searchParams, settings);
    history.replaceState(null, '', url);
    if ('device' in changed) {
      hinge.stop();
      // A phone that folds is taken out of its box closed.
      if (deviceOf(settings.device).screens) {
        hinge.set(0, true);
        hinge.set(settings.hinge);
      }
    } else if ('hinge' in changed) hinge.set(settings.hinge, changed.sudden);
    fit();
    if (selected && startsAgain(before, settings)) {
      pause();
      return open(selected);
    }
    const frame = phone.querySelector('iframe');
    frame?.contentWindow?.AppPathDevice?.settings?.set(settings);
    if (frame && selected) $('open-app').href = phoneAddress(selected, settings, renderer);
  },
});
// The first press has to know where the hinge is to move from there.
if (deviceOf(settings.device).screens) hinge.set(settings.hinge, true);
if (saved('tools') && !small.matches) {
  tools.show(saved('tools'));
  tools.toggle(true);
}

function showMenu(open) {
  const shown = small.matches && open;
  document.body.classList.toggle('menu', shown);
  $('scrim').hidden = !shown;
  $('browse').setAttribute('aria-expanded', String(shown));
  document.querySelector('main').inert = shown;
  if (shown) {
    pause();
    highlight(true);
    $('close').focus();
  }
}
function closeMenu() {
  const inMenu = document.body.classList.contains('menu') || $('library').contains(document.activeElement);
  showMenu(false);
  if (inMenu && small.matches) $('browse').focus();
}
$('browse').onclick = () => showMenu(true);
$('close').onclick = $('scrim').onclick = closeMenu;
small.addEventListener('change', closeMenu);
// On a phone the button is in the list, which would cover the panel.
$('open-tools').addEventListener('click', () => small.matches && closeMenu());

function updateControls() {
  currentIndex = filtered.indexOf(selected);
  $('prev').disabled = currentIndex <= 0;
  $('next').disabled = !filtered.length || currentIndex === filtered.length - 1;
  button.disabled = (filtered.length < 2 && currentIndex === 0) || !filtered.length;
  $('position').textContent = (currentIndex < 0 ? '–' : currentIndex + 1) + ' / ' + filtered.length;
  $('bar').firstElementChild.style.width =
    (filtered.length ? (100 * (currentIndex + 1)) / filtered.length : 0) + '%';
}
function highlight(scroll) {
  menu.querySelector('[aria-current]')?.removeAttribute('aria-current');
  const link = selected && menu.querySelector('[data-id="' + selected.id + '"]');
  if (link) {
    link.setAttribute('aria-current', 'page');
    if (scroll) link.scrollIntoView({ block: 'nearest' });
  }
  updateControls();
}
function filter(scroll = false) {
  if (!selected) return;
  const words = normalized(search.value).split(/\s+/);
  filtered = catalogue.filter(
    (r) =>
      r.app === selected.app &&
      (!group.value || r.group === group.value) &&
      words.every((w) => r.key.includes(w)),
  );
  $('count').textContent = filtered.length + (filtered.length === 1 ? ' view' : ' views');
  $('nothing').hidden = !!filtered.length;
  menu.hidden = !filtered.length;
  const list = document.createDocumentFragment();
  let last;
  for (const row of filtered) {
    if (last !== row.group) {
      last = row.group;
      const heading = document.createElement('h3');
      heading.textContent = last;
      list.append(heading);
    }
    const a = document.createElement('a');
    a.dataset.id = row.id;
    a.href = '#' + row.id;
    const span = document.createElement('span');
    if (row.story) {
      const label = document.createElement('small');
      label.textContent = row.story;
      span.append(label);
    }
    span.append(row.title);
    a.append(span);
    list.append(a);
  }
  menu.replaceChildren(list);
  if (!scroll) menu.scrollTop = 0;
  highlight(scroll);
}

function chooseApp(app) {
  for (const button of $('apps').children)
    button.setAttribute('aria-pressed', String(button.dataset.app === app));
  const rows = catalogue.filter((row) => row.app === app);
  search.value = '';
  search.placeholder = 'Search ' + app + ' views';
  group.replaceChildren(new Option('All sections', ''));
  for (const label of new Set(rows.map((r) => r.group))) group.add(new Option(label, label));
}

function phase(key, label) {
  state.dataset.phase = key;
  state.textContent = label;
  state.title =
    key !== 'ready'
      ? label
      : label === 'Estimate'
        ? 'Drawn from the Swift source without compiling it. Fonts, spacing and animation can differ from the app.'
        : selected?.app === 'Android'
          ? 'TCGer’s Compose screens · Fresh session for each view'
          : 'UIKitWeb · Fresh session for each view';
}

function pause() {
  clearTimeout(advance);
  playing = false;
  button.setAttribute('aria-pressed', 'false');
  button.querySelector('use').setAttribute('href', '#play-icon');
  button.querySelector('span').textContent = 'Play';
}
$('map-credit').addEventListener('focusin', pause);
$('map-credit').addEventListener('pointerdown', pause);

function schedule() {
  clearTimeout(advance);
  if (!playing || state.dataset.phase !== 'ready' || document.hidden) return;
  if (currentIndex === filtered.length - 1) {
    pause();
    return;
  }
  advance = setTimeout(() => navigate(filtered[currentIndex + 1], 'replace'), selected.chapter ? 7000 : 4700);
}

// TCGer's Android app needs an Android phone. The phone that was chosen for the
// other kind of app comes back with it.
const kept = {};
function takePhone(row) {
  if (fitsApp(settings.device, row)) return;
  kept[isAndroid(settings.device)] = settings.device;
  settings.device = kept[row.app === 'Android'] || usualFor(row);
  const url = new URL(location.href);
  writeSettings(url.searchParams, settings);
  history.replaceState(history.state, '', url);
  hinge.stop();
  if (deviceOf(settings.device).screens) hinge.set(settings.hinge, true);
}
function open(row, preference) {
  clearInterval(wait);
  clearTimeout(advance);
  tell('');
  phase('loading', 'Opening…');
  takePhone(row);
  document.title = row.title + ' · ' + row.app + ' · AppPath';
  $('title').textContent = row.title;
  $('title').title = row.title;
  $('context').textContent = row.app + ' / ' + (row.story || row.group);
  $('context').title = $('context').textContent;
  const iframe = document.createElement('iframe');
  prepareSwift(iframe, programOf(row));
  prepareRide(iframe, row, preference);
  feedback.clear();
  iframe.appPathFeedback = feedback.send;
  // The hot reload server has new code, which can be a new Swift program.
  iframe.appPathReload = () => {
    prepareSwift.forget(programOf(row));
    tools.resume(row);
  };
  iframe.src = phoneAddress(row, settings, renderer);
  iframe.title = row.app + ' · ' + row.title;
  $('open-app').href = iframe.src;
  setCreditFrame(row.app === 'PGMaps' ? iframe : null);
  // The fold keeps its shades in here too.
  phone.querySelector('iframe')?.remove();
  phone.prepend(iframe);
  fit();
  tools.opened(iframe, row);
  const started = Date.now();
  let listening,
    watched,
    first = 0;
  function fail() {
    clearInterval(wait);
    phase('manual', 'Check view');
    pause();
    tools.failed();
    tell('The view did not finish opening. Continue in the phone or use Reload.', 6500);
  }
  wait = setInterval(() => {
    if (!iframe.isConnected) return;
    if (Date.now() - started > (row.id.startsWith('ski-last-spike') ? 420000 : 300000)) return fail();
    const doc = iframe.contentDocument;
    // The browser may have committed a navigation before parsing its root.
    if (!doc?.documentElement || doc.URL === 'about:blank') return;
    if (doc !== listening) {
      listening = doc;
      for (const type of ['pointerdown', 'keydown', 'touchstart', 'wheel']) {
        doc.addEventListener(
          type,
          (e) => {
            if (e.isTrusted) pause();
          },
          { passive: true, capture: true },
        );
      }
    }
    if (watched !== doc && tools.documentSeen()) watched = doc;
    const progress = isVisible(doc, row);
    if (progress === 'manual') return fail();
    if (progress !== 'ready') {
      first = 0;
      return;
    }
    first ||= Date.now();
    if (Date.now() - first < (row.app === 'PGMaps' ? 1250 : 320)) return;
    clearInterval(wait);
    phase('ready', row.id.startsWith('instant-') ? 'Estimate' : 'Live');
    tools.ready();
    schedule();
  }, 250);
}

function navigate(row, mode = 'push') {
  if (!row) return;
  const change = selected?.app !== row.app;
  selected = row;
  if (change) {
    chooseApp(row.app);
    filter(true);
  } else if (!filtered.includes(row)) {
    group.value = search.value = '';
    filter(true);
  } else highlight(true);
  if (mode && location.hash.split('?')[0] !== '#' + row.id) history[mode + 'State'](null, '', '#' + row.id);
  open(row);
}
function followHash() {
  pause();
  const [name, recording] = location.hash.slice(1).split('?replay=');
  const id = name.replace(/^live=/, '');
  const row = catalogue.find((item) => item.id === id);
  navigate(row || catalogue.find((item) => item.id === 'explore'), 'replace');
  if (row && recording) tools.load(recording, row);
  if (id && !row) tell('This link does not match a public view. Showing PGMaps Explore.');
}
menu.onclick = (event) => {
  const link = event.target.closest('a');
  if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  pause();
  navigate(filtered.find((r) => r.id === link.dataset.id));
  closeMenu();
};
$('apps').onclick = (event) => {
  const app = event.target.dataset.app;
  if (!app || app === selected?.app) return;
  pause();
  navigate(catalogue.find((r) => r.app === app));
};
$('clear').onclick = () => {
  pause();
  search.value = group.value = '';
  filter(true);
  search.focus();
};
search.oninput = group.onchange = () => {
  pause();
  filter();
};
$('reload').onclick = () => {
  pause();
  if (selected) open(selected);
};
$('prev').onclick = () => {
  pause();
  navigate(filtered[currentIndex - 1]);
};
$('next').onclick = () => {
  pause();
  navigate(filtered[currentIndex + 1]);
};
button.onclick = () => {
  if (!filtered.length) return;
  if (playing) return pause();
  playing = true;
  button.setAttribute('aria-pressed', 'true');
  button.querySelector('use').setAttribute('href', '#pause-icon');
  button.querySelector('span').textContent = 'Pause';
  if (currentIndex < 0 || currentIndex === filtered.length - 1) navigate(filtered[0], 'replace');
  else if (state.dataset.phase === 'manual') open(selected);
  else schedule();
};
$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(location.href.split('?replay=')[0]);
    tell('Link copied', 1600);
  } catch {
    tell('Copy the address in your browser to share this view.');
  }
};
document.addEventListener('visibilitychange', schedule);
document.addEventListener('keydown', (e) => {
  if (rideDialog.open || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === 'Escape' && document.body.classList.contains('menu')) return closeMenu();
  if (e.target.closest('input,select,textarea,[contenteditable=true]')) {
    if (e.key === 'Enter' && e.target === search && filtered.length) {
      e.preventDefault();
      navigate(filtered[0]);
      closeMenu();
    }
    return;
  }
  if (e.key === '/') {
    e.preventDefault();
    showMenu(true);
    search.focus();
  } else if (!document.body.classList.contains('menu')) {
    if (e.key === 'ArrowLeft') $('prev').click();
    if (e.key === 'ArrowRight') $('next').click();
  }
});
try {
  const res = await fetch('./lab/views/catalogue.json');
  if (!res.ok) throw Error('Catalogue unavailable');
  catalogue = await res.json();
  for (const row of catalogue) {
    if (
      !/^lab\/(?:pgmaps-uikit|tcger-ios|tcger-uikit|tcger-android|instant)\/\?/.test(row.url) ||
      !/^[\w-]+$/.test(row.id)
    )
      throw Error('Invalid preview');
    row.key = normalized([row.title, row.group, row.story, row.id, row.note].filter(Boolean).join(' '));
  }
  // Only a site with the Android build has its button.
  $('apps').querySelector('[data-app=Android]').hidden = !catalogue.some(({ app }) => app === 'Android');
  followHash();
  addEventListener('hashchange', followHash);
} catch {
  pause();
  phase('manual', 'Offline');
  $('title').textContent = 'Views unavailable';
  tell('Reload AppPath with an internet connection.', 0);
}
