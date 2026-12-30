import React, { forwardRef, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';

// React Native Web 0.21 ScrollView adds CSS snap points for pagingEnabled.
// Its ScrollViewBase sends a final onScroll, but never onMomentumScrollEnd.
// Listen to the same node without replacing onScroll (the grid animates its
// frozen column there). Nested vertical lists must not end a horizontal drag.
export function observeMomentum(node, step, onEnd) {
  const native = 'onscrollend' in node;
  let last = node.scrollLeft;
  let pending = false, touching = false, timer;
  function finish(e) {
    if ((e && e.target !== node) || !pending || touching || node.isConnected === false) return;
    pending = false;
    const extent = Math.max(0, node.scrollWidth - node.clientWidth);
    const interval = step === 'page' ? node.clientWidth : step;
    const position = Math.min(extent, Math.abs(node.scrollLeft));
    // Native snapping normally finished before this event. Older engines
    // without CSS snap support still need to land on a real page or column.
    if (interval > 0) {
      const nearest = Math.round(position / interval) * interval;
      const edge = extent - position < Math.abs(position - nearest) ? extent : nearest;
      const target = Math.sign(node.scrollLeft) * Math.min(extent, edge);
      if (Math.abs(target - node.scrollLeft) > 0.5) node.scrollLeft = target;
    }
    last = node.scrollLeft;
    onEnd({
      nativeEvent: {
        contentOffset: { x: last, y: node.scrollTop },
        contentSize: { width: node.scrollWidth, height: node.scrollHeight },
        layoutMeasurement: { width: node.offsetWidth, height: node.offsetHeight },
      },
      timeStamp: Date.now(),
    });
  }
  function debounce() {
    clearTimeout(timer);
    if (pending && !touching) timer = setTimeout(finish, 125);
  }
  function scroll(e) {
    if (e.target !== node || node.scrollLeft === last) return;
    last = node.scrollLeft;
    pending = true;
    if (!native) debounce();
  }
  function touch(e) {
    touching = e.touches.length > 0;
    debounce();
  }
  const listeners = native ? { scroll, scrollend: finish } :
    { scroll, touchstart: touch, touchend: touch, touchcancel: touch };
  for (const [type, handler] of Object.entries(listeners)) node.addEventListener(type, handler, { passive: true });
  return () => {
    clearTimeout(timer);
    for (const [type, handler] of Object.entries(listeners)) node.removeEventListener(type, handler);
  };
}

// ResultGrid renders one wide child. Its group width excludes the pinned
// name, so neither viewport-sized paging nor per-child snapping is correct.
function IntervalStops({ extent, interval, always }) {
  if (!extent) return null;
  const count = Math.ceil(extent / interval);
  // Keep arbitrary data sets from allocating a DOM node per pixel. Large
  // grids still snap using the interval at the scroll boundary above.
  if (count > 512) return null;
  return Array.from({ length: count + 1 }, (_, index) => (
    <span
      key={index}
      aria-hidden="true"
      style={{
        position: 'absolute', top: 0, left: Math.min(extent, index * interval),
        width: 1, height: 1, pointerEvents: 'none', scrollSnapAlign: 'start',
        scrollSnapStop: always ? 'always' : 'normal',
      }}
    />
  ));
}

// Wrap both RNW variants so Animated.ScrollView keeps its own refs, throttle,
// Animated.event and scrollTo implementation.
export function withHorizontalMomentum(ScrollView) {
  const Horizontal = forwardRef(function Horizontal({
    onMomentumScrollEnd, snapToInterval, disableIntervalMomentum, contentOffset, children, style, ...props
  }, ref) {
    const node = useRef(null);
    const onEnd = useRef(onMomentumScrollEnd);
    const [extent, setExtent] = useState(0);
    const interval = Number.isFinite(snapToInterval) && snapToInterval >= 1 ? snapToInterval : 0;
    const enabled = props.scrollEnabled !== false;
    useImperativeHandle(ref, () => node.current, []);
    useLayoutEffect(() => { onEnd.current = onMomentumScrollEnd; });
    // StoryGallery remounts with a new key and the selected page's new
    // offset on rotation. Never reapply that initial position mid-swipe.
    useLayoutEffect(() => {
      const el = node.current?.getScrollableNode?.() || node.current;
      if (el && Number.isFinite(contentOffset?.x)) el.scrollLeft = contentOffset.x;
    }, []);
    useLayoutEffect(() => {
      const el = node.current?.getScrollableNode?.() || node.current;
      if (!enabled || !el?.addEventListener) return;
      const step = interval || (props.pagingEnabled ? 'page' : 0);
      const stop = observeMomentum(el, step, (event) => onEnd.current?.(event));
      if (!interval) return stop;
      const content = el.getInnerViewNode?.() || el.firstElementChild;
      // Measuring the content box excludes obsolete absolute snap points
      // when hiding fields or rotating from portrait to landscape.
      const measure = () => setExtent(Math.max(0, (content?.offsetWidth ?? el.scrollWidth) - el.clientWidth));
      measure();
      const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
      observer?.observe(el);
      if (content) observer?.observe(content);
      return () => { observer?.disconnect(); stop(); };
    }, [enabled, interval, props.pagingEnabled]);
    const snap = enabled && interval > 0;
    return (
      <ScrollView {...props} ref={node} style={snap ? [style, { scrollSnapType: 'x mandatory' }] : style}>
        {children}
        {snap && <IntervalStops extent={extent} interval={interval} always={disableIntervalMomentum} />}
      </ScrollView>
    );
  });
  return forwardRef(function ScrollWithMomentum(props, ref) {
    const Component = props.horizontal && (props.onMomentumScrollEnd || props.snapToInterval > 0)
      ? Horizontal : ScrollView;
    return <Component {...props} ref={ref} />;
  });
}
