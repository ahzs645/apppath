// One view in several settings at once. What is done on one phone is done on
// the others too.
import { isVisible } from '../views/ready.js';
import { galleryPrograms, programOf } from '../views/programs.js';
import { createRecorder, perform } from '../views/recorder.js';
import { deviceOf } from '../views/devices.js';
import { savedVersions } from '../board/versions.js';
import { createFold, foldShape, postureOf, usesCover } from '../views/fold.js';
import {
  describeSettings,
  fitsApp,
  phoneAddress,
  phoneSize,
  readSettings,
  usual,
  usualFor,
  writeSettings,
} from '../views/settings.js';

const $ = (id) => document.getElementById(id);
// Each phone is a whole app with a map or a Swift runtime of its own.
const most = 6;
const options = {
  light: ['Light', { scheme: 'light' }],
  dark: ['Dark', { scheme: 'dark' }],
  XS: ['Smallest text', { text: 'XS' }],
  XXXL: ['Large text', { text: 'XXXL' }],
  AXL: ['Accessibility text', { text: 'AXL' }],
  motion: ['Reduce Motion', { motion: 'reduce' }],
  se: ['iPhone SE', { device: 'se' }],
  max: ['iPhone 17 Pro Max', { device: '17-pro-max' }],
  cover: ['iPhone Duo, closed', { device: 'duo', hinge: 0 }],
  folded: ['iPhone Duo, partly open', { device: 'duo', hinge: 120 }],
  inner: ['iPhone Duo, open', { device: 'duo', hinge: 180 }],
  german: ['German', { locale: 'de-DE' }],
  rtl: ['Right to left', { locale: 'rtl' }],
  landscape: ['Landscape', { turn: 'landscape' }],
  contrast: ['Increase Contrast', { contrast: 'more' }],
  solid: ['Reduce Transparency', { transparency: 'reduce' }],
  tinted: ['Tinted glass', { glass: 'tinted' }],
  deutan: ['No green cones', { filter: 'deutan' }],
  grey: ['Greyscale', { filter: 'grey' }],
  offline: ['Offline', { offline: true }],
};
// An Android phone has fewer of them.
const forAndroid = {
  light: options.light,
  dark: options.dark,
  XS: ['Smallest text', { text: 'S' }],
  XXXL: options.XXXL,
  AXL: options.AXL,
  motion: ['Remove animations', { motion: 'reduce' }],
  short: ['Short phone', { device: 'android-short' }],
  large: ['Large phone', { device: 'android-large' }],
  cover: ['Foldable, closed', { device: 'android-cover' }],
  inner: ['Foldable, open', { device: 'android-inner' }],
  tablet: ['Tablet', { device: 'android-tablet' }],
  german: options.german,
  rtl: options.rtl,
  landscape: options.landscape,
  deutan: options.deutan,
  grey: options.grey,
};
const optionsOf = ({ app }) => (app === 'Android' ? forAndroid : options);
// Versions of the screen's code that the viewer keeps in this browser.
options.now = ['Now', {}];
for (const { key, name } of savedVersions()) options['v-' + key] = [name, {}, key];
// On your own computer: your files beside the last commit.
const code = globalThis.appPathCode;
if (code) {
  options.files = ['Your files', {}];
  options.commit = ['Last commit', {}, undefined, 'commit'];
}
const prepare = galleryPrograms();
const query = new URLSearchParams(location.search);
const base = readSettings(query);
let chosen = (query.get('set') || 'light,dark,XXXL').split(',');
// The other kind of phone has other choices, and another usual phone.
function choose(next) {
  row = next;
  chosen = chosen.filter((key) => Object.hasOwn(optionsOf(row), key)).slice(0, most);
  if (!chosen.length) chosen = ['light', 'dark'];
  if (!fitsApp(base.device, row)) base.device = usualFor(row);
}
let phones = [],
  row,
  turn = 0,
  toast;
function tell(text) {
  clearTimeout(toast);
  $('message').textContent = text;
  toast = setTimeout(() => ($('message').textContent = ''), 4500);
}

