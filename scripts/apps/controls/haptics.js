// The app's expo-haptics calls, played on phones whose browser exposes a
// vibration motor. Safari and desktop browsers have none, and a page may not
// vibrate before its first tap, so every call can be silent. The lengths are
// AppPath's own approximations of the relative weight of each iOS effect.
export const patterns = {
  selection: 5,
  light: 8,
  medium: 14,
  heavy: 22,
  soft: 12,
  rigid: 6,
  success: [10, 70, 16],
  warning: [16, 90, 10],
  error: [10, 50, 10, 50, 20],
};
const play = async (name) => {
  globalThis.navigator?.vibrate?.(patterns[name]);
};
export const haptics = {
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy', Soft: 'soft', Rigid: 'rigid' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
  impactAsync: (style = 'medium') => play(style),
  notificationAsync: (type = 'success') => play(type),
  selectionAsync: () => play('selection'),
};
