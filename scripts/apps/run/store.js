// The runs of this browser. The pictures are kept apart from the rest.
import { cleanRun, failures } from './format.js';

export const most = 20;
export const mostBytes = 80e6;
const name = 'apppath-runs';

const answer = (request) =>
  new Promise((done, stop) => {
    request.onsuccess = () => done(request.result);
    request.onerror = () => stop(request.error);
  });
const finished = (work) =>
  new Promise((done, stop) => {
    work.oncomplete = () => done();
    work.onabort = work.onerror = () => stop(work.error || Error('The browser has no room.'));
  });
let db;
const open = () =>
  (db ||= (async () => {
    const request = indexedDB.open(name, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('runs', { keyPath: 'id' });
      request.result.createObjectStore('pictures', { keyPath: ['run', 'name'] });
    };
    const found = await answer(request);
    // Another tab may want a newer form.
    found.onversionchange = () => (found.close(), (db = undefined));
    return found;
  })().catch((error) => {
    db = undefined;
    throw error;
  }));
const ofRun = (id) => IDBKeyRange.bound([id], [id, []]);

export async function saveRun(run) {
  const work = (await open()).transaction('runs', 'readwrite');
  work.objectStore('runs').put(structuredClone(run));
  await finished(work);
}
export async function keepPicture(id, name, bytes) {
  const work = (await open()).transaction('pictures', 'readwrite');
  work.objectStore('pictures').put({ run: id, name, bytes });
  await finished(work);
}
const newest = (a, b) => (a.startedAt < b.startedAt ? 1 : -1);
export const brief = (run) => ({
  id: run.id,
  by: run.by,
  app: run.app,
  view: run.view,
  title: run.title,
  startedAt: run.startedAt,
  endedAt: run.endedAt,
  steps: run.steps.length,
  failed: failures(run).length,
});
export async function listRuns() {
  const all = await answer((await open()).transaction('runs').objectStore('runs').getAll());
  return all.sort(newest).map(brief);
}
export async function readRun(id) {
  const run = await answer((await open()).transaction('runs').objectStore('runs').get(id));
  return run && cleanRun(run);
}
export async function readPictures(id) {
  const all = await answer((await open()).transaction('pictures').objectStore('pictures').getAll(ofRun(id)));
  return new Map(all.map((item) => [item.name, new Blob([item.bytes], { type: 'image/webp' })]));
}
export async function removeRun(id) {
  const work = (await open()).transaction(['runs', 'pictures'], 'readwrite');
  work.objectStore('runs').delete(id);
  work.objectStore('pictures').delete(ofRun(id));
  await finished(work);
}
// The oldest go first, and never the one that was just made.
export async function trim(keep) {
  const runs = (await listRuns()).filter(({ id }) => id !== keep);
  const sizes = new Map();
  const cursor = (await open()).transaction('pictures').objectStore('pictures').openCursor();
  await new Promise((done, stop) => {
    cursor.onerror = () => stop(cursor.error);
    cursor.onsuccess = () => {
      const { result } = cursor;
      if (!result) return done();
      const { run, bytes } = result.value;
      sizes.set(run, (sizes.get(run) || 0) + bytes.length);
      result.continue();
    };
  });
  let left = mostBytes - (sizes.get(keep) || 0);
  for (const [i, { id }] of runs.entries()) {
    left -= sizes.get(id) || 0;
    if (i >= most - 1 || left < 0) await removeRun(id);
  }
}
