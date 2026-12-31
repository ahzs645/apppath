// Keeps what every screen looked like in each published version. A picture is
// stored once and used by all the versions in which it looked the same.
//   npm run history -- --pull             start from the published versions
//   npm run history -- --keep             add the pictures of now
//   npm run history -- --keep --from <folder> --at <commit>   an older set
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { flowText, pictureFile, pictureFolder, pinsOf } from '../board/pack.js';
import { flowRows, readFlows } from '../board/flows.js';
import { differencesOf } from '../board/past.js';
import { compareFolders } from '../compare/folders.js';
import { historyFolder } from './pack.js';

const root = fileURLToPath(new URL('../../..', import.meta.url));
const most = 12;
const schemes = ['light', 'dark'];
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const json = (file, other) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : other);
const save = (file, value) => writeFileSync(file, JSON.stringify(value) + '\n');

// Views that are the same as before use the picture that is kept already.
export async function keepVersion({ folder, from, rows, about, compare = compareFolders, limit = most }) {
  mkdirSync(join(folder, 'p'), { recursive: true });
  const index = json(join(folder, 'index.json'), { version: 1, versions: [] });
  const last = index.versions[0] && json(join(folder, index.versions[0].id + '.json'));
  const measured = json(join(from, 'inspections.json'), {});
  const taken = json(join(from, 'taken.json'), {});
  const known = rows.filter(({ id }) =>
    schemes.some((scheme) => existsSync(join(from, pictureFile(id, scheme)))),
  );
  assert(known.length, 'There are no pictures in ' + from);

  // The comparison reads folders, so lay the two versions out as folders.
  const work = mkdtempSync(join(tmpdir(), 'apppath-history-'));
  try {
    let since;
    if (last) {
      const [before, after] = ['before', 'after'].map((name) => join(work, name));
      for (const place of [before, after]) mkdirSync(place);
      for (const [id, row] of Object.entries(last.views))
        for (const scheme of schemes)
          if (row[scheme])
            copyFileSync(join(folder, 'p', row[scheme] + '.webp'), join(before, pictureFile(id, scheme)));
      for (const { id } of known)
        for (const scheme of schemes) {
          const name = pictureFile(id, scheme);
          if (existsSync(join(from, name))) copyFileSync(join(from, name), join(after, name));
        }
      save(join(before, 'inspections.json'), json(join(folder, 'measured.json'), {}));
      save(join(after, 'inspections.json'), measured);
      since = await compare(before, after);
    }
    const views = {};
    for (const { id, title, group, app } of known) {
      const at = taken[id]?.light || taken[id]?.dark;
      const view = (views[id] = { title, group, app, ...(at && { at: at.slice(0, 7) }) });
      for (const scheme of schemes) {
        const file = join(from, pictureFile(id, scheme));
        if (!existsSync(file)) continue;
        const old = last?.views[id]?.[scheme];
        const change = since?.screens[id];
        if (old && !change?.[scheme]) {
          view[scheme] = old;
          continue;
        }
        const bytes = readFileSync(file);
        view[scheme] = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
        const kept = join(folder, 'p', view[scheme] + '.webp');
        if (!existsSync(kept)) writeFileSync(kept, bytes);
      }
    }
    const { date, commit, apps, name } = about;
    const id = date.slice(0, 10) + '-' + commit.slice(0, 7);
    const version = {
      version: 1,
      id,
      views,
      // That a view has no picture does not say that it is new or gone.
      unseen: rows.flatMap((row) => (views[row.id] ? [] : [row.id])),
      ...(since && { since: { from: last.id, screens: since.screens } }),
    };
    let counts;
    if (last) {
      const all = [...differencesOf([version, last]).values()];
      const count = (kind) => all.filter((row) => row.kind === kind).length;
      counts = { changed: count('changed'), added: count('added'), gone: count('gone') };
      if (!all.length && known.every((row) => last.views[row.id])) return { index, counts };
    }
    assert(!index.versions.some((one) => one.id === id), id + ' is kept already');
    save(join(folder, id + '.json'), version);
    save(
      join(folder, 'measured.json'),
      Object.fromEntries(
        Object.keys(views).flatMap((view) =>
          measured[view]?.controls ? [[view, { controls: measured[view].controls }]] : [],
        ),
      ),
    );
    index.versions.unshift({
      id,
      date,
      commit,
      apps,
      ...(name && { name }),
      views: Object.keys(views).length,
      ...(counts && { counts }),
    });
    for (const { id: old } of index.versions.splice(limit))
      rmSync(join(folder, old + '.json'), { force: true });
    save(join(folder, 'index.json'), index);
    dropUnused(folder, index);
    return { index, counts, id };
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}
function dropUnused(folder, index) {
  const used = new Set(
    index.versions.flatMap(({ id }) =>
      Object.values(json(join(folder, id + '.json')).views).flatMap((row) =>
        schemes.map((one) => row[one] + '.webp'),
      ),
    ),
  );
  for (const name of readdirSync(join(folder, 'p'))) if (!used.has(name)) rmSync(join(folder, 'p', name));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({
    options: {
      pull: { type: 'boolean' },
      keep: { type: 'boolean' },
      from: { type: 'string', default: pictureFolder },
      at: { type: 'string', default: 'HEAD' },
      name: { type: 'string' },
    },
  });
  if (values.pull) {
    git('fetch', '-q', 'origin', 'gh-pages');
    if (git('ls-tree', '--name-only', 'FETCH_HEAD', 'lab/history/')) {
      rmSync(historyFolder, { recursive: true, force: true });
      mkdirSync(historyFolder, { recursive: true });
      const files = execFileSync('git', ['archive', 'FETCH_HEAD', 'lab/history'], {
        cwd: root,
        maxBuffer: 2 ** 30,
      });
      execFileSync('tar', ['-x', '--strip-components=2', '-C', historyFolder], { input: files });
      console.log('Read', json(join(historyFolder, 'index.json')).versions.length, 'versions');
    } else console.log('The public site has no versions yet');
  }
  if (values.keep) {
    const commit = git('rev-parse', values.at);
    const { catalogue } = await import('../views/build.js');
    const site = catalogue({ instant: true, android: true, phone: true });
    const rows = [...site, ...flowRows(readFlows(flowText()).flows, site)];
    const { index, counts, id } = await keepVersion({
      folder: historyFolder,
      from: resolve(values.from),
      rows,
      about: {
        date: git('show', '-s', '--format=%cI', commit),
        commit,
        apps: pinsOf(git('show', commit + ':scripts/apps/setup.sh')),
        name: values.name,
      },
    });
    console.log(id ? 'Kept ' + id : 'Nothing changed since ' + index.versions[0].id);
    if (counts) console.log(`${counts.changed} changed, ${counts.added} new, ${counts.gone} gone`);
  }
}
