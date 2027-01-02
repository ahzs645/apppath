// The one file that a person added, in the browser's own store.
const store = 'packs';
const open = () =>
  new Promise((done, fail) => {
    const ask = indexedDB.open('apppath-packs', 1);
    ask.onupgradeneeded = () => ask.result.createObjectStore(store);
    ask.onsuccess = () => done(ask.result);
    ask.onerror = () => fail(ask.error);
  });
async function use(mode, act) {
  const base = await open();
  try {
    return await new Promise((done, fail) => {
      const work = base.transaction(store, mode);
      const ask = act(work.objectStore(store));
      work.oncomplete = () => done(ask.result);
      work.onerror = work.onabort = () => fail(work.error);
    });
  } finally {
    base.close();
  }
}
// A private window can refuse.
export const kept = () => use('readonly', (all) => all.get('own')).catch(() => undefined);
export const keep = (blob) => use('readwrite', (all) => (blob ? all.put(blob, 'own') : all.delete('own')));
