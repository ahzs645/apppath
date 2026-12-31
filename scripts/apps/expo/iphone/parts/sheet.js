// A sheet of iOS for native views that present one. It is as tall as its content, can be
// pulled up to the whole height and is thrown down to close it.
import { createElement, forwardRef, useImperativeHandle, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

const inset = (side) =>
  parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-area-inset-' + side)) || 0;
const curve = 'cubic-bezier(.32,.72,0,1)';
const time = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 420);

export const Sheet = forwardRef(function Sheet(
  {
    children,
    backgroundColor,
    containerBackgroundColor,
    cornerRadius = 38,
    minHeight = 0,
    maxHeight = Infinity,
    fullHeight,
    preventDismiss,
    preventExpansion,
    disableDrag,
    onAttemptDismiss,
    onSnapPointChange,
    onStateChange,
    onPresentationSizeChange,
  },
  ref,
) {
  const panel = useRef(null);
  const shade = useRef(null);
  const live = useRef({});
  live.current = {
    ...live.current,
    preventDismiss,
    preventExpansion,
    disableDrag,
    fullHeight,
    minHeight,
    maxHeight,
    onAttemptDismiss,
    onSnapPointChange,
    onStateChange,
    onPresentationSizeChange,
  };
  const say = (name, nativeEvent) => live.current[name]?.({ nativeEvent });

  const place = (state) => {
    const all = innerHeight - inset('top') - 10;
    const { full, content = 0, minHeight, maxHeight, fullHeight } = live.current;
    const height =
      full || fullHeight ? all : Math.min(all, maxHeight, Math.max(minHeight, content + inset('bottom')));
    const { style } = panel.current;
    style.transition = `transform ${time()}ms ${curve}, height ${time()}ms ${curve}`;
    style.height = height + 'px';
    style.transform = state === 'gone' ? 'translateY(110%)' : 'none';
    shade.current.style.opacity = state === 'gone' ? 0 : 1;
    const size = [innerWidth, height].join();
    if (state === 'gone' || size === live.current.size) return;
    live.current.size = size;
    say('onPresentationSizeChange', {
      width: innerWidth,
      height,
      isPopover: false,
      bottomOffset: 0,
      safeAreaInsets: { top: 0, right: 0, bottom: inset('bottom'), left: 0 },
    });
  };
  const close = () => {
    if (live.current.leaving) return;
    live.current.leaving = true;
    say('onStateChange', { state: 'closing' });
    place('gone');
    setTimeout(() => say('onStateChange', { state: 'closed' }), time());
  };
  const ask = () => (live.current.preventDismiss ? (say('onAttemptDismiss', {}), place()) : close());
  useImperativeHandle(ref, () => ({ dismiss: close }));

  useLayoutEffect(() => {
    const element = panel.current;
    const inner = element.querySelector('[data-sheet-content]');
    // The height that the content wants, also when a list inside it is cut off.
    const measure = () => {
      let hidden = 0;
      for (const list of inner.querySelectorAll('*'))
        if (/auto|scroll/.test(getComputedStyle(list).overflowY)) {
          hidden = list.scrollHeight - list.clientHeight;
          break;
        }
      live.current.content = inner.offsetHeight + Math.max(0, hidden);
      if (!live.current.leaving) place();
    };
    element.style.transform = 'translateY(110%)';
    say('onStateChange', { state: 'opening' });
    say('onSnapPointChange', { snapPoint: live.current.fullHeight ? 2 : 1 });
    element.getBoundingClientRect();
    measure();
    const arrived = setTimeout(
      () => !live.current.leaving && say('onStateChange', { state: 'open' }),
      time(),
    );
    const watch = new ResizeObserver(measure);
    watch.observe(inner);
    addEventListener('resize', measure);

    let from, moved, last;
    const start = (event) => {
      if (live.current.disableDrag || event.touches.length > 1) return;
      const list =
        event.target.closest('[data-sheet-content] *') &&
        [...path(event.target, element)].find((n) => n.scrollTop > 0);
      if (list || event.target.closest('input, textarea')) return;
      from = event.touches[0].clientY;
      moved = 0;
      last = { at: event.timeStamp, y: from, speed: 0 };
    };
    const move = (event) => {
      if (from == null) return;
      const y = event.touches[0].clientY;
      moved = y - from;
      if (moved < 0 && (live.current.full || live.current.fullHeight || live.current.preventExpansion))
        return;
      if (Math.abs(moved) < 6) return;
      event.preventDefault();
      last = { at: event.timeStamp, y, speed: (y - last.y) / Math.max(1, event.timeStamp - last.at) };
      element.style.transition = 'none';
      element.style.transform = `translateY(${moved > 0 ? moved : moved / 4}px)`;
    };
    const end = () => {
      if (from == null) return;
      from = null;
      const { full, fullHeight } = live.current;
      if (moved > element.offsetHeight / 2 || (moved > 20 && last.speed > 0.6)) {
        if (full && !fullHeight)
          return ((live.current.full = false), say('onSnapPointChange', { snapPoint: 1 }), place());
        return ask();
      }
      if (moved < -40 && !full && !fullHeight && !live.current.preventExpansion) {
        live.current.full = true;
        say('onSnapPointChange', { snapPoint: 2 });
      }
      if (Math.abs(moved) >= 6) place();
    };
    const key = (event) => event.key === 'Escape' && ask();
    element.addEventListener('touchstart', start, { passive: true });
    element.addEventListener('touchmove', move, { passive: false });
    element.addEventListener('touchend', end);
    element.addEventListener('touchcancel', end);
    addEventListener('keydown', key);
    return () => {
      clearTimeout(arrived);
      watch.disconnect();
      removeEventListener('resize', measure);
      removeEventListener('keydown', key);
    };
  }, []);

  return createPortal(
    createElement(
      'div',
      { style: { position: 'fixed', inset: 0, zIndex: 1000, overflow: 'hidden' } },
      createElement('div', {
        ref: shade,
        onClick: () => ask(),
        style: {
          position: 'absolute',
          inset: 0,
          background: 'rgba(0,0,0,.2)',
          opacity: 0,
          transition: 'opacity .3s',
        },
      }),
      createElement(
        'div',
        {
          ref: panel,
          role: 'dialog',
          'aria-modal': true,
          style: {
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            display: 'flex',
            flexDirection: 'column',
            borderRadius: `${cornerRadius}px ${cornerRadius}px 0 0`,
            overflow: 'hidden',
            background: containerBackgroundColor ?? backgroundColor ?? 'Canvas',
            boxShadow: '0 0 40px rgba(0,0,0,.12)',
          },
        },
        createElement('div', {
          'aria-hidden': true,
          style: {
            position: 'absolute',
            zIndex: 1,
            top: 5,
            left: '50%',
            width: 36,
            height: 5,
            marginLeft: -18,
            borderRadius: 3,
            background: 'rgba(120,120,128,.4)',
          },
        }),
        createElement(
          'div',
          {
            'data-sheet-content': '',
            style: { display: 'flex', flexDirection: 'column', minHeight: 0, ...(fullHeight && { flex: 1 }) },
          },
          children,
        ),
      ),
    ),
    document.body,
  );
});

function* path(node, end) {
  for (; node && node !== end; node = node.parentElement) yield node;
}