function createPhone(key) {
  const options = optionsOf(row);
  const settings = { ...base, ...options[key][1] };
  const [width, height] = phoneSize(settings);
  const figure = document.createElement('figure');
  figure.dataset.variant = key;
  figure.style.setProperty('--phone-w', width);
  figure.style.setProperty('--phone-h', height);
  figure.style.setProperty('--corner', Math.max(5, deviceOf(settings.device).corner));
  figure.innerHTML = '<figcaption></figcaption><div class="frame"><div class="device"></div></div>';
  const model = deviceOf(settings.device);
  const turned = settings.turn === 'landscape';
  // Laid flat, because this page is for looking at the whole screen.
  const { hinge } = settings;
  const angle = usesCover(hinge) ? 0 : postureOf(hinge) === 'open' ? 180 : hinge;
  const shape = model.screens && foldShape(model, angle && 180, turned);
  if (shape) {
    // Room for the whole phone, which is larger than its screen.
    const { bounds, at } = shape;
    figure.dataset.folds = '';
    for (const [name, value] of Object.entries({
      'body-w': bounds.width,
      'body-h': bounds.height,
      'body-x': at[0] - bounds.left,
      'body-y': at[1] - bounds.top,
    }))
      figure.style.setProperty('--' + name, value);
  }
  const state = document.createElement('span');
  state.textContent = 'Waiting';
  const others = describeSettings({
    ...settings,
    // The usual phone of each kind needs no name.
    ...(settings.device === usualFor(row) && { device: usual.device }),
    ...Object.fromEntries(Object.keys(options[key][1]).map((name) => [name, usual[name]])),
  });
  figure.firstChild.append(options[key][0] + (others === 'Usual settings' ? '' : ' · ' + others), state);
  const frame = document.createElement('iframe');
  frame.title = row.title + ' · ' + describeSettings(settings);
  figure.querySelector('.device').append(frame);
  frame.appPathReload = () => {
    prepare.forget(programOf(row));
    open();
  };
  const [frameBox, glass] = [figure.querySelector('.frame'), figure.querySelector('.device')];
  const fold = shape && createFold(frameBox, glass);
  const phone = {
    key,
    size: shape ? [shape.bounds.width, shape.bounds.height] : [width, height],
    draw: (scale) => fold?.draw(model, angle, turned, scale, { flat: true }),
    figure,
    frame,
    queue: Promise.resolve(),
    waiting: undefined,
  };

  // Follow this phone. Scrolling and typing come as a run of steps, of which
  // the last one is enough.
  let latest, timer;
  const flush = () => {
    clearTimeout(timer);
    if (latest) repeat(phone, latest);
    latest = undefined;
  };
  const recorder = createRecorder((step, replaces) => {
    if (!replaces) flush();
    if (step.do === 'scroll' || step.do === 'type') {
      latest = step;
      clearTimeout(timer);
      timer = setTimeout(flush, 160);
    } else repeat(phone, step);
  });

  phone.open = (isCurrent) =>
    new Promise((done) => {
      state.textContent = 'Opening…';
      prepare(frame, programOf(row));
      const { url } = row;
      const [, , version, code] = options[key];
      frame.src = phoneAddress(
        { url: version ? url + '&version=' + version : url, code },
        settings,
        query.get('renderer'),
        new URL('../../', location.href),
      );
      const started = Date.now();
      let seen;
      const wait = setInterval(() => {
        if (!isCurrent()) return finish('');
        const doc = frame.contentDocument;
        if (!doc?.documentElement || doc.URL === 'about:blank') return;
        if (doc !== seen && frame.contentWindow.AppPathDevice) {
          seen = doc;
          recorder.start();
          recorder.attach(frame);
        }
        // A phone without a connection never shows its map.
        const progress = isVisible(doc, row);
        if (progress === 'ready') finish('ready', 'Live');
        else if (progress === 'manual' || Date.now() - started > (settings.offline ? 9000 : 120000))
          finish('manual', settings.offline ? 'Offline' : 'Check view');
      }, 200);
      function finish(result, text) {
        clearInterval(wait);
        figure.dataset.state = result;
        if (text) state.textContent = text;
        done();
      }
    });
  return phone;
}

