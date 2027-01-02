// Opening, closing and switching apps. Each open app is a box as large as the screen.
// Only its transform and its clip change, so the app inside never lays out again.
import { profiles, sampleDrag, springCurve } from '../controls/motion.js';
import { stillness } from '../system/sheet.js';
import { innerCorner } from './split.js';
import { get } from './state.js';

const linear = () => CSS.supports('animation-timing-function', 'linear(0,1)');
// The usual animation, or as fast as Settings has it.
const opening = () => ({ ...profiles.push, duration: 46000 / get().speed });
const boxOf = (element) => element?.getBoundingClientRect();
const corner = () =>
  parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ap-corner')) || 0;

/** How a window looks when it covers an icon or a widget: as wide, and cut to its shape. */
export function overIcon(icon, width, height) {
  if (!icon)
    return {
      transform: `translate(${width * 0.4}px, ${height * 0.4}px) scale(.2)`,
      clipPath: `inset(0px 0px 0px 0px round 60px)`,
    };
  const scale = icon.width / width;
  return {
    transform: `translate(${icon.left}px, ${icon.top}px) scale(${scale})`,
    clipPath: `inset(0px 0px ${Math.max(0, height - icon.height / scale)}px 0px round ${Math.min(0.235, 30 / icon.width) * width}px)`,
  };
}
/** A window in its place: over the whole screen, or over the half that `node` has. */
export const whole = (node) => {
  const [out, inner] = [corner() + 'px', innerCorner + 'px'];
  const round = { left: `${out} ${inner} ${inner} ${out}`, right: `${inner} ${out} ${out} ${inner}` };
  return {
    transform: 'translate(0px, 0px) scale(1)',
    clipPath: `inset(0px 0px 0px 0px round ${round[node?.dataset.half] || out})`,
  };
};
/** A card of the switcher. `at` counts from the one in the middle. */
export function asCard(at, width, height) {
  const scale = get().cards / 100;
  const x = (width * (1 - scale)) / 2 + at * width * (scale + 0.06);
  return {
    transform: `translate(${x}px, ${(height * (1 - scale)) / 2.3}px) scale(${scale})`,
    clipPath: `inset(0px 0px 0px 0px round ${corner() || 24}px)`,
  };
}
/**
 * The window under a finger that pulls it up from the bottom. One of two that move as one
 * is `at` from the left of them.
 */
export function pulled({ x, y, fromX, fromY }, width, height, at = 0) {
  const up = Math.max(0, fromY - y);
  const scale = Math.max(0.34, 1 - (up / height) * 1.05);
  const left = (width - width * scale) / 2 + (x - fromX) * 0.9 - at * (1 - scale);
  const top = y - fromY + height - height * scale + Math.min(0, up * 0.12);
  return {
    transform: `translate(${left}px, ${Math.min(top, height * (1 - scale))}px) scale(${scale})`,
    clipPath: `inset(0px 0px 0px 0px round ${corner() || 24}px)`,
  };
}

export function glide(node, to, { profile = profiles.push, velocity = 0, from, options } = {}) {
  const { transform, clipPath, opacity, filter } = getComputedStyle(node);
  const start = from || {
    transform,
    clipPath: clipPath === 'none' ? whole().clipPath : clipPath,
    ...('opacity' in to && { opacity }),
    ...('filter' in to && { filter }),
  };
  for (const animation of node.getAnimations()) animation.cancel();
  Object.assign(node.style, to);
  if (stillness())
    return node
      .animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: 160 })
      .finished.catch(() => 'stopped');
  return node
    .animate([start, to], {
      duration: profile.duration,
      easing: linear() ? springCurve(profile, velocity) : 'cubic-bezier(.2,.8,.2,1)',
      ...options,
    })
    .finished.catch(() => 'stopped');
}

/**
 * Moves the windows. `nodes` is a Map of them by app, and `iconOf` finds an app's icon
 * on the home screen while it shows.
 */
export function createWindows({ nodes, home, iconOf, size }) {
  const cover = (node, on, animate = true) => {
    const face = node.querySelector('.ph-cover');
    face.style.opacity = on ? 1 : 0;
    if (animate && !stillness())
      face.animate([{ opacity: on ? 0 : 1 }, { opacity: on ? 1 : 0 }], {
        duration: on ? 260 : 220,
        easing: 'ease',
      });
  };
  // Behind an app that covers the whole screen nothing is drawn: a blur under a live
  // map would be made again with each of its frames.
  const root = () => home.current.closest('.ph-phone');
  const hideBehind = (on) => root()?.toggleAttribute('data-covered', on);
  // A window that has one half starts at that half.
  const sizeOf = (node) => [node.offsetWidth || size()[0], size()[1]];
  const within = (box, node) => box && { ...whereIs(box), left: box.left - node.offsetLeft };
  const back = (away, animate = true) => {
    if (!home.current) return;
    hideBehind(false);
    root().toggleAttribute('data-away', away);
    const to = away
      ? { transform: 'scale(.92)', filter: 'blur(16px) brightness(.6)' }
      : { transform: 'scale(1)', filter: 'blur(0px) brightness(1)' };
    if (animate) glide(home.current, to, { profile: opening() });
    else Object.assign(home.current.style, to);
  };
  return {
    /** With `beside` the home screen stays, next to the half that the app has. */
    async open(id, { from = iconOf(id), quick, beside } = {}) {
      const node = nodes.get(id);
      const [width, height] = sizeOf(node);
      node.style.visibility = 'visible';
      if (quick) {
        Object.assign(node.style, whole(node));
        node.querySelector('.ph-cover').style.opacity = 0;
        return back(!beside, false);
      }
      back(!beside);
      // A card grows from where it is.
      if (from === 'card') return void (await glide(node, whole(node), { profile: opening() }));
      cover(node, false);
      await glide(node, whole(node), {
        profile: opening(),
        from: overIcon(within(boxOf(from), node), width, height),
      });
    },
    /** From where it was seen, `box`, to its new place. */
    land(id, box) {
      const node = nodes.get(id);
      node.style.visibility = 'visible';
      return glide(node, whole(node), {
        profile: opening(),
        from: overIcon(within(box, node), ...sizeOf(node)),
      });
    },
    async close(id, { velocity = 0 } = {}) {
      const node = nodes.get(id);
      const [width, height] = sizeOf(node);
      back(false);
      const icon = iconOf(id);
      // The icon stands still at its place while the home screen grows back.
      const at = icon && home.current && within(rest(icon, home.current), node);
      cover(node, true);
      const done = await glide(node, overIcon(at, width, height), {
        profile: opening(),
        velocity: Math.min(6, velocity * 3),
      });
      return done !== 'stopped';
    },
    back,
    /** Once an app has the whole screen. The next movement shows the home screen again. */
    covered: () => hideBehind(true),
    glide(id, to, options) {
      hideBehind(false);
      return glide(nodes.get(id), to, options);
    },
    place(id, to) {
      hideBehind(false);
      const node = nodes.get(id);
      for (const animation of node.getAnimations()) animation.cancel();
      Object.assign(node.style, to);
    },
  };
}
const whereIs = ({ left, top, width, height }) => ({ left, top, width, height });
// Where an icon is when the home screen has its full size.
function rest(icon, home) {
  let left = home.offsetLeft;
  let top = home.offsetTop;
  for (let node = icon; node && node !== home; node = node.offsetParent) {
    left += node.offsetLeft - (node.scrollLeft || 0);
    top += node.offsetTop - (node.scrollTop || 0);
  }
  return { left, top, width: icon.offsetWidth, height: icon.offsetHeight };
}
export { sampleDrag };
