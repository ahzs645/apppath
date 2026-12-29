// The phone and gallery both check these APIs before offering the optional
// renderer. This module can be loaded without importing the graphics loader.
export function canOfferRideEngine(host = globalThis) {
  try {
    return !!(
      host.isSecureContext &&
      typeof host.navigator?.gpu?.requestAdapter === 'function' &&
      typeof host.Worker === 'function' &&
      typeof host.OffscreenCanvas === 'function' &&
      typeof host.HTMLCanvasElement?.prototype?.transferControlToOffscreen === 'function' &&
      host.WebAssembly &&
      typeof host.crypto?.subtle?.digest === 'function' &&
      typeof host.URL?.createObjectURL === 'function' &&
      typeof host.URL?.revokeObjectURL === 'function' &&
      typeof host.AbortSignal?.timeout === 'function' &&
      typeof host.AbortSignal?.any === 'function'
    );
  } catch {
    // Some browsers block even reading navigator.gpu. Keep the map available.
    return false;
  }
}

export function requestRideAdapter(host = globalThis, options) {
  const gpu = host.navigator.gpu;
  return Promise.race([
    options === undefined ? gpu.requestAdapter() : gpu.requestAdapter(options),
    new Promise((resolve) => host.AbortSignal.timeout(1500).addEventListener('abort', () => resolve(null))),
  ]);
}
