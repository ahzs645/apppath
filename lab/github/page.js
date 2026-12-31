// Paste a link to a public repository and see its app on the phone. Everything
// from the repository is put on the page as text, never as HTML.
import { devices, deviceOf } from '../views/devices.js';
import { galleryPrograms } from '../views/programs.js';
import { phoneAddress, phoneSize, readSettings, writeSettings } from '../views/settings.js';
import { megabytes } from './files.js';
import { readLink, writeLink } from './link.js';
import { forget, readRepo, recent, remember, resolve } from './read.js';
import { readProject, wholeApp } from './swift.js';

const $ = (id) => document.getElementById(id);
const query = new URLSearchParams(location.search);
const settings = readSettings(query);
const prepare = galleryPrograms();
const small = matchMedia('(max-width: 750px)');
// Three of the projects that this was tested with, at the commit that was read.
const examples = [
  ['heyparsadev/liquid-glass-showcase', '4d7fe2b977ddf83f822f26b1f305a59ed3ee6bc3', 'A travel app'],
  ['georgemaine/SwiftUICatalog', 'db3e1fcd96f03f961fac3e2ab5e3e2a92d361c26', 'Every control of SwiftUI'],
  [
    'ihormalovanyi/iphone-duo-companion',
    '0cdd885b2e9beae314975fda776b27917c39dda6',
    'Screens for iPhone Duo',
  ],
];

let source, project, chosen, frame, reading, watching;

const make = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((child) => child !== undefined && child !== ''));
  return node;
};
const button = (textContent, onclick, className = 'tool') =>
  make('button', { type: 'button', textContent, onclick, className });
const some = (n, one, more = one + 's') => `${n.toLocaleString()} ${n === 1 ? one : more}`;

function say(text, { wrong, ways = [], part } = {}) {
  $('state').hidden = !text;
  $('state').toggleAttribute('data-wrong', !!wrong);
  $('said').textContent = text;
  $('progress').hidden = part === undefined;
  if (part !== undefined) $('progress').firstElementChild.style.width = Math.round(part * 100) + '%';
  $('ways').replaceChildren(...ways);
}
const addressOf = (screen) => {
  const url = new URL(location.pathname, location.href);
  const own = writeLink(url.searchParams, { ...source, screen });
  if (project.apps.length > 1 && project.app) own.set('app', project.app.file);
  writeSettings(own, settings);
  // These are easier to read as they are, and mean nothing in this place.
  url.search = String(own).replace(/%2F/g, '/').replace(/%40/g, '@');
  return url.href;
};

function close() {
  clearInterval(watching);
  frame?.remove();
  frame = undefined;
  source = project = chosen = undefined;
  for (const id of ['found', 'screens', 'bar', 'below', 'gaps']) $(id).hidden = true;
  $('empty').hidden = false;
  $('device').removeAttribute('data-on');
}

/** Opens a link. `wish` has the app and the screen that an address asks for. */
async function open(text, wish = {}) {
  reading?.abort();
  const mine = (reading = new AbortController());
  const { signal } = mine;
  close();
  $('link').value = text;
  $('recent').hidden = $('tries').hidden = true;
  $('go').disabled = true;
  let link;
  try {
    link = readLink(text);
    if (wish.path) link.path = wish.path;
    say('Asking GitHub…');
    const at = await resolve(link, { signal });
    // A link to one file means the screen in it. The rest of the app is needed too.
    if (at.path?.endsWith('.swift')) {
      wish.file = at.path;
      at.path = '';
    }
    say('Reading the list of files…');
    const read = await readRepo(at, {
      signal,
      told: ({ done, all }) => say(`Reading ${done} of ${some(all, 'file')}`, { part: done / all }),
    });
    if (signal.aborted) return;
    source = read;
    show(wish);
  } catch (error) {
    if (signal.aborted) return;
    failed(error, text, wish, link);
  } finally {
    if (reading === mine) $('go').disabled = false;
  }
}
function failed(error, text, wish, link) {
  if (!error.kind) console.error(error);
  const ways = [];
  if (error.folders?.length) {
    const { repo } = link;
    ways.push(
      make(
        'ul',
        { className: 'rows' },
        ...error.folders.map(({ path, files, size, app }) => {
          const row = button('', () => open(text.split('?')[0], { path }), 'row');
          row.append(
            make('span', { textContent: path }),
            make('small', {
              textContent: some(files, 'Swift file') + ', ' + megabytes(size) + (app ? ', a project' : ''),
            }),
          );
          row.title = repo + '/' + path;
          return make('li', {}, row);
        }),
      ),
    );
  }
  if (error.retry) ways.push(button('Try again', () => open(text, wish), 'main'));
  if (error.kind === 'limit')
    ways.push(make('p', { textContent: 'A link to one commit mostly works at once, without this limit.' }));
  say(error.kind ? error.message : 'This repository could not be read. ' + error.message, {
    wrong: true,
    ways,
  });
  drawRecent();
  if (['link', 'missing', 'version'].includes(error.kind)) $('link').select();
}

