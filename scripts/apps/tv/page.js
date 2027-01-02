// A TV with its remote, or a watch with its crown, and an app on it.
//   ?on=tv | watch   ?device=watch-46   ?scheme=dark | light   ?app=/address of a project
//   ?text=xxLarge   ?locale=ar | fr-FR | rtl   ?bold=1 and the rest of settings.js
//   ?symbols=material   ?fonts=material, the names of packs
//   ?look=3d   ?sample=wodrounds   ?source=/address of Swift files   ?view=TrailView
import { locales } from '../views/devices.js';
import { createRemote } from './remote.js';
import { onHome, ours } from './ours.js';
import { samples as fromGitHub } from './samples.js';
import { screens } from './screens.js';
import { paintFilter } from '../controls/colours.js';
import { createPacksPanel } from '../packs/panel.js';
import { createSettingsPanel, readSettings, settingNames } from './settings.js';
import { noPack, openSwift, textSizes } from './swift.js';

const query = new URLSearchParams(location.search);
/** Writes a choice into the address, or takes it out. */
const put = (name, value) => (value ? query.set(name, value) : query.delete(name));
const $ = (selector) => document.querySelector(selector);
const page = document.documentElement;
// Only an address of this site: another one could run a script here.
const inHere = (name) => {
  const url = query.has(name) && URL.parse(query.get(name), location.href);
  return url && url.origin === location.origin ? url.href : undefined;
};
const app = inHere('app');
const samples = { ...ours, ...fromGitHub };
let on = query.get('on') === 'watch' && !app ? 'watch' : 'tv';
const known = !app && !query.has('source') && query.get('sample');
const sample = known && Object.hasOwn(samples, known) ? known : undefined;
// An app that is for one of the two opens there.
if (sample && !samples[sample][on]) on = on === 'tv' ? 'watch' : 'tv';
const named = query.get('device');
const id =
  named?.startsWith(on === 'tv' ? 'apple-tv' : 'watch') && screens[named]
    ? named
    : on === 'tv'
      ? 'apple-tv'
      : 'watch-46';
const device = screens[id];
page.dataset.on = on;
page.style.setProperty('--corner', device.corner + 'px');
for (const link of document.querySelectorAll('nav a')) {
  if (link.dataset.on === on) link.setAttribute('aria-current', 'page');
  const next = new URLSearchParams(query);
  next.set('on', link.dataset.on);
  next.delete('device');
  // Another app, when this one is not for that screen.
  if (sample && !samples[sample][link.dataset.on]) next.delete('sample');
  link.search = next;
}
// A React Native TV app has no watch.
document.querySelector('nav').hidden = !!app;

const stage = $('#stage');
const glass = $('#glass');
const [width, height] = device.size;
Object.assign(glass.style, { width: width + 'px', height: height + 'px' });
function fit() {
  const { clientWidth, clientHeight } = stage;
  const most = on === 'tv' ? 1 : 2;
  // Less room around it on a small screen.
  const around = Math.min(device.around, Math.min(clientWidth, clientHeight) * 0.25);
  const scale = Math.min(most, (clientWidth - around) / width, (clientHeight - around) / height);
  stage.style.setProperty('--scale', Math.max(0.1, scale));
  stage.style.setProperty('--width', width * scale + 'px');
  stage.style.setProperty('--height', height * scale + 'px');
}
new ResizeObserver(fit).observe(stage);
fit();

const status = $('#status');
const say = (text, wrong) => {
  status.textContent = text;
  status.toggleAttribute('data-wrong', !!wrong);
};

/** A React Native project in a frame. Its own page has the focus and hears the remote. */
async function openProject() {
  const frame = document.createElement('iframe');
  frame.title = 'TV app';
  Object.assign(frame, { width, height, src: app });
  glass.append(frame);
  await new Promise((done) => frame.addEventListener('load', done, { once: true }));
  remote.listen(frame.contentWindow);
  frame.addEventListener('load', () => remote.listen(frame.contentWindow));
  return { press: (name) => frame.contentWindow.appPathTV?.press(name) };
}

let shown, solid;
const presses = [];
const remote = createRemote(
  (name) => {
    presses.push(name);
    page.dataset.pressed = name;
    if (name === 'home') toHome();
    else shown?.press(name);
  },
  (key) => !!shown?.type?.(key),
);
window.appPathTV = {
  presses,
  press: (name) => (remote.down(name), remote.up(name)),
  state: () => shown?.state?.(),
  view: () => solid?.view,
};
remote.listen(window);
for (const button of document.querySelectorAll('[data-press]')) {
  const name = button.dataset.press;
  button.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    remote.down(name);
  });
  for (const kind of ['pointerup', 'pointercancel']) button.addEventListener(kind, () => remote.up(name));
  // A screen reader presses without a pointer.
  button.addEventListener('click', (event) => event.detail === 0 && (remote.down(name), remote.up(name)));
}

