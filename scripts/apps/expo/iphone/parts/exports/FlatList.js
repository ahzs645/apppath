import { createElement, forwardRef, useCallback, useRef } from 'react';
import Web from 'react-native-web/dist/exports/FlatList';

// React Native lets a list get a new function for the rows in view. React Native Web stops.
export default forwardRef(function FlatList({ onViewableItemsChanged, ...props }, ref) {
  const now = useRef(null);
  now.current = onViewableItemsChanged;
  const tell = useCallback((rows) => now.current?.(rows), []);
  return createElement(Web, { ...props, ref, onViewableItemsChanged: onViewableItemsChanged && tell });
});
