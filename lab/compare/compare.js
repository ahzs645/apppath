// Compares two versions of TCGer in the browser: reads both from GitHub, draws
// every sample screen of the instant preview twice and says what changed.
import { findDifference } from './difference.js';
import { findVersion, readBoth, readChanges, readList, readName } from './github.js';
import { createSide, openPhone, size } from './phones.js';
import { createTrail, describeChanges, marksOf, thingsOf } from './words.js';

const $ = (id) => document.getElementById(id);
const narrow = matchMedia('(max-width: 820px)');
const root = document.documentElement;
root.style.setProperty('--phone-w', size[0]);
root.style.setProperty('--phone-h', size[1]);

function make(tag, props = {}, ...children) {
  const { data, ...rest } = props;
  const el = Object.assign(document.createElement(tag), rest);
  Object.assign(el.dataset, data);
  el.append(...children.filter((child) => child !== undefined && child !== false && child !== ''));
  return el;
}
const svg = (tag, values, ...children) => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(values)) el.setAttribute(key, value);
  el.append(...children);
  return el;
};
const short = (sha) => sha.slice(0, 7);
const many = (n, one, more = one + 's') => n + ' ' + (n === 1 ? one : more);

// What is on the page.
let list, screens, run, sides, changes, trail, problem;
let selected,
  mode = 'both',
  marks = true,
  flipped = false,
  pointed = -1,
  everyFile = false;
const groups = [
  ['changed', 'Changed'],
  ['failed', 'Could not be drawn'],
  ['same', 'The same'],
  ['waiting', 'Waiting'],
];
const inOrder = () => groups.flatMap(([state]) => screens.filter((screen) => screen.state === state));

// The address keeps the two versions and what is open.
function writeAddress(push) {
  const query = new URLSearchParams({ from: $('from').value.trim(), to: $('to').value.trim() });
  if (selected) query.set('screen', selected.id.replace(/^instant-/, ''));
  if (mode !== 'both') query.set('show', mode);
  history[push ? 'pushState' : 'replaceState'](null, '', '?' + query);
}

// The list
function drawList() {
  const parts = [];
  for (const [state, title] of groups) {
    const rows = screens.filter((screen) => screen.state === state);
    if (!rows.length || (state === 'waiting' && !run)) continue;
    const heading = make('h2', { id: 'group-' + state }, `${title} · ${rows.length}`);
    const items = rows.map((screen) => {
      const count = screen.words?.length || screen.boxes?.length;
      const button = make(
        'button',
        { value: screen.id, disabled: state === 'waiting' },
        make('span', {}, screen.title),
        state === 'changed' && make('small', { title: many(count, 'change') }, String(count)),
      );
      if (screen === selected) button.setAttribute('aria-current', 'true');
      return make('li', {}, button);
    });
    const ul = make('ul', {}, ...items);
    ul.setAttribute('aria-labelledby', heading.id);
    parts.push(heading, ul);
  }
  const focused = $('screens').contains(document.activeElement) && document.activeElement.value;
  $('screens').replaceChildren(
    ...parts,
    make(
      'p',
      {},
      'Drawn from the Swift source without compiling it, so this is an estimate. The source goes from GitHub straight to this browser. ',
      make('a', { href: './NOTICES.txt' }, 'Notices'),
    ),
  );
  if (focused)
    $('screens')
      .querySelector(`button[value="${CSS.escape(focused)}"]`)
      ?.focus();
}
function drawCounts() {
  const count = (state) => screens.filter((screen) => screen.state === state).length;
  const done = screens.length - count('waiting');
  $('counts').textContent = [
    many(count('changed'), 'changed', 'changed'),
    count('same') + ' the same',
    count('failed') && count('failed') + ' not drawn',
    run && done < screens.length && `${done} of ${screens.length} done`,
  ]
    .filter(Boolean)
    .join(', ');
}

