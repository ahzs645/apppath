// Reads a public repository in the browser. No token, no cookies and no server
// of AppPath: GitHub says which files there are and gives each one. jsDelivr, a
// public copy of GitHub, helps out with the list when GitHub's limit is used up.
import { choose, foldersOf, isPicture, kindOf, licenceOf, limits, megabytes } from './files.js';
import { escaped, isCommit, splitRest } from './link.js';

const api = 'https://api.github.com/repos/';
const raw = 'https://raw.githubusercontent.com/';
const copy = 'https://data.jsdelivr.com/v1/packages/gh/';
const store = 'apppath-github';
const keep = 6; // repositories that the browser keeps
const together = 16;

export class ReadError extends Error {
  /** `kind` is for the page: link, missing, version, limit, offline, large, nothing or busy. */
  constructor(kind, message, more) {
    super(message);
    Object.assign(this, { kind }, more);
  }
}
const clock = (time) => new Date(time).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

// Reads an answer up to a size, whatever the server said about it.
async function bytesOf(response, most) {
  const tooLarge = () => new ReadError('large', `A file is larger than ${megabytes(most)}.`);
  if (Number(response.headers.get('content-length')) > most) throw tooLarge();
  const parts = [];
  let size = 0;
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > most) {
      reader.cancel();
      throw tooLarge();
    }
    parts.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return all;
}
const textOf = (bytes) => new TextDecoder().decode(bytes);

