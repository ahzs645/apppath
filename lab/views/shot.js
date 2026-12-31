// A picture of the phone to keep: as it is now, with or without the phone around
// it. The phone is AppPath's own drawing.
import { drawScreen } from '../board/capture.js';
import { deviceOf } from './devices.js';
import { drawFold, foldFilm, foldRoom } from './fold-picture.js';
import { kinds } from './film.js';
import { postureOf } from './fold.js';
import { phoneSize } from './settings.js';

const $ = (id) => document.getElementById(id);
const sharp = 3;
const edge = 13;
const metal = 4;
const around = 24;

const two = (n) => String(n).padStart(2, '0');
/** Such as “iPhone Duo 2026-12-30 at 15.18.24”, to which the kind of file is added. */
export const nameOf = (device, now) =>
  `${device} ${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())} at ${two(now.getHours())}.${two(now.getMinutes())}.${two(now.getSeconds())}`;

const sheet = (width, height, scale = sharp) => {
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { width: Math.round(width * scale), height: Math.round(height * scale) });
  const context = canvas.getContext('2d');
  context.imageSmoothingQuality = 'high';
  context.scale(scale, scale);
  return [canvas, context];
};
function framePlain(screen, [width, height], corner) {
  const out = edge + metal;
  const [canvas, context] = sheet(width + 2 * (out + around), height + 2 * (out + around));
  context.translate(out + around, out + around);
  const box = (grow, colour) => {
    context.beginPath();
    context.roundRect(-grow, -grow, width + 2 * grow, height + 2 * grow, corner + grow);
    context.fillStyle = colour;
    context.fill();
  };
  box(out, '#6e6e73');
  box(edge, '#101012');
  context.beginPath();
  context.roundRect(0, 0, width, height, corner);
  context.clip();
  context.drawImage(screen, 0, 0, width, height);
  return canvas;
}

export function framePicture(screen, settings) {
  const model = deviceOf(settings.device);
  if (model.screens) {
    const turned = settings.turn === 'landscape';
    const room = foldRoom(model, turned, [settings.hinge]);
    const [canvas, context] = sheet(room.width + 2 * around, room.height + 2 * around);
    context.translate(around - room.left, around - room.top);
    drawFold(context, screen, model, settings.hinge, turned, sharp);
    return canvas;
  }
  return framePlain(screen, phoneSize(settings), model.corner);
}

const toBlob = (canvas) =>
  new Promise((done, fail) =>
    canvas.toBlob((blob) => (blob ? done(blob) : fail(Error('No picture'))), 'image/png'),
  );

