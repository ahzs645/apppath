// A WebGL canvas forgets its picture once it is on the screen. The viewer's
// board asks the phone to keep it, so that it can take a picture of the screen.
// The design checks of an Android screen need it too, to measure contrast.
export function keepCanvas(view, always = false) {
  try {
    if (!always && !view.frameElement?.appPathPictures) return;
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
