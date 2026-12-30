import { find, readScreen, tap } from './screen.js';
import { createSteer } from './steer.js';

const $ = (id) => document.getElementById(id);
// Set for each window: a phone is tall, a desktop is wide.
let width, height, column, row;
const edge = 28;
let map,
  scale,
  current,
  run = 0,
  steer,
  steering = false,
  // Set while the crawler serves this page.
  watched,
  drawn = '';

const make = (tag, text) => {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  return el;
};
const screen = (id) => map.screens.find((item) => item.id === id);
const parent = (item) =>
  map.links.find((link) => link.to === item.id && screen(link.from).path.length === item.path.length - 1) ||
  (item.outside && map.links.find((link) => link.to === item.id));

// The first screen is on the left. Each column is one more tap away.
function layout() {
  const children = new Map(map.screens.map((item) => [item.id, []]));
  for (const item of map.screens.slice(1)) children.get(parent(item)?.from ?? map.screens[0].id).push(item);
  let next = 0;
  (function place(item, depth) {
    const below = children.get(item.id);
    item.x = edge + depth * column;
    if (!below.length) item.y = edge + next++ * row;
    else {
      for (const child of below) place(child, depth + 1);
      item.y = below[0].y;
    }
  })(map.screens[0], 0);
  const board = $('board');
  board.style.width = Math.max(...map.screens.map((item) => item.x)) + width + edge + 'px';
  board.style.height = Math.max(...map.screens.map((item) => item.y)) + row + 'px';
}
function curve(link, extra) {
  const from = screen(link.from),
    to = screen(link.to);
  const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  const x1 = from.x + width,
    y1 = from.y + height / 2,
    x2 = to.x,
    y2 = to.y + height / 2;
  const bend = Math.max(40, Math.abs(x2 - x1) / 2);
  line.setAttribute('d', `M${x1} ${y1}C${x1 + bend} ${y1} ${x2 - bend} ${y2} ${x2} ${y2}`);
  if (extra) line.classList.add('extra');
  return line;
}
function draw() {
  layout();
  const lines = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  lines.setAttribute('width', '100%');
  lines.setAttribute('height', '100%');
  // A screen that is there already keeps its element, so a running crawl does not flicker.
  const before = new Map([...document.querySelectorAll('.screen')].map((node) => [node.dataset.id, node]));
  $('board').replaceChildren(
    lines,
    ...map.screens.map((item) => {
      const button = before.get(item.id) || make('button');
      button.className = 'screen';
      button.dataset.id = item.id;
      button.style.cssText = `left:${item.x}px;top:${item.y}px`;
      button.toggleAttribute('data-state', !!item.state);
      const kind = item.picture ? 'img' : 'i';
      const img = button.firstChild?.localName === kind ? button.firstChild : make(kind);
      if (item.picture && img.getAttribute('src') !== item.picture)
        Object.assign(img, { src: item.picture, alt: '', loading: 'lazy' });
      button.replaceChildren(img, make('span', item.title));
      button.onclick = () => {
        $('along').checked = false;
        show(item.id);
      };
      return button;
    }),
  );
  drawPlan();
}
// What the crawler left on each screen, and what the plan cuts off.
function drawPlan() {
  for (const node of document.querySelectorAll('.screen')) {
    const item = screen(node.dataset.id);
    node.querySelector('small')?.remove();
    node.toggleAttribute('data-cut', steering && steer.isCut(item.id));
    if (!steering || item.outside) continue;
    const { left, open, stop } = steer.count(item);
    const words = steer.isCut(item.id)
      ? ['Left out by your plan']
      : [open && open + ' not tried', left && left + ' left', stop && stop + ' blocked'].filter(Boolean);
    if (words.length) node.append(make('small', words.join(', ')));
  }
  $('plan').hidden = !steering;
  $('items').hidden = $('items-title').hidden = steering;
  $('crawler').setAttribute('aria-pressed', String(steering));
  $('keep').hidden = !steering || !steer.changed;
  document.body.toggleAttribute('data-steer', steering);
}
function drawLines() {
  const trail = new Set();
  for (let item = current; item;) {
    const link = parent(item);
    if (link) trail.add(link);
    item = link && screen(link.from);
  }
  const tree = map.screens.slice(1).map(parent).filter(Boolean);
  $('board')
    .querySelector('svg')
    .replaceChildren(
      ...tree.map((link) => {
        const line = curve(link);
        if (trail.has(link)) line.classList.add('on');
        if (steering && steer.isCut(link.to)) line.classList.add('cut');
        return line;
      }),
      ...map.links
        .filter(
          (link) =>
            link.from === current.id && !tree.some(({ from, to }) => from === link.from && to === link.to),
        )
        .map((link) => curve(link, true)),
    );
}

