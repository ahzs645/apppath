// Source is an approximation. Parse Kotlin as data and redraw supported
// composables. This page cannot write files, build a project or install an APK.
import { parseCompose } from './parse.js';
import { renderCompose } from './render.js';

const $ = (id) => document.getElementById(id);
const html = document.documentElement;
const screen = $('screen');
const editor = $('source');
const query = new URLSearchParams(location.search);
const watch = query.has('watch') && ['localhost', '127.0.0.1'].includes(location.hostname);
const files = new Map();
const states = new Map();
let choice, editing, ticket, toast;
const short = (file) => file.split('/').at(-1);
const id = (fn) => fn.file + '#' + fn.name;
const samples = 'AppPath examples';
const local = 'Project';
const scratch = 'Opened here';
const resources = new Map();

function problem(text = '') {
  $('problem').textContent = text;
  $('problem').hidden = !text;
  $('result').toggleAttribute('data-warning', !!text);
}
function notify(text) {
  clearTimeout(toast);
  $('message').hidden = false;
  $('message').textContent = text;
  toast = setTimeout(() => ($('message').hidden = true), 4200);
}
function code(on) {
  document.body.toggleAttribute('data-code', on);
  $('switch').setAttribute('aria-expanded', String(on));
  $('switch').textContent = on ? 'Phone' : 'Code';
}
function place() {
  const line = editor.value.slice(0, editor.selectionStart).split('\n').length;
  $('line').textContent = 'Line ' + line;
}
function numbers() {
  $('numbers').textContent = editor.value
    .split('\n')
    .map((_, i) => i + 1)
    .join('\n');
  $('numbers').scrollTop = editor.scrollTop;
  place();
}
function showFile({ file, line }, jump = false) {
  const record = files.get(file);
  if (!record) return;
  editing = record;
  $('filename').textContent = short(file);
  $('filename').title = file;
  if (editor.value !== record.text) {
    const { selectionStart, selectionEnd, scrollLeft, scrollTop } = editor;
    editor.value = record.text;
    editor.setSelectionRange(selectionStart, selectionEnd);
    editor.scrollLeft = scrollLeft;
    editor.scrollTop = scrollTop;
  }
  $('revert').hidden = !record.draft;
  $('origin').textContent = record.draft
    ? 'Edits stay in this tab'
    : record.group === local
      ? 'Watching this file · Edit here to try a change'
      : 'Edit here to try a change';
  if (jump) {
    const index = editor.value
      .split('\n')
      .slice(0, line - 1)
      .reduce((n, row) => n + row.length + 1, 0);
    editor.setSelectionRange(index, index);
    editor.scrollTop = Math.max(0, (line - 4) * 21);
    editor.scrollLeft = 0;
  }
  numbers();
}

function parse(record) {
  try {
    const list = parseCompose(record.text, short(record.path));
    if (!list.length)
      throw Error('No @Composable function or setContent block in ' + short(record.path) + '.');
    record.functions = list.map((fn) => ({ ...fn, file: record.path, group: record.group }));
    record.error = '';
  } catch (e) {
    // Preserve the last set of screen names so an incomplete edit can't
    // select another screen or lose local interaction state.
    record.error = e.message;
  }
}

function readSources(batch, group) {
  const updated = new Set();
  const strings = group === local ? Object.create(null) : resources.get(group) || Object.create(null);
  resources.set(group, strings);
  for (const [path, text] of Object.entries(batch)) {
    if (path.endsWith('strings.xml')) {
      const xml = new DOMParser().parseFromString(text, 'application/xml');
      for (const item of xml.querySelectorAll('resources>string[name]'))
        strings[item.getAttribute('name')] = item.textContent;
      continue;
    }
    const key = group === local ? path : group + '/' + path;
    const prior = files.get(key);
    if (prior?.saved === text && !prior.missing) continue;
    const record = prior || { path: key, group, functions: [] };
    record.saved = text;
    record.missing = false;
    if (!record.draft) {
      record.text = text;
      parse(record);
    }
    files.set(key, record);
    updated.add(key);
  }
  if (group === local)
    for (const [key, record] of files) {
      if (record.group !== local || Object.hasOwn(batch, key)) continue;
      if (record === editing || key === choice?.file || record.draft) {
        record.missing = true;
      } else files.delete(key);
    }
  return updated;
}
function list() {
  return [...files.values()].flatMap((file) => file.functions);
}

