import React, { forwardRef } from 'react';
import { View } from 'react-native-web';

// UIActivityIndicatorView on iOS 27.2: eight spokes and a turn every 0.8 s. A
// spoke lights up at once and fades in eight steps. The animation is in
// controls.css.
// Mini and refresh are not React Native's names: SwiftUI and pulled lists use them.
const drawn = { mini: 13, small: 20, refresh: 28, large: 35 };
const boxes = { ...drawn, large: 36 };
export default forwardRef(function ActivityIndicator(
  { animating = true, color, hidesWhenStopped = true, size = 'small', style, ...props },
  ref,
) {
  // A size in points only changes the box. iOS puts the small spinner in it.
  const box = boxes[size] ?? size;
  const width = drawn[size] ?? drawn.small;
  return (
    <View role="progressbar" aria-valuemin={0} aria-valuemax={1} {...props} ref={ref}
      style={[{ alignItems: 'center', justifyContent: 'center' }, style]}>
      <View style={{ width: box, height: box, alignItems: 'center', justifyContent: 'center' }}>
        <svg className="ap-spinner" data-still={!animating || undefined} aria-hidden="true"
          viewBox="0 0 20 20" width={width} height={width} stroke={color || '#999999'}
          style={!animating && hidesWhenStopped ? { visibility: 'hidden' } : undefined}>
          {Array.from({ length: 8 }, (_, i) => (
            <line key={i} x1="10" x2="10" y1="1.43" y2="5.3" transform={`rotate(${45 * i} 10 10)`}
              style={{ animationDelay: (i - 8) / 10 + 's' }} />
          ))}
        </svg>
      </View>
    </View>
  );
});
