// The App map: what the crawler found of an app, drawn with the viewer's own
// map, list and panel. While `npm run atlas -- --watch` serves it, it also shows
// the crawl at work.
import { createBoard } from '../board/board.js';
import { createPanel } from '../views/panel.js';
import { find, readScreen, tap } from './screen.js';
import { createSteer } from './steer.js';

const $ = (id) => document.getElementById(id);
const make = (tag, props = {}, ...inside) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...inside.filter((one) => one !== undefined));
  return el;
};
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const small = matchMedia('(max-width: 750px)');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const start = new URLSearchParams(location.search);
// Set while the crawler serves this page.
const watching = document.documentElement.dataset.watch === 'true';

function saved(key, value) {
  const name = 'apppath-atlas-' + key;
  try {
    if (value === undefined) return localStorage.getItem(name);
    localStorage.setItem(name, value);
  } catch {
    // It lasts until the page is closed.
  }
}
if (watching || start.has('crawler')) {
  saved('tab', 'crawler');
  if (!small.matches) saved('details', 'show');
}

let map = { screens: [], links: [], windows: [] },
  size = [402, 874],
  rows = [],
  current,
  steer,
  here = new Set(),
  run = 0;

// The map
const screen = (id) => map.screens.find((item) => item.id === id);
const parent = (item) =>
  map.links.find((link) => link.to === item.id && screen(link.from).path.length === item.path.length - 1) ||
  (item.outside && map.links.find((link) => link.to === item.id));
const steering = () => watching || panel.tab === 'crawler';
const matches = ({ title, items }) => {
  const query = $('search').value.trim().toLowerCase();
  return !query || [title, ...items.map(({ name }) => name)].some((one) => one.toLowerCase().includes(query));
};
// Marks over a screen: whether the plan leaves it out, whether the crawler is
// there, and what is left on it.
function marksOf({ id }) {
  const item = screen(id);
  if (!item) return [];
  const all = [];
  const cut = steering() && steer.isCut(id);
  if (cut || !matches(item)) all.push(make('i', { className: 'lens-mark veil' }));
  if (here.has(id)) all.push(make('i', { className: 'lens-mark here' }));
  if (!steering() || item.outside) return all;
  const { open, left, stop } = steer.count(item);
  const words = cut
    ? 'Left out'
    : [stop && stop + ' blocked', open ? open + ' not tried' : left && left + ' left']
        .filter(Boolean)
        .join(', ');
  if (words) {
    const label = make('span', { className: 'past-name crawl-name', textContent: words });
    if (cut || stop) label.dataset.kind = 'stop';
    all.push(label);
  }
  return all;
}
const panel = createPanel({
  small,
  saved,
  changed() {
    if (!current) return;
    board.resized();
    refresh();
  },
});
const board = createBoard({
  stage: $('stage'),
  pictures: { find: async ({ id }) => ({ src: screen(id)?.picture, exact: true }) },
  settings: {},
  still: () => calm.matches,
  sizeOf: () => size,
  room: () =>
    $('stage').clientWidth -
    (small.matches ? 0 : $('panel-tabs').offsetWidth + (panel.open ? $('details').offsetWidth : 0)),
  // The phone is always in the panel here.
  docked: () => true,
  pins: marksOf,
  startsOf: ({ id }) => {
    const [width, height] = size;
    const starts = {};
    for (const { from, to, box } of map.links) {
      if (from !== id || !box || starts[to]) continue;
      const [x, y, w, h] = box;
      const shown = y + h <= height;
      starts[to] = [
        ((x + w / 2) / width) * 100,
        (Math.min(y + h / 2, height) / height) * 100,
        ...(shown ? [(w / width) * 100, (h / height) * 100] : []),
      ];
    }
    return starts;
  },
  linked() {},
  marked() {},
  moved: ({ z }) => ($('board-zoom').textContent = Math.round(z * 100) + '%'),
  play(row, from) {
    $('along').checked = false;
    show(row.id);
    if (from && small.matches) panel.show('details');
  },
});
$('board-in').onclick = () => board.zoomBy(1.4);
$('board-out').onclick = () => board.zoomBy(1 / 1.4);
$('board-overview').onclick = () => board.overview();