const apps = $('#app');
async function fillApps() {
  const local = await fetch('./apps.json').then(
    (answer) => (answer.ok ? answer.json() : []),
    () => [],
  );
  const group = (name, rows) => {
    if (!rows.length) return;
    const list = apps.appendChild(document.createElement('optgroup'));
    list.label = name;
    for (const [text, value] of rows) list.append(new Option(text, value));
  };
  const rows = (on) =>
    Object.entries(samples)
      .filter(([, one]) => one[on])
      .map(([id, { name }]) => [name, `?on=${on}&sample=${id}`]);
  const projects = local.map(({ name, address }) => [name, '?app=' + encodeURIComponent(address)]);
  group('TV', [['Trails, by AppPath', '?on=tv'], ...rows('tv'), ...projects]);
  group('Watch', [['Trails, by AppPath', '?on=watch'], ...rows('watch')]);
  const here = app
    ? '?app=' + encodeURIComponent(query.get('app'))
    : `?on=${on}${sample ? '&sample=' + sample : ''}`;
  // A file or a project of your own is not in the list.
  if (query.has('source') || ![...apps.options].some(({ value }) => value === here))
    apps.prepend(new Option('Your app', here));
  apps.value = here;
  if (query.has('source')) apps.selectedIndex = 0;
}
apps.addEventListener('change', () => openApp(apps.value));
/** Another app, on the same TV: what you chose in the settings stays. */
function openApp(address) {
  const next = new URLSearchParams(address);
  for (const name of ['scheme', 'locale', 'symbols', 'fonts', ...settingNames])
    if (query.get(name)) next.set(name, query.get(name));
  location.search = next;
}
fillApps();
// A TV has a Home Screen, unless the page shows a project of your own.
const hasHome = on === 'tv' && !app && !query.has('source');
$('[data-press=home]').hidden = !hasHome;
function toHome() {
  if (!hasHome) return;
  if (sample === 'home') return shown?.press('menu');
  const here = sample ?? 'trails';
  openApp('?on=tv&sample=home&from=' + here);
}
const openFromHome = (id) => openApp(id === 'trails' ? '?on=tv' : '?on=tv&sample=' + id);
if (samples[sample]?.repo) {
  const { name, about, repo, commit, licence, lacks } = samples[sample];
  const link = $('#from a');
  link.textContent = name;
  link.href = `https://github.com/${repo}/tree/${commit}`;
  $('#from span').textContent = `: ${about}. By ${repo.split('/')[0]}, licence ${licence}. Without ${lacks}.`;
  $('#from').hidden = false;
}

const choose = $('#device');
for (const [key, { name }] of Object.entries(screens))
  if (key.startsWith(on === 'tv' ? 'apple' : 'watch')) choose.append(new Option(name, key));
choose.value = id;
choose.hidden = choose.options.length < 2;
const go = (name, value) => {
  put(name, value);
  location.search = query;
};
/** A list whose first row is the usual one. Gives the value that the address asks for. */
function chooser(name, first, rows) {
  const list = $('#' + name);
  list.append(
    new Option(first, ''),
    ...Object.entries(rows).map(([value, label]) => new Option(label, value)),
  );
  list.value = Object.hasOwn(rows, query.get(name) ?? '') ? query.get(name) : '';
  list.hidden = false;
  list.addEventListener('change', () => go(name, list.value));
  return list.value;
}
// A TV has its text sizes in the settings. A React Native project has its own language.
const text = on === 'watch' ? chooser('text', 'Usual text', textSizes) : '';
const locale = app ? '' : chooser('locale', 'English (US)', locales);
choose.addEventListener('change', () => go('device', choose.value));
let scheme;
const light = $('#light');
// A watch is always dark.
light.hidden = on === 'watch' || !!app;
function setScheme(next) {
  scheme = next === 'light' ? 'light' : 'dark';
  light.textContent = scheme === 'dark' ? 'Light' : 'Dark';
  if (!shown) return;
  put('scheme', scheme === 'light' && scheme);
  history.replaceState(null, '', '?' + query);
  shown.set?.(settings, scheme);
}
setScheme(query.get('scheme'));
light.addEventListener('click', () => setScheme(scheme === 'dark' ? 'light' : 'dark'));

