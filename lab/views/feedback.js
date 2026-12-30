// Shows what a phone would feel. Taps appear as a soft dot under the pointer
// and haptics as arcs beside the phone, whether or not this device vibrates.
// The catalogue draws both over its phone frame, outside the app's document.
// A phone opened on its own draws them itself.
const strength = {
  selection: 0.3,
  light: 0.45,
  soft: 0.45,
  rigid: 0.6,
  medium: 0.7,
  heavy: 1,
  success: 0.7,
  warning: 0.85,
  error: 1,
};
const pulses = { success: [0, 110], warning: [0, 130], error: [0, 90, 180] };
export const hapticNames = Object.keys(strength);

const css = `
.ap-feedback,.ap-feedback *{position:absolute;pointer-events:none;box-sizing:border-box}
.ap-feedback{inset:0;z-index:2147483000;--ap-unit:calc(var(--scale,1)*1px)}
.ap-feedback-screen{inset:0;overflow:hidden;border-radius:inherit}
.ap-touch{left:0;top:0;width:calc(46*var(--ap-unit));height:calc(46*var(--ap-unit));margin:calc(-23*var(--ap-unit));border-radius:50%;background:rgb(120 126 134/.36);border:1px solid rgb(255 255 255/.75);box-shadow:0 0 0 .5px rgb(0 0 0/.22),0 1px 7px rgb(0 0 0/.2)}
.ap-touch[data-up]{opacity:0;scale:1.45;transition:opacity .26s ease-out,scale .26s ease-out}
.ap-haptic{inset:0;border-radius:inherit;opacity:0}
.ap-haptic::before,.ap-haptic::after{content:"";position:absolute;top:50%;width:20px;height:112px;margin-top:-56px;border:solid #0a8f6d;border-width:0;border-radius:50%}
.ap-haptic::before{right:calc(100% + 14px);border-left-width:3px}
.ap-haptic::after{left:calc(100% + 14px);border-right-width:3px}
.ap-haptic[data-inside]{box-shadow:inset 0 0 0 3px #0a8f6dcc}
.ap-haptic[data-inside]::before,.ap-haptic[data-inside]::after{display:none}
.ap-haptic-name{left:calc(100% + 34px);top:calc(50% - 12px);padding:3px 10px;border-radius:12px;background:#14332fe8;color:#fff;font:600 12px/1.4 system-ui,sans-serif;white-space:nowrap;opacity:0}
.ap-haptic-name[data-inside]{left:50%;translate:-50% 0}
/* A narrow page has no room beside the phone. */
@media(max-width:820px){.ap-haptic-name{left:50%;translate:-50% 0}}
@media(prefers-reduced-motion:reduce){.ap-touch[data-up]{scale:1;transition-duration:.12s}}
@media(forced-colors:active){.ap-touch{border:3px solid Highlight}.ap-haptic::before,.ap-haptic::after{border-color:Highlight}}
`;