function lay() {
  const first = map.screens[0]?.id;
  rows = map.screens.map((item) => ({
    id: item.id,
    title: item.title,
    group: map.title,
    parentId: item.id === first ? undefined : (parent(item)?.from ?? first),
    links: map.links
      .filter(({ from, to }) => from === item.id && screen(to))
      .map(({ from, to, name }) => ({ from, to, label: `Tap “${name}”` })),
  }));
  board.list(rows);
  if (!board.on) board.open();
}
function drawList() {
  const shown = map.screens.filter(matches);
  $('items').replaceChildren(
    ...shown.map((item) => {
      const link = make(
        'a',
        { href: '?' + new URLSearchParams({ app: map.app, screen: item.id }) },
        make('span', { textContent: item.title }),
      );
      link.toggleAttribute('data-state', !!item.state);
      link.dataset.id = item.id;
      if (item.id === current?.id) link.setAttribute('aria-current', 'page');
      link.onclick = (event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey) return;
        event.preventDefault();
        $('along').checked = false;
        menu(false);
        show(item.id, true);
      };
      return link;
    }),
  );
  const [all, found] = [map.screens.length, shown.length];
  $('count').textContent = found === all ? `${all} screens` : `${found} of ${all}`;
  const { untried = map.untried, skipped, blocked = 0, never = 0 } = map.windows[0] || {};
  $('totals').textContent = [
    untried && untried + ' taps not tried',
    skipped && skipped + ' left',
    blocked + never && blocked + never + ' blocked',
  ]
    .filter(Boolean)
    .join(', ');
}
$('search').oninput = () => {
  drawList();
  board.repin();
};
$('search').onkeydown = ({ key }) => {
  const first = map.screens.find(matches);
  if (key === 'Enter' && first) show(first.id, true);
};

// The panel
const heading = (textContent) => make('h3', { textContent });
const group = (...items) => make('ul', { className: 'group' }, ...items.map((item) => make('li', {}, item)));
const line = (title, note, act) => {
  const inside = [make('span', { textContent: title }), note && make('small', { textContent: note })];
  return act
    ? make('button', { className: 'row', type: 'button', onclick: act }, ...inside)
    : make('div', { className: 'row' }, ...inside);
};
function drawAbout() {
  const { id, path, outside, addresses, items } = current;
  const once = (links, key) =>
    links.filter((link, i) => links.findIndex((one) => one[key] === link[key]) === i);
  const ways = (side, other) =>
    once(
      map.links.filter((link) => link[side] === id && link[other] !== id && screen(link[other])),
      other,
    ).map((link) => line(screen(link[other]).title, `Tap “${link.name}”`, () => show(link[other], true)));
  const [out, into] = [ways('from', 'to'), ways('to', 'from')];
  $('about').replaceChildren(
    ...(path.length
      ? [heading('How to get here'), group(...path.map(({ name }, i) => step(i + 1, `Tap “${name}”`)))]
      : []),
    ...(outside ? [heading('Links that were not opened'), group(...addresses.map((one) => line(one)))] : []),
    ...(out.length ? [heading('Goes to'), group(...out)] : []),
    ...(into.length ? [heading('Comes from'), group(...into)] : []),
    ...(items.length
      ? [
          heading('On this screen'),
          group(
            ...items.map((item, i) => {
              const row = line(item.name || 'No name', item.kind);
              row.onpointerenter = () => light(i, true);
              row.onpointerleave = () => light(i, false);
              return row;
            }),
          ),
        ]
      : []),
  );
}
const step = (number, text) =>
  make(
    'div',
    { className: 'row' },
    make('span', { className: 'number', textContent: String(number) }),
    make('span', { textContent: text }),
  );