function show(wish) {
  project = readProject(source.files, wish.app);
  if (!project.screens.length) {
    const ui = project.uiKit && !project.views;
    const text = ui
      ? 'This app is made with UIKit. It has to be compiled first, which a web page cannot do.'
      : project.needs
        ? `It has ${some(project.needs, 'view')}, but all of them need values from the app, and there is no preview or app that gives them.`
        : 'There is no SwiftUI view in it. AppPath draws only SwiftUI from a link.';
    const error = Object.assign(Error(text), { kind: 'nothing' });
    const { repo, path } = source;
    source = undefined;
    return failed(error, $('link').value, wish, { repo, path });
  }
  say('');
  remember({ ...source, screens: project.screens.length });
  $('link').value = source.repo + (source.ref ? '@' + source.ref : '');
  drawFound();
  drawScreens();
  $('bar').hidden = $('below').hidden = false;
  const first = project.screens.find(({ name, file }) =>
    wish.screen ? name === wish.screen : wish.file && file === wish.file && name !== wholeApp,
  );
  if (wish.screen && !first) say(`There is no screen “${wish.screen}” in this version.`, { wrong: true });
  pick(first || project.screens[0], !!wish.replace);
  // The phone is under the list there.
  if (small.matches) $('stage').scrollIntoView();
}

function drawFound() {
  const { repo, sha, ref, path, licence, size, files, copy, left, cut, modules } = source;
  const swift = Object.keys(files).filter((name) => name.endsWith('.swift')).length;
  const at = `https://github.com/${repo}/tree/${sha}${path ? '/' + path.split('/').map(encodeURIComponent).join('/') : ''}`;
  const away = (textContent, href) =>
    make('a', { textContent, href, target: '_blank', rel: 'noopener noreferrer' });
  const row = (name, ...value) => [make('dt', { textContent: name }), make('dd', {}, ...value)];
  const { missing, apps, needs } = project;
  const facts = make(
    'dl',
    {},
    ...row('App', 'SwiftUI' + (project.uiKit > project.swiftUI / 2 ? ' with UIKit' : '')),
    ...row('Version', away(sha.slice(0, 7), at), ref ? ' from ' + ref : ''),
    ...(path ? row('Folder', path) : []),
    ...row('Source', `${some(swift, 'Swift file')}, ${megabytes(size)}`),
    ...row('Licence', licence || 'None given'),
  );
  const lacks = [
    'Animations, and Apple’s fonts and symbols. It is an estimate.',
    missing.packages.length && `Packages from elsewhere: ${missing.packages.slice(0, 6).join(', ')}`,
    missing.uiKit && some(missing.uiKit, 'UIKit part') + ' inside SwiftUI',
    missing.areas.length && missing.areas.join(', ').replace(/^./, (letter) => letter.toUpperCase()),
    missing.web && 'Pictures from the web, because they would tell other servers about you',
    missing.asian && 'Chinese, Japanese and Korean letters, which are empty boxes',
    needs &&
      `${some(needs, 'view')} that cannot open alone, because the app gives ${needs === 1 ? 'it' : 'them'} values`,
    left && some(left, 'file') + ' that did not fit',
    modules && some(modules, 'submodule') + ' from other repositories',
    cut && 'A part of the files, because GitHub did not list them all',
  ].filter(Boolean);
  const chooser =
    apps.length > 1 &&
    make(
      'select',
      { ariaLabel: 'App', onchange: (event) => show({ app: event.target.value }) },
      ...apps.map(({ name, file }) => new Option(name, file, false, file === project.app.file)),
    );
  $('found').replaceChildren(
    make('div', { className: 'title' }, make('h2', {}, away(repo, 'https://github.com/' + repo)), closer()),
    ...(chooser ? [make('label', { className: 'apps' }, make('span', { textContent: 'App' }), chooser)] : []),
    facts,
    make(
      'details',
      {},
      make('summary', { textContent: 'What will be missing' }),
      make('ul', {}, ...lacks.map((textContent) => make('li', { textContent }))),
    ),
    make(
      'p',
      { className: 'ways' },
      button(
        'Look for a newer version',
        () => open(repo + (ref ? '@' + ref : ''), { path, screen: chosen?.name }),
        'plain',
      ),
    ),
  );
  if (copy) facts.append(...row('List from', 'jsDelivr, as GitHub’s limit is used up'));
  $('found').hidden = false;
}
const closer = () => {
  const node = button('Close', () => {
    close();
    say('');
    $('link').value = '';
    history.pushState(null, '', location.pathname);
    drawRecent();
    $('link').focus();
  });
  return node;
};

