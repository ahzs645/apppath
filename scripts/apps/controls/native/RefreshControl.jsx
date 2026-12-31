import React, { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Text, View } from 'react-native-web';
import ActivityIndicator from './ActivityIndicator.jsx';

// UIRefreshControl. React Native Web wraps the list in an empty one. The
// spinner sits above the first row and moves with the list.
const pullToRefresh = 100;
const rubber = (pull, height) => height * (1 - 1 / ((pull * 0.55) / height + 1));
export default function RefreshControl({
  refreshing, onRefresh, enabled = true, tintColor, title, titleColor, children, style,
  colors, progressBackgroundColor, progressViewOffset, size, ...props
}) {
  const host = useRef(null);
  const [content, setContent] = useState(null);
  const now = useRef({});
  now.current = { refreshing, onRefresh, enabled };
  const room = title ? 82 : 60;

  useLayoutEffect(() => setContent(host.current?.firstElementChild?.firstElementChild ?? null), []);
  useLayoutEffect(() => {
    if (!content) return;
    content.style.transition = 'margin-top .3s cubic-bezier(.2,.8,.2,1), translate .3s cubic-bezier(.2,.8,.2,1)';
    content.style.marginTop = refreshing ? room + 'px' : '';
  }, [content, refreshing, room]);
  useLayoutEffect(() => {
    const list = content?.parentElement;
    if (!list) return;
    let from = null, pulled = 0, asked = false;
    const ask = () => {
      if (asked || now.current.refreshing || !now.current.enabled) return;
      asked = true;
      now.current.onRefresh?.();
    };
    const start = (event) => {
      asked = false;
      from = event.touches.length === 1 && list.scrollTop <= 0 ? event.touches[0].clientY : null;
    };
    const move = (event) => {
      if (from === null || !now.current.enabled) return;
      const pull = event.touches[0].clientY - from;
      if (pull <= 0 && !pulled) return void (from = pull < 0 ? null : from);
      // Without this the browser would scroll the page or reload it.
      if (event.cancelable) event.preventDefault();
      pulled = Math.max(0, rubber(pull, list.clientHeight));
      content.style.transition = 'none';
      content.style.translate = '0 ' + pulled + 'px';
      if (pulled >= pullToRefresh) ask();
    };
    const end = () => {
      from = null;
      if (!pulled) return;
      pulled = 0;
      content.style.transition = 'margin-top .3s cubic-bezier(.2,.8,.2,1), translate .3s cubic-bezier(.2,.8,.2,1)';
      content.style.translate = '';
    };
    list.addEventListener('touchstart', start, { passive: true });
    list.addEventListener('touchmove', move, { passive: false });
    list.addEventListener('touchend', end);
    list.addEventListener('touchcancel', end);
    return () => {
      list.removeEventListener('touchstart', start);
      list.removeEventListener('touchmove', move);
      list.removeEventListener('touchend', end);
      list.removeEventListener('touchcancel', end);
    };
  }, [content]);

  const spinner = (
    <View aria-hidden={!refreshing || undefined}
      style={{ position: 'absolute', left: 0, right: 0, top: (progressViewOffset || 0) - room, height: room,
        alignItems: 'center', justifyContent: 'center', gap: 4 }}>
      <ActivityIndicator size="refresh" animating={!!refreshing} hidesWhenStopped={false} color={tintColor} />
      {title ? <Text style={{ fontSize: 12, opacity: 0.5, color: titleColor ?? tintColor }}>{title}</Text> : null}
    </View>
  );
  return (
    <View {...props} style={[style, { overflow: 'hidden' }]} ref={host}>
      {children}
      {content && createPortal(spinner, content)}
    </View>
  );
}