function repeat(from, step) {
  if (!$('together').checked || step.secret) return;
  for (const phone of phones) {
    if (phone === from || !phone.figure.dataset.state) continue;
    phone.queue = phone.queue.then(async () => {
      const problem = await perform(phone.frame, step, { patience: 3000 });
      if (problem) tell(optionsOf(row)[phone.key][0] + ': ' + problem);
    });
  }
}

function fit() {
  const columns = matchMedia('(max-width:750px)').matches ? 1 : Math.min(phones.length, 4);
  const widest = Math.max(402, ...phones.map(({ size: [w, h] }) => Math.min(w, h)));
  const room = ($('phones').clientWidth - 40 - 30 * (columns - 1)) / columns;
  const scale = Math.max(
    0.45,
    Math.min(1, room / widest, (innerHeight - document.querySelector('header').offsetHeight - 85) / 874),
  );
  $('phones').style.setProperty('--scale', scale);
  for (const phone of phones) phone.draw(scale);
}
addEventListener('resize', fit);

async function open() {
  const mine = ++turn;
  const isCurrent = () => mine === turn;
  const address = new URLSearchParams({ view: row.id, set: chosen.join(',') });
  writeSettings(address, base);
  if (query.get('renderer') === 'skia') address.set('renderer', 'skia');
  history.replaceState(null, '', '?' + address);
  document.title = row.title + ' side by side · AppPath';
  const viewer = new URLSearchParams();
  writeSettings(viewer, base);
  $('back').href = '../../AppPath-Views.html' + (viewer.size ? '?' + viewer : '') + '#' + row.id;
  $('view').value = row.id;
  $('set').replaceChildren(
    ...Object.entries(optionsOf(row)).map(([key, [label]]) => {
      const button = document.createElement('button');
      button.textContent = label;
      button.value = key;
      button.setAttribute('aria-pressed', String(chosen.includes(key)));
      return button;
    }),
  );
  phones = chosen.map(createPhone);
  $('phones').replaceChildren(...phones.map(({ figure }) => figure));
  fit();
  // Two at a time, so that the first ones appear soon.
  const next = [...phones];
  const work = async () => {
    while (next.length && isCurrent()) await next.shift().open(isCurrent);
  };
  await Promise.all([work(), work()]);
}
$('set').onclick = ({ target }) => {
  if (!target.value) return;
  if (chosen.includes(target.value)) {
    if (chosen.length === 1) return tell('Keep at least one phone.');
    chosen = chosen.filter((key) => key !== target.value);
  } else {
    if (chosen.length >= most) return tell('Six phones is the most this page runs at once.');
    chosen = Object.keys(optionsOf(row)).filter((key) => chosen.includes(key) || key === target.value);
  }
  open();
  $('set').querySelector(`[value="${target.value}"]`).focus();
};
$('restart').onclick = open;

const response = await fetch('../views/catalogue.json').catch(() => undefined);
if (!response?.ok) tell('The list of views could not be loaded. Reload the page.');
else {
  // The long ride downloads its own simulator and needs a phone to itself.
  const rows = (await response.json()).filter(({ id }) => !id.startsWith('ski-last-spike'));
  const groups = Map.groupBy ? Map.groupBy(rows, (r) => r.app + ' · ' + r.group) : new Map([['Views', rows]]);
  for (const [label, list] of groups) {
    const group = document.createElement('optgroup');
    group.label = label;
    group.append(...list.map(({ id, title }) => new Option(title, id)));
    $('view').append(group);
  }
  const find = (id) => rows.find((item) => item.id === id);
  choose(find(query.get('view')) || find('explore'));
  $('view').onchange = () => {
    choose(find($('view').value));
    open();
  };
  open();
}
