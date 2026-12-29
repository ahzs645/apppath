// PGMapsRideButton accepts one finger per hold. The first finger may
// already be steering in the simulator's iframe, so accept secondary touches.
export function bindRideControl(button, hold, send) {
  const controller = new AbortController();
  const doc = button.ownerDocument;
  let active;
  function listen(node, name, handler) {
    node.addEventListener(name, handler, { signal: controller.signal });
  }
  function down(id) {
    if (active !== undefined) return;
    active = id;
    button.toggleAttribute('data-ride-held', true);
    send('down');
  }
  function finish(id, cancelled) {
    if (active === undefined || id !== active) return;
    active = undefined;
    button.toggleAttribute('data-ride-held', false);
    send(cancelled ? 'cancel' : 'up');
  }
  function cancel() {
    finish(active, true);
  }
  listen(button, 'click', (event) => {
    if (!hold) send('tap');
    else if (event.detail === 0 && active === undefined) {
      // Accessibility activation is a complete press, as in RideButtonModule.swift.
      send('down');
      send('up');
    }
  });
  for (const name of ['keydown', 'keyup']) {
    listen(button, name, (event) => {
      if (event.key !== ' ' && event.key !== 'Enter') return;
      // The game also listens to Space for a jump. For ordinary buttons
      // keep the browser's default keyboard click.
      event.stopPropagation();
      if (!hold) return;
      event.preventDefault();
      if (name === 'keyup') finish(event.key, false);
      else if (!event.repeat) down(event.key);
    });
  }
  if (hold) {
    listen(button, 'pointerdown', (event) => {
      if (event.button !== 0 || active !== undefined) return;
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      down(event.pointerId);
    });
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      listen(button, name, (event) => finish(event.pointerId, name !== 'pointerup'));
    }
    listen(button, 'contextmenu', (event) => event.preventDefault());
    listen(button, 'blur', () => {
      if (typeof active === 'string') cancel();
    });
    listen(doc, 'visibilitychange', () => {
      if (doc.hidden) cancel();
    });
    listen(doc.defaultView, 'blur', cancel);
  }
  return () => {
    controller.abort();
    cancel();
  };
}