function drawScreens() {
  const groups = new Map();
  for (const row of project.screens) groups.set(row.group, [...(groups.get(row.group) || []), row]);
  const list = [];
  const select = [];
  for (const [title, rows] of groups) {
    list.push(make('h3', { textContent: title }));
    for (const row of rows) {
      const link = make('a', { href: addressOf(row.name), textContent: row.name });
      link.title = row.file;
      link.dataset.name = row.name;
      list.push(link);
    }
    const part = make('optgroup', { label: title });
    part.append(...rows.map(({ name }) => new Option(name, name)));
    select.push(part);
  }
  $('screens').replaceChildren(...list);
  $('screens').hidden = false;
  $('screen').replaceChildren(...select);
}
$('screens').onclick = (event) => {
  const link = event.target.closest('a');
  if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  pick(project.screens.find(({ name }) => name === link.dataset.name));
};
$('screen').onchange = ({ target }) => pick(project.screens.find(({ name }) => name === target.value));
const step = (by) => () => pick(project.screens[project.screens.indexOf(chosen) + by]);
$('prev').onclick = step(-1);
$('next').onclick = step(1);

function pick(row, replace) {
  if (!row) return;
  const first = !chosen;
  chosen = row;
  const at = project.screens.indexOf(row);
  $('prev').disabled = !at;
  $('next').disabled = at === project.screens.length - 1;
  $('screen').value = row.name;
  for (const link of $('screens').querySelectorAll('a')) {
    if (link.dataset.name === row.name) {
      link.setAttribute('aria-current', 'page');
      if (!small.matches) link.scrollIntoView({ block: 'nearest' });
    } else link.removeAttribute('aria-current');
  }
  if (addressOf(row.name) !== location.href)
    history[replace || first ? 'replaceState' : 'pushState'](null, '', addressOf(row.name));
  document.title = `${row.name} · ${source.repo} · AppPath`;
  start();
}

function start() {
  clearInterval(watching);
  $('gaps').hidden = true;
  $('empty').hidden = true;
  const next = document.createElement('iframe');
  next.title = `${chosen.name} of ${source.repo}`;
  next.appPathRepo = { source, project };
  // The engine is compiled once for all screens.
  prepare(next, 'Instant');
  const own = new URLSearchParams({ repo: source.repo + '@' + source.sha, view: chosen.name });
  next.src = phoneAddress({ url: 'phone/?' + own }, settings, 'page', new URL('.', location.href));
  $('device').dataset.on = 'loading';
  frame?.remove();
  frame = next;
  $('device').append(next);
  fit();
  watch(next);
}
// The phone says itself when it is ready and what it could not draw.
function watch(mine) {
  const began = Date.now();
  let quiet = 0;
  watching = setInterval(() => {
    if (frame !== mine) return clearInterval(watching);
    const root = mine.contentDocument?.documentElement;
    if (mine.contentDocument?.querySelector('#status[data-error]')) {
      $('device').dataset.on = 'wrong';
      return clearInterval(watching);
    }
    if (root?.dataset.instant !== 'ready') {
      if (Date.now() - began > 90000) clearInterval(watching);
      return;
    }
    $('device').dataset.on = 'ready';
    if (root.dataset.pictures) return void (quiet = 0);
    if (++quiet < 8) return;
    clearInterval(watching);
    // A press can show more of them.
    drawGaps(mine);
    mine.contentDocument.addEventListener('pointerup', () =>
      setTimeout(() => frame === mine && drawGaps(mine), 900),
    );
  }, 100);
}
function drawGaps(mine) {
  let list;
  try {
    list = mine.contentWindow.appPathInstant.missing();
  } catch {
    list = ['The engine stopped at this screen. Press “Start again”.'];
  }
  $('gaps').hidden = !list.length;
  $('gaps').firstElementChild.textContent =
    some(list.length, 'part') + ' of this app not drawn as on an iPhone';
  $('gaps').lastElementChild.replaceChildren(
    ...list
      .slice(0, 40)
      .map((text) => make('li', { textContent: text.replaceAll('TCGer/', '').slice(0, 300) })),
  );
}