function list(node, rows) {
  node.replaceChildren(...(rows.length ? rows : [make('li', 'Nothing')]));
}
function linkRow(link, target) {
  const li = make('li');
  const button = make('button', target.title);
  button.onclick = () => show(target.id, true);
  li.append(button, make('br'), make('small', 'Tap “' + link.name + '”'));
  return li;
}
function show(id, scroll) {
  stop();
  current = screen(id);
  for (const node of document.querySelectorAll('.screen'))
    node.toggleAttribute('aria-current', node.dataset.id === id);
  const node = document.querySelector('.screen[aria-current]');
  if (scroll) node.scrollIntoView({ block: 'center', inline: 'center' });
  $('name').textContent = current.title;
  $('path').textContent = current.outside
    ? 'Links that leave the app. They were not opened: ' + current.addresses.join(', ')
    : current.path.length
      ? 'Tap ' + current.path.map((step) => '“' + step.name + '”').join(', then ')
      : 'The first screen';
  $('picture').hidden = !current.picture;
  if (current.picture) $('picture').src = current.picture;
  $('live').disabled = !!current.outside;
  $('picture').alt = 'Screenshot of ' + current.title;
  const boxes = current.items.map(({ box: [x, y, w, h] }) => {
    const mark = make('i');
    mark.style.cssText = [
      ['left', x],
      ['top', y],
      ['width', w],
      ['height', h],
    ]
      .map(([side, n]) => `${side}:${n * scale}px`)
      .join(';');
    return mark;
  });
  if (steering) {
    const groups = steer.groups(current);
    boxes.forEach((mark, i) => (mark.dataset.group = groups[i] || 'none'));
    steer.draw($('steer'), current, (i, on) => boxes[i]?.classList.toggle('on', on));
  }
  $('areas').replaceChildren(...boxes);
  list(
    $('items'),
    current.items.map((item, i) => {
      const li = make('li', item.name || 'No name');
      li.append(' ', make('small', item.kind));
      li.onpointerenter = () => boxes[i].classList.add('on');
      li.onpointerleave = () => boxes[i].classList.remove('on');
      return li;
    }),
  );
  const unique = (links, key) =>
    links.filter((link, i) => links.findIndex((other) => other[key] === link[key]) === i);
  list(
    $('out'),
    unique(
      map.links.filter((link) => link.from === id),
      'to',
    ).map((link) => linkRow(link, screen(link.to))),
  );
  list(
    $('into'),
    unique(
      map.links.filter((link) => link.to === id),
      'from',
    ).map((link) => linkRow(link, screen(link.from))),
  );
  drawLines();
  const url = new URL(location.href);
  url.search = new URLSearchParams({ app: map.app, screen: id, ...(steering && !watched && { crawler: 1 }) });
  history.replaceState(null, '', url);
}

// Start the real app and repeat the recorded taps.
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
function stop() {
  run++;
  document.querySelector('#phone iframe')?.remove();
  $('live').hidden = false;
  $('stop').hidden = true;
  $('state').textContent = '';
}
async function live() {
  stop();
  const mine = run,
    target = current;
  $('live').hidden = true;
  $('stop').hidden = false;
  const frame = make('iframe');
  frame.title = map.title + ', running';
  frame.src = '../../' + map.url;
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
    dot.style.cssText = `position:fixed;z-index:2147483647;pointer-events:none;width:44px;height:44px;border-radius:50%;background:rgb(10 127 98/.4);left:${box.x + box.width / 2 - 22}px;top:${box.y + box.height / 2 - 22}px`;
    frame.contentDocument.body.append(dot);
    setTimeout(() => dot.remove(), 450);
    tap(frame.contentDocument, step);
    if (step === target.path.at(-1)) {
      $('state').textContent = 'Running. You can use the phone.';
      return;
    }
  }
  if (run === mine)
    $('state').textContent =
      started && !target.path.length
        ? 'Running. You can use the phone.'
        : 'This screen did not open. The app may have changed since the map was made.';
}
$('live').onclick = live;
$('stop').onclick = stop;

