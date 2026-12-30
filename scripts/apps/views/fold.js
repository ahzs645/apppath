// Draws a phone that folds round a live app. The app stays flat and facing you,
// so it keeps working at every angle, while the phone's outline, a blur and a
// shadow turn with the half that moves. The way of showing this comes from
// jadon7's iphone-duo (MIT, https://github.com/chuspeeism/iphone-duo). This is
// our own drawing of it, without its model or pictures. In a recording of iOS
// 27.1 the picture is blurred only while the phone moves, so it is here too.
//
// Points here have the hinge at 0, 0. With the phone open the half with the
// rear camera is on the right and stays still. `angle` is 0 closed, 180 open.
const body = { half: 497, height: 710, corner: 74, spine: 7 };
// The cover screen starts this far from the hinge.
const coverAt = 17;
// Your eye is this many points away.
const eye = 497 * 7;
export const postures = { closed: 0, partial: 120, open: 180 };
export const postureOf = (angle) => (angle < 85 ? 'closed' : angle > 170 ? 'open' : 'partial');
export const usesCover = (angle) => angle < 90;

const clamp = (n) => Math.min(1, Math.max(0, n));
const smooth = (n) => n * n * (3 - 2 * n);

// The outline of a rounded box as many short lines. Corners run clockwise from
// the top left.
function outline(x, y, width, height, [a, b, c, d]) {
  const points = [];
  const corner = (cx, cy, r, from) => {
    const steps = r ? 12 : 0;
    for (let i = 0; i <= steps; i++) {
      const at = ((from + (steps && (90 * i) / steps)) * Math.PI) / 180;
      points.push([cx + r * Math.cos(at), cy + r * Math.sin(at)]);
    }
  };
  corner(x + a, y + a, a, 180);
  corner(x + width - b, y + b, b, 270);
  corner(x + width - c, y + height - c, c, 0);
  corner(x + d, y + height - d, d, 90);
  return points;
}

export function foldShape(device, angle, turned = false) {
  const { cover, inner } = device.screens;
  const onCover = usesCover(angle);
  const turn = (angle * Math.PI) / 180;
  // A point of the moving half, `along` from the hinge.
  const lift = (along, y) => {
    const near = eye / (eye - along * Math.sin(turn));
    return [along * Math.cos(turn) * near, y * near];
  };
  const [w, h] = inner.size;
  const [cw, ch] = cover.size;
  // Split the long edges at the hinge, where the picture bends.
  const open = outline(-w / 2, -h / 2, w, h, inner.corners);
  const bend = open.findIndex(([x]) => x > 0);
  const back = open.findIndex(([x], i) => i > bend && x < 0);
  open.splice(back, 0, [0, h / 2]);
  open.splice(bend, 0, [0, -h / 2]);
  const screen = onCover
    ? outline(coverAt, -ch / 2, cw, ch, cover.corners).map(([x, y]) => lift(x, y))
    : open.map(([x, y]) => (x < 0 ? lift(-x, y) : [x, y]));
  const half = outline(0, -body.height / 2, body.half, body.height, [0, body.corner, body.corner, 0]);
  const leaf = half.map(([x, y]) => lift(x, y));
  const spine = outline(-body.spine, -body.height / 2, 2 * body.spine, body.height, [5, 5, 5, 5]);

  // Turned, the hinge is on top, as for a phone turned to the right.
  const place = ([x, y]) => (turned ? [-y, x] : [x, y]);
  const all = [...half, ...leaf, ...spine].map(place);
  const xs = all.map(([x]) => x),
    ys = all.map(([, y]) => y);
  const left = Math.min(...xs),
    top = Math.min(...ys);
  const corner = place(onCover ? [coverAt, turned ? ch / 2 : -ch / 2] : [-w / 2, turned ? h / 2 : -h / 2]);
  const size = onCover ? cover.size : inner.size;
  // How far the moving half has turned from facing you.
  const away = smooth(clamp(onCover ? angle / 90 : (180 - angle) / 90));
  // Where the moving half's picture starts at the hinge and where it ends.
  const edge = lift(onCover ? coverAt + cw : w / 2, 0)[0];
  const start = onCover ? 0 : w / 2;
  return {
    onCover,
    size: turned ? [size[1], size[0]] : size,
    // The app's top left corner.
    at: corner,
    bounds: { left, top, width: Math.max(...xs) - left, height: Math.max(...ys) - top },
    screen: screen.map(place).map(([x, y]) => [x - corner[0], y - corner[1]]),
    half: half.map(place),
    leaf: leaf.map(place),
    spine: spine.map(place),
    away,
    // In points from the app's left edge, or its top edge when it is turned.
    shade: { from: start, to: start + edge - (onCover ? coverAt : 0) },
  };
}

