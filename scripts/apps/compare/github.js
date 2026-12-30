// Two versions of TCGer, read from its own repository on GitHub. Names are only
// looked up among that repository's branches, tags and commits. Nothing that
// comes back is trusted: codes of commits are checked before they go into an
// address, and all text is shown as text.
import { kept, readFiles, readVersion, wanted } from '../instant/page/source.js';

const code = /^[0-9a-f]{40}$/;
const most = 300; // GitHub lists no more changed files than this
const keep = 10; // versions that the browser keeps
const branchesToTry = 8;

const checked = (sha) => {
  if (!code.test(sha)) throw Error('GitHub gave an answer that this page does not understand.');
  return sha;
};
const escaped = (name) => name.split('/').map(encodeURIComponent).join('/');

// What someone typed, as the plain name of a branch, a tag or a commit. A link
// to the repository's own pages is fine too.
export function readName(text, repo = 'ahzs645/TCGer') {
  let name = String(text ?? '').trim();
  if (/^https?:/i.test(name)) {
    let url;
    try {
      url = new URL(name);
    } catch {
      throw Error('This is not a link to a version of TCGer.');
    }
    const [, owner, project, kind, ...rest] = url.pathname.split('/');
    if (
      url.host !== 'github.com' ||
      (owner + '/' + project).toLowerCase() !== repo.toLowerCase() ||
      !['tree', 'commit', 'commits', 'releases'].includes(kind) ||
      !rest.length
    )
      throw Error(`Only versions of ${repo} can be compared.`);
    try {
      name = decodeURIComponent((kind === 'releases' ? rest.slice(1) : rest).join('/')).replace(/\/$/, '');
    } catch {
      throw Error('This is not a link to a version of TCGer.');
    }
  }
  name = name.replace(/^refs\/(?:heads|tags)\//, '');
  if (!name) throw Error('Write the name of a branch, a tag or a commit.');
  // Git's own rules for names, and no letters that mean something to GitHub:
  // “someone:branch” would be another person's copy.
  if (
    name.length > 200 ||
    !/^[A-Za-z0-9_][\w.\-/+@#=]*$/.test(name) ||
    /\.\.|\/\/|@\{|\/\.|\.$|\/$|\.lock(?:\/|$)/.test(name)
  )
    throw Error(`“${name.slice(0, 60)}” cannot be the name of a version of ${repo}.`);
  return name;
}

async function ask(repo, path) {
  let response;
  try {
    response = await fetch(`https://api.github.com/repos/${repo}/${path}`, {
      signal: AbortSignal.timeout(20000),
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
  } catch {
    throw Error('GitHub could not be reached. Check the connection and try again.');
  }
  if (response.ok) return response.json();
  if (response.status === 404 || response.status === 422) return undefined;
  const { headers } = response;
  if (response.status === 429 || (response.status === 403 && headers.get('x-ratelimit-remaining') === '0')) {
    const again = Number(headers.get('x-ratelimit-reset')) * 1000;
    const time =
      again > Date.now() &&
      new Date(again).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: false });
    throw Error(
      'GitHub answers a limited number of questions an hour from one connection, and that number is used up. ' +
        (time ? `Try again after ${time}.` : 'Try again later.'),
    );
  }
  throw Error('GitHub answered with an error (' + response.status + '). Try again later.');
}

// The branches and tags, with the commit that each stands on. They are read
// again after ten minutes.
export async function readList({ repo }) {
  const key = 'apppath-tcger-versions';
  const minutes = Math.floor(Date.now() / 600_000);
  try {
    const saved = JSON.parse(sessionStorage.getItem(key));
    if (saved?.minutes === minutes) return saved.list;
  } catch {}
  const [branches, tags] = await Promise.all(
    ['branches', 'tags'].map(async (kind) =>
      ((await ask(repo, kind + '?per_page=100')) || []).flatMap(({ name, commit }) =>
        typeof name === 'string' && code.test(commit?.sha) ? [{ name, sha: commit.sha }] : [],
      ),
    ),
  );
  const list = { branches, tags };
  try {
    sessionStorage.setItem(key, JSON.stringify({ minutes, list }));
  } catch {}
  return list;
}

// GitHub also finds commits that are only in someone else's copy of the
// repository. One of TCGer itself is on one of its branches or tags.
async function isOwn(repo, sha, { branches, tags }) {
  const all = [...branches, ...tags];
  if (all.some((entry) => entry.sha === sha)) return true;
  const main = branches.find(({ name }) => name === 'main');
  const heads = new Set([main, ...branches, ...tags].filter(Boolean).map((entry) => entry.sha));
  for (const head of [...heads].slice(0, branchesToTry)) {
    // The second page has no list of files, which nobody needs here.
    const answer = await ask(repo, `compare/${sha}...${head}?per_page=1&page=2`);
    if (['ahead', 'identical'].includes(answer?.status)) return true;
  }
  return false;
}

// Finds one version: { name, sha, kind }.
export async function findVersion(list, text) {
  const { repo, commit } = list;
  const name = readName(text, repo);
  const short = /^[0-9a-f]{7,40}$/i.test(name) && name.toLowerCase();
  if (short && commit.startsWith(short)) return { name: commit.slice(0, 7), sha: commit, kind: 'tested' };
  const known = await readList(list);
  for (const [kind, entries] of [
    ['branch', known.branches],
    ['tag', known.tags],
  ]) {
    const entry = entries.find((one) => one.name === name);
    if (entry) return { name, sha: entry.sha, kind };
  }
  if (short) {
    const sha = await kept('commit-' + short, async () => {
      const answer = await ask(repo, 'commits/' + short);
      if (!answer) return undefined;
      return (await isOwn(repo, checked(answer.sha), known)) ? answer.sha : undefined;
    });
    if (sha) return { name: sha.slice(0, 7), sha: checked(sha), kind: 'commit' };
  }
  // Only a very long list lacks a branch or a tag.
  for (const [kind, folder, entries] of [
    ['branch', 'heads', known.branches],
    ['tag', 'tags', known.tags],
  ]) {
    if (entries.length < 100) continue;
    let object = (await ask(repo, `git/ref/${folder}/${escaped(name)}`))?.object;
    if (object?.type === 'tag') object = (await ask(repo, 'git/tags/' + checked(object.sha)))?.object;
    if (object?.type === 'commit') return { name, sha: checked(object.sha), kind };
  }
  throw Error(`${repo} has no branch, tag or commit “${name}”.`);
}

// What lies between two commits. `base` is where they went apart: the changes
// of the second one start there.
export async function readChanges({ repo }, from, to) {
  if (from === to) return { status: 'identical', base: from, commits: [], ahead: 0, behind: 0, files: [] };
  return kept(`compare-${checked(from)}-${checked(to)}`, async () => {
    const answer = await ask(repo, `compare/${from}...${to}`);
    if (!answer) throw Error('These two versions have nothing in common, so GitHub cannot compare them.');
    const note = ({ sha, commit }) => ({
      sha: checked(sha),
      title: String(commit?.message || '')
        .split('\n')[0]
        .slice(0, 160),
      date: String(commit?.committer?.date || '').slice(0, 10),
    });
    const files = (answer.files || []).map((file) => ({
      name: String(file.filename),
      status: String(file.status),
      ...(file.status === 'renamed' && { before: String(file.previous_filename) }),
      more: Number(file.additions) || 0,
      less: Number(file.deletions) || 0,
    }));
    return {
      status: String(answer.status),
      base: checked(answer.merge_base_commit?.sha),
      ahead: Number(answer.ahead_by) || 0,
      behind: Number(answer.behind_by) || 0,
      first: note(answer.merge_base_commit),
      commits: (answer.commits || []).slice(-1).map(note),
      files,
      // A longer list is cut off without a word.
      cut: files.length >= most,
    };
  });
}

// The files of the app in one commit, each with the code of what is in it.
async function readTree({ repo, path }, sha) {
  return kept('tree-' + checked(sha), async () => {
    const answer = await ask(repo, `git/trees/${sha}:${escaped(path)}?recursive=1`);
    if (!answer) throw Error('One of these versions has no iPhone app in the usual folder.');
    if (answer.truncated) throw Error('GitHub gave only a part of the list of files.');
    return Object.fromEntries(
      answer.tree
        .filter((entry) => entry.type === 'blob' && wanted(entry.path))
        .map((entry) => [entry.path, entry.sha]),
    );
  });
}

// Takes a version that the browser has and reads only what is different.
async function patch(list, files, sha, { gone, now }, told) {
  return kept(sha, async () => {
    const next = { ...files };
    for (const name of gone) delete next['TCGer/' + name];
    return { ...next, ...(await readFiles(list, checked(sha), now, told)) };
  });
}
const differences = (before, after) => ({
  gone: Object.keys(before).filter((name) => !Object.hasOwn(after, name)),
  now: Object.keys(after).filter((name) => after[name] !== before[name]),
});

// The whole source of both sides, and the changed files that belong to the app.
export async function readBoth(list, changes, to, told = () => {}) {
  const { base } = changes;
  const inApp = (name) => (name?.startsWith(list.path + '/') ? name.slice(list.path.length + 1) : undefined);
  let before = await kept(base);
  if (!before) {
    const tested = await readVersion(list, undefined, told);
    before =
      base === list.commit
        ? tested
        : await patch(
            list,
            tested,
            base,
            differences(await readTree(list, list.commit), await readTree(list, base)),
            told,
          );
  }
  let changed = changes.files.flatMap(({ name, before: old, ...file }) => {
    const [now, then] = [inApp(name), inApp(old)];
    return now || then ? [{ ...file, name: now || then, was: then, out: !now }] : [];
  });
  let after = before;
  if (to !== base) {
    let step;
    if (changes.cut) {
      const [one, two] = [await readTree(list, base), await readTree(list, to)];
      step = differences(one, two);
      const known = new Map(changed.map((file) => [file.name, file]));
      changed = [
        ...step.now.map(
          (name) => known.get(name) || { name, status: Object.hasOwn(one, name) ? 'modified' : 'added' },
        ),
        ...step.gone.map((name) => known.get(name) || { name, status: 'removed' }),
      ];
    } else {
      const removed = ({ status, out }) => status === 'removed' || out;
      step = {
        gone: changed.flatMap((file) => [removed(file) && file.name, file.was]).filter(Boolean),
        now: changed.filter((file) => !removed(file) && wanted(file.name)).map(({ name }) => name),
      };
    }
    after = await patch(list, before, to, step, told);
  }
  await tidy(list);
  return { before, after, changed: changed.filter(({ name }) => wanted(name)) };
}

// Each version takes about two megabytes, so the browser keeps the last ones.
async function tidy({ commit }) {
  const cache = await globalThis.caches?.open('apppath-tcger-swift').catch(() => undefined);
  const versions = ((await cache?.keys()) || []).filter(({ url }) => {
    const name = url.split('/').at(-1);
    return code.test(name) && name !== commit;
  });
  for (const request of versions.slice(0, -keep)) await cache.delete(request);
}
