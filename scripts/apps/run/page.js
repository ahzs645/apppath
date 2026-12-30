// The page for runs: those of this browser, those of the agent server on this
// computer, and a file that someone saved.
import { cleanRun, isId } from './format.js';
import { oneFile, readFile } from './one-file.js';
import { showRun } from './show.js';
import { listRuns, readPictures, readRun, removeRun } from './store.js';
import { sayFacts } from './words.js';

const $ = (id) => document.getElementById(id);
const make = (tag, props = {}, ...children) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
};
let toast;
function tell(text) {
  clearTimeout(toast);
  $('message').textContent = text;
  $('message').hidden = !text;
  if (text) toast = setTimeout(() => tell(''), 6000);
}
const day = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

// Where runs come from
const agent = (path) => new URL('./agent/' + path, import.meta.url);
async function agentRuns() {
  try {
    const answer = await fetch(agent('runs.json'));
    const rows = answer.ok ? await answer.json() : undefined;
    return Array.isArray(rows) ? rows.filter(({ id }) => isId(id)) : undefined;
  } catch {
    return undefined;
  }
}
async function readAgentRun(id) {
  const answer = await fetch(agent(id + '/run.json'));
  if (!answer.ok) throw Error('The agent server does not have this run any more.');
  return cleanRun(await answer.json());
}

let shown, dropped, watching;
let urls = [];
function forget() {
  clearInterval(watching);
  for (const url of urls) URL.revokeObjectURL(url);
  urls = [];
  shown?.close();
  shown = undefined;
}
function show(run, { picture, blob, step }) {
  forget();
  $('home').hidden = true;
  $('run').hidden = false;
  document.title = `${run.title || run.view} · Run`;
  shown = showRun($('run'), run, {
    picture,
    step,
    back: () => (location.hash = ''),
    async save() {
      try {
        const file = new Blob([await oneFile(run, blob)], { type: 'text/html' });
        const url = URL.createObjectURL(file);
        make('a', { href: url, download: `run-${run.id}.html` }).click();
        setTimeout(() => URL.revokeObjectURL(url), 20000);
      } catch (error) {
        tell('The file could not be made. ' + error.message);
      }
    },
    chosen(index) {
      const [where, id] = location.hash.slice(1).split('/');
      const base = where === 'agent' ? `agent/${id}` : where;
      if (base) history.replaceState(null, '', `#${base}/${index + 1}`);
    },
  });
}
const showFile = (run) =>
  show(run, {
    picture: (name) => run.pictures?.[name],
    blob: async (name) => run.pictures?.[name] && (await fetch(run.pictures[name])).blob(),
  });
async function showMine(id, step) {
  const run = await readRun(id);
  if (!run) throw Error('This browser does not have this run. The last 20 are kept.');
  const blobs = await readPictures(id);
  const made = new Map([...blobs].map(([name, blob]) => [name, URL.createObjectURL(blob)]));
  show(run, { picture: (name) => made.get(name), blob: (name) => blobs.get(name), step });
  urls = [...made.values()];
}
async function showAgents(id, step) {
  const address = (name) => agent(`${id}/pictures/${name}`).href;
  const blob = async (name) => {
    const answer = await fetch(address(name));
    return answer.ok ? answer.blob() : undefined;
  };
  const run = await readAgentRun(id);
  show(run, { picture: address, blob, step });
  if (run.endedAt) return;
  // It is still going on, so the new steps come in as they are done.
  watching = setInterval(async () => {
    const next = await readAgentRun(id).catch(() => undefined);
    if (!next || (next.steps.length === run.steps.length && !next.endedAt)) return;
    // Stay at a step that was chosen, and otherwise follow the last one.
    const last = shown.step() === run.steps.length - 1;
    showAgents(id, last ? next.steps.length : shown.step() + 1).catch(() => {});
  }, 2500);
}

function drawList(section, rows, where) {
  section.querySelector('ul').replaceChildren(
    ...rows.map((row) => {
      const link = make(
        'a',
        { href: `#${where}${row.id}` },
        make('b', { textContent: row.title || row.view }),
        make('small', { textContent: `${row.app} · ${day.format(new Date(row.startedAt))}` }),
        make('span', {
          className: row.failed ? 'wrong' : 'right',
          textContent: `${row.steps} ${row.steps === 1 ? 'step' : 'steps'}${row.failed ? `, ${row.failed} did not work` : ''}${row.endedAt ? '' : ', not finished'}`,
        }),
      );
      const item = make('li', {}, link);
      if (!where)
        item.append(
          make('button', {
            className: 'round',
            textContent: '×',
            ariaLabel: `Remove the run of ${row.title || row.view}`,
            async onclick() {
              await removeRun(row.id);
              home();
            },
          }),
        );
      return item;
    }),
  );
  section.dataset.empty = String(!rows.length);
}
async function home() {
  forget();
  $('run').hidden = true;
  $('home').hidden = false;
  document.title = 'Runs · AppPath';
  const [mine, theirs] = await Promise.all([listRuns().catch(() => []), agentRuns()]);
  drawList($('mine'), mine, '');
  drawList($('agent'), theirs || [], 'agent/');
  if (theirs && !theirs.length)
    $('agent').querySelector('.none').textContent = 'Your agent has not done anything yet.';
  document.documentElement.dataset.ready = 'home';
}
async function follow() {
  const [where, ...rest] = location.hash.slice(1).split('/');
  if (where === 'file' && dropped) return showFile(dropped);
  const [id, step] = where === 'agent' ? rest : [where, ...rest];
  if (!isId(id)) return home();
  try {
    await (where === 'agent' ? showAgents : showMine)(id, Number(step) || undefined);
    document.documentElement.dataset.ready = 'run';
  } catch (error) {
    await home();
    tell(error.message);
  }
}
addEventListener('hashchange', follow);

async function openFile(file) {
  if (!file) return;
  try {
    if (file.size > 120e6) throw Error('This file is too large.');
    dropped = cleanRun(readFile(await file.text()));
    if (location.hash === '#file') follow();
    else location.hash = 'file';
    tell(`Opened a run with ${sayFacts(dropped)}.`);
  } catch (error) {
    tell(error.message);
  }
}
$('file').onchange = ({ target }) => {
  openFile(target.files[0]);
  target.value = '';
};
addEventListener('dragover', (event) => {
  event.preventDefault();
  document.body.dataset.drop = '';
});
addEventListener('dragleave', (event) => !event.relatedTarget && delete document.body.dataset.drop);
addEventListener('drop', (event) => {
  event.preventDefault();
  delete document.body.dataset.drop;
  openFile(event.dataTransfer.files[0]);
});
follow();