const light = (i, on) => $('areas').children[i]?.classList.toggle('on', on);
function drawPhone() {
  const [width, height] = size;
  const wide = width > 700;
  const most = steering() ? (wide ? 260 : 148) : wide ? 298 : 228;
  const device = document.querySelector('.device');
  for (const [name, value] of Object.entries({
    '--w': most + 'px',
    '--h': (most * height) / width + 'px',
    '--phone-w': width + 'px',
    '--phone-h': height + 'px',
    '--scale': most / width,
    '--corner': wide ? '22px' : '56px',
  }))
    device.style.setProperty(name, value);
  $('details-phone').hidden = !current.picture;
  if (current.picture && $('picture').getAttribute('src') !== current.picture)
    $('picture').src = current.picture;
  $('picture').alt = 'Picture of ' + current.title;
  const groups = steering() ? steer.groups(current) : [];
  $('areas').replaceChildren(
    ...current.items.map(({ box: [x, y, w, h] }, i) => {
      const mark = make('i');
      const part = (n, all) => (n / all) * 100 + '%';
      mark.style.cssText = `left:${part(x, width)};top:${part(y, height)};width:${part(w, width)};height:${part(h, height)}`;
      if (groups[i]) mark.dataset.group = groups[i];
      return mark;
    }),
  );
}
// Everything that says something about the open screen or the plan.
function refresh() {
  if (!current) return;
  drawPhone();
  drawAbout();
  steer.draw($('steer'), current, light);
  $('keep').hidden = !steer.changed;
  board.repin();
}
function show(id, fly) {
  const next = screen(id);
  if (!next) return;
  if (next.id !== current?.id) {
    stop();
    $('details-body').scrollTop = $('tools').scrollTop = 0;
  }
  current = next;
  const row = rows.find((one) => one.id === id);
  board.select(row);
  if (fly) board.goTo(id);
  $('title').textContent = $('details-title').textContent = current.title;
  $('context').textContent = map.title;
  $('details-note').textContent = current.outside
    ? 'Outside the app'
    : current.path.length
      ? `${current.path.length} ${current.path.length === 1 ? 'tap' : 'taps'} from the first screen`
      : 'The first screen';
  $('live').hidden = watching || !!current.outside;
  for (const link of $('items').children) {
    if (link.dataset.id === id) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  $('items').querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
  refresh();
  if (watching) return;
  const url = new URL(location.href);
  url.search = new URLSearchParams({ app: map.app, screen: id, ...(steering() && { crawler: 1 }) });
  history.replaceState(null, '', url);
}

// Start the real app and repeat the recorded taps.
function stop() {
  run++;
  document.querySelector('#phone iframe')?.remove();
  $('live').textContent = 'Open it live';
  $('state').textContent = '';
}
async function live() {
  stop();
  const mine = run,
    target = current;
  $('live').textContent = 'Show the picture';
  const frame = make('iframe', { title: map.title + ', running', src: '../../' + map.url });
  $('phone').append(frame);
  $('state').textContent = 'Starting ' + map.title + '…';
  const wait = async (ready) => {
    for (let i = 0; i < 150; i++) {
      if (run !== mine) return false;
      const doc = frame.contentDocument;
      if (doc?.readyState === 'complete' && ready(doc)) return true;
      await pause(200);
    }
    return false;
  };
  const started = await wait(
    (doc) =>
      !doc.getElementById('status') &&
      doc.documentElement.dataset.shortcut !== 'opening' &&
      (!doc.documentElement.dataset.instant || doc.documentElement.dataset.instant === 'ready') &&
      readScreen(doc).length > (map.kind === 'web' ? 0 : 3),
  );
  for (const step of started ? target.path : []) {
    if (!(await wait((doc) => find(doc, step)))) break;
    $('state').textContent = 'Tapping “' + step.name + '”';
    // Leave time to follow each step, and for the last animation to end.
    await pause(900);
    if (run !== mine) return;
    const { el } = find(frame.contentDocument, step) ?? {};
    if (!el) break;
    el.scrollIntoView({ block: 'nearest' });
    const box = el.getBoundingClientRect(),
      dot = frame.contentDocument.createElement('div');
    dot.style.cssText = `position:fixed;z-index:2147483647;pointer-events:none;width:44px;height:44px;border-radius:50%;background:rgb(0 113 227/.4);left:${box.x + box.width / 2 - 22}px;top:${box.y + box.height / 2 - 22}px`;
    frame.contentDocument.body.append(dot);
    setTimeout(() => dot.remove(), 450);
    tap(frame.contentDocument, step);
    if (step === target.path.at(-1)) {
      $('state').textContent = 'Running. You can use it.';
      return;
    }
  }
  if (run === mine)
    $('state').textContent =
      started && !target.path.length
        ? 'Running. You can use it.'
        : 'This screen did not open. The app may have changed since the map was made.';
}
$('live').onclick = () => (document.querySelector('#phone iframe') ? stop() : live());

// Other windows of a web app are maps of their own.
async function choose(from, selected, window) {
  // A running crawl hands over its map. Any other is a file.
  const all = from.app ? from : await (await fetch(from + '.json')).json();
  const { windows } = all;
  const chosen =
    windows.find((one) => one.id === window) ||
    windows.find((one) => one.id === all.screens.find((item) => item.id === selected)?.window) ||
    windows[0];
  stop();
  const screens = all.screens.filter((item) => item.window === chosen.id);
  const ids = new Set(screens.map((item) => item.id));
  map = {
    ...all,
    screens,
    windows: [chosen],
    links: all.links.filter((link) => ids.has(link.from)),
    untried: chosen.untried,
  };
  size = [chosen.width, chosen.height];
  document.body.toggleAttribute('data-wide', chosen.width > 700);
  if (steer?.app !== all.app)
    steer = Object.assign(
      createSteer({
        app: all.app,
        live: watching,
        onChange(plan) {
          if (watching) tell({ plan });
          refresh();
        },
      }),
      { app: all.app },
    );
  steer.setMap(map);
  $('apps').value = all.app;
  $('windows').hidden = windows.length < 2;
  $('windows').replaceChildren(
    ...windows.map(({ id, width, height }) => {
      const button = make('button', { textContent: width + ' × ' + height });
      button.dataset.id = id;
      button.setAttribute('aria-pressed', String(id === chosen.id));
      button.onclick = () => choose(all, undefined, id);
      return button;
    }),
  );
  $('search').value = '';
  $('empty').hidden = screens.length > 0;
  current = undefined;
  lay();
  drawList();
  $('details-phone').hidden = !screens.length;
  if (!screens.length) return ($('title').textContent = map.title);
  show(ids.has(selected) ? selected : chosen.first);
  board.start();
}

$('undo').onclick = () => steer.undo();
$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(steer.text());
    $('kept').textContent = `Copied. Put it in atlas/apps/${map.app}.json and crawl again.`;
  } catch {
    $('kept').textContent = 'The browser did not allow copying.';
  }
};
$('copy-link').onclick = () => navigator.clipboard?.writeText(location.href).catch(() => {});
$('open-details').onclick = () => panel.toggle();
$('close-details').onclick = () => panel.close();

