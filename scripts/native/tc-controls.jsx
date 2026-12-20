import { Text as NativeText } from 'react-native';
export { Image, Pressable, StyleSheet, TextInput, View } from 'react-native';
// OpenPeach doesn't supply ActivityIndicator. Keep the loading state accessible.
export function ActivityIndicator({ color, accessibilityLabel }) {
  return <NativeText style={{ color }}>{accessibilityLabel}</NativeText>;
}
export function Text({ style, children, ...props }) {
  return (
    <NativeText {...props} style={children === 'TCGer' ? [style, { minWidth: 77 }] : style}>
      {children}
    </NativeText>
  );
}
