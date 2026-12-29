// Share one encode per map and frame. Never keep the PNG after the request
// finishes or enable preserveDrawingBuffer for ordinary map interaction.
const pending = new WeakMap();
const maxPixels = 4096 * 4096; // 64 MiB of raw RGBA before PNG encoding.

function mapCanvas(map) {
  const canvas = map?.getCanvas();
  if (!canvas?.isConnected || !canvas.width || !canvas.height) throw Error('Wait for the map to open.');
  if (canvas.width * canvas.height > maxPixels) throw Error('The map is too large to capture.');
  const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
  if (!gl || gl.isContextLost()) throw Error('The map is unavailable. Please try again.');
  return canvas;
}

export async function createStaticMapImage(map, options) {
  if (options?.output !== 'base64') throw Error('This preview supports only base64 map images.');
  if (pending.has(map)) return pending.get(map);
  const canvas = mapCanvas(map);
  let render, cancel;
  const capture = new Promise((resolve, reject) => {
    cancel = () => reject(Error('The map could not finish drawing. Please try again.'));
    render = () => {
      try {
        // Read synchronously while GL JS still owns the freshly drawn frame.
        if (mapCanvas(map) !== canvas) return cancel();
        const uri = canvas.toDataURL('image/png');
        // MLRN 11.5.2 returns the full PNG URI. An unreadable canvas may return "data:,".
        if (!uri.startsWith('data:image/png;base64,iVBORw0KGgo'))
          throw Error('Could not read the map image.');
        resolve(uri);
      } catch (error) {
        reject(error);
      }
    };
  });
  pending.set(map, capture);
  const timer = setTimeout(cancel, 5000);
  try {
    map.once('render', render);
    map.once('remove', cancel);
    map.once('webglcontextlost', cancel);
    map.triggerRepaint();
    return await capture;
  } finally {
    clearTimeout(timer);
    map.off('render', render);
    map.off('remove', cancel);
    map.off('webglcontextlost', cancel);
    pending.delete(map);
  }
}
