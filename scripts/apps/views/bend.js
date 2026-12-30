// Lays the live app on the half of a folding phone that is tilted. A filter
// moves the pixels to where they are seen, so the app itself is not changed,
// and a clear layer over that half passes each touch to the place it is meant
// for. Safari and Firefox keep the picture flat.
import { pointer } from './recorder.js';

// `along` runs from the hinge to the outer edge and `across` from the middle of
// the phone, both where they are seen on the plane of the half that stays. The
// eye is at [along, across, height]. Returns the same place on the panel itself.
export function onPanel({ turn, eye: [ex, ey, ez] }, along, across) {
  const cos = Math.abs(Math.cos(turn)),
    sin = Math.sin(turn);
  const part = (ez * cos - sin * ex) / (ez * cos + sin * (along - ex));
  const there = cos > 0.5 ? (ex + part * (along - ex)) / cos : (ez * (1 - part)) / sin;
  return [there, ey + part * (across - ey)];
}
// The other way: where a place on the panel is seen.
export function seenAt({ turn, eye: [ex, ey, ez] }, there, across) {
  const near = ez / (ez - there * Math.sin(turn));
  return [ex + (there * Math.abs(Math.cos(turn)) - ex) * near, ey + (across - ey) * near];
}

// The place of the app under a point of the picture. `lie` is from foldShape:
// where the hinge is, in points of the app, and which way the panel runs.
export function appPoint(lie, x, y) {
  const [long, wide] = lie.turned ? [y, x] : [x, y];
  const along = (long - lie.hinge) * lie.sign;
  if (along <= 0) return [x, y];
  const [there, across] = onPanel(lie, along, wide - lie.middle);
  const at = [lie.hinge + there * lie.sign, lie.middle + across];
  return lie.turned ? at.reverse() : at;
}

const make = (name, attributes) => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [key, value] of Object.entries(attributes)) el.setAttribute(key, value);
  return el;
};
// A picture whose red says how far each place moves one way. Blue is the middle,
// for the way it does not move, or as near to it as a byte can be.
const middleError = 128 / 255 - 0.5;
function field(width, height, level) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const context = canvas.getContext('2d');
  const image = context.createImageData(width, height);
  for (let y = 0, i = 0; y < height; y++)
    for (let x = 0; x < width; x++, i += 4) {
      image.data[i] = level((x + 0.5) / width, (y + 0.5) / height) * 255;
      image.data[i + 2] = 128;
      image.data[i + 3] = 255;
    }
  context.putImageData(image, 0, 0);
  return canvas.toDataURL();
}

const { navigator } = globalThis;
const works =
  !!globalThis.document &&
  (!!window.chrome || !!navigator.userAgentData?.brands.some(({ brand }) => brand === 'Chromium'));
let last = 0;

