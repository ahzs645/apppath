// A workspace keeps what is made with AppPath for one app: notes, links,
// workflows, versions and runs. It is a folder of its own, by default in
// ~/AppPath, so nothing is written to the app's repository. It remembers which
// repository, branch and commit it was used with, and so does each thing in it.
import { createHash, randomUUID } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { readFlows } from '../board/flows.js';
import { fileName, fileOf, format, openFiles, packFiles, readFile } from './file.js';
import { lists, merge } from './merge.js';
import { stampOf } from './source.js';

export { fileName, format, lists };
export const homeFolder = () => resolve(process.env.APPPATH_HOME || join(homedir(), 'AppPath'));
// Written by an agent, or for it. "agent" has only what happens right now.
const folders = ['flows', 'versions', 'agent', 'runs'];
const mostText = 8e6;

const read = (file) => {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return undefined;
  }
};
// Never half a file, also when the computer stops in between.
function write(file, text) {
  const next = `${file}.${process.pid}.new`;
  writeFileSync(next, text);
  renameSync(next, file);
}
const say = (value) => JSON.stringify(value, null, 2) + '\n';
const digest = (text) => createHash('sha256').update(text).digest('hex').slice(0, 16);
const isWorkspace = (folder) => read(join(folder, 'workspace.json'))?.format === format;

export function allWorkspaces(home = homeFolder()) {
  if (!existsSync(home)) return [];
  return readdirSync(home, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && isWorkspace(join(home, entry.name)))
    .map((entry) => workspaceAt(join(home, entry.name)))
    .sort((a, b) => (b.about.openedAt || '').localeCompare(a.about.openedAt || ''));
}

// The one for this code: a clone of the same repository, or the same folder
// when there is no repository. One that is not tied to any code is not guessed.
export const workspaceFor = (source, all) =>
  all.find(
    ({ about, local }) =>
      about.tied !== false &&
      (source.repo
        ? about.source?.repo === source.repo
        : !about.source?.repo && local.folder === source.folder),
  );

export function createWorkspace({ name, app, source = {}, tied = true, at, home = homeFolder() }) {
  let folder = at;
  if (!folder) {
    const first = name;
    folder = join(home, fileName(name));
    for (let n = 2; existsSync(folder); n++) folder = join(home, fileName((name = `${first} ${n}`)));
  }
  if (existsSync(folder) && readdirSync(folder).length) throw Error(folder + ' is not empty.');
  mkdirSync(folder, { recursive: true });
  write(
    join(folder, 'workspace.json'),
    say({ format, id: randomUUID(), name, app, tied, madeAt: new Date().toISOString() }),
  );
  // For those who keep it in Git: what is only for this computer, and runs,
  // whose pictures and requests can be private.
  write(join(folder, '.gitignore'), 'local.json\nserver.json\nagent/\nruns/\n*.new\n');
  const made = workspaceAt(folder);
  made.opened(source);
  return made;
}

