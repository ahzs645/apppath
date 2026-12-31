// The phone that folds as a picture: at rest, and on its way with the same blur,
// shade and waking screen as the live phone. fold.js draws the live one.
import { asleepAfter, blurFrom, blurs, clamp, foldShape, shadeStops, smooth, usesCover } from './fold.js';

const colours = { body: '#101718', line: '#5d6968', edge: '#3d4847' };
const canvasOf = (width, height) =>
  Object.assign(document.createElement('canvas'), { width: Math.ceil(width), height: Math.ceil(height) });
const outlineOf = (points) => {
  const path = new Path2D();
  points.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
  path.closePath();
  return path;
};

/** The room that the phone needs at all these angles, in points from the hinge. */
export function foldRoom(model, turned, angles) {
  const all = angles.map((angle) => foldShape(model, angle, turned).bounds);
  const left = Math.min(...all.map((box) => box.left)),
    top = Math.min(...all.map((box) => box.top));
  return {
    left,
    top,
    width: Math.max(...all.map((box) => box.left + box.width)) - left,
    height: Math.max(...all.map((box) => box.top + box.height)) - top,
  };
}

function upright(screen, [w, h]) {
  const scale = screen.height / w;
  const canvas = canvasOf(w * scale, h * scale);
  const context = canvas.getContext('2d');
  context.translate(0, canvas.height);
  context.rotate(-Math.PI / 2);
  context.drawImage(screen, 0, 0);
  return canvas;
}

let spare;
/**
 * Draws the phone with its hinge at 0, 0. `moving` runs from 1, on the way, to
 * 0, at rest, when the app lies on the tilted panel. `sharp` is the pixels of a point.
 */
export function drawFold(context, screen, model, angle, turned, sharp, { moving = 0, asleep = 0 } = {}) {
  const shape = foldShape(model, angle, false);
  const { onCover, away } = shape;
  const [w, h] = shape.size;
  const [left, top] = shape.at;
  const flat = turned ? upright(screen, shape.size) : screen;
  const dense = flat.width / w;
  context.save();
  if (turned) context.rotate(Math.PI / 2);
  context.lineJoin = 'round';
  const parts = [
    [shape.half, colours.body, colours.line],
    [shape.spine, colours.line, colours.edge],
    [shape.leaf, colours.body, colours.line],
  ];
  for (const [points, fill, line] of parts) {
    if (!onCover && points === shape.spine) continue;
    const path = outlineOf(points);
    Object.assign(context, { fillStyle: fill, strokeStyle: line, lineWidth: 4 });
    context.fill(path);
    context.stroke(path);
  }
  context.clip(outlineOf(shape.screen.map(([x, y]) => [x + left, y + top])));

  // The app on its panel. The half that is tilted gets narrower and lower
  // towards its edge, so it is drawn as thin strips.
  const { turn, eye } = shape.lie;
  const lies = away > 0.001 ? smooth(1 - moving) : 0;
  const [from, to] = onCover ? [left, left + w] : [0, w / 2];
  const app = (to2d) => {
    if (!lies) return to2d.drawImage(flat, left, top, w, h);
    if (!onCover) to2d.drawImage(flat, (w / 2) * dense, 0, (w / 2) * dense, flat.height, 0, top, w / 2, h);
    const sign = onCover ? 1 : -1;
    const seen = (along) => {
      const near = eye[2] / (eye[2] - along * Math.sin(turn));
      const there = along * Math.abs(Math.cos(turn)) * near;
      return [sign * (along + (there - along) * lies), 1 + (near - 1) * lies];
    };
    const step = 1 / sharp;
    for (let along = from; along < to; along += step) {
      const [x, near] = seen(along);
      const [next] = seen(along + step);
      const column = (onCover ? along - from : w / 2 - along - step) * dense;
      to2d.drawImage(
        flat,
        Math.max(0, Math.min(flat.width - 1, column)),
        0,
        Math.max(1, step * dense),
        flat.height,
        Math.min(x, next) - 0.1,
        (-h / 2) * near,
        Math.abs(next - x) + 0.35,
        h * near,
      );
    }
  };
  app(context);

  // Where the half that moves is seen to end.
  const end = left + shape.shade.to;
  const start = left + shape.shade.from;
  const gradient = (to2d, stops) => {
    const line = to2d.createLinearGradient(start, 0, end, 0);
    for (const [colour, along] of stops) line.addColorStop(clamp(along), colour);
    return line;
  };
  const wide = [Math.min(start, end) - 200, -h, Math.abs(end - start) + 400, 2 * h];
  const amount = away * moving;
  if (amount > 0.01 && 'filter' in context) {
    // Each layer is the whole app out of focus, seen only from its place outward.
    const { width, height } = context.canvas;
    spare ||= canvasOf(1, 1);
    for (const [size, near, far] of blurs) {
      Object.assign(spare, { width, height });
      const layer = spare.getContext('2d');
      layer.setTransform(context.getTransform());
      layer.filter = `blur(${(size * amount * sharp).toFixed(1)}px)`;
      app(layer);
      layer.filter = 'none';
      layer.globalCompositeOperation = 'destination-in';
      const [clear, full] = blurFrom(near, far, moving);
      layer.fillStyle = gradient(layer, [
        ['#0000', clear],
        ['#000', full],
      ]);
      layer.fillRect(-2000, -2000, 4000, 4000);
      context.save();
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.drawImage(spare, 0, 0);
      context.restore();
    }
  }
  context.fillStyle = gradient(
    context,
    shadeStops(away, moving).map(([level, along]) => [`rgb(0 0 0/${level.toFixed(3)})`, along]),
  );
  context.fillRect(...wide);
  if (asleep) {
    context.fillStyle = `rgb(0 0 0/${asleep})`;
    context.fillRect(-2000, -2000, 4000, 4000);
  }
  context.restore();
}

