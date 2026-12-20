import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync, mkdirSync } from 'node:fs';
import sources from '../sources.json' with { type: 'json' };

// Keep upstream trees isolated. Never move a working branch or discard edits.
export function checkout(id) {
  if (!Object.hasOwn(sources, id)) throw Error('Unknown repository ' + id);
  const source = sources[id];
  const root = source.web ? '.sources' : '.runtimes';
  const cwd = root + '/' + id;
  const url = 'https://github.com/' + source.repo + '.git';
  const git = (...args) =>
    execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();
  return { source, cwd, git, url };
}

export function sourceLinks() {
  return Object.fromEntries(
    Object.keys(sources).map((id) => {
      const { source, cwd, git, url } = checkout(id);
      let state = 'Pinned';
      if (existsSync(cwd + '/.git')) {
        try {
          state =
            git('remote', 'get-url', 'origin') === url && git('rev-parse', 'HEAD') === source.revision
              ? 'Linked'
              : 'Different checkout';
        } catch {
          state = 'Check checkout';
        }
      }
      return [id, state];
    }),
  );
}

export function sync(id) {
  const { source, cwd, git, url } = checkout(id);
  if (!existsSync(cwd + '/.git')) {
    if (existsSync(cwd)) throw Error(cwd + ' already exists without a checkout');
    mkdirSync(cwd, { recursive: true });
    git('init', '-q');
  }
  if (!git('remote').split('\n').includes('origin')) git('remote', 'add', 'origin', url);
  if (git('remote', 'get-url', 'origin') !== url) throw Error('Unexpected origin in ' + cwd);
  if (git('status', '--porcelain')) throw Error('Preserve local changes in ' + cwd + ' before syncing.');
  const before = git('rev-parse', '--revs-only', 'HEAD');
  if (before !== source.revision) {
    const opts = source.sparse ? ['--filter=blob:none'] : [];
    if (source.sparse) {
      git('config', 'remote.origin.promisor', 'true');
      git('config', 'remote.origin.partialclonefilter', 'blob:none');
    }
    git('fetch', '--depth=1', ...opts, 'origin', source.revision);
    if (source.sparse) git('sparse-checkout', 'set', ...source.sparse);
    git('checkout', '--detach', source.revision);
  }
  if (source.submodules) git('submodule', 'update', '--init', '--depth=1', '--', ...source.submodules);
  console.log(id, git('rev-parse', 'HEAD'), cwd);
}
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const [, , command = 'status', ...ids] = process.argv;
  if (!['sync', 'check', 'status'].includes(command)) throw Error('Use status, check or sync.');
  for (const id of ids.length ? ids : Object.keys(sources)) {
    const { source, cwd, git, url } = checkout(id);
    if (command === 'sync') {
      sync(id);
      continue;
    }
    const installed = existsSync(cwd + '/.git') ? git('rev-parse', '--revs-only', 'HEAD') : undefined;
    const latest =
      command === 'check'
        ? execFileSync('git', ['ls-remote', url, 'HEAD'], { encoding: 'utf8' }).split(/\s/)[0]
        : undefined;
    console.log(
      source.repo,
      source.revision.slice(0, 10),
      installed === source.revision ? 'linked' : installed ? 'different checkout' : 'pinned',
      latest ? (latest === source.revision ? 'current' : 'new HEAD ' + latest) : '',
    );
  }
}
