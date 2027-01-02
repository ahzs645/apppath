import { isVisible } from './ready.js';
import { galleryPrograms, programOf } from './programs.js';
import { galleryRide } from './ride.js';
import { createFeedback } from './feedback.js';
import {
  describeSettings,
  fitsApp,
  phoneAddress,
  phoneSize,
  readSettings,
  startsAgain,
  usual,
  usualFor,
  writeSettings,
} from './settings.js';
import { createFold, createHinge, foldShape, placeFold, postureOf } from './fold.js';
import { createCase } from './phone-case.js';
import { deviceOf, isAndroid } from './devices.js';
import { createSizers } from './sizers.js';
import { createPanel } from './panel.js';
import { createTools } from './tools.js';
import { createAppMenu, nameOf, sayGroup, twinOf } from './app-menu.js';
import { handOverScreens } from './source.js';
import { createBoard } from '../board/board.js';
import { nameKeys, pressKey } from './keys.js';
import { createAgentPanel } from './agent-panel.js';
import { createDraw } from './draw.js';
import { createPreferences } from './preferences.js';
import { createPhoneBar } from './phone-bar.js';
import { createShot } from './shot.js';
import { createApk } from './apk.js';
import { createPictures } from '../board/pictures.js';
import { createCamera } from '../board/camera.js';
import { createNotes } from '../board/notes.js';
import { createVersionPanel } from '../board/panel.js';
import { removeVersions, savedVersions, versionRows } from '../board/versions.js';
import { listRuns, removeRun } from '../run/store.js';
import { createFlowPanel } from '../board/flow-panel.js';
import { flowRows, ownFlows, readFlows, removeFlow, without } from '../board/flows.js';
import { createInspector } from '../board/inspect.js';
import { createDetails } from '../board/details.js';
import { joinLinks, readLinks, savedLinks, saveLinks } from '../board/links.js';
import { replay } from './recorder.js';
import { createShelf, restOf, roomFor } from './shelf.js';
import { restingFor, still } from './still.js';
import { describe, find, signature, similarity } from '../atlas/screen.js';

const $ = (id) => document.getElementById(id);
const small = matchMedia('(max-width:750px),(max-height:500px) and (max-width:950px)');
const phone = $('phone');
const state = $('state');
const prepareSwift = galleryPrograms();
const shelf = createShelf({
  stage: $('stage'),
  phone,
  prepare: (iframe, row) => prepareSwift(iframe, programOf(row.view || row)),
  addressOf: (row) => phoneAddress(row, settings, renderer),
  sizeOf: () => phoneSize(settings),
  room: () => roomFor({ memory: navigator.deviceMemory, phone: small.matches }),
});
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
// Each control has its place in the toolbar, in the list or in the details,
// where there is room for it.
const options = document.querySelector('.screen-options');
// The toolbar has less room when the window is small or the list is wide.
const narrow = {
  get matches() {
    return document.querySelector('main').clientWidth < 760;
  },
};
const steppers = document.querySelector('.buttons');
const searchBox = $('search').closest('label');
const panel = createPanel({
  small,
  saved,
  changed(tab) {
    // The first time is before there are tools.
    tools?.show(tab);
    if (tools) relay();
  },
});
// The phone is in the panel while the map is open beside it.
const docked = () => !!board?.on && panel.open && !small.matches;
function arrange() {
  if (narrow.matches) {
    document.querySelector('.filters').append(searchBox, options);
    options.prepend($('mode'));
    options.append($('copy'), $('open-app'));
    $('board-row').prepend($('board-tools'));
  } else {
    document.querySelector('header .description').after(searchBox, $('mode'), $('board-tools'));
    $('reload').before(options);
    $('reload').after($('copy'), $('open-app'));
  }
  panel.draw();
  if (small.matches) {
    document.querySelector('.transport').append(state, steppers, document.querySelector('.position'));
  } else {
    $('legend').before(steppers);
    $('status-home').append(state, document.querySelector('.position'));
  }
  if (panel.open && !small.matches) $('details-nav').append($('prev'), $('next'));
  else {
    steppers.prepend($('prev'));
    steppers.append($('next'));
  }
  $('stage').toggleAttribute('data-docked', docked());
  if (docked()) $('details-phone').after($('phone-bar'));
  else $('live-bar').before($('phone-bar'));
}
// The room for the board and the phone changed.
function relay() {
  const was = $('stage').hasAttribute('data-docked');
  arrange();
  board?.resized();
  // The phone goes back to the board, where it has to be large enough to use.
  if (was && board.on && !docked() && selected) board.goTo(selected.id);
  fit();
}
// The part of the stage that the panel leaves: how wide it is beside it, and on
// a phone how high it is above it.
// On a phone the panel is a sheet from below. On one on its side it stands beside the screen.
const lying = matchMedia('(max-height:500px) and (max-width:950px) and (orientation:landscape)');
const beside = () => {
  const sheet = small.matches && !lying.matches;
  const tabs = small.matches ? 0 : $('panel-tabs').offsetWidth;
  return $('stage').clientWidth - tabs - (panel.open && !sheet ? $('details').offsetWidth : 0);
};
const above = () => {
  const sheet = small.matches && !lying.matches;
  return $('stage').clientHeight - (panel.open && sheet ? $('details').offsetHeight : 0);
};
showRenderer();
feedback.enabled = saved('touches') !== 'hide';
const menu = $('items');
const group = $('group');
const search = $('search');
const button = $('play');
let catalogue = [],
  shipped = [],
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
let board;
const settings = readSettings(new URLSearchParams(location.search));
// A link that says nothing about the phone can open the one that you had last.
if (
  saved('phone-start') === 'last' &&
  !Object.keys(usual).some((key) => new URLSearchParams(location.search).has(key))
)
  Object.assign(settings, readSettings(new URLSearchParams(saved('phone-last') || '')));

