import React, { forwardRef } from 'react';
import { View } from 'react-native-web';
import { Toggle } from '../form.jsx';

// UISwitch, which is also SwiftUI's. iOS 27 does not draw `trackColor.false`.
export default forwardRef(function Switch(
  { value = false, onValueChange, onChange, disabled, trackColor, thumbColor, ios_backgroundColor: behind, style,
    testID, accessibilityLabel, 'aria-label': label, accessibilityHint, accessibilityState, ...props },
  ref,
) {
  return (
    <View {...props} ref={ref}
      style={[{ alignSelf: 'flex-start' }, behind && { backgroundColor: behind, borderRadius: 16 }, style]}>
      <Toggle value={value} disabled={disabled ?? accessibilityState?.disabled} testID={testID}
        accessibilityLabel={label ?? accessibilityLabel} accessibilityHint={accessibilityHint}
        track={trackColor?.true} thumb={thumbColor}
        onValueChange={(next) => {
          onChange?.({ nativeEvent: { value: next } });
          onValueChange?.(next);
        }} />
    </View>
  );
});
