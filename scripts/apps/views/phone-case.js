// The buttons on the sides of the phone, for the views where it is the whole phone. What
// a press does is up to the phone: see phone/buttons.js.
import { buttonsOf } from './devices.js';

const names = {
  side: 'Side button',
  up: 'Volume up',
  down: 'Volume down',
  action: 'Action button',
  silent: 'Silent switch',
  camera: 'Camera Control',
};
const notes = {
  side: 'Sleep and wake. Hold to turn it off. With volume up it takes a screenshot',
  action: 'Hold it. Settings has what it does',
  camera: 'Opens Camera, and takes a photo in it. Slide to zoom',
};
/**
 * Where each button is, in points from the middle of the phone, or from the hinge of one
 * that folds: [edge, along, long]. `along` runs to the right and down.
 */
const plain = {
  side: ['right', -150, 100],
  camera: ['right', 118, 78],
  action: ['left', -245, 34],
  silent: ['left', -245, 24],
  up: ['left', -165, 66],
  down: ['left', -85, 66],
};
// Its volume buttons are on the top edge, the louder one nearer the corner.
const folding = {
  side: ['right', -90, 110],
  camera: ['right', 90, 84],
  up: ['top', 335, 66],
  down: ['top', 255, 66],
};
export const spotsOf = (id, folds) => buttonsOf(id).map((name) => [name, ...(folds ? folding : plain)[name]]);

/** `press(name, how, by)` takes the finger's 'down', 'slide' and 'up'. */
export function createCase(host, press) {
  let drawn;
  const all = new Map();
  function button(name) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'case-button';
    el.dataset.name = name;
    el.setAttribute('aria-label', names[name]);
    el.title = names[name] + (notes[name] ? '. ' + notes[name] : '');
    el.append(document.createElement('i'));
    let from;
    const let_go = () => {
      if (!el.hasAttribute('data-down')) return;
      el.removeAttribute('data-down');
      from = undefined;
      press(name, 'up');
    };
    const go = () => {
      el.setAttribute('data-down', '');
      press(name, 'down');
    };
    el.onpointerdown = (event) => {
      if (event.button) return;
      event.stopPropagation();
      el.setPointerCapture(event.pointerId);
      from = [event.clientX, event.clientY];
      go();
    };
    el.onpointermove = ({ clientX, clientY }) => {
      if (!from) return;
      const scale = Number(getComputedStyle(el).getPropertyValue('--scale')) || 1;
      const [x, y] = [clientX - from[0], from[1] - clientY];
      press(name, 'slide', (Math.abs(x) > Math.abs(y) ? x : y) / scale);
    };
    el.onpointerup = el.onpointercancel = el.onblur = let_go;
    el.oncontextmenu = (event) => event.preventDefault();
    el.onkeydown = (event) => {
      if (![' ', 'Enter'].includes(event.key)) return;
      event.preventDefault();
      if (!event.repeat) go();
    };
    el.onkeyup = ({ key }) => [' ', 'Enter'].includes(key) && let_go();
    return el;
  }
  return {
    /** `at` is where the hinge is from the top left of the app, for a phone that folds. */
    draw(id, { turned, at } = {}) {
      const key = [id, turned, at].join();
      if (drawn === key) return;
      drawn = key;
      const spots = spotsOf(id, !!at);
      for (const [name, el] of all)
        if (!spots.some(([one]) => one === name)) {
          el.remove();
          all.delete(name);
        }
      for (const [name, side, along, long] of spots) {
        if (!all.has(name)) all.set(name, host.appendChild(button(name)));
        const el = all.get(name);
        // Turned to the right, the left edge is on top and the right one below.
        const edge = turned ? { left: 'top', right: 'bottom', top: 'right' }[side] : side;
        el.dataset.edge = edge;
        const upright = edge === 'left' || edge === 'right';
        const [x, y] = at ? [500, 358] : ['50%', '50%'];
        const far = (n) => `calc(${n} * var(--scale) * 1px)`;
        const middle = (axis) => (at ? far(at[axis]) : '50%');
        const line = (turned && side !== 'top' ? -1 : 1) * along;
        Object.assign(el.style, { left: '', right: '', top: '', bottom: '' });
        el.style[upright ? 'height' : 'width'] = far(long);
        el.style[upright ? 'top' : 'left'] =
          `calc(${middle(upright ? 1 : 0)} + ${line - long / 2} * var(--scale) * 1px)`;
        if (!at) el.style[edge] = 'calc(-1 * var(--case, 6.5px) - 23.5px)';
        else {
          const out = { right: turned ? y : x, top: y, bottom: x }[edge];
          const way = edge === 'top' ? -1 : 1;
          el.style[upright ? 'left' : 'top'] =
            `calc(${middle(upright ? 0 : 1)} + ${way * out} * var(--scale) * 1px${way < 0 ? ' - 23.5px' : ''})`;
        }
      }
    },
    hide() {
      if (!drawn) return;
      drawn = undefined;
      for (const el of all.values()) el.remove();
      all.clear();
    },
  };
}
