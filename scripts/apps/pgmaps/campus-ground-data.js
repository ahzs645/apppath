// Field's roadLabelAnchor in maps/labelAnchor.ts. Aerial photos have no
// transportation lines. Early water labels can lie below those lines.
export function roadLabelAnchor(style) {
  const layers = style?.layers ?? [];
  const last = layers.findLastIndex(
    (layer) => layer.type === 'line' && layer['source-layer'] === 'transportation',
  );
  return last < 0 ? undefined : layers.slice(last).find((layer) => layer.type === 'symbol')?.id;
}
