// GL JS accepts a decoded image from a custom protocol. Hand it only a
// revocable key for this particular PNG, never the app's memory: path.
async function decodePNG(blob) {
  if (typeof createImageBitmap === 'function') return createImageBitmap(blob);
  const image = new Image();
  const url = URL.createObjectURL(blob);
  try {
    image.src = url;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function mapImages(readPNG, decode = decodePNG) {
  const files = new Map();
  const protocol = 'apppath-image';
  const aborted = () => new DOMException('Map image replaced', 'AbortError');

  async function load({ url, type }, { signal }) {
    const file = files.get(url);
    const expired = () => signal.aborted || files.get(url) !== file;
    if (!file || type !== 'image' || expired()) throw aborted();
    let data;
    try {
      data = await decode(file);
    } catch (error) {
      if (expired()) throw aborted();
      throw error;
    }
    // A bitmap decode can outlive GL JS's request or a style switch.
    if (expired()) {
      data.close?.();
      throw aborted();
    }
    return { data };
  }

  function attach(map, id) {
    let source, key;
    let disposed = false;
    function update(uri, coordinates) {
      if (disposed || map.getSource(id) !== source) return false;
      files.delete(key);
      key = undefined;
      if (typeof uri !== 'string' || !uri || uri.startsWith(protocol + ':')) return false;
      let url = uri;
      if (/^memory:/i.test(uri)) {
        const file = readPNG(uri);
        if (!file) return false;
        url = protocol + '://' + crypto.randomUUID();
        key = url;
        files.set(key, file);
      }
      try {
        if (source) {
          // Keep the live raster and its layer order. GL JS commits the
          // new projected corners together with the decoded image.
          source.updateImage({ url, coordinates });
        } else {
          map.addSource(id, { type: 'image', url, coordinates });
          source = map.getSource(id);
        }
        if (source) return true;
      } catch (error) {
        files.delete(key);
        throw error;
      }
      files.delete(key);
      return false;
    }
    function remove(active) {
      if (disposed) return;
      disposed = true;
      files.delete(key);
      if (!active || !source || map.getSource(id) !== source) return;
      for (const layer of map.getStyle()?.layers || []) {
        if (layer.source === id) map.removeLayer(layer.id);
      }
      map.removeSource(id);
    }
    return { update, remove };
  }
  return { protocol, load, attach };
}
