// The inner dialog closes on keydown, then React Native Web listens for
// keyup on document to close a Modal. Let one press dismiss one layer.
// The guard must outlive React's cleanup of the inner dialog.
export function dismissOnEscape(event, host = window) {
  event.preventDefault();
  event.stopPropagation();
  const listener = new AbortController();
  const clear = () => listener.abort();
  function consume(e) {
    if (e.key !== 'Escape') return;
    // Recover from a missed release before handling another real press.
    if (e.type === 'keydown' && !e.repeat) return clear();
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.type === 'keyup') clear();
  }
  const capture = { capture: true, signal: listener.signal };
  host.addEventListener('keydown', consume, capture);
  host.addEventListener('keyup', consume, capture);
  host.addEventListener('blur', clear, { once: true, signal: listener.signal });
  host.addEventListener('pagehide', clear, { once: true, signal: listener.signal });
}
