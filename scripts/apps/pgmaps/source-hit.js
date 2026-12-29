// MLRNSource starts with a 44-point square. MapLibre GL JS queries in
// CSS pixels even when the backing canvas uses a 2× or 3× pixel ratio.
const defaultHitbox = { top: 22, right: 22, bottom: 22, left: 22 };

// MLRNMapView ranks a source by the topmost layer it owns, including
// a label elsewhere on the map. A lower fill can win a tap even if a
// different source paints a feature above that fill.
export function sourceHit(map, point, handlers) {
  const active = new Map();
  for (const [source, { current }] of handlers) if (current?.onPress) active.set(source, current);
  if (!active.size) return;

  const { x, y } = point;
  const queries = new Map();
  const layers = map.getLayersOrder();
  for (let i = layers.length - 1; i >= 0 && active.size; i--) {
    const source = map.getLayer(layers[i])?.source;
    const current = active.get(source);
    if (!current) continue;
    active.delete(source);
    // Query once for each distinct hitbox in CSS pixels.
    const { top = 0, right = 0, bottom = 0, left = 0 } = current.hitbox ?? defaultHitbox;
    const key = [top, right, bottom, left].join(',');
    if (!queries.has(key)) {
      const area =
        top || right || bottom || left
          ? [
              [x - left, y - top],
              [x + right, y + bottom],
            ]
          : point;
      queries.set(key, map.queryRenderedFeatures(area));
    }
    const features = queries
      .get(key)
      .filter((feature) => feature.source === source && feature.layer.layout?.visibility !== 'none');
    if (features.length) return { onPress: current.onPress, features };
  }
}

// A source selection and a bare map press are mutually exclusive. Sending
// both immediately dismisses a place selection or cancels a cluster zoom.
export function dispatchMapPress(map, event, handlers, onPress) {
  const { point, lngLat, originalEvent } = event;
  const nativeEvent = { point: [point.x, point.y], lngLat: lngLat.toArray() };
  const hit = sourceHit(map, point, handlers);
  if (!hit) return onPress?.({ nativeEvent });
  hit.onPress({
    nativeEvent: { ...nativeEvent, features: hit.features },
    stopPropagation: () => originalEvent.stopPropagation(),
  });
}