const path = (points) => 'M' + points.map(([x, y]) => x.toFixed(1) + ' ' + y.toFixed(1)).join('L') + 'Z';
const svg = (name, attributes) => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [key, value] of Object.entries(attributes)) el.setAttribute(key, value);
  return el;
};
// The blur grows towards the edge that moves. Each layer starts further out.
const blurs = [
  [4, 0, 0.45],
  [14, 0.18, 0.7],
  [40, 0.42, 1],
];

// `host` is the box of the app's screen and `glass` the element that holds it.
// The layers sit beside the app inside `glass`, whose outline clips them all.
export function createFold(host, glass) {
  const picture = svg('svg', { class: 'fold-body', 'aria-hidden': 'true' });
  const parts = Object.fromEntries(
    ['half', 'spine', 'leaf'].map((name) => [
      name,
      picture.appendChild(svg('path', { class: 'fold-' + name })),
    ]),
  );
  const layers = blurs.map(() => document.createElement('i'));
  const shadow = document.createElement('i');
  const crease = document.createElement('i');
  const wake = document.createElement('i');
  const shades = [...layers, shadow, crease, wake];
  for (const el of shades) {
    el.className = 'fold-shade';
    el.setAttribute('aria-hidden', 'true');
  }
  let lit,
    woke = -1000;
  return {
    // `moving` runs from 1, on the way, to 0, at rest. `flat` lays a phone that
    // is partly open out, with the fold marked as Apple's diagrams do.
    draw(device, angle, turned, scale, { moving = 0, flat = false } = {}) {
      const bent = flat && postureOf(angle) === 'partial';
      const shape = foldShape(device, bent ? 180 : angle, turned);
      if (!host.contains(picture)) {
        host.prepend(picture);
        glass.append(...shades);
      }
      const middle = shape.size[turned ? 1 : 0] / 2;
      crease.style.display = bent ? '' : 'none';
      crease.style.inset = turned
        ? `${(middle - 13.5) * scale}px 0 auto`
        : `0 auto 0 ${(middle - 13.5) * scale}px`;
      crease.style[turned ? 'height' : 'width'] = 27 * scale + 'px';
      crease.style.background = '#6cc3ee59';
      host.dataset.fold = shape.onCover ? 'cover' : 'inner';
      const { left, top, width, height } = shape.bounds;
      const room = 8;
      picture.setAttribute(
        'viewBox',
        [left - room, top - room, width + 2 * room, height + 2 * room].join(' '),
      );
      Object.assign(picture.style, {
        left: (left - room - shape.at[0]) * scale + 'px',
        top: (top - room - shape.at[1]) * scale + 'px',
        width: (width + 2 * room) * scale + 'px',
        height: (height + 2 * room) * scale + 'px',
      });
      for (const [name, el] of Object.entries(parts)) el.setAttribute('d', path(shape[name]));
      // Closed, the moving half lies over the one that stays.
      picture.append(...(shape.onCover ? [parts.half, parts.spine, parts.leaf] : [parts.half, parts.leaf]));
      if (!shape.onCover) parts.spine.remove();
      const clip =
        'polygon(' +
        shape.screen
          .map(([x, y]) => (x * scale).toFixed(2) + 'px ' + (y * scale).toFixed(2) + 'px')
          .join(',') +
        ')';
      const { from, to } = shape.shade;
      const direction = turned ? 'to bottom' : 'to right';
      // Gradients run from the left or the top, so swap one that runs back.
      const gradient = (stops) => {
        const list = stops.map(([colour, along]) => [colour, (from + (to - from) * along) * scale]);
        if (to < from) list.reverse();
        return `linear-gradient(${direction},${list.map(([c, at]) => c + ' ' + at.toFixed(1) + 'px').join(',')})`;
      };
      glass.style.clipPath = clip;
      blurs.forEach(([size, near, far], i) => {
        const { style } = layers[i];
        const amount = shape.away * moving;
        style.display = amount < 0.01 ? 'none' : '';
        if (amount < 0.01) return;
        style.backdropFilter = style.webkitBackdropFilter = `blur(${(size * amount * scale).toFixed(1)}px)`;
        style.maskImage = style.webkitMaskImage = gradient([
          ['transparent', near],
          ['#000', far],
        ]);
      });
      shadow.style.display = shape.away < 0.001 ? 'none' : '';
      const dark = (n) => `rgb(0 0 0/${clamp(n).toFixed(3)})`;
      shadow.style.background = gradient([
        ['transparent', 0],
        [dark(shape.away * (0.1 + 0.08 * moving)), 0.04],
        [dark(shape.away * (0.16 + 0.29 * moving)), 0.5],
        [dark(0.2 * Math.min(1, shape.away * 5) + shape.away * (0.2 + 1.2 * moving)), 1],
      ]);
      // The other screen comes on once it faces you.
      const now = performance.now();
      if (lit !== undefined && lit !== shape.onCover && moving) woke = now;
      lit = shape.onCover;
      const asleep = moving ? clamp(1 - (now - woke - 120) / 300) : 0;
      wake.style.display = asleep ? '' : 'none';
      wake.style.background = dark(asleep);
      return shape;
    },
    remove() {
      if (!host.contains(picture)) return;
      lit = undefined;
      for (const el of [picture, ...shades]) el.remove();
      delete host.dataset.fold;
      glass.style.clipPath = '';
    },
  };
}