function rank(fn) {
  if (fn.name === 'DashboardScreen') return 0;
  if (fn.preview) return 1;
  return /Screen$/.test(fn.name) ? 2 : 3;
}
const order = (a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name);
function catalogue(prefer = choice && id(choice)) {
  const all = list();
  const options = [];
  screen.replaceChildren();
  for (const name of [scratch, local, samples]) {
    const group = document.createElement('optgroup');
    group.label = name;
    const subset = all.filter((fn) => fn.group === name).sort(order);
    for (const fn of subset) {
      if (rank(fn) === 3 && subset.some((item) => rank(item) < 3) && id(fn) !== prefer) continue;
      if (name === samples && all.some((other) => other.group === local && other.name === fn.name)) continue;
      const title = fn.name.replace(/Screen$/, '').replace(/([a-z])([A-Z])/g, '$1 $2') || fn.name;
      const opt = new Option(title, id(fn));
      opt.title = short(fn.file) + ' · ' + fn.name;
      group.append(opt);
      options.push(fn);
    }
    if (group.childElementCount) screen.append(group);
  }
  choice = options.find((fn) => id(fn) === prefer) || options[0];
  if (choice) screen.value = id(choice);
}

function draw(reset = false) {
  const start = performance.now();
  const prior = $('content');
  try {
    if (!choice) throw Error('Open a Kotlin file with an @Composable function.');
    const input = files.get(choice.file);
    if (input.missing && !input.draft) throw Error('Waiting for ' + short(input.path) + ' to be saved.');
    if (input.error || editing?.error) throw Error(input.error || editing.error);
    const functions = list().filter((fn) => fn.group === choice.group);
    const target = functions.find((fn) => id(fn) === id(choice));
    if (!target) throw Error('The selected composable is missing. Check its name.');
    const state = { values: { ...states.get(id(choice)) }, strings: resources.get(choice.group) };
    const root = prior.cloneNode(false);
    const { warnings } = renderCompose(root, {
      functions: [...functions, target],
      name: choice.name,
      state,
      onSource(info) {
        code(true);
        showFile(info, true);
        editor.focus();
      },
      onAction(name) {
        notify('The ' + name + ' action needs the app. Try the compiled preview or full APK.');
      },
    });
    if (!root.textContent.trim() && !root.querySelector('button, input, svg, [role]'))
      throw Error('This screen needs app data or a Compose call that Source cannot read.');
    states.set(id(choice), state.values);
    const top = prior.scrollTop;
    prior.replaceWith(root);
    if (!reset) root.scrollTop = top;
    const mode = editing?.draft
      ? 'Edited here'
      : choice.group === local
        ? 'Watching files'
        : choice.group === scratch
          ? 'Local file'
          : 'Example';
    $('result').textContent =
      mode + ' · Drawn in ' + Math.max(1, Math.round(performance.now() - start)) + ' ms';
    $('mode').textContent = 'Inferred UI · Sample data';
    html.dataset.compose = 'ready';
    html.dataset.function = choice.name;
    problem(warnings.length ? 'Partial preview · ' + warnings.slice(0, 2).join(' ') : '');
  } catch (error) {
    const kept = prior.hasChildNodes();
    html.dataset.compose = 'error';
    $('result').textContent = kept ? 'Showing the last working screen' : 'Could not draw this screen';
    problem(error.message);
  }
}
function choose(fn) {
  flush();
  if (!fn) return;
  choice = fn;
  screen.value = id(fn);
  showFile(fn, true);
  draw(true);
}
function flush() {
  if (!ticket) return;
  clearTimeout(ticket);
  ticket = undefined;
  edit(editor.value);
}
function edit(text) {
  editing.text = text;
  editing.draft = editing.saved !== text;
  parse(editing);
  showFile({ file: editing.path });
  if (!editing.error) updateChoice();
  draw();
}
screen.onchange = () => choose(list().find((fn) => id(fn) === screen.value));
editor.oninput = () => {
  numbers();
  clearTimeout(ticket);
  ticket = setTimeout(flush, 120);
};
editor.onscroll = () => ($('numbers').scrollTop = editor.scrollTop);
editor.onselect = editor.onkeyup = editor.onclick = place;
$('revert').onclick = () => {
  clearTimeout(ticket);
  ticket = undefined;
  edit(editing.saved);
};
function preferred(functions) {
  return [...functions].sort(order)[0];
}
function updateChoice() {
  // The first save can repair an initially broken file or rename the
  // selected function. Stay with that file instead of jumping to a sample.
  const select =
    editing &&
    !editing.error &&
    (editing.opening ||
      (choice?.file === editing.path && !editing.functions.some((fn) => fn.name === choice.name)));
  catalogue(select ? id(preferred(editing.functions)) : undefined);
  if (select) editing.opening = false;
}
function showBroken(record) {
  record.opening = true;
  showFile({ file: record.path, line: 1 }, true);
  draw();
}
const picker = $('pick');
$('open').onclick = () => picker.showModal();
picker.querySelector('[value=directory]').hidden = !('webkitdirectory' in $('directory'));
picker.querySelector('form').onsubmit = (event) => {
  const action = event.submitter?.value;
  if (action === 'file' || action === 'directory') $(action).click();
};
// Opening files is a snapshot. Use the same UI-only subset as the watcher.
$('file').onchange = $('directory').onchange = async (event) => {
  const selected = [...event.target.files];
  event.target.value = '';
  if (!selected.length) return;
  const batch = Object.create(null);
  const limit = 8 * 1024 * 1024;
  let size = 0;
  try {
    for (const file of selected) {
      const path = file.webkitRelativePath || file.name;
      if (/(^|\/)(\.|(?:build|out|node_modules|generated|dist|assets|vendor)\/)/.test(path)) continue;
      const resource = path.endsWith('/res/values/strings.xml');
      if (!resource && !path.endsWith('.kt')) continue;
      if (file.size > limit) return notify('Choose a smaller folder or Kotlin files under 8 MB.');
      const text = await file.text();
      if (
        !resource &&
        selected.length > 1 &&
        !/@(?:[\w.]+\.)?(Composable|Preview)\b|\bsetContent\s*\{/.test(text)
      )
        continue;
      size += file.size;
      if (size > limit) return notify('Choose a smaller folder of Kotlin screens under 8 MB.');
      batch[path] = text;
    }
  } catch {
    return notify('Could not read the selected files. Try opening them again.');
  }
  const names = Object.keys(batch).filter((path) => path.endsWith('.kt'));
  if (!names.length) return notify('Choose a Kotlin .kt file or a folder with @Composable functions.');
  flush();
  const changed = readSources(batch, scratch);
  const records = names.map((name) => files.get(scratch + '/' + name));
  if (records.some((record) => changed.has(record.path) && record.draft))
    notify('Kept your tab edits. Discard edits to see the new file.');
  const fn = preferred(records.flatMap((record) => (record.error ? [] : record.functions)));
  if (!fn) return showBroken(records[0]);
  catalogue(id(fn));
  choose(fn);
};
$('reset').onclick = () => {
  if (choice) states.delete(id(choice));
  draw(true);
};
$('theme').onchange = (e) =>
  ($('handset').style.colorScheme = e.target.value === 'auto' ? 'light dark' : e.target.value);
$('size').onchange = (e) => $('handset').style.setProperty('--font-scale', e.target.value);
$('switch').onclick = () => code(!document.body.hasAttribute('data-code'));
new ResizeObserver(
  ([
    {
      contentRect: { width, height },
    },
  ]) => {
    if (width && height) $('handset').style.setProperty('--fit', Math.min(1, width / 424, height / 927));
  },
).observe($('space'));
if (query.has('embedded') && window.top !== window) {
  const tell = (compose) => parent.postMessage({ compose }, location.origin);
  $('apk').hidden = $('back').hidden = false;
  $('apk').onclick = () => tell('apk');
  $('back').onclick = () => tell('preview');
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || picker.open) return;
    if ($('about').open) $('about').open = false;
    else if (document.body.hasAttribute('data-code')) code(false);
    else tell('preview');
  });
}
document.addEventListener('click', (e) => {
  if (!e.target.closest('#about')) $('about').open = false;
});

