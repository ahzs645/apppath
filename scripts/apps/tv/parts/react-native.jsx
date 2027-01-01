// React Native for TV in a browser: React Native for Web, with what a TV adds.
import React, { forwardRef, useEffect, useRef } from 'react';
import {
  Platform as Web,
  Pressable as WebPressable,
  TouchableHighlight as WebHighlight,
  TouchableOpacity as WebOpacity,
  TouchableWithoutFeedback as WebPlain,
  View,
} from 'react-native-web';
import { hear, look } from './focus-engine.js';

export * from 'react-native-web';

export const Platform = {
  ...Web,
  OS: 'ios',
  isTV: true,
  isTVOS: true,
  isPad: false,
  Version: '26.0',
  select: (options) => options.ios ?? options.native ?? options.default,
};

// What only a TV has goes to the focus engine as data. The rest is the usual part.
const onTv = (Part) =>
  forwardRef(function Focusable({ hasTVPreferredFocus, isTVSelectable, dataSet, ...props }, ref) {
    const tv = {
      ...(hasTVPreferredFocus && { tvPreferred: 'true' }),
      ...((isTVSelectable === false || props.focusable === false) && { tvOff: 'true' }),
    };
    return <Part ref={ref} {...props} dataSet={{ ...dataSet, tvItem: 'true', ...tv }} />;
  });
export const Pressable = onTv(WebPressable);
export const TouchableOpacity = onTv(WebOpacity);
export const TouchableHighlight = onTv(WebHighlight);
export const TouchableWithoutFeedback = onTv(WebPlain);

/** Hears every button of the remote, as `{ eventType }`. */
export function useTVEventHandler(handler) {
  const latest = useRef(handler);
  latest.current = handler;
  useEffect(() => hear((event) => latest.current?.(event)), []);
}
export const TVEventHandler = { addListener: (listener) => ({ remove: hear(listener) }) };
const nothing = () => {};
export const TVEventControl = {
  enableTVMenuKey: nothing,
  disableTVMenuKey: nothing,
  enableTVPanGesture: nothing,
  disableTVPanGesture: nothing,
  enableGestureHandlersCancelTouches: nothing,
  disableGestureHandlersCancelTouches: nothing,
};
// Parts that packages ask for when they are read, whether they use them or not.
export const TurboModuleRegistry = { get: () => null, getEnforcing: () => ({}) };
export const requireNativeComponent = () => View;
export const codegenNativeComponent = () => View;
export const codegenNativeCommands = () => ({});
/** An arrow that finds nothing else goes to what is inside. */
export const TVFocusGuideView = forwardRef(function TVFocusGuideView(
  { destinations, autoFocus, trapFocusUp, trapFocusDown, trapFocusLeft, trapFocusRight, enabled, ...props },
  ref,
) {
  return <View ref={ref} {...props} />;
});
look();