// These change while the app runs. A React Native project draws its own, and has only the colours.
const settings = { ...readSettings(query), ...(on === 'watch' && { text }) };
const paint = () => paintFilter(document, settings.filter || 'none', glass);
paint();
const without = app ? settingNames.filter((name) => name !== 'filter') : on === 'watch' ? ['text'] : [];
$('#settings').prepend(
  createSettingsPanel({
    chosen: settings,
    without,
    change,
  }),
);
/** Another setting, from the panel or from the Settings on the TV. */
function change(name, value) {
  settings[name] = value;
  put(name, value);
  history.replaceState(null, '', '?' + query);
  if (name === 'filter') paint();
  else shown?.set?.(settings, scheme);
  // The other place shows it too.
  const row = $(`#settings .rows [name=${name}]`);
  if (row?.type === 'checkbox') row.checked = !!value;
  else if (row) row.value = value;
}
/** What AppPath's own app on the TV asks for: `apppath:bold=1`. No other app is heard. */
function follow(link) {
  const [, name, value] = /^apppath:(\w+)=([\w/-]*)$/.exec(link) ?? [];
  if (!name || !Object.hasOwn(ours, sample ?? '')) return;
  if (name === 'open' && sample === 'home') return openFromHome(value);
  // A TV starts again in another language.
  if (name === 'locale') go(name, value);
  else if (name === 'scheme') setScheme(value);
  else if (settingNames.includes(name))
    change(name, readSettings(new URLSearchParams({ [name]: value }))[name]);
}
// Symbols and letters too. A React Native project draws its own.
const packsChosen = { symbols: query.get('symbols') ?? '', fonts: query.get('fonts') ?? '' };
if (app) $('[data-packs]').remove();
else
  $('#settings').append(
    createPacksPanel({
      chosen: packsChosen,
      async change(next) {
        Object.assign(packsChosen, next);
        for (const [name, id] of Object.entries(packsChosen)) put(name, id);
        history.replaceState(null, '', '?' + query);
        if (!(await shown?.use?.(packsChosen))) say(noPack, true);
        else say('');
      },
    }),
  );

// A TV can hide the edges of a picture. What matters stays inside this line.
$('#safe').addEventListener('click', ({ currentTarget: button }) => {
  const shows = button.getAttribute('aria-pressed') !== 'true';
  button.setAttribute('aria-pressed', shows);
  $('#edge').hidden = !shows;
});

// The TV or the watch as a solid. Its drawing code loads when it is first asked for.
const button = $('#solid');
async function showSolid(shows, sudden) {
  button.setAttribute('aria-pressed', shows);
  $('#looks').hidden = !shows;
  $('#safe').hidden = shows;
  query[shows ? 'set' : 'delete']('look', '3d');
  history.replaceState(null, '', '?' + query);
  if (!shows) {
    solid?.remove();
    solid = undefined;
    return;
  }
  try {
    const { createSolid } = await import('./solid.js');
    // It was turned off while the code loaded, or asked for twice.
    if (button.getAttribute('aria-pressed') !== 'true' || solid) return;
    $('#edge').hidden = true;
    $('#safe').setAttribute('aria-pressed', false);
    const made = await createSolid({
      stage,
      glass,
      device,
      id,
      reduced: () => matchMedia('(prefers-reduced-motion: reduce)').matches,
      turn: (by) => shown?.turn?.(by),
    });
    if (button.getAttribute('aria-pressed') !== 'true' || solid) return made.remove();
    solid = made;
    if (shown && 'spin' in shown) shown.spin = solid.spin;
    solid.look('front', true);
    solid.look('angle', sudden);
    page.dataset.solid = 'ready';
  } catch (error) {
    console.error(error);
    await showSolid(false);
    say('This browser could not draw it in 3D', true);
  }
}
button.addEventListener('click', () => showSolid(button.getAttribute('aria-pressed') !== 'true'));
for (const one of document.querySelectorAll('[data-look]'))
  one.addEventListener('click', () => solid?.look(one.dataset.look));

// `npm run tv` says when a Swift file changed.
if (query.has('source')) new EventSource('/swift/changes').onmessage = () => location.reload();

try {
  shown = await (app
    ? openProject()
    : openSwift({
        glass,
        placed: (x, y) => solid?.place(x, y),
        on,
        id,
        device,
        scheme: on === 'watch' ? 'dark' : scheme,
        settings,
        locale,
        crown: $('#crown'),
        address: inHere('source'),
        sample,
        follow,
        leave: toHome,
        from: onHome.some(([id]) => id === query.get('from')) ? query.get('from') : undefined,
        told: (done, all) => say(`Reading from GitHub… ${done} of ${all}`),
        view: query.get('view'),
        symbols: query.get('symbols'),
        fonts: query.get('fonts'),
      }));
  say(shown.warning ?? '', shown.warning);
  if (query.get('look') === '3d') await showSolid(true, true);
  page.dataset.screen = 'ready';
} catch (error) {
  say(error.message, true);
  console.error(error);
}
