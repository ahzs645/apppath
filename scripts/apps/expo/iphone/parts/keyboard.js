// react-native-keyboard-controller with the phone's keyboard. In a browser the package
// says that there is none.
import * as Real from 'react-native-keyboard-controller';
import { createElement, forwardRef, useEffect } from 'react';
import { ScrollView, View } from 'react-native-web';
import { useSharedValue, withTiming } from 'react-native-reanimated';
import Keyboard from './exports/Keyboard.js';
import { duration, keyboardHeight, onKeyboard, useKeyboardHeight } from './keyboard-height.js';
export * from 'react-native-keyboard-controller';
export { default as KeyboardAvoidingView } from './exports/KeyboardAvoidingView.js';

export const KeyboardEvents = { addListener: onKeyboard };
export const KeyboardController = {
  ...Real.KeyboardController,
  isVisible: Keyboard.isVisible,
  dismiss: async () => Keyboard.dismiss(),
  state: () => ({ isVisible: Keyboard.isVisible(), height: keyboardHeight() }),
};
export function useKeyboardState(choose = (state) => state) {
  const height = useKeyboardHeight();
  return choose({
    isVisible: height > 0,
    height,
    duration,
    appearance: 'default',
    type: 'default',
    target: -1,
  });
}
export function useReanimatedKeyboardAnimation() {
  const now = useKeyboardHeight();
  const height = useSharedValue(-now);
  const progress = useSharedValue(now ? 1 : 0);
  useEffect(() => {
    height.set(withTiming(-now, { duration }));
    progress.set(withTiming(now ? 1 : 0, { duration }));
  }, [now, height, progress]);
  return { height, progress };
}
export function KeyboardStickyView({
  offset: { closed = 0, opened = 0 } = {},
  enabled = true,
  style,
  ...props
}) {
  const height = useKeyboardHeight();
  const up = enabled && height ? opened - height : closed;
  return createElement(View, {
    ...props,
    style: [
      style,
      {
        transform: [{ translateY: up }],
        transitionProperty: 'transform',
        transitionDuration: duration + 'ms',
      },
    ],
  });
}
export const KeyboardAwareScrollView = forwardRef(function KeyboardAwareScrollView(
  {
    bottomOffset,
    disableScrollOnKeyboardHide,
    enabled,
    extraKeyboardSpace = 0,
    ScrollViewComponent = ScrollView,
    mode,
    children,
    ...props
  },
  ref,
) {
  const height = useKeyboardHeight();
  return createElement(
    ScrollViewComponent,
    { ...props, ref },
    children,
    createElement(View, { style: { height: height ? height + extraKeyboardSpace : 0 } }),
  );
});
