import { createBand } from './springs.js';

// Lists stop dead at their ends under a wheel or trackpad in desktop Chrome,
// Edge and Firefox. Stretch them as an iPhone does. Safari has its own rubber
// band, and touch input keeps whatever the browser gives it.
const offsets = new WeakMap();
export const overscroll = (el, axis = 'y') => offsets.get(el)?.[axis] ?? 0;

const nativeBounce = () => globalThis.CSS?.supports?.('font', '-apple-system-body') ?? false;

// The scroller which takes the wheel, or null while any scroller under the
// pointer can still move. Nested lists chain, as the browser's do.
function exhausted(event, axis) {
  const delta = axis === 'y' ? event.deltaY : event.deltaX;
  if (!delta) return null;
  let first = null;
  for (let el = event.target; el instanceof Element; el = el.parentElement) {
    if (el === document.body || el === document.documentElement) break;
    if (el.matches('textarea, select, input, iframe')) return null;
    const size = axis === 'y' ? el.clientHeight : el.clientWidth;
    const content = axis === 'y' ? el.scrollHeight : el.scrollWidth;
    if (content <= size + 1) continue;
    const style = getComputedStyle(el);
    if (!/^(auto|scroll|overlay)$/.test(axis === 'y' ? style.overflowY : style.overflowX)) continue;
    // Right-to-left lists count backwards from zero.
    const offset = axis === 'y' ? el.scrollTop : el.scrollLeft;
    const [low, high] = axis === 'x' && style.direction === 'rtl' ? [size - content, 0] : [0, content - size];
    if (delta < 0 ? offset > low + 1 : offset < high - 1) return null;
    first ??= el;
  }
  return first;
}

export function installScrollBounce({ force = false } = {}) {
  if (!force && nativeBounce()) return () => {};
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const active = new Map();
  let frame, last;

  function start(el) {
    const content = el.firstElementChild;
    if (!content) return null;
    // Moving the content up shortens the scrollable extent, and the browser
    // would clamp the offset. An empty box at the end holds it.
    const stop = document.createElement('span');
    stop.setAttribute('aria-hidden', 'true');
    stop.dataset.apBounce = '';
    Object.assign(stop.style, {
      position: 'absolute',
      width: '1px',
      height: '1px',
      visibility: 'hidden',
      pointerEvents: 'none',
      top: el.scrollHeight - 1 + 'px',
      left: Math.max(0, el.scrollWidth - 1) + 'px',
    });
    const positioned = getComputedStyle(el).position !== 'static';
    if (positioned) el.append(stop);
    const state = {
      x: createBand(),
      y: createBand(),
      content,
      stop,
      positioned,
      translate: content.style.translate,
      behavior: el.style.overscrollBehavior,
    };
    // A browser with its own elastic edges would add to this one.
    el.style.overscrollBehavior = 'none';
    active.set(el, state);
    return state;
  }
  function finish(el, state) {
    state.content.style.translate = state.translate;
    el.style.overscrollBehavior = state.behavior;
    state.stop.remove();
    offsets.delete(el);
    active.delete(el);
  }
  function tick(now) {
    const seconds = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    for (const [el, state] of active) {
      const moving = [state.x.advance(seconds), state.y.advance(seconds)].some(Boolean);
      if (!moving || !el.isConnected || !state.content.isConnected) finish(el, state);
      else {
        const x = state.x.distance(el.clientWidth),
          y = state.y.distance(el.clientHeight);
        offsets.set(el, { x, y });
        state.content.style.translate = -x + 'px ' + -y + 'px';
      }
      document.dispatchEvent(new CustomEvent('apppath-overscroll', { detail: el }));
    }
    frame = active.size ? requestAnimationFrame(tick) : 0;
  }
  function wheel(event) {
    if (event.defaultPrevented || event.ctrlKey || reduced.matches) return;
    // Firefox reports lines, and a page is about one viewport.
    const unit = event.deltaMode === 1 ? 18 : event.deltaMode === 2 ? innerHeight : 1;
    for (const axis of ['y', 'x']) {
      const el = exhausted(event, axis);
      if (!el) continue;
      const state = active.get(el) || start(el);
      // Without a box to hold the extent, only the leading edge can stretch.
      const delta = (axis === 'y' ? event.deltaY : event.deltaX) * unit;
      if (!state || (delta > 0 && !state.positioned)) continue;
      // The spring pulls all the time, so a trackpad's momentum dies against
      // it instead of holding the list open.
      state[axis].pull(delta * 0.5);
      if (!frame) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    }
  }
  document.addEventListener('wheel', wheel, { passive: true });
  return () => {
    document.removeEventListener('wheel', wheel);
    cancelAnimationFrame(frame);
    frame = 0;
    for (const [el, state] of active) finish(el, state);
  };
}
