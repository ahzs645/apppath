// Which version of the code is on the phone: the files as they are now, or the
// last commit. Git is only read. Nothing is written to the repository, not even
// to its index, so the last commit is laid out in a temporary folder.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  watch,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve, sep } from 'node:path';

// Git must not write to the checkout or ask for a password.
const env = { ...process.env, GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' };
const bytes = (folder, ...args) =>
  new Promise((done) => {
    const child = spawn('git', ['-C', folder, ...args], { env, stdio: ['ignore', 'pipe', 'ignore'] });
    const parts = [];
    child.stdout.on('data', (part) => parts.push(part));
    child.on('error', () => done(undefined));
    child.on('close', (code) => done(code ? undefined : Buffer.concat(parts)));
  });
const git = async (...args) => (await bytes(...args))?.toString('utf8');
const line = async (...args) => (await git(...args))?.trim() || undefined;

/** What `git status --porcelain=v2 --branch -z` says. */
export function readStatus(text = '') {
  const files = [],
    about = {};
  const parts = text.split('\0');
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (part.startsWith('# ')) {
      const [, key, value] = part.match(/^# branch\.(\w+) (.*)$/) || [];
      if (key === 'oid' && value !== '(initial)') about.commit = value;
      if (key === 'head' && value !== '(detached)') about.branch = value;
      if (key === 'ab') [about.ahead, about.behind] = value.match(/\d+/g).map(Number);
      continue;
    }
    const kind = part[0];
    if (kind === '?') files.push({ path: part.slice(2), state: 'new', staged: false, unstaged: true });
    if (!['1', '2', 'u'].includes(kind)) continue;
    const fields = part.split(' ');
    const [, xy, sub] = fields;
    const path = fields.slice({ 1: 8, 2: 9, u: 10 }[kind]).join(' ');
    // A renamed file has its old name in the next part.
    const from = kind === '2' ? parts[++i] : undefined;
    const [x, y] = xy;
    const common = { path, staged: x !== '.', unstaged: y !== '.' };
    if (sub[0] === 'S') files.push({ ...common, state: 'moved', module: true });
    else if (kind === 'u') files.push({ ...common, state: 'conflict', staged: false, unstaged: true });
    else {
      const oid = fields[6];
      const old = /^0+$/.test(oid) ? undefined : { oid, mode: fields[3] };
      const gone = y === 'D' || (x === 'D' && y === '.');
      const isNew = x === 'A' || (kind === '2' && (x === 'R' || x === 'C'));
      files.push({
        ...common,
        state: gone ? 'deleted' : isNew ? (from ? 'renamed' : 'new') : 'changed',
        ...(from && { from }),
        ...(old && !from && { old }),
        ...(from && x !== 'C' && old && { oldFrom: old }),
      });
    }
  }
  return { ...about, files };
}

/** What `git diff --raw -z <commit>` says: a submodule beside its own commit. */
export function readRaw(text = '') {
  const parts = text.split('\0');
  const files = [];
  for (let i = 0; i + 1 < parts.length; i += 2) {
    const [mode, , oid, , state] = parts[i].slice(1).split(' ');
    const old = /^0+$/.test(oid) ? undefined : { oid, mode };
    files.push({
      path: parts[i + 1],
      state: state === 'A' ? 'new' : state === 'D' ? 'deleted' : state === 'U' ? 'conflict' : 'changed',
      ...(old && { old }),
    });
  }
  return files;
}

const busyWith = [
  ['rebase-merge', 'a rebase'],
  ['rebase-apply', 'a rebase'],
  ['MERGE_HEAD', 'a merge'],
  ['CHERRY_PICK_HEAD', 'a cherry-pick'],
  ['REVERT_HEAD', 'a revert'],
];

async function submodules(root) {
  const text = await git(root, 'ls-tree', '-r', '-z', 'HEAD');
  return (text || '')
    .split('\0')
    .filter((entry) => entry.startsWith('160000 '))
    .map((entry) => {
      const [about, path] = entry.split('\t');
      return { path, commit: about.split(' ')[2] };
    })
    .filter(({ path }) => existsSync(join(root, path, '.git')));
}

/**
 * Everything that is different from the last commit, also inside submodules: an
 * edit there runs on the phone too, and `git status` alone does not say which.
 */
export async function readCode(root) {
  const status = readStatus(
    await git(
      root,
      ...['status', '--porcelain=v2', '--branch', '-z', '--untracked-files=all', '--ignore-submodules=dirty'],
      ...['--', '.', ':(exclude).apppath'],
    ),
  );
  if (!status.commit && !(await line(root, 'rev-parse', '--git-dir'))) return { git: false, files: [] };
  const at = await line(root, 'rev-parse', '--absolute-git-dir');
  const doing = at && busyWith.find(([name]) => existsSync(join(at, name)))?.[1];
  const files = status.files.filter((file) => !file.module);
  const unknown = [];
  await Promise.all(
    (status.commit ? await submodules(root) : []).map(async ({ path, commit }) => {
      const folder = join(root, path);
      const [raw, others] = await Promise.all([
        git(
          folder,
          'diff',
          '--raw',
          '-z',
          '--no-renames',
          '--abbrev=64',
          '--ignore-submodules=all',
          commit,
          '--',
        ),
        git(folder, 'ls-files', '--others', '--exclude-standard', '-z'),
      ]);
      // The commit that the app asks for was never fetched here.
      if (raw === undefined) return unknown.push(path);
      for (const file of [
        ...readRaw(raw),
        ...(others || '')
          .split('\0')
          .filter(Boolean)
          .map((name) => ({ path: name, state: 'new' })),
      ])
        files.push({ ...file, path: path + '/' + file.path, staged: false, unstaged: true, in: path });
    }),
  );
  files.sort((a, b) => (a.path < b.path ? -1 : 1));
  const { commit, branch, ahead, behind } = status;
  const subject = commit && (await line(root, 'log', '-1', '--format=%s%x00%ct', '--no-show-signature'));
  const [title, time] = (subject || '').split('\0');
  return {
    git: true,
    ...(commit && { commit, title: title.slice(0, 120), time: Number(time) * 1000 }),
    ...(branch && { branch }),
    ...(ahead && { ahead }),
    ...(behind && { behind }),
    ...(doing && { doing }),
    ...(unknown.length && { unknown }),
    files,
    // Two times with the same commit can still be different code.
    ...(files.length && { state: stateOf(root, files) }),
  };
}

const digests = new Map();
function digestOf(path) {
  try {
    const { size, mtimeMs, ino } = statSync(path);
    const key = [size, mtimeMs, ino].join();
    if (digests.get(path)?.key !== key)
      digests.set(path, { key, value: createHash('sha256').update(readFileSync(path)).digest('hex') });
    return digests.get(path).value;
  } catch {
    return '';
  }
}
const stateOf = (root, files) => {
  const sum = createHash('sha256');
  for (const { path } of files) sum.update(path + '\0' + digestOf(join(root, path)) + '\0');
  return sum.digest('hex').slice(0, 7);
};

// A file as a checkout would have it: with the line ends and the filters that the
// repository asks for. One at a time, because Git's list form gives the size from
// before the filters.
const readBlob = (folder, path, name) => bytes(folder, 'cat-file', '--filters', '--path=' + path, name);

/** The changed files as the last commit has them. A file that it lacks is null. */
export async function committedFiles(root, { files }) {
  const all = new Map(files.map(({ path }) => [path, null]));
  const jobs = files.flatMap(({ path, state, in: module, old, from, oldFrom }) => {
    const folder = module ? join(root, module) : root;
    const name = module ? path.slice(module.length + 1) : path;
    return [
      ...(old ? [{ folder, name, whole: path, ...old }] : []),
      ...(oldFrom ? [{ folder: root, name: from, whole: from, ...oldFrom }] : []),
      // Two versions fight for this file. The commit still has one.
      ...(state === 'conflict' && !module ? [{ folder, name, whole: path, oid: 'HEAD:' + path }] : []),
    ];
  });
  await Promise.all(
    Array.from({ length: 12 }, async () => {
      for (let job; (job = jobs.pop());) {
        const content = await readBlob(job.folder, job.name, job.oid);
        if (content) all.set(job.whole, { content, mode: job.mode });
      }
    }),
  );
  return all;
}

const link = (from, to, isFolder) => {
  try {
    symlinkSync(from, to, isFolder ? 'junction' : 'file');
  } catch (error) {
    // Windows lets only some people link a file.
    if (isFolder || error.code !== 'EPERM') throw error;
    copyFileSync(from, to);
  }
};
/**
 * The last commit as a folder that can be built. What has not changed is a link
 * to the checkout, also what Git ignores, such as installed packages.
 */
export function layOut(root, folder, committed) {
  rmSync(folder, { recursive: true, force: true });
  const inside = new Map();
  for (const [path, file] of committed) {
    const parts = path.split('/');
    let at = inside;
    for (const part of parts.slice(0, -1)) {
      if (!(at.get(part) instanceof Map)) at.set(part, new Map());
      at = at.get(part);
    }
    if (!(at.get(parts.at(-1)) instanceof Map)) at.set(parts.at(-1), file);
  }
  const fill = (from, to, changed) => {
    mkdirSync(to, { recursive: true });
    const names = existsSync(from) ? readdirSync(from, { withFileTypes: true }) : [];
    for (const entry of names) {
      if (entry.name === '.git' || changed.has(entry.name)) continue;
      const path = join(from, entry.name);
      const isFolder =
        entry.isDirectory() ||
        (entry.isSymbolicLink() && statSync(path, { throwIfNoEntry: false })?.isDirectory());
      link(path, join(to, entry.name), isFolder);
    }
    for (const [name, what] of changed) {
      if (what instanceof Map) fill(join(from, name), join(to, name), what);
      else if (what?.mode === '120000') symlinkSync(what.content.toString('utf8'), join(to, name));
      else if (what) writeFileSync(join(to, name), what.content);
    }
  };
  fill(root, folder, inside);
  return folder;
}

/**
 * Follows one checkout. `changed` is called with what is different now, after a
 * save, a commit, or another branch.
 */
export function followCode(folder, { changed = () => {} } = {}) {
  const root = realpathSync(resolve(folder));
  let now = { git: undefined, files: [] };
  let place, gitFolder, running, again;
  const said = () =>
    JSON.stringify([now.commit, now.branch, now.doing, now.state, now.ahead, now.behind, now.files]);

  async function read() {
    const before = said();
    const first = now.git === undefined;
    const old = now.commit;
    now = await readCode(root);
    if (!first && said() !== before) changed(now, { moved: old !== now.commit });
    return now;
  }
  // One at a time. A call while one runs gets the one after it.
  function refresh() {
    if (running) return (again ||= running.then(() => ((again = undefined), refresh())));
    running = read().finally(() => (running = undefined));
    return running;
  }
  let waiting;
  const soon = () => {
    clearTimeout(waiting);
    waiting = setTimeout(refresh, 120);
  };
  const watched = [];
  let closed = false;
  const ready = (async () => {
    gitFolder = await line(root, 'rev-parse', '--absolute-git-dir');
    const common = await line(root, 'rev-parse', '--path-format=absolute', '--git-common-dir');
    // Closed while it started: the folder can be gone by now.
    if (closed) return now;
    for (const path of new Set([gitFolder, common].filter(Boolean)))
      watched.push(
        watch(path, (_, name) => {
          // A commit, a checkout, a stage or a stash writes one of these.
          if (!name || /^(?:HEAD|index|ORIG_HEAD|MERGE_HEAD|packed-refs|logs|refs)/.test(name)) soon();
        }),
      );
    for (const item of watched) item.on('error', () => {}).unref?.();
    return refresh();
  })();

  return {
    root,
    ready,
    refresh,
    soon,
    get now() {
      return now;
    },
    // Git is in the middle of changing the files, as when you choose a branch.
    async quiet(most = 15000) {
      const lock = gitFolder && join(gitFolder, 'index.lock');
      const began = Date.now();
      while (lock && existsSync(lock) && Date.now() - began < most)
        await new Promise((done) => setTimeout(done, 50));
    },
    // Lays out the last commit, and says which code that is.
    async committed() {
      for (let turn = 0; ; turn++) {
        const at = await refresh();
        if (!at.commit) throw Error('This folder has no commit yet.');
        place ||= realpathSync(mkdtempSync(join(tmpdir(), 'apppath-commit-')));
        const files = await committedFiles(root, at);
        const folder = layOut(root, join(place, 'app'), files);
        // A save while this ran could have got into it.
        const { commit, state } = await refresh();
        if ((commit === at.commit && state === at.state) || turn > 4) return { folder, commit, state };
      }
    },
    close() {
      closed = true;
      clearTimeout(waiting);
      for (const item of watched) item.close();
      if (place) rmSync(place, { recursive: true, force: true });
    },
  };
}

/** A name in the checkout for one in the laid out folder, or the other way. */
export const moveTo = (from, to) => (path) => {
  const name = relative(from, path);
  return name.startsWith('..') || name === '' || path.includes(sep + 'node_modules' + sep)
    ? path
    : join(to, name);
};