// Open, closed and open again, with the times of the live phone.
const film = [
  [180, 0, 700],
  [0, 1900, 1100],
  [180, 1900, 700],
];
export const filmTime = film.reduce((all, [, move, rest]) => all + move + rest, 0);
const switchAt = 90;
/** The hinge, how much it moves and the waking screen, so long into the film. */
export function filmAt(time) {
  let before = 180,
    at = 0;
  for (const [to, move, rest] of film) {
    if (time < at + move + rest || (to === film.at(-1)[0] && at + move + rest >= filmTime)) {
      const since = Math.min(time, filmTime) - at;
      const part = move ? clamp(since / move) : 1;
      const angle = before + (to - before) * (0.5 - Math.cos(Math.PI * part) / 2);
      const moving = !move ? 0 : since < move ? clamp(since / 140) : clamp(1 - (since - move - 120) / 380);
      // Half way there the other screen turns to you.
      const turnsAt = (move * Math.acos(1 - (2 * (switchAt - before)) / (to - before || 1))) / Math.PI;
      const asleep = move && since >= turnsAt ? asleepAfter(since - turnsAt, moving) : 0;
      return { angle, moving, asleep };
    }
    before = to;
    at += move + rest;
  }
  return { angle: before, moving: 0, asleep: 0 };
}

/** Plays the film on `canvas` until `stop`. `screens` has the app on the cover and inside. */
export function foldFilm(canvas, screens, model, turned, { sharp = 1, around = 40, back }) {
  const angles = Array.from({ length: 61 }, (_, i) => i * 3);
  const room = foldRoom(model, turned, angles);
  // A video needs even sizes.
  canvas.width = 2 * Math.round(((room.width + 2 * around) * sharp) / 2);
  canvas.height = 2 * Math.round(((room.height + 2 * around) * sharp) / 2);
  const context = canvas.getContext('2d');
  let frame,
    drawn,
    began,
    round = 0;
  const waits = [];
  const draw = (time) => {
    const { angle, ...state } = filmAt(time);
    // At rest there is nothing new to draw.
    const now = [angle, state.moving, state.asleep].join();
    if (now === drawn) return;
    drawn = now;
    // The phone stays in the middle, as on the stage.
    const { bounds } = foldShape(model, angle, turned);
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = back;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.scale(sharp, sharp);
    context.translate(
      canvas.width / sharp / 2 - bounds.left - bounds.width / 2,
      canvas.height / sharp / 2 - bounds.top - bounds.height / 2,
    );
    drawFold(context, usesCover(angle) ? screens.cover : screens.inner, model, angle, turned, sharp, state);
  };
  const next = (now) => {
    began ??= now;
    if (now - began >= filmTime) {
      began = now;
      round++;
      for (const done of waits.splice(0)) done();
    }
    draw(now - began);
    frame = requestAnimationFrame(next);
  };
  draw(0);
  frame = requestAnimationFrame(next);
  return {
    draw,
    restart: () => (began = undefined),
    ended: () => new Promise((done) => waits.push(done)),
    stop: () => cancelAnimationFrame(frame),
  };
}
