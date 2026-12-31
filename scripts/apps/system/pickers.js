// Choosing photos, taking one for an app, and sharing.
import { addPhoto, chooseFiles, listPhotos, photoURL } from './photos.js';
import { createCameraView } from './camera-view.js';
import { icons, make, openSheet } from './sheet.js';

/** The photos that somebody chose, or none. */
export async function pickPhotos({ many = false, limit = 0 } = {}) {
  const sheet = openSheet({ title: 'Photos', label: many ? 'Choose photos' : 'Choose a photo' });
  const chosen = new Map();
  const most = limit || Infinity;
  const add = make('button', {
    type: 'button',
    class: 'ap-round ap-main',
    'aria-label': 'Add',
    html: icons.done,
  });
  add.disabled = true;
  add.onclick = () => sheet.close([...chosen.values()]);
  if (many) sheet.end.append(add);
  const grid = make('div', { class: 'ap-photo-grid' });
  sheet.body.append(make('p', { text: 'The app only sees the photos that you choose.' }), grid);
  async function draw() {
    const photos = (await listPhotos()).filter(({ kind }) => kind === 'image');
    grid.replaceChildren(
      make(
        'button',
        {
          type: 'button',
          class: 'ap-photo-add',
          async onclick() {
            const files = await chooseFiles();
            for (const file of files) await addPhoto(file, { name: file.name }).catch(() => {});
            if (files.length) draw();
          },
        },
        make('span', { html: icons.add }),
        'From this computer',
      ),
      ...photos.map((photo) =>
        make(
          'button',
          {
            type: 'button',
            'aria-label': `${photo.name}, ${new Date(photo.taken).toLocaleDateString()}`,
            'aria-pressed': many ? String(chosen.has(photo.id)) : undefined,
            onclick({ currentTarget }) {
              if (!many) return sheet.close([photo]);
              if (chosen.has(photo.id)) chosen.delete(photo.id);
              else if (chosen.size < most) chosen.set(photo.id, photo);
              currentTarget.setAttribute('aria-pressed', String(chosen.has(photo.id)));
              add.disabled = !chosen.size;
            },
          },
          make('img', { src: photoURL(photo), alt: '', loading: 'lazy' }),
        ),
      ),
    );
  }
  draw();
  return (await sheet.done) || [];
}

export async function takePhoto(system, { facing } = {}) {
  let camera;
  const sheet = openSheet({ full: true, label: 'Camera', onClose: () => camera?.close() });
  camera = createCameraView(sheet.body, {
    system,
    once: true,
    facing,
    onPhoto: (photo) => sheet.close(photo),
    onCancel: () => sheet.close(),
  });
  return sheet.done;
}

const sizeOf = (bytes) =>
  bytes < 1000
    ? bytes + ' bytes'
    : bytes < 1e6
      ? Math.round(bytes / 1000) + ' KB'
      : (bytes / 1e6).toFixed(1) + ' MB';

/** `text` and `url` are words, and `files` are File or Blob. Answers whether something was done with it. */
export async function share({ title, text, url, files = [] }) {
  const sheet = openSheet({ small: true, label: 'Share' });
  const [file] = files;
  const picture = file?.type.startsWith('image/');
  const words = [text, url].filter(Boolean).join('\n');
  const name = title || file?.name || url || text || 'Shared item';
  const face = picture
    ? make('img', { src: URL.createObjectURL(file), alt: '' })
    : make('span', { html: icons.copy });
  const about =
    files.length > 1 ? files.length + ' items' : file ? sizeOf(file.size) : url && title ? url : 'Text';
  const note = make('p', { role: 'status' });
  const act = (label, icon, run) =>
    make('li', {}, make('button', { type: 'button', onclick: run }, label, make('span', { html: icon })));
  const save = () => {
    for (const item of files) {
      const link = make('a', { href: URL.createObjectURL(item), download: item.name || 'file' });
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 20000);
    }
    sheet.close('save');
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(words || (await file.text()));
      sheet.close('copy');
    } catch {
      note.textContent = 'The browser did not allow copying.';
    }
  };
  const textual = words || /json|text|xml|gpx|csv/.test(file?.type || '');
  sheet.body.append(
    make(
      'div',
      { class: 'ap-share-item' },
      make('i', {}, face),
      make('div', {}, make('b', { text: name }), make('small', { text: about })),
      make('button', {
        type: 'button',
        class: 'ap-round',
        'aria-label': 'Close',
        html: icons.close,
        onclick: () => sheet.close(),
      }),
    ),
    make(
      'ul',
      { class: 'ap-share-list' },
      textual && act('Copy', icons.copy, copy),
      picture &&
        act('Save Image', icons.photo, async () => {
          for (const item of files) await addPhoto(item, { name: item.name });
          sheet.close('photos');
        }),
      files.length && act('Save to This Computer', icons.save, save),
    ),
    note,
  );
  const done = await sheet.done;
  if (picture) URL.revokeObjectURL(face.src);
  return done;
}
