// react-native-reanimated for the project's own files. On an iPhone these functions run
// where the screen is drawn, and an app can ask whether they do. A browser has one place.
import * as Real from 'react-native-reanimated';
export * from 'react-native-reanimated';
export { default } from 'react-native-reanimated';

const drawn = (act) =>
  typeof act !== 'function'
    ? act
    : Object.assign((...values) => {
        const before = globalThis._WORKLET;
        globalThis._WORKLET = true;
        try {
          return act(...values);
        } finally {
          globalThis._WORKLET = before;
        }
      }, act);
export const useAnimatedStyle = (style, ...rest) => Real.useAnimatedStyle(drawn(style), ...rest);
export const useAnimatedProps = (props, ...rest) => Real.useAnimatedProps(drawn(props), ...rest);
export const useDerivedValue = (value, ...rest) => Real.useDerivedValue(drawn(value), ...rest);