// The list and the tools in a small window
function menu(open) {
  document.body.classList.toggle('menu', open);
  $('scrim').hidden = !open;
  $('browse').setAttribute('aria-expanded', String(open));
}
$('browse').onclick = () => menu(true);
$('close').onclick = $('scrim').onclick = () => menu(false);
function arrange() {
  const [search, tools] = [document.querySelector('.search'), $('board-tools')];
  if (small.matches) {
    document.querySelector('.filters').append(search, $('windows'));
    $('open-details').before(tools);
  } else document.querySelector('.description').after(search, $('windows'), tools);
  menu(false);
  panel.draw();
  board.resized();
}
small.onchange = arrange;
new ResizeObserver(() => board.resized()).observe($('stage'));
addEventListener('keydown', (event) => {
  if (event.target.closest('input,select,textarea') || event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.key === '/') {
    event.preventDefault();
    $('search').focus();
  }
  if (event.key === 'Escape') menu(false);
});

// While the crawler serves the page: where it is, and what it may do next.
const tell = (body) =>
  fetch('watch.json', { method: 'PUT', body: JSON.stringify(body) }).then(async (answer) => {
    if (!answer.ok) $('doing').textContent = await answer.text();
    await follow();
  });
const doings = {
  press: 'Pressing',
  walk: 'Going through',
  open: 'Starting again to reach',
  check: 'Checking',
};
function drawRun({ state, held, ending, phase, left, presses, now = [] }) {
  const running = state === 'running';
  $('begin').hidden = running;
  $('begin').textContent = state === 'ready' ? 'Start' : 'Crawl again';
  $('hold').hidden = $('end').hidden = $('follow').hidden = !running;
  $('hold').textContent = held ? 'Go on' : 'Pause';
  $('end').textContent = ending ? 'Skip the check' : 'Stop and save';
  $('end').disabled = ending > 1;
  const minutes = `${Math.floor((left || 0) / 60)}:${String((left || 0) % 60).padStart(2, '0')}`;
  $('run-state').textContent = !running
    ? { ready: 'Ready to crawl', saved: 'Saved', failed: 'The crawl failed. The terminal says why.' }[state]
    : held
      ? 'Paused'
      : phase === 'checking' || ending
        ? 'Checking the ways'
        : phase
          ? `${presses} taps, at most ${minutes} left`
          : 'Starting';
  const [first] = now;
  const named = first?.what === 'press' || first?.what === 'walk';
  $('doing').textContent =
    running && first && !held
      ? `${doings[first.what]} ${named ? `“${first.name}” on ` : ''}${screen(first.screen)?.title || ''}`
      : running
        ? ''
        : 'Set what to follow or block, then start. Your choices are saved with the app’s settings.';
  const next = new Set(running ? now.map((one) => one.screen) : []);
  if ([...next].join() === [...here].join()) return;
  here = next;
  board.repin();
}
let was,
  drawn = '',
  misses = 0;