export function createShot({ settings, hinge, frame, tell }) {
  const dialog = $('shot');
  const saved = 'apppath-shot-frame';
  try {
    $('shot-frame').checked = localStorage.getItem(saved) !== 'no';
  } catch {}
  let screen, now, shown, playing, mode;
  async function draw() {
    const mine = (shown = {});
    const canvas = $('shot-frame').checked ? framePicture(screen, now) : screen;
    const blob = await toBlob(canvas);
    if (shown !== mine) return;
    Object.assign(mine, { blob, end: '.png' });
    URL.revokeObjectURL($('shot-picture').src);
    $('shot-picture').src = URL.createObjectURL(blob);
    $('shot-size').textContent = `${canvas.width} × ${canvas.height}`;
  }
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const title = (words, end) => ($('shot-name').textContent = nameOf(words, now.time) + end);
  // The app has another size on each of the two screens, so the live phone goes
  // to both for a moment, behind this window.
  async function bothScreens(mine) {
    const screens = {};
    try {
      for (const [side, angle] of [
        ['cover', 0],
        ['inner', 180],
      ]) {
        hinge.set(angle, true);
        await wait(700);
        if (mode !== mine) return undefined;
        screens[side] = await drawScreen(frame(), 2);
      }
    } finally {
      hinge.set(settings.hinge, true);
    }
    return screens;
  }
  async function play() {
    const mine = (mode = {});
    const model = deviceOf(now.device);
    const canvas = $('shot-film');
    const type = globalThis.MediaRecorder && kinds.find((kind) => MediaRecorder.isTypeSupported(kind));
    const end = !type ? '' : type.includes('mp4') ? '.mp4' : '.webm';
    ready(false);
    title(model.name + ' folding', end);
    const screens = await bothScreens(mine);
    if (!screens || mode !== mine) return;
    playing = foldFilm(canvas, screens, model, now.turn === 'landscape', {
      back: getComputedStyle($('stage')).backgroundColor,
    });
    dialog.removeAttribute('data-waiting');
    $('shot-size').textContent = `${canvas.width} × ${canvas.height}`;
    if (!type) return void ($('shot-note').textContent = 'This browser cannot make a video of it.');
    $('shot-note').textContent = 'Making the video…';
    const recorder = new MediaRecorder(canvas.captureStream(60), {
      mimeType: type,
      videoBitsPerSecond: 1.2e7,
    });
    const parts = [];
    recorder.ondataavailable = ({ data }) => data.size && parts.push(data);
    const stopped = new Promise((done) => (recorder.onstop = done));
    recorder.start();
    playing.restart();
    await playing.ended();
    recorder.stop();
    await stopped;
    if (mode !== mine) return;
    shown = { blob: new Blob(parts, { type: type.split(';')[0] }), end };
    $('shot-note').textContent = '';
    $('shot-save').disabled = false;
  }
  function stop() {
    playing?.stop();
    playing = mode = undefined;
  }
  async function show(kind) {
    stop();
    shown = undefined;
    const isFilm = kind === 'film';
    for (const button of $('shot-kind').children)
      button.setAttribute('aria-pressed', String(button.value === kind));
    $('shot-film').hidden = !isFilm;
    $('shot-picture').hidden = isFilm;
    // The film always has the phone around it, and the clipboard takes no video.
    $('shot-frame-row').hidden = $('shot-copy').hidden = isFilm;
    $('shot-size').textContent = $('shot-note').textContent = '';
    if (isFilm) return play();
    const { name, screens } = deviceOf(now.device);
    const open = screens
      ? { closed: ' closed', partial: ' partly open', open: '' }[postureOf(now.hinge)]
      : '';
    title(name + open, '.png');
    await draw();
    ready(true);
  }
  $('shot-kind').onclick = ({ target }) => {
    if (!target.value || target.ariaPressed === 'true') return;
    show(target.value).catch(() => ($('shot-note').textContent = 'That did not work. Try again.'));
  };
  const ready = (on) => {
    dialog.toggleAttribute('data-waiting', !on);
    for (const id of ['shot-frame', 'shot-copy', 'shot-save']) $(id).disabled = !on;
  };
  const keepFrame = () => {
    try {
      localStorage.setItem(saved, $('shot-frame').checked ? 'yes' : 'no');
    } catch {}
  };
  $('shot-frame').onchange = () => {
    keepFrame();
    draw();
  };
  $('shot-copy').onclick = async () => {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': shown.blob })]);
      $('shot-note').textContent = 'Copied';
    } catch {
      $('shot-note').textContent = 'The browser did not allow copying. Download works.';
    }
  };
  $('shot-save').onclick = () => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(shown.blob);
    link.download = $('shot-name').textContent;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    $('shot-note').textContent = 'Downloaded';
  };
  dialog.addEventListener('close', () => {
    URL.revokeObjectURL($('shot-picture').src);
    $('shot-picture').removeAttribute('src');
    stop();
    screen = shown = undefined;
  });
  // A press beside the window closes it.
  dialog.addEventListener('click', ({ target }) => target === dialog && dialog.close());
  return {
    frame: {
      get on() {
        return $('shot-frame').checked;
      },
      set on(on) {
        $('shot-frame').checked = on;
        keepFrame();
      },
    },
    async take() {
      now = { ...settings, time: new Date() };
      $('shot-kind').hidden = !deviceOf(now.device).screens;
      $('shot-name').textContent = $('shot-size').textContent = $('shot-note').textContent = '';
      ready(false);
      dialog.showModal();
      try {
        screen = await drawScreen(frame(), sharp);
        if (!dialog.open) return;
        await show('picture');
        $('shot-save').focus();
      } catch {
        dialog.close();
        tell('The picture could not be taken.');
      }
    },
  };
}