export function createFeedback(host, { shake = null, inside = false } = {}) {
  const document = host.ownerDocument;
  const view = document.defaultView;
  const style = document.createElement('style');
  style.textContent = css;
  const layer = document.createElement('div');
  layer.className = 'ap-feedback';
  layer.setAttribute('aria-hidden', 'true');
  layer.innerHTML =
    '<div class="ap-feedback-screen"></div><div class="ap-haptic"></div><div class="ap-haptic-name"></div>';
  const [screen, arcs, label] = layer.children;
  if (inside) arcs.dataset.inside = label.dataset.inside = '';
  document.head.append(style);
  host.append(layer);
  const dots = new Map();
  const reduced = view.matchMedia('(prefers-reduced-motion: reduce)');
  let enabled = true;

  function lift(id) {
    const dot = dots.get(id);
    if (!dot) return;
    dots.delete(id);
    dot.dataset.up = '';
    setTimeout(() => dot.remove(), 300);
  }
  const clear = () => {
    for (const id of [...dots.keys()]) lift(id);
  };
  // x and y run from 0 to 1 across the screen, so a scaled phone needs no
  // conversion.
  function touch({ phase, id, x, y }) {
    if (!enabled) return;
    if (phase === 'up') return lift(id);
    let dot = dots.get(id);
    if (!dot) {
      if (phase !== 'down') return;
      dot = document.createElement('div');
      dot.className = 'ap-touch';
      dots.set(id, dot);
      screen.append(dot);
    }
    dot.style.left = x * 100 + '%';
    dot.style.top = y * 100 + '%';
  }
  function haptic({ name, intensity = 1 }) {
    if (!enabled || !(name in strength)) return;
    const level = strength[name] * Math.max(0.3, Math.min(1, intensity));
    layer.dataset.lastHaptic = name;
    layer.dataset.haptics = Number(layer.dataset.haptics || 0) + 1;
    label.textContent = 'Haptic · ' + name;
    for (const delay of pulses[name] || [0]) {
      arcs.animate(
        reduced.matches
          ? [{ opacity: 0 }, { opacity: 0.5 + level / 2, offset: 0.2 }, { opacity: 0 }]
          : [
              { opacity: 0, scale: 0.985 },
              { opacity: 0.5 + level / 2, scale: 1, offset: 0.2 },
              { opacity: 0, scale: 1 + 0.03 * level },
            ],
        { duration: 340, delay, easing: 'ease-out' },
      );
      if (!reduced.matches) {
        const d = 0.6 + 1.6 * level;
        shake?.animate(
          [0, -d, d, -d * 0.6, d * 0.4, 0].map((x) => ({ translate: x + 'px 0' })),
          { duration: 110, delay },
        );
      }
    }
    for (const animation of label.getAnimations()) animation.cancel();
    label.animate(
      [{ opacity: 0 }, { opacity: 1, offset: 0.08 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }],
      1100,
    );
  }
  return {
    layer,
    send(event) {
      if (event.type === 'touch') touch(event);
      else if (event.type === 'haptic') haptic(event);
    },
    clear,
    set enabled(value) {
      enabled = value;
      if (!value) clear();
    },
    get enabled() {
      return enabled;
    },
  };
}

// Runs inside the phone's document. A same-origin frame that offered a
// receiver gets the events, otherwise they are drawn here.
export function reportFeedback({ local = true } = {}) {
  let own;
  const receiver = () => {
    try {
      const send = window.frameElement?.appPathFeedback;
      if (send) return send;
    } catch {
      // Another origin embeds this phone.
    }
    if (!local || !document.body) return null;
    own ??= createFeedback(document.body, { inside: true });
    if (new URLSearchParams(location.search).get('ap-touches') === 'hide') own.enabled = false;
    return own.send;
  };
  const report = (phase) => (event) => {
    receiver()?.({
      type: 'touch',
      phase,
      id: event.pointerId,
      x: event.clientX / innerWidth,
      y: event.clientY / innerHeight,
    });
  };
  // The browser cancels the pointer of a finger which starts to scroll, but
  // its touch events go on until the finger lifts.
  const pointer = (phase) => {
    const send = report(phase);
    return (event) => event.pointerType !== 'touch' && send(event);
  };
  const touches = (phase) => {
    const send = report(phase);
    return (event) => {
      for (const { identifier, clientX, clientY } of event.changedTouches) {
        send({ pointerId: 'touch' + identifier, clientX, clientY });
      }
    };
  };
  const listeners = {
    pointerdown: pointer('down'),
    pointermove: pointer('move'),
    pointerup: pointer('up'),
    pointercancel: pointer('up'),
    touchstart: touches('down'),
    touchmove: touches('move'),
    touchend: touches('up'),
    touchcancel: touches('up'),
  };
  for (const [type, fn] of Object.entries(listeners))
    addEventListener(type, fn, { capture: true, passive: true });
  return {
    haptic: (name, intensity = 1) => receiver()?.({ type: 'haptic', name, intensity }),
    stop() {
      for (const [type, fn] of Object.entries(listeners)) removeEventListener(type, fn, true);
    },
  };
}
