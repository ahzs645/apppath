import { settlingTime, spring, springStep } from './springs.js';
export { springStep };

// A unit step in a mass-spring-damper system, sampled once for native
// CSS and Web Animations. Use elapsed time, not a frame-counted tween.
// The keyboard profile comes from both supplied iOS web traces, the push from
// the iOS Simulator. The other values are from sources in MOTION.md or our own.
const dismissal = spring({ duration: 0.22, bounce: 0 });
const sheet = spring({ mass: 3, stiffness: 1000, damping: 2 * Math.sqrt(3000) });
const lens = spring({ response: 0.4, dampingFraction: 0.85 });
// Measured on a page that iOS 27.2 pushes in the Simulator.
const push = spring({ response: 0.326, dampingFraction: 0.94 });
export const profiles = Object.freeze({
  keyboard: { duration: 383.3, ...spring({ mass: 1, stiffness: 555.0265, damping: 47.118 }) },
  panel: { duration: settlingTime(sheet, 0.005), ...sheet },
  lens: { duration: settlingTime(lens, 0.005), ...lens },
  push: { duration: settlingTime(push, 0.005), ...push },
  press: { duration: 285, omega: 29, damping: 0.68 },
  popover: { duration: 300, omega: 27, damping: 0.76 },
  dismiss: { duration: settlingTime(dismissal), ...dismissal },
});

export function springCurve(profile, velocity = 0) {
  const count = Math.ceil(profile.duration / 8);
  const values = [0];
  for (let i = 1; i < count; i++) {
    const value = springStep(profile, (profile.duration * i) / (1000 * count), velocity);
    values.push(Math.round(value * 1e5) / 1e5);
  }
  return 'linear(' + [...values, 1].join(',') + ')';
}

export function installMotion(root) {
  if (!CSS.supports('animation-timing-function', 'linear(0,0.5,1)')) return;
  for (const [name, profile] of Object.entries(profiles)) {
    root.style.setProperty('--ap-' + name + '-spring', springCurve(profile));
    root.style.setProperty('--ap-' + name + '-time', profile.duration + 'ms');
  }
}

// An entrance belongs to a single presentation. Media queries alone
// replay it if Reduce Motion is switched off while a surface is visible.
export function beginEntrance(element, name) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  if (!element || reduced.matches) return;
  const events = new AbortController();
  const { signal } = events;
  const finish = () => {
    if (signal.aborted) return;
    events.abort();
    delete element.dataset.entering;
  };
  const ended = (event) => {
    if (event.target === element && event.animationName === name) finish();
  };
  element.dataset.entering = name;
  element.addEventListener('animationend', ended, { signal });
  element.addEventListener('animationcancel', ended, { signal });
  reduced.addEventListener('change', finish, { signal });
  return finish;
}

// Carry a finger's speed into the spring that takes over from it. distance
// and velocity share a direction and use points and points per millisecond.
// Returns nothing when the profile's ordinary curve already applies.
export function releaseCurve(kind, distance, velocity) {
  if (!velocity || Math.abs(distance) <= 4 || !CSS.supports('transition-timing-function', 'linear(0,1)'))
    return;
  const profile = profiles[kind];
  // A sheet thrown at 1,000 points a second or faster lands with a small bounce.
  const thrown = kind === 'panel' && Math.abs(velocity) >= 1;
  return springCurve(
    thrown ? { ...profile, damping: 0.8 } : profile,
    Math.max(-8, Math.min(12, (velocity * 1000) / distance)),
  );
}

// Liquid Glass thumbs lengthen in the direction of travel and recover when
// the finger rests. The stylesheet eases between the values set here.
const longest = 0.2;
export function trackStretch(node) {
  let last, timer;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const set = (value) => {
    if (!reduced.matches) node.style.setProperty('--ap-stretch', value.toFixed(3));
  };
  const reset = () => {
    clearTimeout(timer);
    last = undefined;
    node.style.removeProperty('--ap-stretch');
  };
  return {
    move(x, time) {
      if (last && time > last.time) {
        const speed = Math.abs(x - last.x) / (time - last.time);
        last.speed = last.speed * 0.6 + speed * 0.4;
        set(1 + longest * (1 - 1 / (1 + last.speed)));
      }
      last = { x, time, speed: last?.speed ?? 0 };
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (last) last.speed = 0;
        set(1);
      }, 70);
    },
    reset,
  };
}