const fold = createFold(device, phone);
// The phone's own buttons, where the page on it is the whole phone.
const pressCase = (...what) => phone.querySelector('iframe')?.contentWindow?.appPathPhone?.button?.(...what);
const phoneCase = createCase(device, pressCase);
const hasCase = () => selected?.app === 'iPhone';
function drawCase(shape) {
  if (!hasCase()) return phoneCase.hide();
  phoneCase.draw(settings.device, {
    turned: settings.turn === 'landscape',
    at: shape?.at.map((n) => -n),
  });
}
const stillness = matchMedia('(prefers-reduced-motion: reduce)');
// The hinge goes to its setting as if by hand, and the phone is drawn on the way.
const hinge = createHinge(
  (angle) => {
    fit();
    tools?.folded(angle, hinge.playing);
  },
  () => stillness.matches || settings.motion === 'reduce',
  () => (settings.slowmo ? 0.1 : 1),
);
// The solid phone and its drawing code load when they are first asked for, and the body of
// each phone when that phone is.
let solid, solidCode, solidFor;
async function loadSolid() {
  const id = settings.device;
  if (solidFor === id) return;
  solidFor = id;
  try {
    solidCode ||= import('./solid.js').then(({ createSolid }) => {
      const made = createSolid(
        $('stage'),
        device,
        phone,
        () => stillness.matches || settings.motion === 'reduce',
      );
      made.repaint = fit;
      // Where the bent half lies, for a check of the touches on it.
      Object.defineProperty(window, 'appPathBent', {
        get: () => (settings.look === '3d' ? solid : undefined),
      });
      return made;
    });
    const made = await solidCode;
    await made.prepare(deviceOf(id), id);
    if (!solid) made.look('angle', true);
    solid = made;
  } catch (error) {
    console.error(error);
    if (settings.device === id && settings.look === '3d') {
      settings.look = 'flat';
      tell('This browser could not draw the phone in 3D.');
      tools.draw();
    }
  }
  if (solidFor === id) solidFor = undefined;
  fit();
}
function fitSolid(model, angle) {
  const size = phoneSize({ ...settings, hinge: angle });
  const { style } = $('stage');
  fold.remove();
  phoneCase.hide();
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
    room: beside(),
    press: hasCase() ? pressCase : undefined,
  });
}
function fit() {
  const stage = $('stage');
  const model = deviceOf(settings.device);
  const angle = hinge.angle ?? settings.hinge;
  if (settings.look === '3d') {
    if (solid?.has(settings.device)) return fitSolid(model, angle);
    loadSolid();
    // The phone before this one stays until the next one is there.
    if ($('stage').dataset.solid === '') return;
  } else solid?.remove();
  if (board?.on && !docked()) return fitBoard(model, angle);
  const [width, height] = phoneSize({ ...settings, hinge: angle });
  // In the details the phone has a place of its own.
  const inDetails = docked();
  if (inDetails) {
    device.style.transform = '';
    device.removeAttribute('data-away');
    const wide = $('details').clientWidth - 40;
    // The tools need more room below the phone than the details do.
    const part = panel.tab === 'details' ? 0.6 : 0.32;
    const tall = Math.min((wide * height) / width, stage.clientHeight * part);
    $('details-phone').style.height = tall + 'px';
  }
  const slot = inDetails && $('details-phone').getBoundingClientRect();
  const edge = slot && stage.getBoundingClientRect();
  const [left, top] = slot ? [slot.left - edge.left, slot.top - edge.top] : [0, 0];
  // The buttons are below the phone.
  const below = $('phone-bar').clientHeight + 18;
  stage.style.setProperty('--below', below + 'px');
  stage.style.setProperty('--under', stage.clientHeight - above() + 'px');
  // What says that the last commit is on the phone is above it.
  const bar = $('code-bar');
  const over = !slot && bar && !bar.hidden ? bar.offsetHeight + 14 : 0;
  stage.style.setProperty('--over', over + 'px');
  const whole = slot ? [slot.width, slot.height] : [beside(), above() - below - over];
  const room = slot ? [slot.width - 8, slot.height - 8] : [whole[0] - 36, whole[1] - 40];
  let scale = Math.max(0.1, Math.min(1, room[0] / width, room[1] / height)),
    x = 0,
    y = 0;
  let hinged;
  if (model.screens) {
    // Measure first, because the drawing is made for one scale.
    const turned = settings.turn === 'landscape';
    const flat = tools?.flat && hinge.moving === 0;
    ({ scale, x, y } = placeFold(
      foldShape(model, flat && postureOf(angle) === 'partial' ? 180 : angle, turned),
      ...room,
    ));
    hinged = fold.draw(model, angle, turned, scale, {
      moving: hinge.moving,
      still: hinge.still,
      flat,
      level: tools?.marking,
    });
  } else fold.remove();
  drawCase(hinged);
  const placed = model.screens || slot;
  device.style.left = placed ? left + (whole[0] - width * scale) / 2 + x + 'px' : '';
  device.style.top = placed ? top + over + (whole[1] - height * scale) / 2 + y + 'px' : '';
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
new ResizeObserver(relay).observe($('stage'));
createSizers({
  saved,
  sized(name) {
    relay();
    if (name === 'details') details.draw();
    else if (inspector.lens === 'components') inspector.show();
  },
});
small.addEventListener('change', relay);
$('open-details').onclick = panel.toggle;
$('close-details').onclick = () => (panel.close(), $('open-details').focus());
// What is done in the details is not done to the board or the 3D phone.
for (const type of ['pointerdown', 'pointermove', 'pointerover', 'wheel'])
  for (const id of ['details', 'panel-tabs'])
    $(id).addEventListener(type, (event) => event.stopPropagation(), { passive: true });
arrange();
fit();

function tell(text, ms = 3700, label, act) {
  clearTimeout(toast);
  $('message').textContent = text;
  if (label) {
    const button = document.createElement('button');
    button.textContent = label;
    button.onclick = () => (tell(''), act());
    $('message').append(' ', button);
  }
  $('message').hidden = !text;
  if (text && ms) toast = setTimeout(() => tell(''), ms);
}

const versionPanel = createVersionPanel({
  settings: () => tools.sayPhone(),
  link,
  tell,
  open: (id) => navigate(catalogue.find((row) => row.id === id)),
  changed: versionsChanged,
  folder: () => document.documentElement.dataset.versions,
  around: () => tools.around(),
});
addEventListener('apppath-agent', ({ detail }) => {
  agentPanel.heard(detail);
  if (detail.view && !detail.old) tools.watchAgent(detail);
});
const flowPanel = createFlowPanel({
  rows: () => catalogue,
  link,
  tell,
  open: (id) => navigate(catalogue.find((row) => row.id === id)),
  changed: flowsChanged,
  folder: () => document.documentElement.dataset.flows,
  recording: () => tools.recording(),
});
function keepPhone() {
  const query = new URLSearchParams();
  writeSettings(query, settings);
  saved('phone-last', query.toString());
}
const apk = createApk({ pause, closeMenu });
const shot = createShot({ settings, hinge, frame: () => phone.querySelector('iframe'), tell });
// AppPath runs on this computer, so an agent here can get what a person sends.
const local = !!document.querySelector('script[src^="/lab/hot/"]');
const draw = createDraw({
  tell,
  local,
  frame: () => phone.querySelector('iframe'),
  row: () => selected,
  phone() {
    const { name } = deviceOf(settings.device);
    const words = describeSettings(settings);
    if (words === 'Usual settings') return name;
    return words.startsWith(name) ? words : name + ', ' + words;
  },
  link: () => location.href,
  keepNote: (note) => notes.add(note),
});
const phoneBar = createPhoneBar({
  settings,
  shot,
  draw,
  tell,
  frame: () => phone.querySelector('iframe'),
  dark: () =>
    settings.scheme === 'dark' ||
    (settings.scheme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches),
  home() {
    pause();
    navigate(shipped.find(({ app }) => app === selected?.app));
  },
  openRecord() {
    panel.show('record');
  },
});
tools = createTools({
  drawn: () => phoneBar.draw(),
  settings,
  link,
  picks: versionPanel.picked,
  keepNote: (note) => notes.add(note),
  hinge,
  turnTo: (side) => solid?.look(side),
  fit,
  tell,
  openTab: panel.show,
  followAgent: () => saved('follow') || 'ask',
  restart: (row) => navigate(row, 'replace'),
  goTo(id) {
    const row = shipped.find((item) => item.id === id);
    if (!row) return undefined;
    pause();
    group.value = 'all';
    chooseApp(row.app);
    navigate(row);
    return row;
  },
  // The app takes new settings while it runs. The address keeps them.
  change(changed, before) {
    shelf.clear();
    const url = new URL(location.href);
    writeSettings(url.searchParams, settings);
    history.replaceState(null, '', url);
    keepPhone();
    if (settings.look === '3d' && board.on) showBoard(false);
    board.refresh();
    if (selected) showPoster(selected, false);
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
tools.show(panel.tab);

// The board
const poster = $('poster');
let chosenRows = [];
const pictures = createPictures({ changed: (row) => board.repaint(row) });
const notes = createNotes({
  tell,
  changed: () => board.on && filtered.forEach(board.repaint),
  open: (id) => navigate(catalogue.find((row) => row.id === id)),
});
const inspector = createInspector({
  board: () => board,
  rows: () => catalogue,
  pictures,
  settings,
  tell,
  link,
  size: () => phoneSize(settings),
  usualSize: (row) => phoneSize({ ...settings, device: usualFor(row), turn: 'portrait' }),
  view: () => live.iframe?.contentWindow,
  folder: () => document.documentElement.dataset.flows,
  navigate(row) {
    pause();
    navigate(row);
  },
  linksChanged: () => rowsChanged(),
  tryLink,
  drawn(chosen) {
    // Where there is room, a chosen component opens the panel on the other side.
    if (chosen && (small.matches || panel.tab !== 'details')) {
      if (small.matches) showMenu(false);
      panel.show('details');
    }
    details.draw();
    if (chosen) $('details-body').scrollTop = 0;
  },
});
const details = createDetails({
  rows: () => catalogue,
  inspector: () => inspector,
  board: () => board,
  navigate(row) {
    pause();
    navigate(row);
  },
  walk,
  choose(lens) {
    showMenu(true);
    inspector.choose(lens);
  },
});
// The phone goes along a way through the app, one screen after the other.
let walking;
async function walk(first, way) {
  if (walking) return pause();
  pause();
  const mine = (walking = {});
  board.way = way;
  details.walking = true;
  for (const next of [first, ...way.map(({ to }) => catalogue.find(({ id }) => id === to))]) {
    await navigate(next);
    if (walking !== mine || selected !== next) break;
    await new Promise((on) => setTimeout(on, 900));
    if (walking !== mine) return;
  }
  if (walking !== mine) return;
  walking = undefined;
  details.walking = false;
}
board = createBoard({
  stage: $('stage'),
  pictures,
  settings,
  still: () => stillness.matches || settings.motion === 'reduce',
  sizeOf: () => phoneSize(settings),
  pins: (row) => [...notes.pins(row), ...inspector.marks(row)],
  startsOf: (row) => ({ ...pictures.starts(row), ...inspector.starts(row) }),
  linked: inspector.linked,
  every: () => saved('lines') === 'all',
  docked,
  room: beside,
  // An arrow also says which screen it comes from.
  async play(row, from) {
    pause();
    const start = from && from !== selected?.id && catalogue.find(({ id }) => id === from);
    if (start) await navigate(start);
    if (!start || selected === start) navigate(row);
  },
  moved,
  marked(rows) {
    $('chosen').hidden = !rows.length;
    $('chosen-ask').placeholder =
      rows.length === 1 ? 'What should change here?' : `What should change on these ${rows.length}?`;
    chosenRows = rows;
  },
});
const camera = createCamera({
  stage: $('stage'),
  pictures,
  settings,
  prepare: (iframe, row) => prepareSwift(iframe, programOf(row)),
  told: showCamera,
});
// How the phone stood when it was last drawn for its place.
let rest;
function fitBoard(model, angle) {
  const place = board.place();
  device.toggleAttribute('data-away', !place);
  if (!place) return;
  const { x, y, z } = place;
  const [width, height] = phoneSize({ ...settings, hinge: angle });
  rest = place;
  device.style.transform = '';
  device.style.left = x - (width * z) / 2 + 'px';
  device.style.top = y - (height * z) / 2 + 'px';
  for (const [name, value] of Object.entries({
    '--w': width * z + 'px',
    '--h': height * z + 'px',
    '--phone-w': width + 'px',
    '--phone-h': height + 'px',
    '--scale': z,
    '--corner': Math.max(5, model.corner) + 'px',
  }))
    $('stage').style.setProperty(name, value);
  if (!model.screens) {
    fold.remove();
    return drawCase();
  }
  const turned = settings.turn === 'landscape';
  drawCase(
    fold.draw(model, angle, turned, z, { moving: hinge.moving, still: hinge.still, level: tools?.marking }),
  );
}
// While the board moves, the phone moves with it as it was drawn. Then it is
// drawn again, sharp at its new size.
function moved({ z }, moving) {
  $('board-zoom').textContent = Math.round(100 * z) + '%';
  $('stage').toggleAttribute('data-distant', z < 0.42 && !docked());
  if (!moving) {
    fit();
    return offerPictures();
  }
  if (docked()) return;
  const place = board.place();
  device.toggleAttribute('data-away', !place);
  if (!place) return;
  if (!rest) return fit();
  device.style.transform = `translate(${place.x - rest.x}px,${place.y - rest.y}px) scale(${place.z / rest.z})`;
}
function showBoard(on) {
  if (on === board.on) return;
  if (on && settings.look === '3d') tools.set({ look: 'flat' });
  const url = new URL(location.href);
  if (on) url.searchParams.set('board', '1');
  else url.searchParams.delete('board');
  history.replaceState(history.state, '', url);
  $('open-board').setAttribute('aria-pressed', String(on));
  $('open-phone').setAttribute('aria-pressed', String(!on));
  for (const id of ['board-bar', 'board-tools']) $(id).hidden = !on;
  if (on) {
    const [edge, box] = [$('stage'), phone].map((el) => el.getBoundingClientRect());
    const scale = Number($('stage').style.getPropertyValue('--scale')) || 0.5;
    rest = undefined;
    board.list(filtered);
    board.open({ x: box.left - edge.left, y: box.top - edge.top, scale });
    arrange();
    showTreeButton();
    fit();
  } else {
    camera.stop();
    board.close();
    arrange();
    showTreeButton();
    device.style.transform = '';
    device.removeAttribute('data-away');
    delete $('stage').dataset.distant;
    $('chosen').hidden = true;
    fit();
  }
}
$('open-board').onclick = () => showBoard(true);
$('open-phone').onclick = () => showBoard(false);
$('board-overview').onclick = board.overview;
const treeName = 'Workflow: App map';
const treeRows = () => catalogue.filter((row) => row.app === selected?.app && row.group === treeName);
function showTreeButton() {
  $('board-tree').hidden = !treeRows().length;
  $('board-tree').setAttribute('aria-pressed', String(group.value === treeName));
  $('legend').hidden = !board?.on || !filtered.some(({ links }) => links?.length);
}
$('board-tree').onclick = () => {
  if (!board.on) showBoard(true);
  const rows = treeRows();
  pause();
  search.value = '';
  group.value = group.value === treeName ? '' : treeName;
  filter();
  if (group.value && !rows.includes(selected)) navigate(rows[0]);
  board.start();
};
$('board-in').onclick = () => board.zoomBy(1.4);
$('board-out').onclick = () => board.zoomBy(1 / 1.4);
function pinch(event, frame) {
  if (!board.on || docked() || !(event.ctrlKey || event.metaKey)) return;
  const [edge, box] = [$('stage'), frame].map((el) => el.getBoundingClientRect());
  const scale = box.width / frame.clientWidth;
  board.wheel(event, [
    box.left - edge.left + event.clientX * scale,
    box.top - edge.top + event.clientY * scale,
  ]);
}
// The picture of a view stands in for it while the app starts.
let posters = 0;
async function showPoster(row, opening = true) {
  const mine = ++posters;
  poster.hidden = true;
  if (!opening) return;
  if (
    settings.look === '3d' ||
    (deviceOf(settings.device).screens && postureOf(settings.hinge) === 'partial')
  )
    return;
  const picture = await pictures.find(row, settings);
  if (mine !== posters || !picture?.src || !picture.exact || state.dataset.phase !== 'loading') return;
  poster.src = picture.src;
  poster.hidden = false;
}
// Pictures for the settings that the phone has now, taken in this browser.
let wantsPictures = [];
async function offerPictures() {
  if (camera.busy) return;
  const seen = board.seen().filter(camera.can);
  const have = await Promise.all(seen.map((row) => pictures.has(row, settings)));
  if (camera.busy) return;
  // A few minutes' work at most for one press.
  wantsPictures = seen.filter((_, i) => !have[i]).slice(0, 60);
  showCamera();
}
function showCamera() {
  const { done, all } = camera;
  $('take-pictures').hidden = !camera.busy && !wantsPictures.length;
  $('take-pictures').textContent = camera.busy
    ? `Stop, ${done} of ${all}`
    : wantsPictures.length === 1
      ? 'Take 1 new picture'
      : `Take ${wantsPictures.length} new pictures`;
  if (!camera.busy && camera.finished) offerPictures();
}
$('take-pictures').onclick = () => {
  if (camera.busy) return camera.stop();
  pause();
  camera.take(wantsPictures);
};
function link(row = selected) {
  const url = new URL(location.href);
  url.searchParams.delete('board');
  url.hash = row?.id || '';
  return url.href;
}
$('chosen').onsubmit = async (event) => {
  event.preventDefault();
  const text = handOverScreens(chosenRows, {
    note: $('chosen-ask').value,
    settings: tools.sayPhone(),
    linkOf: link,
  });
  try {
    await navigator.clipboard.writeText(text);
    tell('Copied. Paste it into your coding agent.');
  } catch {
    tell('The browser did not allow copying.');
  }
};
$('clear-chosen').onclick = () => board.clear();
const addKey = (row) =>
  (row.key = normalized([row.title, row.group, row.story, row.id, row.note].filter(Boolean).join(' ')));
// An agent's versions and workflows are more views of the list, for as long as
// they are kept.
let siteFlows = [],
  siteLinks = [];
function allRows() {
  const rows = [
    ...shipped,
    ...flowRows(siteFlows, shipped),
    ...versionRows(shipped),
    // An open workspace can have the ones of the site too.
    ...flowRows(without(ownFlows(), siteFlows), shipped, true),
  ];
  for (const row of rows) row.key ||= addKey(row);
  joinLinks(rows, [...siteLinks, ...savedLinks().map((link) => ({ ...link, yours: true }))]);
  // A section comes once, with everything that is in it.
  const sections = new Map();
  for (const row of rows) {
    const key = row.app + '/' + row.group;
    if (!sections.has(key)) sections.set(key, []);
    sections.get(key).push(row);
  }
  return [...sections.values()].flat();
}
function rowsChanged(isNew) {
  catalogue = allRows();
  versionPanel.draw();
  flowPanel.draw();
  if (!selected) return;
  const first = isNew && catalogue.find(isNew);
  if (!first) {
    // The open one can have gone, or can have new code.
    const next =
      catalogue.find(({ id }) => id === selected.id) ||
      shipped.find(({ id }) => id === (selected.of || selected.view?.id)) ||
      shipped[0];
    const same = next.id === selected.id && next.stamp === selected.stamp;
    selected = next;
    const section = group.value;
    chooseApp(next.app);
    if ([...group.options].some(({ value }) => value === section)) group.value = section;
    filter(true);
    return same ? undefined : navigate(next, 'replace');
  }
  selected = first;
  chooseApp(first.app);
  group.value = first.group;
  filter(true);
  showBoard(true);
  board.overview();
  navigate(first);
  camera.take(catalogue.filter((row) => row.group === first.group));
}
function versionsChanged(added) {
  rowsChanged(added?.length && (({ version }) => version === added[0].key));
}
function flowsChanged(added) {
  rowsChanged(added?.length && (({ own, group: name }) => own && name === 'Workflow: ' + added[0].name));
}
// The hot reload server has the versions that an agent wrote to its folder.
addEventListener('apppath-versions', ({ detail }) => {
  if (detail.flows?.length && tools.watching) {
    // The person is looking at what the agent does, so the board waits.
    rowsChanged();
    tell(`Your agent is drawing the workflow “${detail.flows[0].name}”.`, 20000, 'Show it', () =>
      flowsChanged(detail.flows),
    );
  } else if (detail.flows?.length) flowsChanged(detail.flows);
  else if (detail.links?.length) {
    rowsChanged();
    tell(
      detail.links.length === 1
        ? 'Your agent added a link.'
        : `Your agent added ${detail.links.length} links.`,
    );
  } else versionsChanged(detail.added);
  if (detail.problems?.length) tell(detail.problems.join(' '), 9000);
});

// On your own computer: your files or the last commit is on the phone, or one of
// them has changed. See workspace/client.js.
addEventListener('apppath-code', ({ detail }) => {
  fit();
  if (selected) details.draw();
  if (detail.switched && selected) {
    if (!appPathWorkspace.isLive(selected))
      return tell('This screen is a build of an older commit. It is the same either way.', 6000);
    // The app starts again and goes back to this screen by your taps.
    live.iframe?.appPathReload?.();
  }
  if (detail.say) tell(detail.say, 7000, detail.label, detail.act);
});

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
// On a phone these are in the list, which would cover what they show.
for (const id of ['open-board', 'open-phone'])
  $(id).addEventListener('click', () => small.matches && closeMenu());

function updateControls() {
  currentIndex = filtered.indexOf(selected);
  $('prev').disabled = currentIndex <= 0;
  $('next').disabled = !filtered.length || currentIndex === filtered.length - 1;
  button.disabled = (filtered.length < 2 && currentIndex === 0) || !filtered.length;
  $('position').textContent = (currentIndex < 0 ? '–' : currentIndex + 1) + ' / ' + filtered.length;
  $('details-note').textContent = [
    selected?.story || (selected && sayGroup(selected.group)),
    currentIndex >= 0 && `${currentIndex + 1} of ${filtered.length}`,
  ]
    .filter(Boolean)
    .join(' · ');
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
// The section travels in the address, so that a reload and a copied link keep it.
function keepSection() {
  const url = new URL(location.href);
  if (group.value) url.searchParams.set('section', group.value);
  else url.searchParams.delete('section');
  if (url.href !== location.href) history.replaceState(history.state, '', url);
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
  showTreeButton();
  board?.list(filtered);
  keepSection();
  menu.hidden = !filtered.length;
  const list = document.createDocumentFragment();
  let last;
  for (const row of filtered) {
    if (last !== row.group) {
      last = row.group;
      const heading = document.createElement('h3');
      heading.textContent = sayGroup(last);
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

const appMenu = createAppMenu((app) => {
  if (app === selected?.app) return;
  pause();
  navigate(twinOf(catalogue, selected, app));
});
function chooseApp(app) {
  appMenu.pick(app);
  apk.choose(app);
  const rows = catalogue.filter((row) => row.app === app);
  search.value = '';
  search.setAttribute('aria-label', 'Search ' + nameOf(app) + ' views');
  group.replaceChildren(new Option('All sections', ''));
  for (const name of new Set(rows.map((r) => r.group))) group.add(new Option(sayGroup(name), name));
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
          : selected?.app === 'iPhone'
            ? 'The whole phone · Your notes, photos and permissions stay in this browser'
            : 'UIKitWeb · Fresh session for each view';
}

function pause() {
  clearTimeout(advance);
  if (walking) details.walking = false;
  walking = undefined;
  if (board) board.way = undefined;
  playing = false;
  button.setAttribute('aria-pressed', 'false');
  button.querySelector('use').setAttribute('href', '#play-icon');
  button.querySelector('span').textContent = 'Play';
}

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
  board.refresh();
}
function open(row, preference, fresh = true) {
  clearInterval(wait);
  clearTimeout(advance);
  tell('');
  phase('loading', 'Opening…');
  takePhone(row);
  nameView(row);
  const iframe = (!fresh && shelf.take(row)) || document.createElement('iframe');
  prepareSwift(iframe, programOf(row.view || row));
  prepareRide(iframe, row, preference);
  feedback.clear();
  // So that a picture of the screen has the map in it. This is before the app starts.
  if (matchMedia('(hover: hover)').matches) iframe.appPathPictures = true;
  iframe.appPathFeedback = feedback.send;
  // The phone's own Settings app moves the controls of the Device panel.
  iframe.appPathSettings = tools.set;
  // The hot reload server has new code, which can be a new Swift program.
  iframe.appPathReload = () => {
    prepareSwift.forget(programOf(row.view || row));
    shelf.clear();
    // Restarting can replay taps and open the keyboard. Keep the running
    // APK in front and wait until this preview can receive input again.
    const current = selected;
    apk.reloadPreview(() => {
      if (live.iframe === iframe && selected === current) tools.resume(row);
    });
  };
  if (!shelf.from(iframe)) iframe.src = phoneAddress(row, settings, renderer);
  iframe.title = row.app + ' · ' + row.title;
  $('open-app').href = iframe.src;
  // The fold keeps its shades in here too.
  shelf.leave(phone.querySelector('iframe'), row);
  shelf.show(iframe);
  fit();
  tools.opened(iframe, row);
  versionPanel.opened(row.view || row);
  flowPanel.opened(row);
  showPoster(row);
  board.select(row);
  inspector.opened(row);
  details.opened(row);
  const started = Date.now();
  let watched;
  function fail(problem) {
    clearInterval(wait);
    phase('manual', 'Check view');
    pause();
    poster.hidden = true;
    tools.failed();
    const wrong = row.version && iframe.contentDocument?.getElementById('status');
    tell(
      problem
        ? problem + ' The steps to “' + row.title + '” stop there.'
        : wrong?.dataset.error
          ? row.title + ' could not be drawn. ' + wrong.textContent
          : 'The view did not finish opening. Continue in the phone or use Reload.',
      6500,
    );
  }
  // A screen of a workflow is some steps after the view that it starts from.
  live = { row, iframe, touched: false };
  const mine = live;
  async function arrive() {
    if (row.steps?.length && !shelf.from(iframe)) {
      const { done, problem, since } = await replay(iframe, row.steps, { quick: true });
      if (live !== mine || !iframe.isConnected) return;
      if (!done) return fail(problem);
      await still(iframe, { since });
      if (live !== mine) return;
    }
    shelf.settled(mine, !mine.touched);
    mine.touched = false;
    settled(row);
    tools.ready();
  }
  const look = () => {
    if (!iframe.isConnected) return;
    if (Date.now() - started > (row.id.startsWith('ski-last-spike') ? 420000 : 300000)) return fail();
    const doc = iframe.contentDocument;
    // The browser may have committed a navigation before parsing its root.
    if (!doc?.documentElement || doc.URL === 'about:blank') return;
    if (doc !== iframe.heard) {
      iframe.heard = doc;
      for (const type of ['pointerdown', 'keydown', 'touchstart', 'wheel']) {
        doc.addEventListener(
          type,
          (e) => {
            if (e.isTrusted) {
              pause();
              inspector.changed();
            }
            if (e.isTrusted && !(e.type === 'pointerdown' && watchArrow(e))) live.touched = true;
          },
          { passive: true, capture: true },
        );
      }
      doc.addEventListener('wheel', (event) => pinch(event, iframe), { passive: false, capture: true });
      doc.addEventListener('keydown', (event) => event.key === 'Escape' && board.on && board.overview());
    }
    if (watched !== doc && tools.documentSeen()) watched = doc;
    const waited = shelf.from(iframe) && (shelf.progress(iframe) || 'opening');
    if (waited === 'again') return open(row);
    const progress = waited || isVisible(doc, row.view || row);
    if (progress === 'manual') return fail();
    if (progress !== 'ready') {
      first = 0;
      return;
    }
    first ||= Date.now();
    const { quiet, most } = restOf(row);
    if (!waited && restingFor(iframe) < quiet && Date.now() - first < most) return;
    clearInterval(wait);
    arrive();
  };
  let first = 0;
  wait = setInterval(look, 50);
  if (shelf.from(iframe)) look();
}

const settled = (row) => {
  phase('ready', (row.view || row).id.startsWith('instant-') ? 'Estimate' : 'Live');
  poster.hidden = true;
  inspector.settled();
  schedule();
  if (playing || !board.on) shelf.expect(filtered[currentIndex + 1], playing);
};
function nameView(row) {
  document.title = row.title + ' · ' + row.app + ' · AppPath';
  $('title').textContent = row.title;
  $('title').title = row.title;
  $('context').textContent = row.app + ' / ' + (row.story || sayGroup(row.group));
  $('context').title = $('context').textContent;
}

// The phone goes along an arrow without starting again.
let live = {};
async function goOn(row, link) {
  const mine = live;
  clearTimeout(advance);
  phase('loading', 'Going on…');
  mine.row = row;
  nameView(row);
  tools.moved(row);
  flowPanel.opened(row);
  board.select(row);
  inspector.opened(row);
  details.opened(row);
  const { done, since } = await replay(mine.iframe, link.steps, { quick: true });
  if (live !== mine || mine.row !== row) return;
  if (!done) return open(row);
  await still(mine.iframe, { since });
  if (live === mine && mine.row === row) settled(row);
}
// Someone pressed the control that an arrow starts from, so the phone is about
// to be at the next screen.
function watchArrow({ clientX: x, clientY: y, target }) {
  const mine = live;
  if (mine.touched || mine.row !== selected || state.dataset.phase !== 'ready') return false;
  const doc = target.ownerDocument;
  const link = selected.links?.find(({ steps }) => {
    const box =
      steps.filter((step) => step.do !== 'see').length === 1 &&
      steps[0].do === 'tap' &&
      steps[0].name &&
      find(doc, { nth: 0, ...steps[0] })?.box;
    return box && x >= box[0] && x <= box[0] + box[2] && y >= box[1] && y <= box[1] + box[3];
  });
  const next = link && catalogue.find(({ id }) => id === link.to);
  if (!next) return false;
  doc.addEventListener(
    'pointerup',
    (event) => {
      if (Math.hypot(event.clientX - x, event.clientY - y) > 10) return (mine.touched = true);
      setTimeout(() => {
        if (live !== mine || mine.row !== selected) return;
        mine.row = selected = next;
        if (filtered.includes(next)) highlight(true);
        history.pushState(null, '', '#' + next.id);
        nameView(next);
        tools.moved(next);
        flowPanel.opened(next);
        board.select(next);
        inspector.opened(next);
        details.opened(next);
        inspector.changed();
      }, 500);
    },
    { capture: true, once: true },
  );
  return true;
}
function navigate(row, mode = 'push') {
  if (!row) return;
  apk.preview();
  const link =
    live.row === selected &&
    !live.touched &&
    live.iframe?.isConnected &&
    state.dataset.phase === 'ready' &&
    selected?.links?.find(({ to }) => to === row.id);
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
  return link?.steps?.length ? goOn(row, link) : opened(row);
}
// Does the link lead where it says? The phone goes there both ways.
async function tryLink({ from, to, steps }) {
  const [first, last] = [from, to].map((id) => catalogue.find((row) => row.id === id));
  pause();
  if (selected === first) await opened(first);
  else await navigate(first);
  const mine = live;
  if (mine.row !== first || state.dataset.phase !== 'ready') return 'The first screen did not open.';
  const { done, problem } = await replay(mine.iframe, steps, { quick: true });
  if (live !== mine) return 'Stopped.';
  mine.touched = true;
  if (!done) return problem;
  await new Promise((next) => setTimeout(next, 900));
  if (live !== mine) return 'Stopped.';
  const there = signature(describe(mine.iframe.contentDocument));
  await navigate(last);
  if (live.row !== last || state.dataset.phase !== 'ready') return `“${last.title}” did not open.`;
  const alike = similarity(there, signature(describe(live.iframe.contentDocument)));
  return alike > 0.55
    ? 'It works.'
    : `The steps work, but they end on another screen, ${Math.round(alike * 100)}% like “${last.title}”.`;
}
// Until the view is there, or something else opened.
function opened(row) {
  open(row, undefined, false);
  const mine = live;
  return new Promise((done) => {
    const look = setInterval(() => {
      if (live === mine && state.dataset.phase === 'loading') return;
      clearInterval(look);
      done();
    }, 100);
  });
}
function followHash() {
  pause();
  const [name, recording] = location.hash.slice(1).split('?replay=');
  const id = name.replace(/^live=/, '');
  const row = catalogue.find((item) => item.id === id);
  navigate(row || catalogue.find((item) => item.id === 'explore'), 'replace');
  if (row && recording) tools.load(recording, row);
  if (id && !row)
    tell(
      id.startsWith('instant-v-')
        ? 'This version of the code is only in the browser where it was pasted.'
        : 'This link does not match a public view. Showing PGMaps Explore.',
    );
}
const pointed = (event) => {
  const link = event.target.closest('a[data-id],#prev,#next');
  const step = { prev: -1, next: 1 }[link?.id];
  shelf.hint(step ? filtered[currentIndex + step] : filtered.find(({ id }) => id === link?.dataset.id));
};
for (const el of [menu, $('prev'), $('next')]) el.addEventListener('pointerover', pointed);
menu.onclick = (event) => {
  const link = event.target.closest('a');
  if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  pause();
  navigate(filtered.find((r) => r.id === link.dataset.id));
  closeMenu();
};
// A list action always belongs to the selected preview, never the guest.
$('library').addEventListener(
  'click',
  (event) => {
    if (event.target.closest('#lens,#mode,#open-settings')) apk.preview();
  },
  true,
);
$('clear').onclick = () => {
  pause();
  search.value = group.value = '';
  filter(true);
  search.focus();
};
search.oninput = group.onchange = () => {
  pause();
  if (inspector.lens !== 'screens') inspector.choose('screens');
  filter();
  board.start();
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
const preferences = createPreferences({
  saved,
  pictures,
  touches: {
    get on() {
      return feedback.enabled;
    },
    set on(on) {
      feedback.enabled = on;
      saved('touches', on ? 'show' : 'hide');
    },
  },
  frame: shot.frame,
  changed(name) {
    if (name === 'phone-start') keepPhone();
    if (name === 'lines') board.refresh();
  },
  move: {
    rows: () => catalogue,
    app: () => selected?.app,
    shipped: () => siteFlows,
    changed() {
      notes.load();
      rowsChanged();
    },
  },
  kept: [
    { name: 'Notes', count: async () => notes.count, remove: () => notes.clear() },
    {
      name: 'Links between screens',
      count: async () => savedLinks().length,
      remove() {
        saveLinks([]);
        rowsChanged();
      },
    },
    {
      name: 'Apps from GitHub',
      count: async () => {
        try {
          return JSON.parse(saved('github-recent'))?.length || 0;
        } catch {
          return 0;
        }
      },
      async remove() {
        localStorage.removeItem('apppath-github-recent');
        await globalThis.caches?.delete('apppath-github');
      },
    },
    {
      name: 'Workflows',
      count: async () => ownFlows().length,
      remove() {
        for (const { name } of ownFlows()) removeFlow(name);
        rowsChanged();
      },
    },
    {
      name: 'Versions of screens',
      count: async () => savedVersions().length,
      remove() {
        removeVersions(() => true);
        rowsChanged();
      },
    },
    {
      name: 'Runs',
      count: async () => (await listRuns()).length,
      remove: async () => Promise.all((await listRuns()).map(({ id }) => removeRun(id))),
    },
  ],
});
const agentPanel = createAgentPanel({
  local,
  tell,
  tab: $('tab-agent'),
  openTab: panel.show,
  openSettings: preferences.open,
  watch: () => tools.watchNow(),
  watching: () => tools.watching,
});
$('open-settings').onclick = () => {
  closeMenu();
  preferences.open();
};
nameKeys();
document.addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open],:popover-open') || e.metaKey || e.ctrlKey || e.altKey) return;
  if (apk.active) {
    if (e.key === 'Escape') apk.preview();
    return;
  }
  const inMenu = document.body.classList.contains('menu');
  if (e.key === 'Escape' && inMenu) return closeMenu();
  if (e.target.closest('input:not([type=checkbox]),select,textarea,[contenteditable=true]')) {
    if (e.key === 'Enter' && e.target === search && filtered.length) {
      e.preventDefault();
      navigate(filtered[0]);
      closeMenu();
    }
    return;
  }
  if (inMenu && e.key !== '/') return;
  const known = pressKey(e.key, {
    map: board.on,
    acts: {
      search() {
        showMenu(true);
        search.focus();
      },
      map: () => showBoard(!board.on),
      tab: (key) => panel.pick(Number(key)),
      keys: () => preferences.open('keys'),
      code: () => globalThis.appPathWorkspace?.turn(),
    },
  });
  // Otherwise Firefox opens its own search for a slash.
  if (known && e.key === '/') e.preventDefault();
});
try {
  const res = await fetch('./lab/views/catalogue.json');
  if (!res.ok) throw Error('Catalogue unavailable');
  shipped = await res.json();
  // A site without workflows still has its views.
  const text = await fetch('./lab/board/flows.txt')
    .then((response) => (response.ok ? response.text() : ''))
    .catch(() => '');
  if (text) [siteFlows, siteLinks] = [readFlows(text).flows, readLinks(text).links];
  catalogue = allRows();
  for (const row of catalogue) {
    if (
      !/^lab\/(?:pgmaps-uikit|tcger-ios|tcger-uikit|tcger-android|instant|phone)\/\?/.test(row.url) ||
      !/^[\w-]+$/.test(row.id)
    )
      throw Error('Invalid preview');
    addKey(row);
  }
  // Only a site with the Android build has its button.
  appMenu.show(catalogue);
  const asked = location.hash.length > 1;
  const section = new URLSearchParams(location.search).get('section');
  followHash();
  if (section && asked && selected?.group === section) {
    group.value = section;
    filter(true);
  }
  if (selected?.app === 'Android' && new URLSearchParams(location.search).get('source') === '1')
    $('compose-open').click();
  // Without a view in the address, the app's map is the first thing to see.
  const wanted = new URLSearchParams(location.search).get('board');
  if (wanted === '1') showBoard(true);
  else if (wanted !== '0' && !asked && !small.matches && preferences.choice('front') !== 'phone') {
    if (preferences.choice('front') === 'tree' && treeRows().length) $('board-tree').click();
    else showBoard(true);
  }
  // What is known about each screen comes once the first one is open.
  setTimeout(() => inspector.ready().then(details.draw), 1500);
  addEventListener('hashchange', followHash);
} catch {
  pause();
  phase('manual', 'Offline');
  $('title').textContent = 'Views unavailable';
  tell('Reload AppPath with an internet connection.', 0);
}