// Where the phone stands on a stage of this size, in the middle at every angle.
export function placeFold(shape, width, height) {
  const { bounds } = shape;
  const scale = Math.max(0.1, Math.min(1, width / bounds.width, height / bounds.height));
  const middle = (axis, side) => bounds[side] + bounds[axis ? 'height' : 'width'] / 2;
  return {
    scale,
    x: (shape.at[0] + shape.size[0] / 2 - middle(0, 'left')) * scale,
    y: (shape.at[1] + shape.size[1] / 2 - middle(1, 'top')) * scale,
  };
}

// Moves the hinge as a hand would, and tells `step` each angle on the way.
export function createHinge(step, reduced) {
  let at,
    frame,
    calm,
    moved = 0,
    moving = 0,
    playing = false;
  const stop = () => {
    cancelAnimationFrame(frame);
    playing = false;
  };
  // The picture clears once the phone rests.
  function settle(now) {
    if (now - moved > 120) moving = reduced() ? 0 : Math.min(moving, clamp(1 - (now - moved - 120) / 380));
    step(at);
    calm = moving ? requestAnimationFrame(settle) : undefined;
  }
  const show = (angle) => {
    if (at !== undefined && angle !== at) {
      moved = performance.now();
      moving = reduced() ? 0 : Math.min(1, moving + 0.12);
      calm ??= requestAnimationFrame(settle);
    }
    step((at = angle));
  };
  function move(to, done, ms = 350 + 1000 * Math.sqrt(Math.abs(to - at) / 180)) {
    const from = at,
      started = performance.now();
    cancelAnimationFrame(frame);
    const next = (now) => {
      const part = clamp((now - started) / ms);
      show(from + (to - from) * (0.5 - Math.cos(Math.PI * part) / 2));
      if (part < 1) frame = requestAnimationFrame(next);
      else done?.();
    };
    frame = requestAnimationFrame(next);
  }
  return {
    get angle() {
      return at;
    },
    get moving() {
      return moving;
    },
    get playing() {
      return playing;
    },
    stop,
    set(angle, sudden) {
      stop();
      if (sudden || at === undefined || reduced() || angle === at) show(angle);
      else move(angle);
    },
    // Closes and opens until something else moves the phone.
    play() {
      stop();
      playing = true;
      const rest = (then) => {
        const started = performance.now();
        const wait = (now) => (now - started < 1200 ? (frame = requestAnimationFrame(wait)) : then());
        frame = requestAnimationFrame(wait);
      };
      const go = (to) => {
        const next = () => rest(() => go(to ? 0 : 180));
        if (!reduced()) return move(to, next, 2600);
        show(to);
        next();
      };
      go(at > 90 ? 0 : 180);
    },
  };
}
