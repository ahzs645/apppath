// react-native-pager-view: pages side by side that a finger moves. The browser scrolls and
// snaps them, and the events are the ones that the iPhone version sends.
import {
  Children,
  createElement,
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
} from 'react';
import { View } from 'react-native-web';

const say = (act, nativeEvent) => act?.({ nativeEvent });
export const PagerView = forwardRef(function PagerView(
  {
    children,
    initialPage = 0,
    scrollEnabled = true,
    style,
    onPageScroll,
    onPageSelected,
    onPageScrollStateChanged,
    testID,
    onLayout,
  },
  ref,
) {
  const box = useRef(null);
  const now = useRef({ page: initialPage, state: 'idle', enabled: scrollEnabled });
  const acts = useRef({});
  acts.current = { onPageScroll, onPageSelected, onPageScrollStateChanged };
  const go = (page, behavior) => {
    const { clientWidth } = box.current;
    if (behavior === 'instant') now.current.page = page;
    box.current.scrollTo({ left: page * clientWidth, behavior });
  };
  useImperativeHandle(ref, () => ({
    setPage: (page) => go(page, 'smooth'),
    setPageWithoutAnimation: (page) => (
      go(page, 'instant'),
      say(acts.current.onPageSelected, { position: page })
    ),
    setScrollEnabled: (on) => (box.current.style.overflowX = on ? 'auto' : 'hidden'),
  }));
  useLayoutEffect(() => {
    const element = box.current;
    const settle = () => go(now.current.page, 'instant');
    settle();
    // A phone that turns keeps its page.
    const watch = new ResizeObserver(settle);
    watch.observe(element);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    const element = box.current;
    say(acts.current.onPageSelected, { position: now.current.page });
    let rest;
    const change = (state) => {
      if (now.current.state === state) return;
      now.current.state = state;
      say(acts.current.onPageScrollStateChanged, { pageScrollState: state });
    };
    let held = false;
    const scroll = () => {
      const place = element.scrollLeft / (element.clientWidth || 1);
      const position = Math.floor(place + 0.001);
      change(held ? 'dragging' : 'settling');
      say(acts.current.onPageScroll, { position, offset: Math.max(0, place - position) });
      clearTimeout(rest);
      rest = setTimeout(end, 120);
    };
    const end = () => {
      if (held) return;
      const page = Math.round(element.scrollLeft / (element.clientWidth || 1));
      if (page !== now.current.page) say(acts.current.onPageSelected, { position: page });
      now.current.page = page;
      change('idle');
    };
    const down = () => (held = true);
    const up = () => ((held = false), clearTimeout(rest), (rest = setTimeout(end, 120)));
    element.addEventListener('scroll', scroll, { passive: true });
    element.addEventListener('touchstart', down, { passive: true });
    for (const name of ['touchend', 'touchcancel']) element.addEventListener(name, up, { passive: true });
    return () => {
      clearTimeout(rest);
      element.removeEventListener('scroll', scroll);
      element.removeEventListener('touchstart', down);
      for (const name of ['touchend', 'touchcancel']) element.removeEventListener(name, up);
    };
  }, []);
  return createElement(
    View,
    { style: [{ flex: 1 }, style], testID, onLayout },
    createElement(
      'div',
      {
        ref: box,
        'data-pager': '',
        style: {
          position: 'absolute',
          inset: 0,
          display: 'flex',
          overflowY: 'hidden',
          overflowX: scrollEnabled ? 'auto' : 'hidden',
          scrollSnapType: 'x mandatory',
          scrollbarWidth: 'none',
          overscrollBehaviorX: 'contain',
        },
      },
      Children.map(
        children,
        (child) =>
          child &&
          createElement(
            'div',
            {
              style: {
                position: 'relative',
                // A page is as large as the pager.
                display: 'grid',
                gridTemplate: '100% / 100%',
                flex: '0 0 100%',
                minWidth: 0,
                scrollSnapAlign: 'start',
                scrollSnapStop: 'always',
                overflow: 'hidden',
              },
            },
            child,
          ),
      ),
    ),
  );
});
export default PagerView;
