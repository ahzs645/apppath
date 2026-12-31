// Which code a workspace belongs to: the repository, the branch and the commit.
import { execFileSync } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';

const git = (folder, ...args) => {
  try {
    return execFileSync('git', ['-C', folder, ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      maxBuffer: 64e6,
      // Reading must never change the checkout or ask for a password.
      env: { ...process.env, GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' },
    }).replace(/\n$/, '');
  } catch {
    return undefined;
  }
};

// "owner/name" on GitHub, or "host/path" elsewhere. An address can hold a user
// name and a password, and those are left out.
export function repoName(address = '') {
  const text = address.trim();
  const match =
    text.match(/^[a-z][a-z+.-]*:\/\/(?:[^/@]*@)?([^/:]+)(?::\d+)?\/(.+)$/i) ||
    text.match(/^(?:[^/@:]+@)?([^/:@]+\.[^/:@]+):(?!\/\/)(.+)$/);
  if (!match) return undefined;
  const host = match[1].toLowerCase();
  const path = match[2]
    .replace(/[?#].*$/, '')
    .replace(/\/+$/, '')
    .replace(/\.git$/, '')
    .replace(/^\/+/, '');
  if (!/^[\w.~-]+(?:\/[\w.~-]+)+$/.test(path)) return undefined;
  return /^(?:www\.|ssh\.)?github\.com$/.test(host)
    ? path.split('/').slice(0, 2).join('/')
    : host + '/' + path;
}

// What is known of a folder. A folder without Git has only its place.
export function sourceOf(folder) {
  const at = realpathSync(resolve(folder));
  const root = git(at, 'rev-parse', '--show-toplevel');
  if (!root) return { folder: at };
  const branch = git(root, 'symbolic-ref', '--short', '-q', 'HEAD');
  const commit = git(root, 'rev-parse', '-q', '--verify', 'HEAD');
  // The remote that the branch is pushed to, then origin, then any.
  const remotes = (git(root, 'remote') || '').split('\n').filter(Boolean);
  const own = branch && git(root, 'config', `branch.${branch}.remote`);
  const remote = [own, 'origin', ...remotes].find((name) => name && remotes.includes(name));
  const repo = remote && repoName(git(root, 'remote', 'get-url', remote));
  const changes = (
    git(root, 'status', '--porcelain', '--ignore-submodules=none', '--', '.', ':(exclude).apppath') || ''
  )
    .split('\n')
    .filter(Boolean).length;
  const remoteHas = (...only) => !!git(root, 'for-each-ref', '--count=1', ...only, 'refs/remotes');
  const pushed = !!commit && remoteHas('--contains', commit);
  const whole = git(root, 'rev-parse', '--is-shallow-repository') === 'false' && remoteHas();
  return {
    folder: root,
    ...(repo && { repo }),
    ...(branch && { branch }),
    ...(commit && { commit }),
    changes,
    // GitHub can show only what was pushed. Without the whole history or the
    // branches of the remote, nobody can tell.
    ...(commit && (pushed || whole) && { pushed }),
  };
}

// What an item in a workspace remembers. It has no place on this computer.
export const stampOf = ({ repo, branch, commit, changes, state }) => ({
  ...(repo && { repo }),
  ...(branch && { branch }),
  ...(commit && { commit }),
  ...(changes && { changed: true }),
  // The same commit with other changes is other code.
  ...(changes && state && { state }),
});

export const sayStamp = ({ repo, branch, commit, changed, changes } = {}) =>
  [
    repo,
    branch,
    commit && commit.slice(0, 7) + (changed || changes ? ' with changes that are not committed' : ''),
  ]
    .filter(Boolean)
    .join(' · ') || 'no repository';

// The apps that AppPath can run from a checkout, and what has to be there.
export const known = {
  tcger: {
    title: 'TCGer',
    marks: ['mobile-apps/ios/TCGer/TCGer', 'apps/mobile/src/App.tsx'],
    parts: ['packages/pack-core'],
  },
  pgmaps: {
    title: 'PGMaps',
    marks: ['apps/mobile/src/App.tsx', 'src', 'vendor'],
    parts: ['packages/geo-toolkit'],
  },
};
export const appIn = (folder) =>
  Object.keys(known).find((id) => known[id].marks.every((path) => existsSync(join(folder, path))));

// Submodules that were not fetched. They are empty folders.
export const missingParts = (folder) =>
  (git(folder, 'submodule', 'status') || '')
    .split('\n')
    .filter((line) => line.startsWith('-'))
    .map((line) => line.split(' ')[1]);
