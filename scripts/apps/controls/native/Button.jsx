import React, { forwardRef } from 'react';
import { Text, TouchableOpacity, View } from 'react-native-web';

// React Native's button is Material on the web. On iOS it is coloured text.
export default forwardRef(function Button({ title, color, disabled, accessibilityState, onPress, testID, ...props }, ref) {
  const off = disabled ?? props['aria-disabled'] ?? accessibilityState?.disabled ?? false;
  const state = { ...accessibilityState, disabled: off };
  return (
    <TouchableOpacity accessibilityRole="button" {...props} {...states(state)} ref={ref} testID={testID}
      disabled={off} onPress={onPress}>
      <View>
        <Text style={{ textAlign: 'center', margin: 8, fontSize: 18, color: off ? '#cdcdcd' : color || '#007aff' }}>
          {title}
        </Text>
      </View>
    </TouchableOpacity>
  );
});
// React Native Web only reads the separate attributes.
const states = (state) =>
  Object.fromEntries(
    ['busy', 'checked', 'disabled', 'expanded', 'selected']
      .filter((key) => state[key] != null)
      .map((key) => ['aria-' + (key === 'selected' ? 'pressed' : key), state[key]]),
  );