// The phone's own size, made smaller to fit.
function fit() {
  const [width, height] = phoneSize(settings);
  const room = $('stage').getBoundingClientRect();
  const wide = room.width - 48;
  const tall = small.matches ? height : room.height - 170;
  const scale = Math.max(0.3, Math.min(1, wide / width, tall / height));
  for (const [name, value] of Object.entries({
    '--w': width + 'px',
    '--h': height + 'px',
    '--scale': scale,
    '--corner': Math.max(5, deviceOf(settings.device).corner) + 'px',
  }))
    $('device').style.setProperty(name, value);
}
new ResizeObserver(fit).observe($('stage'));

function drawSettings() {
  for (const item of $('scheme').children)
    item.setAttribute('aria-pressed', String(item.value === settings.scheme));
  $('model').value = settings.device;
}
$('model').append(...Object.entries(devices).map(([id, { name }]) => new Option(name, id)));
$('model').onchange = ({ target }) => change({ device: target.value });
$('scheme').onclick = ({ target }) => target.value && change({ scheme: target.value });
function change(changed) {
  Object.assign(settings, changed);
  history.replaceState(null, '', addressOf(chosen.name));
  for (const link of $('screens').querySelectorAll('a')) link.href = addressOf(link.dataset.name);
  drawSettings();
  fit();
  frame?.contentWindow?.AppPathDevice?.settings?.set(settings);
}
$('again').onclick = start;
let copied;
$('copy').onclick = async () => {
  clearTimeout(copied);
  try {
    await navigator.clipboard.writeText(location.href);
    $('copy').textContent = 'Copied';
  } catch {
    $('copy').textContent = 'Copy the address above';
  }
  copied = setTimeout(() => ($('copy').textContent = 'Copy link'), 2000);
};

function drawRecent() {
  const row = (at, detail, own) => {
    const link = make('a', { href: '?' + writeLink(new URLSearchParams(), at) });
    link.append(make('span', { textContent: at.repo }), make('small', { textContent: detail }));
    link.onclick = (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      open(at.repo + '@' + at.sha, { path: at.path });
    };
    const item = make('li', {}, link);
    if (own)
      item.append(
        Object.assign(
          button('×', async () => {
            await forget(at);
            drawRecent();
          }),
          { ariaLabel: 'Forget ' + at.repo, title: 'Forget' },
        ),
      );
    return item;
  };
  const rows = recent();
  $('recent').hidden = !rows.length;
  $('recent')
    .querySelector('ul')
    .replaceChildren(
      ...rows.map((at) =>
        row(
          at,
          [at.path, at.ref || at.sha.slice(0, 7), some(at.screens, 'screen')].filter(Boolean).join(' · '),
          true,
        ),
      ),
    );
  $('tries').hidden = false;
  $('tries')
    .querySelector('ul')
    .replaceChildren(
      ...examples
        .filter(([repo]) => !rows.some((at) => at.repo === repo))
        .map(([repo, sha, words]) => row({ repo, sha }, words)),
    );
  $('tries').hidden = !$('tries').querySelector('li');
}
$('forget').onclick = async () => {
  await forget();
  drawRecent();
  $('link').focus();
};

$('open').onsubmit = (event) => {
  event.preventDefault();
  open($('link').value);
};
function followAddress() {
  const asked = new URLSearchParams(location.search);
  const repo = asked.get('repo');
  Object.assign(settings, readSettings(asked));
  drawSettings();
  if (!repo) {
    reading?.abort();
    close();
    say('');
    return drawRecent();
  }
  const screen = asked.get('screen');
  // Going back to a screen of the same version needs no new reading.
  const row =
    source &&
    repo === source.repo + '@' + source.sha &&
    (asked.get('path') || '') === (source.path || '') &&
    (!asked.has('app') || asked.get('app') === project.app?.file) &&
    project.screens.find(({ name }) => name === screen);
  if (row) return pick(row, true);
  open(repo, { path: asked.get('path') || '', app: asked.get('app') || '', screen, replace: true });
}
addEventListener('popstate', followAddress);
followAddress();
if (!query.has('repo') && !small.matches) $('link').focus();
