// The camera's own screen. The Camera app and an app that asks for a photo use the
// same one.
import { grab } from './camera.js';
import { addPhoto, listPhotos, photoURL, toBlob, watchPhotos } from './photos.js';
import { addStyle, make } from './sheet.js';
import { playHaptic } from '../controls/haptics.js';

const svg = (path) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
const flip = svg(
  'M4 12a8 8 0 0 1 13.7-5.6L20 8.6M20 4v4.6h-4.6M20 12a8 8 0 0 1-13.7 5.6L4 15.4M4 20v-4.6h4.6',
);
const flash = svg('M13 3 5 13.5h6L10 21l8-10.5h-6z');
const two = (n) => String(n).padStart(2, '0');

/**
 * `once` takes one photo and gives it to `onPhoto`, or nothing on Cancel. Without it
 * the photos go to the library, and `openPhotos` shows the last one.
 */
export function createCameraView(
  host,
  { system, once, facing = 'environment', onPhoto, onCancel, openPhotos },
) {
  addStyle();
  const root = make('div', { class: 'ap-camera' });
  const video = make('video', {
    muted: true,
    playsInline: true,
    autoplay: true,
    'aria-label': 'What the camera sees',
  });
  const view = make('div', { class: 'ap-camera-view' }, video);
  const zooms = make('div', { class: 'ap-camera-zoom', role: 'group', 'aria-label': 'Zoom' });
  const shutter = make('button', { type: 'button', class: 'ap-shutter', 'aria-label': 'Take photo' });
  const light = make('button', {
    type: 'button',
    'aria-label': 'Flash',
    'aria-pressed': 'false',
    html: flash,
  });
  const clock = make('time', { hidden: true });
  const turn = make('button', {
    type: 'button',
    class: 'ap-round',
    'aria-label': 'Switch camera',
    html: flip,
  });
  const last = make('button', { type: 'button', class: 'ap-last', 'aria-label': 'Last photo' });
  const cancel = make('button', { type: 'button', class: 'ap-word', text: 'Cancel' });
  const modes = make('div', { class: 'ap-camera-modes', role: 'group', 'aria-label': 'Mode' });
  const foot = make('div', { class: 'ap-camera-foot' });
  root.append(make('div', { class: 'ap-camera-top' }, light, clock, make('span')), view, foot);
  host.append(root);
  let stream;
  let zoom = 1;
  let mode = 'photo';
  let recorder;
  let turnOf = 0;
  let gone = false;

  function zoomTo(next) {
    zoom = Math.max(1, Math.min(5, next));
    video.style.setProperty('--zoom', zoom);
    for (const [i, button] of [...zooms.children].entries())
      button.setAttribute('aria-pressed', String(Math.min(3, Math.floor(zoom)) === i + 1));
  }
  for (const step of [1, 2, 3])
    zooms.append(
      make('button', {
        type: 'button',
        text: step + '×',
        'aria-pressed': String(step === 1),
        onclick: () => zoomTo(step),
      }),
    );
  if (!once)
    for (const name of ['video', 'photo'])
      modes.append(
        make('button', {
          type: 'button',
          text: name.toUpperCase(),
          'aria-pressed': String(name === mode),
          onclick() {
            if (recorder) return;
            mode = name;
            shutter.dataset.mode = name;
            shutter.setAttribute('aria-label', name === 'video' ? 'Start recording' : 'Take photo');
            for (const button of modes.children)
              button.setAttribute('aria-pressed', String(button.textContent.toLowerCase() === name));
          },
        }),
      );
  const stop = () => stream?.getTracks().forEach((track) => track.stop());
  function say(text, label, act) {
    const note = make('p', { text });
    if (label) note.append(make('button', { type: 'button', text: label, onclick: act }));
    view.replaceChildren(note);
    shutter.disabled = true;
  }
  async function start() {
    const mine = ++turnOf;
    stop();
    try {
      const next = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing } });
      if (gone || mine !== turnOf) return next.getTracks().forEach((track) => track.stop());
      stream = next;
      video.srcObject = stream;
      video.toggleAttribute('data-mirror', facing === 'user');
      view.replaceChildren(video, zooms);
      shutter.disabled = false;
      await video.play().catch(() => {});
    } catch (error) {
      if (gone || mine !== turnOf) return;
      if (error.name === 'NotAllowedError')
        say('This app has no access to the camera.', system.openSettings ? 'Open Settings' : undefined, () =>
          system.openSettings?.('camera'),
        );
      else say('The camera did not start. ' + error.message, 'Try again', start);
    }
  }
  function ask() {
    foot.replaceChildren(...(once ? [] : [modes]), once ? cancel : last, shutter, turn);
  }
  async function takePhoto() {
    if (!video.videoWidth) return;
    view.removeAttribute('data-shot');
    void view.offsetWidth;
    view.setAttribute('data-shot', '');
    playHaptic('rigid');
    const canvas = grab(video, { mirror: facing === 'user', zoom });
    const { width, height } = canvas;
    const facts = { width, height, place: system.placeForPhoto?.() };
    const blob = await toBlob(canvas);
    if (!once) return void (await addPhoto(blob, facts));
    const url = URL.createObjectURL(blob);
    stop();
    view.replaceChildren(make('img', { src: url, alt: 'The photo that you took' }));
    const free = () => URL.revokeObjectURL(url);
    foot.replaceChildren(
      make('button', {
        type: 'button',
        class: 'ap-word',
        text: 'Retake',
        onclick: () => (free(), ask(), start()),
      }),
      make('span'),
      make('button', {
        type: 'button',
        class: 'ap-word',
        text: 'Use Photo',
        onclick: async () => (free(), onPhoto(await addPhoto(blob, facts))),
      }),
    );
    foot.lastElementChild.focus({ preventScroll: true });
  }
  function record() {
    if (recorder) return recorder.stop();
    if (!globalThis.MediaRecorder || !stream) return;
    const parts = [];
    const began = Date.now();
    recorder = new MediaRecorder(stream);
    recorder.ondataavailable = ({ data }) => data.size && parts.push(data);
    const tick = setInterval(() => {
      const seconds = Math.floor((Date.now() - began) / 1000);
      clock.textContent = `${two(Math.floor(seconds / 60))}:${two(seconds % 60)}`;
    }, 250);
    recorder.onstop = () => {
      clearInterval(tick);
      clock.hidden = true;
      shutter.removeAttribute('data-recording');
      shutter.setAttribute('aria-label', 'Start recording');
      const { mimeType } = recorder;
      recorder = undefined;
      if (parts.length)
        addPhoto(new Blob(parts, { type: mimeType || 'video/webm' }), {
          kind: 'video',
          width: video.videoWidth,
          height: video.videoHeight,
          place: system.placeForPhoto?.(),
        });
    };
    clock.textContent = '00:00';
    clock.hidden = false;
    shutter.setAttribute('data-recording', '');
    shutter.setAttribute('aria-label', 'Stop recording');
    recorder.start();
  }
  shutter.onclick = () => (mode === 'video' ? record() : takePhoto());
  light.onclick = () =>
    light.setAttribute('aria-pressed', String(light.getAttribute('aria-pressed') !== 'true'));
  turn.onclick = () => {
    if (recorder) return;
    facing = facing === 'user' ? 'environment' : 'user';
    start();
  };
  cancel.onclick = () => onCancel?.();
  last.onclick = () => openPhotos?.();
  async function showLast() {
    if (once) return;
    const own = (await listPhotos()).find(({ kind }) => kind === 'image');
    if (!gone && own) last.replaceChildren(make('img', { src: photoURL(own), alt: '' }));
  }
  const unwatch = watchPhotos(showLast);
  showLast();
  ask();
  start();
  return {
    restart: start,
    // For the phone's own buttons.
    photo: () => shutter.disabled || takePhoto(),
    video: (on) => on === !recorder && !shutter.disabled && record(),
    zoom: (by) => zoomTo(zoom * by),
    pause: () => (turnOf++, recorder?.stop(), stop()),
    close() {
      gone = true;
      recorder?.stop();
      stop();
      unwatch();
      root.remove();
    },
  };
}
