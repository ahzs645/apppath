// A picture of the phone to keep: as it is now, with or without the phone around
// it. The phone is AppPath's own drawing.
import { drawScreen } from '../board/capture.js';
import { deviceOf } from './devices.js';
import { foldShape, postureOf } from './fold.js';
import { phoneSize } from './settings.js';

const $ = (id) => document.getElementById(id);
const sharp = 3;
const edge = 13;
const metal = 4;
const around = 24;

const two = (n) => String(n).padStart(2, '0');
/** Such as “iPhone Duo 2026-12-30 at 15.18.24.png”. */
export const nameOf = (device, now) =>
  `${device} ${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())} at ${two(now.getHours())}.${two(now.getMinutes())}.${two(now.getSeconds())}.png`;

const sheet = (width, height, scale = sharp) => {
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { width: Math.round(width * scale), height: Math.round(height * scale) });
  const context = canvas.getContext('2d');
  context.imageSmoothingQuality = 'high';
  context.scale(scale, scale);
  return [canvas, context];
};
const outlineOf = (points) => {
  const path = new Path2D();
  points.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
  path.closePath();
  return path;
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

// The half that is folded gets narrower and lower towards its edge, so its
// picture is drawn as thin strips.
function frameFold(screen, model, angle, turned) {
  const shape = foldShape(model, angle, turned);
  const upright = foldShape(model, angle, false);
  const { bounds } = shape;
  const [canvas, context] = sheet(bounds.width + 2 * around, bounds.height + 2 * around);
  context.translate(around - bounds.left, around - bounds.top);
  if (turned) context.rotate(Math.PI / 2);
  context.lineJoin = 'round';
  for (const [points, fill, line] of [
    [upright.half, '#101718', '#5d6968'],
    [upright.leaf, '#101718', '#5d6968'],
    [upright.spine, '#5d6968', '#3d4847'],
  ]) {
    const path = outlineOf(points);
    context.fillStyle = fill;
    context.strokeStyle = line;
    context.lineWidth = 3;
    context.fill(path);
    context.stroke(path);
  }
  const [w, h] = upright.size;
  const [left] = upright.at;
  let flat = screen;
  if (turned) {
    const [other, draw] = sheet(w, h);
    draw.translate(0, h);
    draw.rotate(-Math.PI / 2);
    draw.drawImage(screen, 0, 0, h, w);
    flat = other;
  }
  context.save();
  context.clip(outlineOf(upright.screen.map(([x, y]) => [x + left, y + upright.at[1]])));
  const dense = flat.width / w;
  const { turn, eye } = upright.lie;
  const lift = (along) => {
    const near = eye[2] / (eye[2] - along * Math.sin(turn));
    return [along * Math.cos(turn) * near, near];
  };
  // How far from the hinge the picture's columns lie.
  const [from, to] = upright.onCover ? [left, left + w] : [0, w / 2];
  const step = 1 / sharp;
  for (let along = from; along < to; along += step) {
    const [x, near] = lift(along);
    const [next] = lift(along + step);
    const column = upright.onCover ? along - from : w / 2 - along - step;
    context.drawImage(
      flat,
      Math.max(0, column * dense),
      0,
      Math.max(1, step * dense),
      flat.height,
      Math.min(x, next) - 0.1,
      (-h / 2) * near,
      Math.abs(next - x) + 0.35,
      h * near,
    );
  }
  if (!upright.onCover)
    context.drawImage(flat, (w / 2) * dense, 0, (w / 2) * dense, flat.height, 0, -h / 2, w / 2, h);
  if (upright.away > 0.02) {
    const [end] = lift(to);
    const shade = context.createLinearGradient(0, 0, end, 0);
    shade.addColorStop(0, '#0000');
    shade.addColorStop(1, `rgb(0 0 0 / ${0.5 * upright.away})`);
    context.fillStyle = shade;
    context.fillRect(Math.min(0, end), -h, Math.abs(end), 2 * h);
  }
  context.restore();
  return canvas;
}

export function framePicture(screen, settings) {
  const model = deviceOf(settings.device);
  if (model.screens) return frameFold(screen, model, settings.hinge, settings.turn === 'landscape');
  return framePlain(screen, phoneSize(settings), model.corner);
}

const toBlob = (canvas) =>
  new Promise((done, fail) =>
    canvas.toBlob((blob) => (blob ? done(blob) : fail(Error('No picture'))), 'image/png'),
  );

export function createShot({ settings, frame, tell }) {
  const dialog = $('shot');
  const saved = 'apppath-shot-frame';
  try {
    $('shot-frame').checked = localStorage.getItem(saved) !== 'no';
  } catch {}
  let screen, now, shown, name;
  async function draw() {
    const mine = (shown = {});
    const canvas = $('shot-frame').checked ? framePicture(screen, now) : screen;
    const blob = await toBlob(canvas);
    if (shown !== mine) return;
    mine.blob = blob;
    URL.revokeObjectURL($('shot-picture').src);
    $('shot-picture').src = URL.createObjectURL(blob);
    $('shot-size').textContent = `${canvas.width} × ${canvas.height}`;
  }
  const ready = (on) => {
    dialog.toggleAttribute('data-waiting', !on);
    for (const id of ['shot-frame', 'shot-copy', 'shot-save']) $(id).disabled = !on;
  };
  $('shot-frame').onchange = () => {
    try {
      localStorage.setItem(saved, $('shot-frame').checked ? 'yes' : 'no');
    } catch {}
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
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    $('shot-note').textContent = 'Downloaded';
  };
  dialog.addEventListener('close', () => {
    URL.revokeObjectURL($('shot-picture').src);
    $('shot-picture').removeAttribute('src');
    screen = shown = undefined;
  });
  // A press beside the window closes it.
  dialog.addEventListener('click', ({ target }) => target === dialog && dialog.close());
  return {
    async take() {
      now = { ...settings };
      name = nameOf(
        deviceOf(now.device).name +
          (deviceOf(now.device).screens && postureOf(now.hinge) !== 'open'
            ? { closed: ' closed', partial: ' partly open' }[postureOf(now.hinge)]
            : ''),
        new Date(),
      );
      $('shot-name').textContent = name;
      $('shot-size').textContent = $('shot-note').textContent = '';
      ready(false);
      dialog.showModal();
      try {
        screen = await drawScreen(frame(), sharp);
        if (!dialog.open) return;
        await draw();
        ready(true);
        $('shot-save').focus();
      } catch {
        dialog.close();
        tell('The picture could not be taken.');
      }
    },
  };
}
