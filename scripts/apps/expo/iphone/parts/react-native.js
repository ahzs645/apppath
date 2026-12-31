// React Native for the project's own files. It says that this is an iPhone, and draws
// the controls that React Native Web draws as Android does.
import * as Native from 'react-native-web';
import { useState } from 'react';
import { platformColor } from '../../../controls/native/colors.js';
export * from './react-native-package.js';
export { default as Alert } from './exports/Alert.js';
export { default as Keyboard } from './exports/Keyboard.js';
export { default as KeyboardAvoidingView } from './exports/KeyboardAvoidingView.js';
export { default as Platform } from './exports/Platform.js';
export { default as ActivityIndicator } from '../../../controls/native/ActivityIndicator.jsx';
export { default as Button } from '../../../controls/native/Button.jsx';
export { default as RefreshControl } from '../../../controls/native/RefreshControl.jsx';
export { default as Switch } from '../../../controls/native/Switch.jsx';

const dark = () => Native.Appearance.getColorScheme() === 'dark';
export const PlatformColor = (...names) => platformColor(dark(), ...names);
export const DynamicColorIOS = ({ light, dark: other }) => (dark() ? other : light);
export const useAnimatedValue = (start) => useState(() => new Native.Animated.Value(start))[0];
export const useAnimatedValueXY = (start) => useState(() => new Native.Animated.ValueXY(start))[0];
