// GL JS 5.15 tags errors bubbled from Style with the originating style.
// A failed fetch or validation leaves getStyle() undefined. isStyleLoaded()
// also goes false during routine tile work, so it cannot distinguish these.
export function watchStyleFailures(map, onFailure) {
  const settled = new WeakSet();
  const loaded = ({ style }) => {
    if (style) settled.add(style);
  };
  const failed = ({ style, error, sourceId, source, tile, layer }) => {
    if (!style || style !== map.style || settled.has(style)) return;
    if (!error || error.name === 'AbortError' || sourceId != null || source || tile || layer) return;
    if (map.getStyle() != null) return;
    // A malformed stylesheet can produce multiple validation errors.
    settled.add(style);
    onFailure();
  };
  map.on('style.load', loaded);
  map.on('error', failed);
  return () => {
    map.off('style.load', loaded);
    map.off('error', failed);
  };
}
