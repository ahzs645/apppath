// Touch steers from anywhere in the original left zone. A mouse or pen
// must start on the displayed stick, leaving the rest of the hill for looking.
export function startsRideStick(stick, event) {
  if (event.pointerType === 'touch') return true;
  if (
    (event.pointerType !== 'mouse' && event.pointerType !== 'pen') ||
    event.button !== 0 ||
    event.ctrlKey ||
    event.altKey ||
    event.metaKey
  )
    return false;
  const { left, top, width, height } = stick.getBoundingClientRect();
  if (width <= 0 || height <= 0) return false;
  const x = (event.clientX - left) / width - 0.5;
  const y = (event.clientY - top) / height - 0.5;
  return x * x + y * y <= 0.25;
}
