// React Native for the packages: React Native Web, with the names it leaves out.
import * as Native from 'react-native-web';
import { createElement } from 'react';
export * from 'react-native-web';
export { default as FlatList } from './exports/FlatList.js';

const none = () => {};
/** A view that Swift or Objective-C would draw. Its children stay. */
export const requireNativeComponent = (name) =>
  function NativeStandIn({ children, style, testID, onLayout }) {
    return createElement(Native.View, { style, testID, onLayout, dataSet: { native: name } }, children);
  };
export const codegenNativeComponent = requireNativeComponent;
export const codegenNativeCommands = ({ supportedCommands = [] } = {}) =>
  Object.fromEntries(supportedCommands.map((name) => [name, none]));
export const TurboModuleRegistry = {
  get: () => null,
  // A package that needs its module loads anyway. What it asks for does nothing.
  getEnforcing: () => new Proxy({}, { get: (_, name) => (name === 'getConstants' ? () => ({}) : none) }),
};