async function follow() {
  let look;
  try {
    const answer = await fetch('watch.json');
    if (!answer.ok) throw Error(await answer.text());
    look = await answer.json();
    misses = 0;
  } catch {
    // One answer that is missing does not mean that the crawler is gone.
    if (++misses < 5) return true;
    $('run-state').textContent = 'The crawler has ended';
    $('doing').textContent = '';
    return false;
  }
  const { state, map: found, now = [], plan } = look;
  if (found) {
    const text = JSON.stringify([found.screens, found.links]);
    const changed = text !== drawn;
    drawn = text;
    if (!map.crawl || !screen(current?.id)) {
      await choose(found, found.windows[0].first);
      map.crawl = true;
    } else if (changed) {
      const shape = () => JSON.stringify([map.links.length, map.screens.map(({ id, title }) => [id, title])]);
      const before = shape();
      Object.assign(map, found);
      steer.setMap(map);
      if (shape() !== before) {
        lay();
        // A small map stays whole while it grows.
        if ($('along').checked && rows.length < 13) board.overview();
      } else board.repaintAll();
      drawList();
    }
    steer.setPlan(plan);
    const to = $('along').checked && screen(now[0]?.screen) ? now[0].screen : current.id;
    if (changed || to !== current.id)
      show(screen(to) ? to : map.screens[0].id, $('along').checked && to !== current.id && rows.length > 12);
  } else if (was === 'running' && state !== 'running') {
    await choose(map.app);
    steer.setPlan(plan);
    refresh();
  } else if (!was) {
    steer.setPlan(plan);
    refresh();
  }
  was = state;
  drawRun(look);
  return true;
}
$('begin').onclick = () => tell({ state: 'start' });
$('hold').onclick = () => tell({ state: $('hold').textContent === 'Pause' ? 'hold' : 'go' });
$('end').onclick = () => tell({ state: 'end' });

const apps = await (await fetch('apps.json')).json();
$('apps').replaceChildren(...apps.map(({ id, title }) => new Option(title, id)));
$('apps').disabled = apps.length < 2;
$('apps').onchange = () => choose($('apps').value);
$('run').hidden = !watching;
arrange();
await choose((apps.find(({ id }) => id === start.get('app')) || apps[0]).id, start.get('screen'));
document.body.dataset.ready = '';
if (watching) for (; await follow();) await pause(600);