// React and the alert queue remove a menu as soon as a choice is made. Leave
// an inert picture of it in the top layer to shrink away. Focus, callbacks
// and the next presentation never wait for this animation.
export function leave(dialog, panel = dialog) {
  if (!panel.animate || !dialog.showPopover || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const { opacity, scale } = getComputedStyle(panel);
  const copy = dialog.cloneNode(true);
  const face = panel === dialog ? copy : copy.querySelector('.' + panel.classList[0]);
  for (const node of [copy, ...copy.querySelectorAll('*')]) {
    for (const name of ['id', 'data-testid', 'data-entering', 'autofocus']) node.removeAttribute(name);
  }
  copy.removeAttribute('open');
  copy.setAttribute('aria-hidden', 'true');
  copy.dataset.leaving = 'true';
  copy.inert = true;
  copy.popover = 'manual';
  const scrolled = [panel, ...panel.querySelectorAll('*')].map((node) => node.scrollTop);
  document.body.append(copy);
  copy.showPopover();
  [face, ...face.querySelectorAll('*')].forEach((node, i) => {
    if (scrolled[i]) node.scrollTop = scrolled[i];
  });
  const { duration } = profiles.dismiss;
  const easing = CSS.supports('animation-timing-function', 'linear(0,1)')
    ? springCurve(profiles.dismiss)
    : 'cubic-bezier(.2,.8,.3,1)';
  const from = { opacity, scale: scale === 'none' ? '1' : scale };
  const fade = face.animate([from, { opacity: 0, scale: '.92' }], { duration, easing, fill: 'forwards' });
  fade.onfinish = fade.oncancel = () => copy.remove();
}

// The host keeps the real sheet or keyboard mounted through dismissal.
// A second presentation cancels the pending close without hiding the new UI.
export function slideOut(element, kind, onFinish, dim, velocity = 0) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  if (!element?.animate || reduced.matches) {
    onFinish();
    return;
  }
  const profile = profiles[kind];
  const bounds = element.getBoundingClientRect();
  const y = Math.max(0, bounds.bottom - innerHeight);
  const curve = getComputedStyle(document.documentElement)
    .getPropertyValue('--ap-' + kind + '-spring')
    .trim();
  const speed = Math.min(12, (Math.max(0, velocity) * 1000) / Math.max(1, innerHeight - bounds.top + 16));
  const options = {
    duration: profile.duration * Math.max(0.32, 1 - y / Math.max(1, bounds.height)),
    easing: curve && speed ? springCurve(profile, speed) : curve || 'cubic-bezier(.24,.72,.32,1)',
    fill: 'forwards',
  };
  const offset = innerHeight - bounds.bottom + y + bounds.height + (kind === 'keyboard' ? 0 : 16);
  const move = element.animate(
    [{ transform: getComputedStyle(element).transform }, { transform: 'translateY(' + offset + 'px)' }],
    options,
  );
  const shade = dim?.animate([{ opacity: getComputedStyle(dim).opacity }, { opacity: 0 }], options);
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    reduced.removeEventListener('change', finish);
    onFinish();
  };
  move.onfinish = finish;
  const stop = () => {
    done = true;
    move.onfinish = null;
    reduced.removeEventListener('change', finish);
    move.cancel();
    shade?.cancel();
  };
  reduced.addEventListener('change', finish);
  return stop;
}

// Use the last several pointer samples, in points per millisecond. If the
// finger rests before liftoff, the detent follows position alone.
export function sampleDrag(drag, y, time) {
  const dt = time - drag.lastTime;
  if (y === drag.lastY && dt < 40) return;
  if (dt > 0) {
    const v = (drag.lastY - y) / dt;
    drag.velocity = dt > 100 ? 0 : (drag.velocity || 0) * 0.35 + v * 0.65;
    drag.lastTime = time;
    drag.lastY = y;
  }
}

export function landing(stops, index, start, distance, velocity, locked) {
  const low = stops[0].height;
  const raw = start + distance;
  if (!locked && raw < low - Math.min(100, low * 0.35)) return -1;
  const flick = Math.abs(distance) >= 12 && distance * velocity > 0 && Math.abs(velocity) >= 0.52;
  const projected = flick ? raw + Math.max(-140, Math.min(140, velocity * 115)) : raw;
  const best = stops.reduce(
    (closest, step, i) =>
      Math.abs(step.height - projected) < Math.abs(stops[closest].height - projected) ? i : closest,
    index,
  );
  if (best !== index || (Math.abs(distance) < 48 && !flick)) return best;
  return Math.min(stops.length - 1, Math.max(0, index + Math.sign(distance)));
}