let revision;
async function refresh() {
  const headers = { 'X-AppPath': 'compose' };
  if (revision) headers['X-AppPath-Revision'] = revision;
  const res = await fetch('./files', { headers, cache: 'no-store' });
  if (res.status === 204) return;
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw Error(body.error || 'Waiting for the local Kotlin source server…');
  }
  const { files: batch } = await res.json();
  flush();
  const empty = !list().some((fn) => fn.group === local);
  const changed = readSources(batch, local);
  revision = res.headers.get('X-AppPath-Revision');
  if (!choice) return;
  if (empty && choice.group === samples && editing?.group === samples && !editing.draft) {
    const first = preferred(list().filter((fn) => fn.group === local));
    if (first) {
      catalogue(id(first));
      return choose(first);
    }
  }
  updateChoice();
  if (!editing?.draft && editing) showFile({ file: editing.path });
  draw();
  if (editing?.draft && changed.has(editing.path))
    notify('File changed on disk. Discard edits to see the saved version.');
}

async function poll() {
  try {
    await refresh();
  } catch (error) {
    problem(error.message);
    revision = undefined;
  }
  setTimeout(poll, revision ? 20 : 1500);
}
try {
  const examples = {};
  for (const name of ['Collection.kt', 'Preferences.kt']) {
    const response = await fetch('./samples/' + name);
    if (!response.ok) throw Error('The Kotlin examples are missing.');
    examples[name] = await response.text();
  }
  readSources(examples, samples);
  if (watch) await refresh();
  catalogue();
  const empty = watch && !list().some((fn) => fn.group === local);
  const broken = empty && [...files.values()].find((file) => file.group === local && file.error);
  if (broken) showBroken(broken);
  else {
    choose(choice);
    if (empty) problem('No Compose screen was found in this folder. Showing examples.');
  }
} catch (error) {
  catalogue();
  choose(choice);
  problem(error.message);
}
if (watch) poll();