// The pictures
const caption = (side) => make('figcaption', {}, side.when, make('span', {}, ' · ' + side.label));
function boxesOf(screen, which) {
  const layer = svg('svg', { viewBox: `0 0 ${size[0]} ${size[1]}`, 'aria-hidden': 'true' });
  const rect = ([x, y, w, h], kind = '') =>
    svg('rect', { x: x - 3, y: y - 3, width: w + 6, height: h + 6, rx: 5, class: kind });
  const center = ([x, y, w, h]) => [x + w / 2, y + h / 2];
  for (const { kind, box, from } of marks ? screen.marks : []) {
    const group = svg('g', { class: kind });
    if (which === 'before') group.append(from ? rect(from) : '');
    else if (!box) group.append(rect(from, 'was'));
    else {
      group.append(rect(box));
      if (kind === 'moved' && from) {
        const [[x1, y1], [x2, y2]] = [center(from), center(box)];
        const [angle, tip] = [Math.atan2(y2 - y1, x2 - x1), 7];
        const wing = (turn) => `${x2 - tip * Math.cos(angle + turn)} ${y2 - tip * Math.sin(angle + turn)}`;
        group.append(
          rect(from, 'was'),
          svg('path', { d: `M${x1} ${y1}L${x2} ${y2}M${wing(0.5)}L${x2} ${y2}L${wing(-0.5)}` }),
        );
      }
    }
    layer.append(group);
  }
  const word = screen.words[pointed];
  const place = which === 'before' ? word?.from : word?.box;
  if (place) layer.append(svg('g', { class: 'pointer' }, rect(place)));
  return layer;
}
const imageOf = (screen, side) =>
  make('img', { src: screen[side.which].url, alt: `${screen.title}, ${side.when.toLowerCase()}` });
const failure = (text) => make('p', {}, make('strong', {}, 'This side could not be drawn'), text);

function figureOf(screen, side) {
  const { url, error } = screen[side.which];
  const phone = make('div', { className: 'phone' });
  if (url) phone.append(imageOf(screen, side), boxesOf(screen, side.which));
  else phone.append(failure(error));
  return make('figure', { data: { side: side.which } }, caption(side), phone);
}

const fitted = new ResizeObserver((entries) => {
  for (const { target, contentRect } of entries)
    target.style.setProperty('--scale', contentRect.width / size[0]);
});
let live = 0;
async function drawLive(screen) {
  const mine = ++live;
  const stopped = () => mine !== live;
  const { createRecorder, perform } = await import('../views/recorder.js');
  if (stopped()) return;
  // What is done on one side is done on the other too.
  const phones = sides.map((side) => {
    const frame = make('iframe', { title: `${screen.title}, ${side.when.toLowerCase()}` });
    const phone = make('div', { className: 'phone' }, frame);
    fitted.observe(phone);
    const other = { frame, queue: Promise.resolve(), open: false, phone };
    const figure = make('figure', { data: { side: side.which } }, caption(side), phone);
    return Object.assign(other, { side, figure });
  });
  $('stage').replaceChildren(make('div', { className: 'pair' }, ...phones.map(({ figure }) => figure)));
  for (const phone of phones) {
    const other = phones.find((one) => one !== phone);
    let latest, timer;
    const repeat = (step) => {
      if (!other.open || step.secret) return;
      other.queue = other.queue.then(() => perform(other.frame, step, { patience: 1500 }));
    };
    const flush = () => {
      clearTimeout(timer);
      if (latest) repeat(latest);
      latest = undefined;
    };
    // Scrolling and typing come as a run of steps. The last one is enough.
    phone.recorder = createRecorder((step, replaces) => {
      if (!replaces) flush();
      if (step.do === 'scroll' || step.do === 'type') {
        latest = step;
        clearTimeout(timer);
        timer = setTimeout(flush, 160);
      } else repeat(step);
    });
    const error = await openPhone(phone.frame, phone.side.version, screen.view, stopped);
    if (stopped()) return;
    if (error) phone.phone.replaceChildren(failure(error));
    else {
      phone.open = true;
      phone.figure.dataset.live = 'ready';
      phone.recorder.start();
      phone.recorder.attach(phone.frame);
    }
  }
}

