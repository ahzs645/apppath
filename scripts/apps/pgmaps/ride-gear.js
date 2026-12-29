const skiStarts = new Set([
  'ski-last-spike',
  'ski-last-spike-paused',
  'ski-last-spike-options',
  'ski-last-spike-expanded',
]);
const opened = new WeakSet();

// The widget renders in an iframe, while React runs in the phone's realm.
// Only the first ride opened by these four links has a special default.
// A later free ride in the same phone should still get the app's choice.
export function initialRideGear(container, host = globalThis) {
  try {
    const saved = host.localStorage.getItem('hart-ski-gear');
    if (saved !== null) return saved === 'skis' ? 'skis' : 'board';
    const frame = container?.ownerDocument?.defaultView;
    if (frame?.parent !== host || frame.frameElement?.dataset.widget !== 'SkiRide') return 'board';
    const destination = frame.parent.previewDestination;
    if (!skiStarts.has(destination?.shortcut) || opened.has(destination)) return 'board';
    opened.add(destination);
    return 'skis';
  } catch {
    // Keep the app's default when its saved preference cannot be read.
    return 'board';
  }
}
