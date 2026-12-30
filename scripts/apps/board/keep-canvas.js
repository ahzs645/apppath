// A WebGL canvas forgets its picture once it is on the screen. The viewer's
// board asks the phone to keep it, so that it can take a picture of the screen.
export function keepCanvas(view) {
  try {
    if (!view.frameElement?.appPathPictures) return;
  } catch {
    return;
  }
  const { prototype } = view.HTMLCanvasElement;
  const getContext = prototype.getContext;
  prototype.getContext = function (type, options) {
    return getContext.call(
      this,
      type,
      /^webgl/.test(type) ? { ...options, preserveDrawingBuffer: true } : options,
    );
  };
}
