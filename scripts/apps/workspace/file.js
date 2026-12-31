// A workspace as one file, for the viewer and for `apppath save` and `load`.
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { flowsIn, lists, merge, sayMerge, versionsIn } from './merge.js';

export { merge, sayMerge };
export const format = 'apppath-workspace-1';
export const fileOf = (name) => name + (name === 'links' ? '.txt' : '.json');
export const fileName = (name) =>
  name
    .normalize('NFKD')
    .replace(/[^\w.-]+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
    .slice(0, 60) || 'workspace';
export const packFiles = (files) => zipSync(files, { level: 6 });

// Only what a workspace has. Another file in the package is a reason to stop.
const allowed =
  /^(?:workspace\.json|stamps\.json|\.gitignore|(?:notes|flows|versions)\.json|links\.txt|(?:flows|versions)\/[\w.-]+\.txt|runs\/[\w-]+\/(?:run\.json|pictures\/[\w.-]+))$/;
export function openFiles(bytes) {
  let total = 0;
  let files;
  try {
    files = unzipSync(new Uint8Array(bytes), {
      filter({ name, originalSize }) {
        if (name.endsWith('/')) return false;
        if (!allowed.test(name) || name.split('/').some((part) => /^\.+$/.test(part)))
          throw Error('This is not a workspace: it has ' + JSON.stringify(name));
        total += originalSize;
        if (total > 400e6) throw Error('This workspace is too large.');
        return true;
      },
    });
  } catch (error) {
    // fflate's own errors have a code.
    throw error.code === undefined ? error : Error('This is not a workspace of AppPath.');
  }
  let about;
  try {
    about = JSON.parse(strFromU8(files['workspace.json']));
  } catch {
    // The next line says it.
  }
  if (about?.format !== format || typeof about.name !== 'string')
    throw Error('This is not a workspace of AppPath.');
  return { about, files };
}

/** The lists of a file as the viewer keeps them, with what an agent wrote. */
export function readFile(bytes) {
  const { about, files } = openFiles(bytes);
  const text = (name) => (files[name] ? strFromU8(files[name]) : '');
  const written = (folder) =>
    Object.keys(files)
      .filter((name) => name.startsWith(folder + '/'))
      .sort()
      .map(text);
  const add = (name, more) => {
    let now = [];
    try {
      now = JSON.parse(text(fileOf(name)));
    } catch {
      // It has none.
    }
    return JSON.stringify([...(Array.isArray(now) ? now : []), ...more]);
  };
  return {
    about,
    runs: Object.keys(files).filter((name) => name.endsWith('/run.json')).length,
    stamps: text('stamps.json'),
    lists: {
      notes: text('notes.json'),
      // An agent's file can have links after its workflows.
      links: [text('links.txt'), ...written('flows')].join('\n'),
      flows: add('flows', written('flows').flatMap(flowsIn)),
      versions: add('versions', written('versions').flatMap(versionsIn)),
    },
  };
}

/** The same file, made in the browser. */
export function writeFile({ name, app, source, lists: has }) {
  const about = { format, id: crypto.randomUUID(), name, app, tied: true, madeAt: new Date().toISOString() };
  const files = { 'workspace.json': strToU8(JSON.stringify({ ...about, source }, null, 2) + '\n') };
  for (const list of lists) if (has[list]) files[fileOf(list)] = strToU8(has[list]);
  return packFiles(files);
}
