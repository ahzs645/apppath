// A unit step in a mass-spring-damper system, sampled once for native
// CSS and Web Animations. Use elapsed time, not a frame-counted tween.
// Only the keyboard profile comes from both supplied iOS web traces.
// The other response times and damping ratios are AppPath tuning.
export const profiles = Object.freeze({
  keyboard: { duration: 383.3, omega: Math.sqrt(555.0265), damping: 47.118 / (2 * Math.sqrt(555.0265)) },
  panel: { duration: 410, omega: 19.8, damping: 0.96 },
  lens: { duration: 380, omega: 22, damping: 0.72 },
  push: { duration: 365, omega: 22, damping: 1 },
  press: { duration: 285, omega: 29, damping: 0.68 },
  popover: { duration: 300, omega: 27, damping: 0.76 },
});

export function springStep(profile, time, velocity = 0) {
  const { omega, damping } = profile;
  if (time <= 0) return 0;
  const decay = damping * omega;
  const delta = decay * decay - omega * omega;
  const rate = Math.sqrt(Math.abs(delta));
  const a = decay - velocity;
  if (rate < 1e-6) return 1 - (1 + a * time) * Math.exp(-decay * time);
  if (delta > 0) {
    return 1 - Math.exp(-decay * time) * (Math.cosh(rate * time) + (a / rate) * Math.sinh(rate * time));
  }
  return 1 - Math.exp(-decay * time) * (Math.cos(rate * time) + (a / rate) * Math.sin(rate * time));
}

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
