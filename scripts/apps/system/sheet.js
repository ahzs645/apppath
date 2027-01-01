// The sheets that the system puts over an app: photos, the camera, sharing. They are
// dialogs, so they are above everything and keep the focus.
import { profiles, sampleDrag, springCurve } from '../controls/motion.js';
import css from './system.css';

export function addStyle() {
  if (document.getElementById('ap-system-style')) return;
  document.head.append(
    Object.assign(document.createElement('style'), { id: 'ap-system-style', textContent: css }),
  );
}
export function make(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attributes)) {
    if (value === undefined || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key === 'text') node.textContent = value;
    else if (key === 'html') node.innerHTML = value;
    else if (key === 'class') node.className = value;
    else if (key in node && !['list', 'style'].includes(key) && typeof value !== 'string') node[key] = value;
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.filter((child) => child !== undefined && child !== null && child !== false));
  return node;
}
export const stillness = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const easingOf = (profile, velocity) =>
  CSS.supports('animation-timing-function', 'linear(0,1)')
    ? springCurve(profile, velocity)
    : 'cubic-bezier(.2,.8,.2,1)';

const icon = (path) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
export const icons = {
  close: icon('m6 6 12 12M18 6 6 18'),
  done: icon('m5 12.5 4.5 4.5L19 7.5'),
  copy: icon('M9 9h10v11H9zM5 15V4h10'),
  save: icon('M12 4v11m-4-4 4 4 4-4M5 19h14'),
  photo: icon('M4 5h16v14H4zm0 11 5-5 4 4 3-3 4 4M15.5 9.2h.1'),
  add: icon('M12 5v14M5 12h14'),
};

/** Opens a sheet. `done` settles with what `close` is given, or nothing. */
export function openSheet({ title, small, full, label, onClose } = {}) {
  addStyle();
  const back = document.activeElement;
  const dialog = make('dialog', { class: 'ap-sheet', 'aria-label': label || title || 'Sheet' });
  dialog.dataset.size = full ? 'full' : small ? 'small' : 'large';
  // The panel takes the focus, so no button shows a ring before somebody uses the keyboard.
  const panel = make('div', { class: 'ap-sheet-panel', tabindex: '-1', autofocus: true });
  const head = make('header', { class: 'ap-sheet-head' });
  const body = make('div', { class: 'ap-sheet-body' });
  const leave = make('button', {
    type: 'button',
    class: 'ap-round',
    'aria-label': 'Close',
    html: icons.close,
  });
  if (!full) panel.append(make('span', { class: 'ap-grabber', 'aria-hidden': 'true' }));
  if (title) head.append(leave, make('h2', { text: title }), make('span', { class: 'ap-sheet-end' }));
  panel.append(...(title ? [head] : []), body);
  dialog.append(panel);
  let settle;
  const done = new Promise((ok) => (settle = ok));
  let closing;
  const away = full ? { opacity: 0, scale: '.96' } : { translate: '0 100%' };
  const here = full ? { opacity: 1, scale: '1' } : { translate: '0 0' };
  function move(from, to, profile, velocity) {
    const calm = stillness();
    return panel.animate(
      calm ? [{ opacity: from === away ? 0 : 1 }, { opacity: to === away ? 0 : 1 }] : [from, to],
      {
        duration: calm ? 160 : profile.duration,
        easing: calm ? 'ease' : easingOf(profile, velocity),
        fill: 'both',
      },
    );
  }
  function close(result) {
    if (closing) return done;
    closing = true;
    onClose?.();
    // The answer does not wait for the sheet to be gone.
    settle(result);
    const from = panel.style.translate ? { translate: panel.style.translate } : here;
    dialog.inert = true;
    dialog.dataset.closing = '';
    const gone = () => {
      dialog.close();
      dialog.remove();
      if (back?.isConnected && back !== document.body) back.focus({ preventScroll: true });
    };
    move(from, away, profiles.dismiss).finished.then(gone, gone);
    return done;
  }
  leave.onclick = () => close();
  dialog.addEventListener('cancel', (event) => (event.preventDefault(), close()));
  dialog.addEventListener('click', (event) => event.target === dialog && close());
  // A pull at the top moves the sheet, and a long or a quick one closes it.
  let drag;
  if (!full)
    panel.addEventListener('pointerdown', (event) => {
      const top = event.clientY - panel.getBoundingClientRect().top;
      if (top > 64 || event.target.closest('button, label') || !event.isPrimary) return;
      panel.setPointerCapture(event.pointerId);
      drag = {
        id: event.pointerId,
        y: event.clientY,
        lastY: event.clientY,
        lastTime: event.timeStamp,
        velocity: 0,
      };
    });
  panel.addEventListener('pointermove', (event) => {
    if (event.pointerId !== drag?.id) return;
    sampleDrag(drag, event.clientY, event.timeStamp);
    panel.getAnimations().forEach((item) => item.cancel());
    panel.style.translate = `0 ${Math.max(0, event.clientY - drag.y)}px`;
  });
  for (const type of ['pointerup', 'pointercancel'])
    panel.addEventListener(type, (event) => {
      if (event.pointerId !== drag?.id) return;
      const far = event.clientY - drag.y;
      const quick = drag.velocity < -0.6;
      drag = undefined;
      if (type === 'pointerup' && (far > panel.clientHeight * 0.35 || (far > 24 && quick))) return close();
      const from = { translate: panel.style.translate || '0 0' };
      panel.style.translate = '';
      move(from, here, profiles.panel);
    });
  document.body.append(dialog);
  dialog.showModal();
  move(away, here, profiles.panel);
  return { dialog, panel, head, body, end: head.lastElementChild, close, done };
}
