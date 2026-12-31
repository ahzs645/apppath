// expo-glass-effect with AppPath's glass, as in PGMaps.
import { createElement } from 'react';
import { View } from 'react-native-web';

export const isLiquidGlassAvailable = () => true;
export const isGlassEffectAPIAvailable = () => true;
export function GlassView({
  glassEffectStyle = 'regular',
  tintColor,
  isInteractive,
  colorScheme,
  style,
  ...props
}) {
  const kind = glassEffectStyle?.style ?? glassEffectStyle;
  return createElement(View, {
    ...props,
    style: [style, tintColor && { backgroundColor: tintColor }],
    dataSet: { ...props.dataSet, ...(kind !== 'none' && { iosMaterial: kind }) },
  });
}
export function GlassContainer({ spacing, ...props }) {
  return createElement(View, props);
}