function drawStage() {
  live++;
  fitted.disconnect();
  for (const button of $('modes').children) {
    button.setAttribute('aria-pressed', String(button.value === mode));
    button.disabled = !selected || (button.value === 'live' && !!run);
  }
  $('marks').setAttribute('aria-pressed', String(marks));
  $('marks').disabled = !selected || mode === 'live';
  const screen = selected;
  if (!screen) {
    const message = problem
      ? undefined
      : run
        ? ['Reading and drawing', 'The first screens that changed show here soon.']
        : screens?.some(({ state }) => state !== 'waiting')
          ? ['No screen looks different', 'Choose one in the list to see it in both versions.']
          : undefined;
    return $('stage').replaceChildren(
      message ? make('div', { className: 'empty' }, make('strong', {}, message[0]), message[1]) : '',
    );
  }
  // While screens are still drawn, there are two hidden phones already.
  if (mode === 'live' && !run) return void drawLive(screen);
  if (mode === 'flip' && screen.before.url && screen.after.url) {
    const side = sides[flipped ? 0 : 1];
    const phone = make('button', { className: 'phone', title: 'Space' });
    phone.id = 'flip';
    phone.setAttribute(
      'aria-label',
      `Showing the version ${side.when.toLowerCase()}. Press for the other one.`,
    );
    phone.append(...sides.map((one) => Object.assign(imageOf(screen, one), { hidden: one !== side })));
    phone.append(boxesOf(screen, side.which));
    const choice = make(
      'div',
      { className: 'segments' },
      ...sides.map((one) => {
        const button = make('button', { value: one.which }, one.when);
        button.setAttribute('aria-pressed', String(one === side));
        return button;
      }),
    );
    const figure = make('figure', { data: { side: side.which } }, caption(side), phone);
    const pair = make('div', { className: 'pair', data: { one: '' } }, figure, choice);
    return $('stage').replaceChildren(pair);
  }
  $('stage').replaceChildren(
    make('div', { className: 'pair' }, ...sides.map((side) => figureOf(screen, side))),
  );
}

// What changed
const group = (title, rows) => [
  make('h3', {}, title),
  make('ul', { className: 'group' }, ...rows.map((row) => make('li', {}, row))),
];
const plain = (text, more) => make('div', { className: 'row' }, text, more && make('small', {}, more));
const linked = (href, text, more) =>
  make(
    'a',
    { className: 'row', href, target: '_blank', rel: 'noopener noreferrer' },
    text,
    more && make('small', {}, more),
  );
const page = () => `https://github.com/${list.repo}/`;
const comparePage = () => page() + `compare/${changes.base}...${sides[1].version.sha}`;
// GitHub names the place of a file on that page after its path.
async function placeOf(path) {
  const bytes = await crypto.subtle?.digest('SHA-256', new TextEncoder().encode(path));
  return bytes
    ? '#diff-' + [...new Uint8Array(bytes)].map((n) => n.toString(16).padStart(2, '0')).join('')
    : '';
}
const sayChanges = () =>
  `${many(changes.ahead, 'commit')} and ${changes.cut ? 'more than ' : ''}${many(changes.files.length, 'changed file')}`;
function versionRows() {
  const tested = (sha) => sha === list.commit && 'This site was built with it';
  return group('Versions', [
    ...sides.map(({ when, label, version, about }) =>
      linked(
        page() + 'commit/' + version.sha,
        `${when}: ${label}`,
        [tested(version.sha), about?.date, about?.title].filter(Boolean).join(' · '),
      ),
    ),
    ...(changes.ahead ? [linked(comparePage(), sayChanges(), 'All changes on GitHub')] : []),
  ]);
}
const how = {
  draws: 'Draws a part of this screen',
  used: 'Used by the files that draw it',
  maybe: 'Changed, but no way to this screen was found',
};
function fileRows(files) {
  return files.map(({ name, how: way, status, more, less }) => {
    const parts = name.split('/');
    const lines = Number.isFinite(more) && `${more} lines added, ${less} removed`;
    const row = linked(
      comparePage(),
      parts.at(-1),
      [how[way], { added: 'New file', removed: 'Removed' }[status] || lines].filter(Boolean).join(' · '),
    );
    placeOf(list.path + '/' + name).then((place) => (row.href += place));
    return row;
  });
}
function drawDetails() {
  const parts = [];
  if (problem) {
    const { title, text, action, label } = problem;
    const button = action && make('button', { onclick: action }, label);
    parts.push(
      make(
        'div',
        { className: 'note' },
        title && make('strong', {}, title),
        text,
        button && make('br'),
        button,
      ),
    );
  }
  document.body.toggleAttribute('data-problem', !!problem && !selected);
  if (selected) {
    const { title, state, words, files, note, look } = selected;
    const row = inOrder().filter((screen) => screen.state === state);
    const heading = groups.find(([name]) => name === state)[1];
    parts.push(
      make('h2', {}, title),
      make('p', { className: 'position' }, `${heading} · ${row.indexOf(selected) + 1} of ${row.length}`),
    );
    if (note) parts.push(make('p', { className: 'note' }, note));
    if (state === 'same') parts.push(make('p', { className: 'note' }, 'It looks the same in both versions.'));
    if (state === 'changed') {
      const said = words.map(({ text, box, from }, i) => {
        if (!box && !from) return plain(text);
        const button = make('button', { className: 'row', value: String(i) }, text);
        button.setAttribute('aria-pressed', String(i === pointed));
        return button;
      });
      if (look) said.push(plain(look));
      parts.push(...group('What changed', said));
      const rest = files.length - 9;
      const rows = fileRows(rest > 1 && !everyFile ? files.slice(0, 8) : files);
      if (rest > 1 && !everyFile)
        rows.push(make('button', { className: 'row', id: 'every-file' }, `Show ${rest + 1} more`));
      if (files.length) parts.push(...group('Changed files that lead to it', rows));
    }
  }
  if (sides && changes) parts.push(...versionRows());
  $('details').replaceChildren(...parts);
}

