import { canOfferRideEngine, requestRideAdapter } from '../pgmaps/ride-support.js';

// Only confirmation can pass a preference to the next phone. Reloading,
// sharing and playing the catalogue all use the normal Three.js start.
export function galleryRide({ button, dialog, pause, restart }, host = globalThis) {
  const approved = Symbol();
  button.onclick = () => {
    if (button.hidden) return;
    pause();
    dialog.showModal();
  };
  dialog.querySelector('#restart-ride').onclick = () => {
    if (!dialog.open || button.hidden) return;
    dialog.close();
    restart(approved);
  };

  return async function prepare(frame, row, preference) {
    if (dialog.open) dialog.close();
    button.hidden = true;
    if (row.app !== 'PGMaps' || row.id !== 'ski-last-spike') return;
    if (preference === approved) {
      frame.appPathRidePreference = 'smartimposter';
      return;
    }
    // An exposed WebGPU API can still have no usable adapter. Ask without
    // creating a device, requesting graphics files or delaying the preview.
    try {
      if (!dialog.showModal || !canOfferRideEngine(host) || host.navigator.onLine === false) return;
      const adapter = await requestRideAdapter(host);
      if (adapter && frame.isConnected) button.hidden = false;
    } catch {
      // Device policy can deny a WebGPU request.
    }
  };
}
