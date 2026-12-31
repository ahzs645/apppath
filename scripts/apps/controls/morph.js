// A menu of a glass button. On iOS the glass of the button itself becomes the menu:
// it draws together to a drop, swings out, and settles as the menu. Closing goes the
// other way. The numbers were read from the frames of a menu in the iOS 27.2
// Simulator: the time in ms, the width and height as parts of the menu's, the way of
// the centre from the button to the menu, across and down, and how round it is.
import { picture } from './picture.js';

const opening = [
  [20, 0.3, 0.3, 0.39, 0.29, 1],
  [40, 0.38, 0.44, 0.58, 0.56, 1],
  [60, 0.5, 0.56, 0.67, 0.82, 1],
  [80, 0.61, 0.66, 0.75, 1.02, 1],
  [100, 0.8, 0.82, 0.86, 1.24, 1],
  [120, 0.86, 0.87, 0.92, 1.27, 0.98],
  [140, 0.96, 0.96, 0.97, 1.24, 0.83],
  [180, 0.99, 0.99, 0.99, 1.18, 0.64],
  [200, 1.02, 1.01, 1.01, 1.12, 0.4],
  [220, 1.03, 1.03, 1.01, 1.05, 0.32],
  [260, 1.03, 1.02, 1, 1.04, 0.31],
  [300, 1.01, 1.01, 1, 1.01, 0.3],
];
const closing = [
  [20, 0.98, 0.97, 0.98, 1.15, 0.32],
  [40, 0.85, 0.88, 0.9, 1.31, 0.5],
  [80, 0.78, 0.82, 0.84, 1.26, 0.7],
  [100, 0.6, 0.69, 0.72, 0.95, 0.8],
  [120, 0.52, 0.64, 0.67, 0.75, 0.9],
  [140, 0.44, 0.59, 0.62, 0.57, 1],
  [160, 0.4, 0.53, 0.54, 0.42, 1],
  [200, 0.28, 0.34, 0.4, 0.2, 1],
];
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const running = new WeakMap();
const place = ({ left, top, width, height }, radius) => ({
  left: left + 'px',
  top: top + 'px',
  width: width + 'px',
  height: height + 'px',
  borderRadius: radius + 'px',
});
const steps = (table, length, small, menu) =>
  table.map(([time, wide, high, across, down, round]) => {
    const width = wide * menu.width;
    const height = high * menu.height;
    const x =
      small.left + small.width / 2 + across * (menu.left + menu.width / 2 - small.left - small.width / 2);
    const y =
      small.top + small.height / 2 + down * (menu.top + menu.height / 2 - small.top - small.height / 2);
    return {
      offset: time / length,
      ...place(
        { left: x - width / 2, top: y - height / 2, width, height },
        (round * Math.min(width, height)) / 2,
      ),
    };
  });
function drop(panel, menu) {
  const node = document.createElement('div');
  node.className = 'ap-menu-drop';
  node.setAttribute('aria-hidden', 'true');
  node.inert = true;
  const face = document.createElement('div');
  face.style.width = menu.width + 'px';
  for (const row of panel.children) if (row.localName === 'button') face.append(picture(row).node);
  node.append(face);
  return { node, face };
}

export function growMenu(dialog, panel, glass) {
  running.get(glass)?.();
  glass.style.opacity = 0;
  if (still() || !panel.animate) return;
  const small = glass.getBoundingClientRect();
  const menu = panel.getBoundingClientRect();
  const { node, face } = drop(panel, menu);
  dialog.append(node);
  const duration = 360;
  const radius = parseFloat(getComputedStyle(panel).borderRadius);
  const shape = node.animate(
    [
      { offset: 0, ...place(small, small.height / 2) },
      ...steps(opening, duration, small, menu),
      { offset: 1, ...place(menu, radius) },
    ],
    { duration, fill: 'forwards' },
  );
  const text = (offset, blur, opacity) => ({ offset, filter: `blur(${blur}px)`, opacity });
  face.animate(
    [
      text(0, 10, 0),
      text(0.06, 9, 0.25),
      text(0.22, 6, 0.5),
      text(0.33, 3, 0.8),
      text(0.42, 1, 1),
      text(0.56, 0, 1),
      text(1, 0, 1),
    ],
    { duration },
  );
  // The menu itself can be used from the start. It only shows at the end.
  const show = panel.animate([{ opacity: 0 }, { opacity: 0, offset: 0.78 }, { opacity: 1 }], { duration });
  const finish = () => {
    node.remove();
    show.cancel();
  };
  shape.finished.then(finish, finish);
  return { node, finish };
}

export function shrinkMenu(panel, glass, grown) {
  const menu = panel.getBoundingClientRect();
  const from = grown?.node.isConnected ? grown.node.getBoundingClientRect() : menu;
  const round = parseFloat(getComputedStyle(grown?.node.isConnected ? grown.node : panel).borderRadius);
  grown?.finish();
  glass.style.removeProperty('opacity');
  const small = glass.getBoundingClientRect();
  if (still() || !small.width || !panel.animate || !panel.showPopover) return;
  const { node, face } = drop(panel, menu);
  node.popover = 'manual';
  document.body.append(node);
  node.showPopover();
  const duration = 260;
  const end = {
    left: small.left + small.width / 4,
    top: small.top,
    width: small.height,
    height: small.height,
  };
  node.animate(
    [
      { offset: 0, opacity: 1, ...place(from, round) },
      ...steps(closing, duration, small, menu),
      { offset: 0.8, opacity: 1 },
      { offset: 1, opacity: 0, ...place(end, small.height / 2) },
    ],
    { duration, fill: 'forwards' },
  );
  face.animate(
    [
      { opacity: 1, filter: 'blur(0px)' },
      { opacity: 0.7, filter: 'blur(2px)', offset: 0.15 },
      { opacity: 0.35, filter: 'blur(5px)', offset: 0.31 },
      { opacity: 0, filter: 'blur(8px)', offset: 0.46 },
      { opacity: 0, filter: 'blur(8px)' },
    ],
    { duration },
  );
  const back = glass.animate(
    [{ opacity: 0 }, { opacity: 0, offset: 0.5 }, { opacity: 1, offset: 0.85 }, { opacity: 1 }],
    { duration },
  );
  const finish = () => {
    node.remove();
    back.cancel();
    running.delete(glass);
  };
  running.set(glass, finish);
  back.finished.then(finish, finish);
}