export function workspaceAt(folder) {
  const path = (...names) => join(folder, ...names);
  const about = read(path('workspace.json'));
  if (about?.format !== format) throw Error(folder + ' is not a workspace of AppPath.');
  const local = read(path('local.json')) || {};
  const stamps = read(path('stamps.json')) || {};
  const saveAbout = () => write(path('workspace.json'), say(about));
  let source = local.source || about.source || {};

  const workspace = {
    folder,
    about,
    local,
    get source() {
      return source;
    },
    // Remember the code. One that is not tied remembers nothing of it.
    opened(now) {
      const time = new Date().toISOString();
      source = about.tied === false ? {} : now;
      about.openedAt = time;
      const stamp = stampOf(source);
      if (Object.keys(stamp).length) {
        about.source = stamp;
        const last = about.used?.at(-1);
        if (last?.commit !== stamp.commit || last?.branch !== stamp.branch)
          about.used = [...(about.used || []), { ...stamp, since: time }].slice(-200);
      } else if (about.tied === false) {
        delete about.source;
      }
      // The place on this computer stays on this computer.
      local.folder = now.folder;
      write(path('local.json'), say({ folder: now.folder, source }));
      saveAbout();
    },
    // The same commit with other changes. It is not worth a write.
    saw(now) {
      if (about.tied !== false) source = now;
    },
    tie(tied) {
      about.tied = tied;
      if (!tied) {
        delete about.source;
        delete about.used;
        for (const key of Object.keys(stamps)) delete stamps[key];
        write(path('stamps.json'), say(stamps));
        source = {};
        write(path('local.json'), say({ folder: local.folder }));
      }
      saveAbout();
    },
    place(name) {
      if (!folders.includes(name)) throw Error('No such part of a workspace: ' + name);
      mkdirSync(path(name), { recursive: true });
      return path(name);
    },
    list(name) {
      if (!lists.includes(name)) return undefined;
      const file = path(fileOf(name));
      return existsSync(file) ? readFileSync(file, 'utf8') : undefined;
    },
    // A list as the browser has it. What is new gets today's branch and commit.
    // `committed` is for what was made while the phone had the last commit.
    keep(name, text, { committed = false } = {}) {
      if (!lists.includes(name)) throw Error('No such list: ' + name);
      if (text.length > mostText) throw Error('That is too much for one list.');
      if (name !== 'links') JSON.parse(text);
      write(path(fileOf(name)), text);
      workspace.stamp(name, itemsOf(name, text), committed);
    },
    stamp(kind, items, committed = false) {
      const now = stampOf(committed ? { ...source, changes: 0 } : source);
      const keys = new Set(items.map((item) => kind + '/' + digest(item)));
      let changed = false;
      for (const key of Object.keys(stamps))
        if (key.startsWith(kind + '/') && !keys.has(key)) {
          delete stamps[key];
          changed = true;
        }
      if (about.tied !== false)
        for (const key of keys)
          if (!stamps[key]) {
            stamps[key] = { ...now, time: new Date().toISOString() };
            changed = true;
          }
      if (changed) write(path('stamps.json'), say(stamps));
    },
    stampFor: (kind, item) => stamps[kind + '/' + digest(item)],
    // The files that an agent wrote, stamped like the lists.
    stampFiles() {
      for (const name of ['flows', 'versions'])
        workspace.stamp(
          'agent-' + name,
          (existsSync(path(name)) ? readdirSync(path(name)) : [])
            .filter((file) => file.endsWith('.txt'))
            .map((file) => file + '\n' + readFileSync(path(name, file), 'utf8')),
        );
    },
    counts() {
      const count = (name) => (existsSync(path(name)) ? readdirSync(path(name)) : []);
      // One that came from a file in here is counted there.
      const many = (name) =>
        itemsOf(name, workspace.list(name) || '').filter((item) => name === 'links' || !JSON.parse(item).file)
          .length;
      const texts = (name) => count(name).filter((file) => file.endsWith('.txt')).length;
      return {
        notes: many('notes'),
        links: many('links'),
        workflows: many('flows') + texts('flows'),
        versions: many('versions') + texts('versions'),
        runs: count('runs').filter((id) => existsSync(path('runs', id, 'run.json'))).length,
      };
    },
    running() {
      const found = read(path('server.json'));
      if (!found) return undefined;
      try {
        process.kill(found.pid, 0);
        return found;
      } catch {
        return undefined;
      }
    },
    runs: (server) => write(path('server.json'), say(server)),
    stops(pid) {
      if (read(path('server.json'))?.pid === pid) rmSync(path('server.json'), { force: true });
    },
    // Adds what is in a file. What is there already stays as it is.
    // `shipped` are workflows that the site has already.
    add(bytes, shipped = []) {
      const { about: theirs, lists: more, stamps: made, runs } = readFile(bytes);
      if (theirs.app !== about.app)
        throw Error(`“${theirs.name}” is a workspace for another app, ${theirs.app}.`);
      const from = made ? JSON.parse(made) : {};
      const written = existsSync(path('flows')) ? readdirSync(path('flows')) : [];
      const has = written
        .filter((name) => name.endsWith('.txt'))
        .flatMap((name) => readFlows(readFileSync(path('flows', name), 'utf8')).flows);
      const results = {};
      for (const name of lists) {
        const result = merge(name, workspace.list(name), more[name], [...has, ...shipped]);
        results[name] = result;
        if (!result.added) continue;
        // Each thing keeps the commit that it was made at, or the one of its file.
        if (about.tied !== false)
          for (const [now, was] of result.pairs)
            stamps[name + '/' + digest(now)] ??= from[name + '/' + digest(was)] || {
              ...theirs.source,
              time: theirs.madeAt,
            };
        workspace.keep(name, result.text);
      }
      write(path('stamps.json'), say(stamps));
      return { results, runs };
    },
    // One file for somebody else, or for another computer.
    pack({ runs = false } = {}) {
      const files = {};
      const add = (at) => {
        for (const entry of readdirSync(at, { withFileTypes: true })) {
          const file = join(at, entry.name);
          const name = relative(folder, file).split(sep).join('/');
          if (/^(?:local|server)\.json$|^agent(?:\/|$)|\.new$/.test(name)) continue;
          if (!runs && /^runs(?:\/|$)/.test(name)) continue;
          if (entry.isDirectory()) add(file);
          else if (entry.isFile()) files[name] = readFileSync(file);
        }
      };
      add(folder);
      return Buffer.from(packFiles(files));
    },
  };
  return workspace;
}

// The parts of a list, so that each can have its own commit.
function itemsOf(name, text) {
  if (name === 'links')
    return text
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith('==='));
  try {
    const list = JSON.parse(text);
    return Array.isArray(list) ? list.map((item) => JSON.stringify(item)) : [];
  } catch {
    return [];
  }
}

export function unpack(bytes, { home = homeFolder() } = {}) {
  const { about, files } = openFiles(bytes);
  if (allWorkspaces(home).some((item) => item.about.id === about.id))
    throw Error(
      `You already have this workspace, “${about.name}”. Add what is new with --into "${about.name}".`,
    );
  const base = join(home, fileName(about.name));
  let folder = base;
  for (let n = 2; existsSync(folder); n++) folder = base + '-' + n;
  files['workspace.json'] = Buffer.from(say(about));
  for (const [name, content] of Object.entries(files)) {
    const file = join(folder, name);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
  }
  return workspaceAt(folder);
}

// By name, by folder, or the one whose server is running.
export function findWorkspace(asked, home = homeFolder()) {
  if (asked) {
    if (existsSync(asked) && statSync(asked).isDirectory() && isWorkspace(asked))
      return workspaceAt(realpathSync(asked));
    const found = allWorkspaces(home).filter(
      ({ about, folder }) => about.name === asked || about.id === asked || folder === join(home, asked),
    );
    if (found.length > 1)
      throw Error(`There are ${found.length} workspaces called “${asked}”. Use the folder.`);
    if (!found.length) throw Error(`There is no workspace called “${asked}”.`);
    return found[0];
  }
  return undefined;
}
