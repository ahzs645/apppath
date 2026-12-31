// The photo library of the phone. Photos that you take or add stay in this
// browser. The samples are drawn when somebody first looks at them.
import { paintScene, sceneNames } from './scene.js';

const day = 86400000;
let opened;
function database() {
  return (opened ||= new Promise((done, failed) => {
    const request = indexedDB.open('apppath-phone', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('photos', { keyPath: 'id' });
    request.onsuccess = () => done(request.result);
    request.onerror = () => failed(request.error);
  }));
}
// A browser that keeps nothing still has the photos until the page closes.
const unsaved = new Map();
async function store(mode, act) {
  const db = await database();
  return new Promise((done, failed) => {
    const transaction = db.transaction('photos', mode);
    const request = act(transaction.objectStore('photos'));
    transaction.oncomplete = () => done(request.result);
    transaction.onerror = transaction.onabort = () => failed(transaction.error);
  });
}

export const toBlob = (canvas, quality = 0.9, type = 'image/jpeg') =>
  new Promise((done, failed) =>
    canvas.toBlob(
      (blob) => (blob ? done(blob) : failed(Error('The picture could not be made'))),
      type,
      quality,
    ),
  );
let samples;
export const samplePhotos = () =>
  (samples ||= Promise.all(
    sceneNames.map(async (kind, i) => {
      const wide = i % 3 === 1;
      const [width, height] = wide ? [1200, 900] : [900, 1200];
      const canvas = Object.assign(document.createElement('canvas'), { width, height });
      paintScene(canvas.getContext('2d'), width, height, { kind, seed: i * 1.7 + 2, time: i });
      return {
        id: 'sample-' + kind,
        kind: 'image',
        name: `Sample ${i + 1}.jpg`,
        blob: await toBlob(canvas, 0.86),
        width,
        height,
        taken: Date.now() - (i * 3 + 2) * day,
        sample: true,
      };
    }),
  ));

const channel = globalThis.BroadcastChannel && new BroadcastChannel('apppath-photos');
const listeners = new Set();
channel?.addEventListener('message', () => listeners.forEach((listener) => listener()));
function changed() {
  listeners.forEach((listener) => listener());
  channel?.postMessage('changed');
}
export const watchPhotos = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** The newest first. */
export async function listPhotos() {
  let own = [];
  try {
    own = await store('readonly', (photos) => photos.getAll());
  } catch {
    // Private windows can refuse a database.
  }
  return [...own, ...unsaved.values(), ...(await samplePhotos())].sort((a, b) => b.taken - a.taken);
}
export async function addPhoto(blob, { width, height, name, place, kind = 'image' } = {}) {
  if (kind === 'image' && !(width && height)) {
    const bitmap = await createImageBitmap(blob);
    ({ width, height } = bitmap);
    bitmap.close();
  }
  const taken = Date.now();
  const photo = { id: crypto.randomUUID(), kind, blob, width, height, taken, place };
  photo.name = name || 'IMG_' + String(taken).slice(-5) + (kind === 'image' ? '.jpg' : '.webm');
  try {
    await store('readwrite', (photos) => photos.put(photo));
  } catch {
    unsaved.set(photo.id, photo);
  }
  changed();
  return photo;
}
export async function removePhoto(id) {
  unsaved.delete(id);
  await store('readwrite', (photos) => photos.delete(id)).catch(() => {});
  changed();
}

const urls = new Map();
/** An address for a photo, one for each, so that a list can ask again and again. */
export function photoURL({ id, blob }) {
  if (!urls.has(id)) urls.set(id, URL.createObjectURL(blob));
  return urls.get(id);
}
export async function chooseFiles({ many = true, accept = 'image/*' } = {}) {
  const input = Object.assign(document.createElement('input'), { type: 'file', accept, multiple: many });
  return new Promise((done) => {
    input.onchange = () => done([...input.files]);
    input.oncancel = () => done([]);
    input.click();
  });
}