function draw() {
  drawList();
  drawStage();
  drawDetails();
}
function select(screen, { push = false, focus = false } = {}) {
  if (screen !== selected) [pointed, everyFile] = [-1, false];
  selected = screen;
  document.body.toggleAttribute('data-open', !!screen);
  writeAddress(push);
  draw();
  if (narrow.matches) scrollTo(0, 0);
  const row = screen && $('screens').querySelector(`button[value="${CSS.escape(screen.id)}"]`);
  row?.scrollIntoView({ block: 'nearest' });
  if (focus) row?.focus();
}

// One screen on both sides.
async function compareScreen(screen, stopped) {
  const [before, after] = [
    await sides[0].phone.draw(screen.view, stopped),
    await sides[1].phone.draw(screen.view, stopped),
  ];
  if (stopped()) return;
  const show = async (side, drawn, scale) =>
    drawn.error ? { error: drawn.error } : { url: await side.phone.show(drawn, scale) };
  const next = { boxes: [], marks: [], words: [], files: [] };
  if (before.error || after.error) {
    next.state = 'failed';
    next.note =
      before.error && after.error
        ? 'The preview could not draw this screen in either version.'
        : `The preview could not draw the version ${before.error ? 'before' : 'after'}, so there is nothing to compare.`;
  } else {
    const { boxes, share } = findDifference(before.picture, after.picture);
    const words = describeChanges(thingsOf(before.tree), thingsOf(after.tree));
    Object.assign(next, { state: boxes.length || words.length ? 'changed' : 'same', boxes, share, words });
    if (next.state === 'changed') {
      next.marks = marksOf(boxes, words);
      next.files = trail(new Set([...before.files, ...after.files]));
      if (!words.length)
        next.look = `The look changed in ${many(boxes.length, 'place')}. The words and their places are the same.`;
      else if (!boxes.length)
        next.note = 'The part that you see first is the same. The change is further down the screen.';
      // A new part that the preview does not know can look like a change of the app.
      if (after.missing.some((text) => !before.missing.includes(text)))
        next.note =
          'The newer code of this screen has a part that the preview does not know, so the app itself can look different.';
    }
  }
  const scale = next.state === 'changed' ? Math.min(2, Math.max(1, devicePixelRatio) * 1.5) : 1;
  next.before = await show(sides[0], before, scale);
  next.after = await show(sides[1], after, scale);
  if (stopped()) return;
  Object.assign(screen, next);
}

const progress = (part) => {
  $('progress').hidden = part === undefined;
  $('progress').style.setProperty('--done', part ?? 0);
};
function clear() {
  for (const { before, after } of screens)
    for (const picture of [before, after]) if (picture?.url) URL.revokeObjectURL(picture.url);
  screens = screens.map(({ id, title, view }) => ({ id, title, view, state: 'waiting' }));
  sides?.forEach(({ phone }) => phone?.close());
  sides = changes = trail = problem = selected = undefined;
  flipped = false;
}