export function createBend(glass) {
  const id = 'fold-bend-' + ++last;
  const holder = make('svg', { width: 0, height: 0, 'aria-hidden': 'true', class: 'fold-filter' });
  const filter = holder.appendChild(
    make('filter', { id, filterUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' }),
  );
  const touch = document.createElement('i');
  touch.className = 'fold-touch';
  let drawn, first, second, lie, scale, reach, centre;

  // The two halves of the movement are apart because each has its own range,
  // and a picture holds only 256 steps.
  function build(next, [width, height]) {
    lie = next;
    const { turned, hinge, sign, middle } = lie;
    const end = sign > 0 ? (turned ? height : width) - hinge : hinge;
    const corners = [-middle, middle].flatMap((across) => [seenAt(lie, 0, across), seenAt(lie, end, across)]);
    const far = Math.max(end, ...corners.map(([along]) => along));
    const side = Math.max(middle, ...corners.map(([, across]) => Math.abs(across)));
    // How far a point has to look for its colour.
    const look = (along, across) => {
      const [there, at] = onPanel(lie, Math.min(far, Math.max(0, along)), across);
      return [
        sign * (Math.min(end + 2, Math.max(0, there)) - along),
        Math.min(middle + 2, Math.max(-middle - 2, at)) - across,
      ];
    };
    const ranges = [0, 1].map((i) => {
      const all = [];
      for (let a = 0; a <= 24; a++)
        for (let b = -12; b <= 12; b++) all.push(look((far * a) / 24, (side * b) / 12)[i]);
      const low = Math.min(...all),
        high = Math.max(...all);
      return [low - 1, high - low + 2];
    });
    reach = ranges.map(([, size]) => size);
    centre = ranges.map(([low, size]) => low + size / 2);
    const out = Math.ceil(far - end + reach[0]) + 4,
      room = Math.ceil(side - middle + reach[1]) + 4;
    const box = turned
      ? { x: -room, y: -out, width: width + 2 * room, height: height + 2 * out }
      : { x: -out, y: -room, width: width + 2 * out, height: height + 2 * room };
    const part = (i) => (u, v) => {
      const at = [box.x + u * box.width, box.y + v * box.height];
      if (turned) at.reverse();
      const along = Math.min(far, Math.max(0, (at[0] - hinge) * sign));
      const across = Math.min(side, Math.max(-side, at[1] - middle));
      return (look(along, across)[i] - ranges[i][0]) / reach[i];
    };
    const size = [Math.ceil(box.width / 3), Math.ceil(box.height / 3)];
    const place = { ...box, preserveAspectRatio: 'none' };
    // The half that stays keeps its own pixels.
    const still = turned
      ? { x: 0, width, y: sign > 0 ? -out : hinge, height: sign > 0 ? out + hinge : height - hinge }
      : { y: 0, height, x: sign > 0 ? -out : hinge, width: sign > 0 ? out + hinge : width - hinge };
    for (const [key, value] of Object.entries(box)) filter.setAttribute(key, value);
    const axis = turned ? ['B', 'R'] : ['R', 'B'];
    filter.replaceChildren(
      make('feImage', { ...place, href: field(...size, part(0)), result: 'outward' }),
      make('feImage', { ...place, href: field(...size, part(1)), result: 'sideways' }),
      make('feOffset', { in: 'SourceGraphic', result: 'ready' }),
      (first = make('feDisplacementMap', {
        in: 'ready',
        in2: 'outward',
        xChannelSelector: axis[0],
        yChannelSelector: axis[1],
        result: 'shorter',
      })),
      (second = make('feDisplacementMap', {
        in: 'shorter',
        in2: 'sideways',
        xChannelSelector: axis[1],
        yChannelSelector: axis[0],
        result: 'bent',
      })),
      make('feOffset', { in: 'SourceGraphic', dx: 0, dy: 0, ...still, result: 'still' }),
      make('feMerge', {}),
    );
    filter.lastChild.append(make('feMergeNode', { in: 'bent' }), make('feMergeNode', { in: 'still' }));
  }

  const frame = () => glass.querySelector('iframe');
  const under = ({ clientX, clientY }) => {
    if (lie.toApp) return appPoint(lie, ...lie.toApp(clientX, clientY));
    const box = glass.getBoundingClientRect();
    return appPoint(lie, (clientX - box.left) / scale, (clientY - box.top) / scale);
  };
  const scroller = (view, at) => {
    for (let el = view.document.elementFromPoint(...at); el; el = el.parentElement)
      if (el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(view.getComputedStyle(el).overflowY))
        return el;
    return undefined;
  };
  let finger, began, moved, panning;
  touch.onpointerdown = (event) => {
    const view = frame()?.contentWindow;
    if (!view || event.button) return;
    event.preventDefault();
    touch.setPointerCapture(event.pointerId);
    began = under(event);
    moved = false;
    finger = pointer(view, event.pointerType === 'touch');
    panning = event.pointerType === 'touch' && scroller(view, began);
    finger.down(began);
    finger.last = began;
  };
  touch.onpointermove = (event) => {
    if (!finger) return;
    const at = under(event);
    moved ||= Math.hypot(at[0] - began[0], at[1] - began[1]) > 8;
    if (panning && moved) panning.scrollBy(0, finger.last[1] - at[1]);
    finger.move(at);
    finger.last = at;
  };
  touch.onpointerup = touch.onpointercancel = (event) => {
    if (!finger) return;
    finger.up(finger.last);
    if (!moved && event.type === 'pointerup') {
      finger.click(finger.last);
      frame()
        .contentDocument.elementFromPoint(...finger.last)
        ?.closest('input,textarea')
        ?.focus();
    }
    finger = undefined;
  };
  touch.addEventListener(
    'wheel',
    (event) => {
      const view = frame()?.contentWindow;
      if (!view) return;
      event.preventDefault();
      const at = under(event);
      const { deltaX, deltaY, deltaMode, ctrlKey } = event;
      const target = view.document.elementFromPoint(...at) || view.document.body;
      const taken = !target.dispatchEvent(
        new view.WheelEvent('wheel', {
          bubbles: true,
          cancelable: true,
          view,
          clientX: at[0],
          clientY: at[1],
          deltaX,
          deltaY,
          deltaMode,
          ctrlKey,
        }),
      );
      if (!taken) scroller(view, at)?.scrollBy(deltaX, deltaY);
    },
    { passive: false },
  );

  return {
    // `amount` runs from 0, flat, to 1, lying on the panel. `still` says that
    // the hinge rests, which is the time to draw a new field.
    draw(next, size, inset, at, amount, still) {
      const iframe = frame();
      if (!works || !iframe) return;
      scale = at;
      const key = [next.turn, next.turned, next.sign, ...next.eye.map((n) => n.toFixed(1)), ...size].join();
      if (still && amount > 0 && key !== drawn) {
        if (!holder.isConnected) glass.append(holder, touch);
        build(next, size);
        drawn = key;
      }
      // Nothing of the last angle may show in the next movement.
      if (still && !amount) drawn = first = undefined;
      const on = amount > 0 && !!first && lie.sign === next.sign;
      const url = on ? `url("#${id}")` : '';
      if (iframe.style.filter !== url) iframe.style.filter = url;
      touch.style.display = on && still && key === drawn ? '' : 'none';
      touch.style.inset = inset;
      if (!on) return;
      // The middle of each range, and the little that the still way adds.
      const along = (-centre[0] + reach[1] * middleError) * amount,
        across = (-centre[1] + reach[0] * middleError) * amount;
      const ready = filter.querySelector('[result=ready]');
      ready.setAttribute('dx', lie.turned ? across : along);
      ready.setAttribute('dy', lie.turned ? along : across);
      first.setAttribute('scale', reach[0] * amount);
      second.setAttribute('scale', reach[1] * amount);
    },
    remove() {
      const iframe = frame();
      if (iframe) iframe.style.filter = '';
      holder.remove();
      touch.remove();
      drawn = first = undefined;
    },
  };
}