$('search').oninput = () => {
  const query = $('search').value.trim().toLowerCase();
  let hits = 0;
  for (const item of map.screens) {
    const match =
      !query ||
      [item.title, ...item.items.map(({ name }) => name)].some((name) => name.toLowerCase().includes(query));
    hits += match;
    document.querySelector(`.screen[data-id="${item.id}"]`).toggleAttribute('data-dim', !match);
  }
  count(query ? hits : undefined);
};
function count(hits) {
  const { skipped = 0, blocked = 0, never = 0, untried = 0 } = map.windows?.[0] || {};
  $('count').textContent =
    hits === undefined && steering
      ? `${map.screens.length} screens, ${untried} taps not tried, ${skipped} left, ${blocked + never} blocked`
      : hits === undefined
        ? `${map.screens.length} screens, ${map.links.length} links, ${map.screens.reduce((sum, item) => sum + item.items.length, 0)} controls${map.untried ? `, ${map.untried} taps not tried` : ''}`
        : `${hits} of ${map.screens.length} screens`;
}
// Other windows of a web app are maps of their own.
function shape({ width: wide, height: high }) {
  width = wide > 700 ? 220 : 112;
  height = Math.round((width * high) / wide);
  column = width + 78;
  row = height + 69;
  scale = 268 / wide;
  for (const [name, value] of Object.entries({
    '--card': width + 'px',
    '--card-height': height + 'px',
    '--wide': wide + 'px',
    '--high': high + 'px',
    '--scale': scale,
    '--shown': high * scale + 'px',
    '--round': wide > 700 ? '12px' : '36px',
  }))
    document.body.style.setProperty(name, value);
}
function choices(node, list, chosen, pick) {
  node.replaceChildren(
    ...list.map(({ id, title }) => {
      const button = make('button', title);
      button.dataset.id = id;
      button.setAttribute('aria-pressed', String(id === chosen));
      button.onclick = () => pick(id);
      return button;
    }),
  );
}
async function choose(from, selected, window) {
  // A running crawl hands over its map. Any other is a file.
  const all = from.app ? from : await (await fetch(from + '.json')).json();
  const id = all.app;
  const { windows } = all;
  const chosen =
    windows.find((one) => one.id === window) ||
    windows.find((one) => one.id === all.screens.find((item) => item.id === selected)?.window) ||
    windows[0];
  const screens = all.screens.filter((item) => item.window === chosen.id);
  const ids = new Set(screens.map((item) => item.id));
  map = {
    ...all,
    screens,
    windows: [chosen],
    links: all.links.filter((link) => ids.has(link.from)),
    untried: chosen.untried,
  };
  if (!steer || steer.app !== id)
    steer = Object.assign(
      createSteer({
        app: id,
        live: !!watched,
        onChange(plan) {
          if (watched) tell({ plan });
          drawPlan();
          show(current.id);
        },
      }),
      { app: id },
    );
  steer.setMap(map);
  shape(chosen);
  choices($('apps'), apps, id, (next) => choose(next));
  $('windows').hidden = windows.length < 2;
  choices(
    $('windows'),
    windows.map((one) => ({ id: one.id, title: one.width + ' × ' + one.height })),
    chosen.id,
    (next) => choose(id, undefined, next),
  );
  $('search').value = '';
  $('empty').hidden = screens.length > 0;
  $('detail').hidden = !screens.length;
  if (!screens.length) {
    current = undefined;
    $('board').replaceChildren();
    $('count').textContent = 'No map yet';
    return;
  }
  draw();
  count();
  show(screen(selected) ? selected : chosen.first, true);
}

// The switch for the crawler's side of the map.
$('crawler').onclick = () => {
  steering = !steering;
  if (!current) return;
  drawPlan();
  count();
  show(current.id);
};
$('undo').onclick = () => steer.undo();
$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(steer.text());
    $('kept').textContent = `Copied. Put it in atlas/apps/${map.app}.json and crawl again.`;
  } catch {
    $('kept').textContent = 'The browser did not allow copying.';
  }
};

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
  $('hold').hidden = $('end').hidden = !running;
  $('hold').textContent = held ? 'Go on' : 'Pause';
  $('end').textContent = ending ? 'Skip the check' : 'Stop and save';
  $('end').disabled = ending > 1;
  $('follow').hidden = !running;
  document.body.toggleAttribute('data-running', running && !held);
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
  $('doing').textContent =
    running && first && !held
      ? `${doings[first.what]} ${first.what === 'press' || first.what === 'walk' ? `“${first.name}” on ` : ''}${screen(first.screen)?.title || ''}`
      : running
        ? ''
        : 'Set what to follow or block, then start. Your choices are saved with the app’s settings.';
  for (const node of document.querySelectorAll('.screen'))
    node.toggleAttribute('data-here', running && now.some((one) => one.screen === node.dataset.id));
}
let was,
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
    const known = map?.crawl && screen(current?.id);
    if (!known) {
      await choose(found, found.windows[0].first);
      map.crawl = true;
    } else if (text !== drawn) {
      Object.assign(map, found, { untried: found.windows[0].untried });
      steer.setMap(map);
      draw();
      count();
    }
    const changed = text !== drawn;
    drawn = text;
    steer.setPlan(plan);
    const to = $('along').checked && screen(now[0]?.screen) ? now[0].screen : current.id;
    if (screen(to) && (to !== current.id || changed)) show(to, to !== current.id);
    else if (!screen(current.id)) show(map.screens[0].id);
  } else if (was === 'running' && state !== 'running') {
    await choose(watched.id);
    steer.setPlan(plan);
    drawPlan();
  } else if (!was) {
    steer.setPlan(plan);
    if (current) show(current.id);
    drawPlan();
  }
  was = state;
  drawRun(look);
  return true;
}
$('begin').onclick = () => tell({ state: 'start' });
$('hold').onclick = () => tell({ state: $('hold').textContent === 'Pause' ? 'hold' : 'go' });
$('end').onclick = () => tell({ state: 'end' });
const apps = await (await fetch('apps.json')).json();
const start = new URLSearchParams(location.search);
const wanted = apps.find(({ id }) => id === start.get('app')) || apps[0];
watched = document.documentElement.dataset.watch === 'true' ? wanted : undefined;
steering = !!watched || start.has('crawler');
document.body.toggleAttribute('data-watch', !!watched);
$('run').hidden = !watched;
await choose(wanted.id, start.get('screen'));
if (watched) for (; await follow();) await pause(600);