async function compare(wanted) {
  const mine = (run = {});
  const stopped = () => run !== mine;
  const say = (text) => stopped() || ($('counts').textContent = text);
  clear();
  document.body.dataset.state = 'working';
  document.body.removeAttribute('data-open');
  writeAddress();
  draw();
  progress(0.02);
  say('Looking for the two versions…');
  try {
    const from = await findVersion(list, $('from').value);
    const to = await findVersion(list, $('to').value);
    if (stopped()) return;
    changes = await readChanges(list, from.sha, to.sha);
    if (stopped()) return;
    fillNames();
    const { status, base, files, first, commits } = changes;
    // An older version that is wholly in the other one has nothing to show.
    const older = base === to.sha && from.sha !== to.sha;
    const split = base !== from.sha && !older;
    const label = ({ name, sha }) => (name === short(sha) ? name : `${name} (${short(sha)})`);
    const side = (which, when, name, version, about) => ({ which, when, label: name, version, about });
    sides = [
      side(
        'before',
        'Before',
        split ? short(base) : label(from),
        { sha: older ? from.sha : base },
        older ? undefined : first,
      ),
      side(
        'after',
        'After',
        label(to),
        { sha: to.sha },
        commits.at(-1) || (to.sha === base ? first : undefined),
      ),
    ];
    if (status === 'identical')
      problem = { title: 'Nothing to compare', text: 'Both names stand for the same commit.' };
    else if (older)
      problem = {
        title: 'Nothing new',
        text: `${to.name} is older than ${from.name} and has nothing that ${from.name} lacks. `,
        label: 'Swap the two',
        action: swap,
      };
    else if (split)
      problem = {
        text: `Both versions went on after they split at ${short(base)}. This shows what is new in ${to.name} since then. What only changed in ${from.name} is left out.`,
      };
    if (base === to.sha) return;
    say(`Reading ${many(files.length, 'changed file')}…`);
    const both = await readBoth(list, changes, to.sha, (done, all) => {
      say(`Reading the source, ${done} of ${all} files…`);
      if (!stopped()) progress(0.02 + (0.3 * done) / all);
    });
    if (stopped()) return;
    if (!both.changed.length) {
      problem = {
        title: 'No screen can be different',
        text: 'Nothing in the iPhone app changed between these two versions.',
      };
      return;
    }
    trail = createTrail(both.before, both.after, both.changed);
    for (const [i, one] of sides.entries()) {
      Object.assign(one.version, {
        files: { ...(i ? both.after : both.before), ...list.own },
        name: one.label,
        url: page() + 'tree/' + one.version.sha,
      });
      one.phone = createSide($('hidden-phones'), one.version);
    }
    drawDetails();
    for (const [i, screen] of screens.entries()) {
      drawCounts();
      await compareScreen(screen, stopped);
      if (stopped()) return;
      progress(0.34 + (0.66 * (i + 1)) / screens.length);
      const first =
        !selected &&
        (wanted ? screen.id === 'instant-' + wanted : screen.state === 'changed' && !narrow.matches);
      if (first) select(screen);
      else drawList();
      // Let the page answer to a press in between.
      await new Promise((next) => setTimeout(next));
    }
  } catch (error) {
    if (stopped()) return;
    console.warn(error);
    const text = /^(?:Failed to fetch|GitHub answered|signal|The operation)/.test(error.message)
      ? 'The source could not be read from GitHub. Check the connection and try again.'
      : error.message;
    problem = { title: 'This did not work', text, label: 'Try again', action: () => compare(wanted) };
  } finally {
    if (!stopped()) {
      run = undefined;
      sides?.forEach(({ phone }) => phone?.close());
      progress();
      if (screens.some(({ state }) => state !== 'waiting')) drawCounts();
      else $('counts').textContent = problem?.title || 'Two versions of the app, screen by screen';
      document.body.dataset.state = problem?.title ? 'problem' : 'done';
      draw();
    }
  }
}

async function fillNames() {
  const known = await readList(list).catch(() => undefined);
  if (!known) return;
  $('names').replaceChildren(
    ...[...known.branches, ...known.tags].map(({ name }) => make('option', { value: name })),
    make('option', { value: short(list.commit), label: 'The version this site was built with' }),
  );
}
function swap() {
  [$('from').value, $('to').value] = [$('to').value, $('from').value];
  compare();
}