async function get(url, { signal, accept, wait = 25000, cache } = {}) {
  try {
    return await fetch(url, {
      signal: AbortSignal.any([AbortSignal.timeout(wait), ...(signal ? [signal] : [])]),
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'follow',
      ...(cache && { cache }),
      ...(accept && { headers: { Accept: accept } }),
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ReadError('offline', 'GitHub could not be reached. Check the connection and try again.', {
      retry: true,
    });
  }
}

// One question to GitHub's own service, which has a limit for each connection.
async function ask(path, options) {
  const response = await get(api + path, options);
  if (response.ok) return response;
  const { status, headers } = response;
  if (status === 404 || status === 409 || status === 422) return { status };
  const later = Number(headers.get('retry-after')) * 1000;
  if (status === 429 || later || (status === 403 && headers.get('x-ratelimit-remaining') === '0')) {
    const until = later ? Date.now() + later : Number(headers.get('x-ratelimit-reset')) * 1000;
    const known = until > Date.now() && until < Date.now() + 864e5;
    throw new ReadError(
      'limit',
      'GitHub answers 60 questions an hour from one connection, and they are used up. ' +
        (known ? `Try again after ${clock(until + 60000)}.` : 'Try again later.'),
      { until: known ? until : undefined, retry: true },
    );
  }
  throw new ReadError('busy', `GitHub answered with an error (${status}). Try again later.`, { retry: true });
}

const noRepo = (repo) =>
  new ReadError(
    'missing',
    `There is no public repository “${repo}”. Check the spelling. A private one cannot be read here.`,
  );

async function commitOf(repo, ref, signal) {
  const answer = await ask(`${repo}/commits/${escaped(ref || 'HEAD')}`, {
    signal,
    accept: 'application/vnd.github.sha',
  });
  if (answer.status === 409) throw new ReadError('nothing', `“${repo}” is empty.`);
  if (answer.status !== 200) return { status: answer.status };
  const sha = textOf(await bytesOf(answer, 100_000)).trim();
  // GitHub can send all of the commit instead of its code.
  const code = isCommit(sha) ? sha : sha.match(/^\{\s*"sha":\s*"([0-9a-f]{40})"/)?.[1];
  if (!code) throw new ReadError('busy', 'GitHub gave an answer that this page does not understand.');
  return { sha: code };
}

/** Finds the commit of a link: { repo, sha, ref, path }. */
export async function resolve({ repo, ref, path, rest }, { signal } = {}) {
  if (rest) {
    // "tree/a/b/c": the branch is mostly "a". Git does not allow "a" beside "a/b".
    const [first, ...more] = rest.split('/');
    const { sha } = await commitOf(repo, first, signal);
    if (sha) return { repo, sha, ref: first, path: more.join('/') };
    for (const kind of ['heads', 'tags']) {
      const answer = await ask(`${repo}/git/matching-refs/${kind}/${escaped(first)}`, { signal });
      if (answer.status !== 200) throw noRepo(repo);
      const list = JSON.parse(textOf(await bytesOf(answer, limits.list)));
      const start = `refs/${kind}/`;
      const found = splitRest(
        rest,
        list.map((one) => String(one.ref).slice(start.length)),
      );
      if (!found) continue;
      const { sha } = await commitOf(repo, start.slice(5) + found.ref, signal);
      if (sha) return { repo, sha, ...found };
    }
    throw new ReadError('version', `“${repo}” has no branch, tag or commit “${first}”.`);
  }
  if (isCommit(ref)) return { repo, sha: ref, ref: '', path };
  const { sha, status } = await commitOf(repo, ref, signal);
  if (sha) return { repo, sha, ref: ref === 'HEAD' || sha.startsWith(ref) ? '' : ref, path };
  // GitHub says 404 for a repository and 422 for a version that is not there.
  if (!ref || status === 404) throw noRepo(repo);
  throw new ReadError('version', `“${repo}” has no branch, tag or commit “${ref}”.`);
}

const clean = (list) =>
  list.filter(
    ({ name }) =>
      typeof name === 'string' &&
      name.length < 500 &&
      !name.split('/').some((part) => !part || part === '..'),
  );
// The list of files, from GitHub or from its copy.
async function listOf({ repo, sha, path }, signal) {
  let limit;
  try {
    // A folder is asked for alone, because GitHub cuts the list of a large repository.
    for (const at of path ? ['', path] : ['']) {
      const answer = await ask(`${repo}/git/trees/${sha}${at && ':' + escaped(at)}?recursive=1`, { signal });
      if (answer.status !== 200) {
        if (at) throw new ReadError('version', `This version of “${repo}” has no folder “${path}”.`);
        throw noRepo(repo);
      }
      const { tree, truncated } = JSON.parse(textOf(await bytesOf(answer, limits.list)));
      if (truncated && path && !at) continue;
      return {
        cut: !!truncated,
        modules: tree.filter(({ type }) => type === 'commit').length,
        list: clean(
          tree
            // 120000 is a link to another file.
            .filter(({ type, mode }) => type === 'blob' && mode !== '120000')
            .map((entry) => ({ name: (at && at + '/') + entry.path, size: Number(entry.size) || 0 })),
        ),
      };
    }
  } catch (error) {
    if (signal?.aborted || !['limit', 'offline', 'busy'].includes(error.kind)) throw error;
    if (setting('copy') === 'wait') throw error;
    limit = error;
  }
  const answer = await get(`${copy}${repo}@${sha}?structure=flat`, { signal }).catch(() => undefined);
  if (!answer?.ok) throw limit;
  const { files } = JSON.parse(textOf(await bytesOf(answer, limits.list)));
  if (!Array.isArray(files)) throw limit;
  return {
    copy: true,
    modules: 0,
    list: clean(
      files.map(({ name, size }) => ({ name: String(name).replace(/^\//, ''), size: Number(size) || 0 })),
    ),
  };
}

const pointer = 'version https://git-lfs.github.com/spec/v1';
const isPointer = (bytes) => bytes.length < 1000 && textOf(bytes.subarray(0, pointer.length)) === pointer;
async function readFile({ repo, sha }, name, most, signal) {
  const address = raw + repo + '/' + sha + '/' + escaped(name);
  for (let tries = 0; ; tries++) {
    try {
      // The commit is in the address, so the answer never changes.
      const response = await get(address, { signal, cache: 'force-cache' });
      if (response.ok) return await bytesOf(response, most);
      if (response.status === 404) return undefined;
      if (response.status === 429 || tries > 1)
        throw new ReadError(
          'busy',
          response.status === 429
            ? 'GitHub gives no more files to this connection for now. Try again in a few minutes.'
            : `GitHub answered with an error (${response.status}). Try again later.`,
          { retry: true },
        );
    } catch (error) {
      if (signal?.aborted || error.kind !== 'offline' || tries > 1) throw error;
    }
    await new Promise((next) => setTimeout(next, 400 * (tries + 1)));
  }
}

const keyOf = ({ repo, sha, path }) => [repo.toLowerCase(), sha, path || ''].join('/');
const placeOf = (key) => new URL('./kept/' + encodeURIComponent(key), import.meta.url);
// Settings › General in the viewer has these two.
const setting = (name) => {
  try {
    return localStorage.getItem('apppath-github-' + name);
  } catch {
    return undefined;
  }
};
const open = () => globalThis.caches?.open(store).catch(() => undefined);

/**
 * The files of one commit: { repo, sha, path, files, pictures, licence, … }.
 * `told` hears { done, all } while they arrive. What was read once stays in the
 * browser, because a commit never changes.
 */
export async function readRepo(at, { signal, told = () => {} } = {}) {
  const cache = await open();
  const place = placeOf(keyOf(at));
  const old = await cache?.match(place);
  if (old) return { ...(await old.json()), ...at, kept: true };

  const { list, cut, modules, copy } = await listOf(at, signal);
  const chosen = choose(list, at.path);
  const licence = chosen.licence && (await readFile(at, chosen.licence, 200_000, signal));
  if (at.path && !list.some(({ name }) => name === at.path || name.startsWith(at.path + '/')))
    throw new ReadError('version', `This version of “${at.repo}” has no folder “${at.path}”.`);
  if (!chosen.swift) {
    const about = list
      .filter(
        ({ name, size }) =>
          /(?:^|\/)package\.json$/.test(name) && size < 100_000 && !/node_modules/.test(name),
      )
      .sort((a, b) => a.name.length - b.name.length)
      .slice(0, 3);
    const packages = await Promise.all(about.map(({ name }) => readFile(at, name, 100_000, signal)));
    const { kind, why } = kindOf(
      at.path ? list.filter(({ name }) => name.startsWith(at.path)) : list,
      packages.map((bytes) => bytes && textOf(bytes)).join('\n'),
    );
    if (cut) throw new ReadError('large', tooMany(at, 'GitHub cannot list all of it.'), { folders: [] });
    throw new ReadError(
      'nothing',
      `${kind ? `This is ${/^[AO]/.test(kind) ? 'an' : 'a'} ${kind} project. ` : ''}${why}`,
      {
        about: kind,
      },
    );
  }
  if (chosen.tooLarge)
    throw new ReadError(
      'large',
      tooMany(
        at,
        `It has ${chosen.swift.toLocaleString()} Swift files with ${megabytes(chosen.size)}. ` +
          `This page reads up to ${limits.files.toLocaleString()} files and ${megabytes(limits.total)}.`,
      ),
      { folders: foldersOf(list, at.path) },
    );

  const files = {};
  const waiting = [...chosen.read].reverse();
  const all = waiting.length;
  let done = 0;
  told({ done, all });
  await Promise.all(
    Array.from({ length: together }, async () => {
      for (let file; (file = waiting.pop());) {
        const bytes = await readFile(at, file.name, limits.file, signal);
        if (bytes && !isPointer(bytes)) files[file.name] = textOf(bytes);
        told({ done: ++done, all });
      }
    }),
  );
  const value = {
    repo: at.repo,
    sha: at.sha,
    ref: at.ref,
    path: at.path || '',
    files,
    pictures: chosen.pictures.map(({ name }) => name),
    licence: licenceOf(licence && textOf(licence)),
    left: chosen.left.length,
    cut: !!cut,
    modules,
    copy: !!copy,
    size: chosen.size,
  };
  if (setting('keep') === 'no') return value;
  await cache?.put(place, new Response(JSON.stringify(value))).catch(() => {});
  const kept = ((await cache?.keys()) || []).slice(0, -keep);
  for (const request of kept) await cache.delete(request);
  return value;
}
const tooMany = ({ repo, path }, why) =>
  `“${path || repo}” is too large to read as a whole. ${why} Give one of its folders.`;

/** Finds the files of a picture by the name that the code gives it. */
export function picturesOf({ repo, sha, pictures, files }, front = '') {
  let room = limits.pictures;
  return (name) => {
    const folder = '/' + String(name).split('/').at(-1) + '.imageset/';
    const found = pictures.filter((file) => ('/' + file).includes(folder) && isPicture(file)).slice(0, 4);
    if (!found.length || room <= 0) return undefined;
    return async () => {
      const parts = await Promise.all(
        found.map(async (file) => [front + file, await readFile({ repo, sha }, file, limits.picture)]),
      );
      const ready = parts.filter(([, bytes]) => bytes && !isPointer(bytes));
      if (!ready.length) throw Error('This picture is not in the repository itself');
      room -= ready.reduce((sum, [, bytes]) => sum + bytes.length, 0);
      const about = found[0].slice(0, found[0].lastIndexOf('/')) + '/Contents.json';
      return Object.fromEntries([...ready, ...(files[about] ? [[front + about, files[about]]] : [])]);
    };
  };
}

// The repositories that were opened, newest first. Only in this browser.
const list = 'apppath-github-recent';
const mostRecent = 8;
export function recent() {
  try {
    const rows = JSON.parse(localStorage.getItem(list));
    return rows
      .filter(({ repo, sha }) => typeof repo === 'string' && isCommit(sha))
      .map(({ repo, sha, ref, path, screens }) => ({
        repo,
        sha,
        ref: String(ref || ''),
        path: String(path || ''),
        screens: Number(screens) || 0,
      }))
      .slice(0, mostRecent);
  } catch {
    return [];
  }
}
const same = (a, b) => a.repo.toLowerCase() === b.repo.toLowerCase() && (a.path || '') === (b.path || '');
const save = (rows) => {
  try {
    if (rows.length) localStorage.setItem(list, JSON.stringify(rows));
    else localStorage.removeItem(list);
  } catch {
    // Storage can be off. Nothing is remembered then.
  }
};
export function remember({ repo, sha, ref, path, screens }) {
  if (setting('keep') === 'no') return;
  const row = { repo, sha, ref, path, screens };
  save([row, ...recent().filter((other) => !same(other, row))].slice(0, mostRecent));
}
/** Forgets one repository, or all of them, with the files that were kept. */
export async function forget(row) {
  save(row ? recent().filter((other) => !same(other, row)) : []);
  if (!row) return globalThis.caches?.delete(store).catch(() => false);
  const cache = await open();
  for (const request of (await cache?.keys()) || []) {
    const key = decodeURIComponent(request.url.split('/').at(-1));
    const [who, name, , ...path] = key.split('/');
    if (who + '/' + name === row.repo.toLowerCase() && path.join('/') === (row.path || ''))
      await cache.delete(request);
  }
}
