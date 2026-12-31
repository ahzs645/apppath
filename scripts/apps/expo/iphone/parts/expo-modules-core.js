// Expo's own core, for packages whose native module has no web version. They load, and
// what they ask the module for does nothing. The console names each one once.
import * as Core from 'expo-modules-core';
import { createElement } from 'react';
import { View } from 'react-native-web';
import { views } from './views.js';
export * from 'expo-modules-core';

const said = new Set();
export function standIn(name) {
  if (!said.has(name))
    console.info('AppPath: ' + name + ' has no web version. Its functions do nothing here.');
  said.add(name);
  return new Proxy(
    { addListener: () => ({ remove() {} }), removeListeners() {}, removeAllListeners() {}, emit() {} },
    {
      get: (own, key) =>
        key in own || typeof key === 'symbol' || key === 'then'
          ? own[key]
          : // A class of the module can be extended, and a function called.
            /^[A-Z]/.test(key)
            ? class {}
            : /Async$/.test(key)
              ? async () => null
              : () => null,
    },
  );
}
export const requireOptionalNativeModule = (name) => Core.requireOptionalNativeModule(name);
export const requireNativeModule = (name) => Core.requireOptionalNativeModule(name) ?? standIn(name);
export const requireNativeViewManager = (name) =>
  views[name] ??
  function NativeStandIn({ children, style, testID, onLayout }) {
    return createElement(View, { style, testID, onLayout, dataSet: { native: name } }, children);
  };
export const requireNativeView = requireNativeViewManager;