// Presses and keys
$('versions').onsubmit = (event) => {
  event.preventDefault();
  for (const input of [$('from'), $('to')])
    try {
      input.setCustomValidity('');
      readName(input.value, list.repo);
    } catch (error) {
      input.setCustomValidity(error.message);
      return input.reportValidity();
    }
  document.activeElement?.blur();
  compare();
};
for (const input of [$('from'), $('to')]) input.oninput = () => input.setCustomValidity('');
$('swap').onclick = swap;
$('screens').onclick = ({ target }) => {
  const button = target.closest('button');
  if (button)
    select(
      screens.find(({ id }) => id === button.value),
      { push: narrow.matches, focus: !narrow.matches },
    );
};
$('close').onclick = () => {
  const { id } = selected;
  select(undefined);
  $('screens')
    .querySelector(`button[value="${CSS.escape(id)}"]`)
    ?.focus();
};
function show(next) {
  mode = next;
  writeAddress();
  drawStage();
}
$('modes').onclick = ({ target }) => target.value && show(target.value);
function mark() {
  marks = !marks;
  drawStage();
}
$('marks').onclick = mark;
function flip(next = !flipped) {
  const focused = document.activeElement?.id === 'flip';
  flipped = next;
  drawStage();
  if (focused) $('flip')?.focus();
}
$('stage').onclick = ({ target }) => {
  if (target.closest('#flip')) return flip();
  const button = target.closest('.segments button');
  if (!button) return;
  flip(button.value === 'before');
  $('stage').querySelector(`.segments [value=${button.value}]`).focus();
};
$('details').onclick = ({ target }) => {
  const row = target.closest('button.row');
  if (!row) return;
  if (row.id === 'every-file') {
    everyFile = true;
    const at = [...$('details').querySelectorAll('.row')].indexOf(row);
    drawDetails();
    return $('details').querySelectorAll('.row')[at].focus();
  }
  pointed = pointed === Number(row.value) ? -1 : Number(row.value);
  if (mode === 'live') show('both');
  else drawStage();
  for (const other of $('details').querySelectorAll('button.row[value]'))
    other.setAttribute('aria-pressed', String(Number(other.value) === pointed));
  if (narrow.matches && pointed >= 0) scrollTo({ top: 0, behavior: 'smooth' });
};
addEventListener('keydown', (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey || event.target.closest('input')) return;
  const step = { ArrowDown: 1, j: 1, ArrowUp: -1, k: -1 }[event.key];
  if (step && screens) {
    const all = inOrder().filter(({ state }) => state !== 'waiting');
    const at = all.indexOf(selected);
    const next = all[at < 0 ? 0 : at + step];
    // The arrows scroll the details when those have the focus.
    if (event.key.startsWith('Arrow') && event.target.closest('#details')) return;
    if (!next) return;
    event.preventDefault();
    select(next, { focus: !narrow.matches });
  } else if (selected && ['1', '2', '3'].includes(event.key)) $('modes').children[event.key - 1].click();
  else if (event.key === 'm') $('marks').click();
  else if (
    event.key === ' ' &&
    mode === 'flip' &&
    !event.target.closest('button:not(#flip,#screens button),a')
  ) {
    event.preventDefault();
    flip();
  } else if (event.key === 'Escape' && selected && narrow.matches) $('close').click();
});
addEventListener('popstate', () => {
  const query = new URLSearchParams(location.search);
  const screen = screens?.find(({ id }) => id === 'instant-' + query.get('screen'));
  if (query.get('from') !== $('from').value.trim() || query.get('to') !== $('to').value.trim())
    return location.reload();
  if (screen !== selected && screen?.state !== 'waiting') select(screen);
});

const query = new URLSearchParams(location.search);
if (['both', 'flip', 'live'].includes(query.get('show'))) mode = query.get('show');
try {
  const answers = await Promise.all(
    ['../instant/source.json', '../views/catalogue.json'].map((url) => fetch(url)),
  );
  if (answers.some(({ ok }) => !ok)) throw Error();
  const [source, catalogue] = await Promise.all(answers.map((answer) => answer.json()));
  list = source;
  screens = catalogue
    .filter(({ id }) => id.startsWith('instant-'))
    .map(({ id, title, url }) => ({
      id,
      title,
      view: new URL(url, location.href).searchParams.get('view'),
      state: 'waiting',
    }));
  $('from').value = query.get('from') || short(list.commit);
  $('to').value = query.get('to') || 'main';
  await compare(query.get('screen'));
} catch (error) {
  console.warn(error);
  $('counts').textContent = 'The page could not be loaded. Reload it.';
  document.body.dataset.state = 'problem';
}
