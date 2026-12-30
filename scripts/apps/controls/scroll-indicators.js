import { overscroll } from './scroll-bounce.js';

// Leave momentum, wheel and keyboard scrolling to the browser. The phone
// paints only the position indicator, without consuming any layout width.
export function scrollThumb(viewport, content, offset, track) {
  if (viewport < 1 || content <= viewport + 1 || track < 8) return null;
  const extent = content - viewport;
  const position = Math.min(extent, Math.max(0, offset));
  // Safari can report offsets outside the range during rubber banding.
  const original = Math.min(track, Math.max(36, (track * viewport) / content));
  const length = Math.max(7, original - Math.abs(offset - position));
  return { start: ((track - length) * position) / extent, length };
}

function draw(el, axis, bar) {
  const vertical = axis === 'y';
  if (!el.isConnected || el.dataset[vertical ? 'apHideVertical' : 'apHideHorizontal']) return false;
  const style = getComputedStyle(el);
  if (!/^(auto|scroll|overlay)$/.test(vertical ? style.overflowY : style.overflowX)) return false;
  const rect = el.getBoundingClientRect();
  const left = Math.max(0, rect.left + el.clientLeft);
  const right = Math.min(innerWidth, rect.left + el.clientLeft + el.clientWidth);
  const top = Math.max(0, rect.top + el.clientTop);
  let bottom = Math.min(innerHeight, rect.top + el.clientTop + el.clientHeight);
  if (el.closest('[data-ios-toolbar]')) {
    const tabs = document.querySelector('.pg-tab-host')?.getBoundingClientRect();
    if (tabs?.height && tabs.top > top) bottom = Math.min(bottom, tabs.top);
  }
  const inset = 3;
  const width = right - left,
    height = bottom - top;
  if (width <= 0 || height <= 0) return false;
  const rtl = style.direction === 'rtl';
  const pos = scrollThumb(
    vertical ? el.clientHeight : el.clientWidth,
    vertical ? el.scrollHeight : el.scrollWidth,
    vertical ? el.scrollTop + overscroll(el) : (rtl ? -1 : 1) * (el.scrollLeft + overscroll(el, 'x')),
    (vertical ? height : width) - 2 * inset,
  );
  if (!pos) return false;
  const x = vertical
      ? rtl
        ? left + inset
        : right - inset - 3
      : rtl
        ? right - inset - pos.start - pos.length
        : left + inset + pos.start,
    y = vertical ? top + inset + pos.start : bottom - inset - 3;
  Object.assign(bar.style, {
    width: (vertical ? 3 : pos.length) + 'px',
    height: (vertical ? pos.length : 3) + 'px',
    transform: 'translate3d(' + x + 'px,' + y + 'px,0)',
  });
  return true;
}

export function installScrollIndicators() {
  const bars = new Map();
  const forcedColors = matchMedia('(forced-colors: active)');
  let frame, fade, remove, target;
  function clear() {
    cancelAnimationFrame(frame);
    frame = 0;
    clearTimeout(fade);
    clearTimeout(remove);
    for (const bar of bars.values()) bar.remove();
    bars.clear();
    target = null;
  }
  function paint() {
    frame = 0;
    if (!target?.isConnected || forcedColors.matches) return clear();
    // A dialog in the top layer can cover even a fixed sibling.
    const host = target.closest('dialog:modal') || document.body;
    for (const axis of ['y', 'x']) {
      const bar = bars.get(axis) || document.createElement('span');
      if (!draw(target, axis, bar)) {
        bar.remove();
        bars.delete(axis);
        continue;
      }
      if (!bars.has(axis)) {
        bar.className = 'ap-scroll-indicator';
        bar.dataset.axis = axis;
        bar.setAttribute('aria-hidden', 'true');
        bars.set(axis, bar);
        host.appendChild(bar);
      }
      bar.removeAttribute('data-fade');
    }
    if (!bars.size) return clear();
    clearTimeout(fade);
    clearTimeout(remove);
    fade = setTimeout(() => {
      for (const bar of bars.values()) bar.dataset.fade = 'true';
      remove = setTimeout(clear, 320);
    }, 400);
  }
  function show(event) {
    const el = event.target;
    if (!(el instanceof HTMLElement) || el.matches('input, textarea, select') || forcedColors.matches) return;
    if (target !== el) clear();
    target = el;
    if (!frame) frame = requestAnimationFrame(paint);
  }
  const bounce = (event) => show({ target: event.detail });
  document.addEventListener('scroll', show, { capture: true, passive: true });
  document.addEventListener('apppath-overscroll', bounce);
  window.addEventListener('resize', clear);
  return () => {
    clear();
    window.removeEventListener('resize', clear);
    document.removeEventListener('scroll', show, true);
    document.removeEventListener('apppath-overscroll', bounce);
  };
}
