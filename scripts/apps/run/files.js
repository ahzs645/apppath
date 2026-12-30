// The runs of the agent server: a folder for each, with run.json and its
// pictures. Git ignores them.
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { cleanRun, failures, isId, isPicture } from './format.js';

export const most = 20;
export const mostBytes = 200e6;

export function runFiles(folder) {
  const at = (id) => {
    if (!isId(id)) throw Error('That is not the id of a run.');
    return join(folder, id);
  };
  const names = () => {
    try {
      return readdirSync(folder)
        .filter((name) => isId(name) && existsSync(join(folder, name, 'run.json')))
        .sort()
        .reverse();
    } catch {
      return [];
    }
  };
  const read = (id) => {
    const file = join(at(id), 'run.json');
    if (!existsSync(file)) throw Error(`There is no run called “${id}”. list_runs has their names.`);
    return cleanRun(JSON.parse(readFileSync(file, 'utf8')));
  };
  const weigh = (id) => {
    const pictures = join(folder, id, 'pictures');
    return (existsSync(pictures) ? readdirSync(pictures).map((name) => join(pictures, name)) : [])
      .concat(join(folder, id, 'run.json'))
      .reduce((sum, file) => sum + statSync(file).size, 0);
  };
  const files = {
    folder,
    // A reader never sees half a file.
    save(run) {
      mkdirSync(at(run.id), { recursive: true });
      const file = join(at(run.id), 'run.json');
      writeFileSync(file + '.new', JSON.stringify(run));
      renameSync(file + '.new', file);
    },
    keep(id, name, bytes) {
      if (!isPicture(name)) throw Error('That is not a picture of a run.');
      mkdirSync(join(at(id), 'pictures'), { recursive: true });
      writeFileSync(join(at(id), 'pictures', name), bytes);
    },
    read,
    picture(id, name) {
      const file = isPicture(name) && join(at(id), 'pictures', name);
      return file && existsSync(file) ? readFileSync(file) : undefined;
    },
    list: () =>
      names().flatMap((id) => {
        try {
          const run = read(id);
          const { by, app, view, title, startedAt, endedAt } = run;
          return [
            {
              id,
              by,
              app,
              view,
              title,
              startedAt,
              endedAt,
              steps: run.steps.length,
              failed: failures(run).length,
            },
          ];
        } catch {
          return [];
        }
      }),
    // The oldest go first, and never the one that is being made.
    trim(keep) {
      let left = mostBytes,
        count = most;
      for (const id of [...names()].sort((a, b) => (b === keep) - (a === keep))) {
        left -= weigh(id);
        if (--count < 0 || (left < 0 && id !== keep)) rmSync(at(id), { recursive: true, force: true });
      }
    },
    // What the page for runs asks a server on this computer for.
    answer(path) {
      if (path === 'runs.json') return { type: 'application/json', body: JSON.stringify(files.list()) };
      const [, id, name] = path.match(/^([\w-]+)\/(?:run\.json|pictures\/([\w.]+))$/) || [];
      if (!isId(id)) return undefined;
      try {
        if (!name) return { type: 'application/json', body: JSON.stringify(read(id)) };
        const body = files.picture(id, name);
        return body && { type: 'image/webp', body };
      } catch {
        return undefined;
      }
    },
  };
  return files;
}
