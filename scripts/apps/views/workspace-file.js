// Export and Import in Settings, under Kept here. Without a workspace the file
// is made from what this browser keeps for one app. With one, it is that one.
import { ownFlows, savedFlows } from '../board/flows.js';
import { savedLinks, writeLinks } from '../board/links.js';
import { savedVersions } from '../board/versions.js';

const $ = (id) => document.getElementById(id);
const names = { tcger: 'TCGer', pgmaps: 'PGMaps', iphone: 'iPhone' };
const appOf = (row) => (row ? (names[row.app.toLowerCase()] ? row.app.toLowerCase() : 'tcger') : undefined);
const store = (name) => 'apppath-' + name;
const read = (name) => {
  try {
    return localStorage.getItem(store(name)) || '';
  } catch {
    return '';
  }
};

export function createWorkspaceFile({ rows, app, shipped, changed, drawKept }) {
  const space = () => globalThis.appPathWorkspace;
  // zip and unzip are only needed here.
  let loading;
  const load = () =>
    (loading ||= import('./workspace-pack.js').catch(
      (error) => ((loading = undefined), Promise.reject(error)),
    ));
  let chosen;

  const inApp = (id, wanted) => {
    const found = appOf(rows().find((row) => row.id === id));
    // A view that is gone belongs to no app, and must not get lost.
    return !found || found === wanted;
  };
  function listsOf(wanted) {
    const notes = JSON.parse(read('notes') || '[]').filter(({ view }) => inApp(view, wanted));
    const links = savedLinks().filter(({ from }) => inApp(from, wanted));
    const starts = new Map(ownFlows().map(({ name, start }) => [name, start]));
    const flows = savedFlows().filter(({ name }) => inApp(starts.get(name), wanted));
    const versions = wanted === 'tcger' ? savedVersions() : [];
    return {
      count: notes.length + links.length + flows.length + versions.length,
      lists: {
        notes: notes.length ? JSON.stringify(notes) : '',
        links: links.length ? writeLinks(links) : '',
        flows: flows.length ? JSON.stringify(flows) : '',
        versions: versions.length ? JSON.stringify(versions) : '',
      },
    };
  }

  function say(text, problem = false) {
    $('move-said').textContent = text;
    $('move-said').toggleAttribute('data-problem', problem);
  }
  function draw() {
    const open = space();
    chosen ||= appOf({ app: app() });
    if (open) chosen = open.app;
    $('move-app').hidden = !!open;
    for (const button of $('move-app').children)
      button.setAttribute('aria-pressed', String(button.value === chosen));
    $('move-name').firstChild.data = open ? `Workspace “${open.name}”` : 'As one file';
    const count = open ? 1 : listsOf(chosen).count;
    $('move-words').textContent = open
      ? 'Runs are left out: they can hold private pictures.'
      : count
        ? `${count} ${count === 1 ? 'thing' : 'things'} of ${names[chosen]}.`
        : `Nothing of ${names[chosen]} is kept here yet.`;
    $('export-file').disabled = !count;
  }
  $('move-app').onclick = ({ target }) => {
    if (!target.value) return;
    chosen = target.value;
    say('');
    draw();
  };

  function download(href, name) {
    const link = Object.assign(document.createElement('a'), { href, download: name });
    document.body.append(link);
    link.click();
    link.remove();
  }
  $('export-file').onclick = async () => {
    if (space()) return download('/lab/workspace/package', '');
    try {
      const { fileName, writeFile } = await load();
      const name = names[chosen];
      const pins = await (await fetch('./lab/views/sources.json')).json();
      const source = { repo: pins[chosen].repo, commit: pins[chosen].sha };
      const bytes = writeFile({ name, app: chosen, source, lists: listsOf(chosen).lists });
      const href = URL.createObjectURL(new Blob([bytes], { type: 'application/zip' }));
      download(href, fileName(name) + '.apppath.zip');
      setTimeout(() => URL.revokeObjectURL(href), 10000);
      say('Saved in your downloads.');
    } catch (error) {
      say(error.message, true);
    }
  };

  let waiting;
  const close = () => {
    waiting = undefined;
    $('import-review').hidden = true;
  };
  $('import-file').onclick = () => $('import-choose').click();
  $('import-choose').onchange = async ({ target }) => {
    const [file] = target.files;
    target.value = '';
    if (!file) return;
    close();
    say('');
    try {
      if (file.size > 100e6) throw Error('This file is too large to import here. Use “apppath import”.');
      const { merge, readFile, sayMerge } = await load();
      const bytes = new Uint8Array(await file.arrayBuffer());
      const { about, lists, runs } = readFile(bytes);
      const open = space();
      if (!names[about.app]) throw Error(`“${about.name}” is not a workspace for TCGer or PGMaps.`);
      if (open && open.app !== about.app)
        throw Error(`“${about.name}” is for ${names[about.app]}, and the open workspace is not.`);
      const results = Object.fromEntries(
        Object.keys(lists).map((name) => [name, merge(name, read(name), lists[name], shipped())]),
      );
      const fresh = Object.values(results).some(({ added }) => added);
      waiting = { bytes, results, name: about.name, app: about.app, runs };
      $('import-name').textContent =
        about.name === names[about.app] ? about.name : `“${about.name}”, for ${names[about.app]}`;
      $('import-words').textContent = sayMerge(results, runs, true);
      $('import-add').hidden = !fresh;
      $('import-cancel').textContent = fresh ? 'Cancel' : 'Close';
      $('import-review').hidden = false;
      $(fresh ? 'import-add' : 'import-cancel').focus();
    } catch (error) {
      say(error.message, true);
    }
  };
  $('import-cancel').onclick = () => {
    close();
    $('import-file').focus();
  };
  $('import-add').onclick = async () => {
    const { bytes, results, app: of, runs } = waiting;
    const { sayMerge } = await load();
    let done = results;
    // What was there, in case the browser has no room for all of it.
    const before = Object.keys(results).map((name) => [name, read(name)]);
    try {
      // The server adds it itself, so that each thing keeps its commit.
      if (space()) done = await space().add(bytes);
      for (const [name, { added, text }] of Object.entries(done))
        if (added) localStorage.setItem(store(name), text);
    } catch (error) {
      if (!space())
        for (const [name, text] of before)
          if (text) localStorage.setItem(store(name), text);
          else localStorage.removeItem(store(name));
      close();
      return say(
        error.name === 'QuotaExceededError'
          ? 'This browser has no room for it. Nothing was added.'
          : error.message,
        true,
      );
    }
    close();
    chosen = of;
    changed();
    drawKept();
    draw();
    say(sayMerge(done, runs));
    $('import-file').focus();
  };
  return { draw: () => (close(), say(''), draw()) };
}
