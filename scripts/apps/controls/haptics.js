// The apps' expo-haptics and UIKit feedback calls, played on phones whose
// browser exposes a vibration motor and always shown on the phone's frame. Safari and desktop browsers have none, and a page may not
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
// device.js and the other bundles each carry this module. The phone's own
// presenter lives on the window so that they share it.
export function playHaptic(name, intensity = 1) {
  const pattern = patterns[name];
  if (pattern === undefined) return;
  const scale = Math.max(0.3, Math.min(1, intensity));
  // Only the pulses follow the intensity, not the gaps between them.
  globalThis.navigator?.vibrate?.(
    Array.isArray(pattern) ? pattern.map((ms, i) => (i % 2 ? ms : Math.round(ms * scale))) : Math.round(pattern * scale),
  );
  globalThis.appPathShowHaptic?.(name, intensity);
}
const play = async (name) => playHaptic(name);
export const haptics = {
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy', Soft: 'soft', Rigid: 'rigid' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
  impactAsync: (style = 'medium') => play(style),
  notificationAsync: (type = 'success') => play(type),
  selectionAsync: () => play('selection'),
};
