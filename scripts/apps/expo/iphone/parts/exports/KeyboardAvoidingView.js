import { createElement, forwardRef, useLayoutEffect, useRef, useState } from 'react';
import { View } from 'react-native-web';
import { duration, useKeyboardHeight } from '../keyboard-height.js';

// React Native Web leaves the keyboard out, because a browser moves its own page.
export default forwardRef(function KeyboardAvoidingView(
  {
    behavior,
    enabled = true,
    keyboardVerticalOffset = 0,
    contentContainerStyle,
    automaticOffset,
    children,
    style,
    ...props
  },
  given,
) {
  const height = useKeyboardHeight();
  const own = useRef(null);
  const [covered, cover] = useState(0);
  useLayoutEffect(() => {
    const below = own.current ? innerHeight - own.current.getBoundingClientRect().bottom : 0;
    cover(enabled && height ? Math.max(0, height - below + keyboardVerticalOffset) : 0);
  }, [height, enabled, keyboardVerticalOffset]);
  const move =
    behavior === 'position' || behavior === 'translate-with-padding'
      ? { transform: [{ translateY: -covered }], transitionProperty: 'transform' }
      : behavior
        ? { paddingBottom: covered, transitionProperty: 'padding-bottom' }
        : null;
  return createElement(
    View,
    {
      ...props,
      ref: (node) => {
        own.current = node;
        if (typeof given === 'function') given(node);
        else if (given) given.current = node;
      },
      style: [style, move, { transitionDuration: duration + 'ms' }],
    },
    children,
  );
});
