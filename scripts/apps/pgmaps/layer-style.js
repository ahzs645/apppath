// PGMaps declares its drawing order once. Changing the selected room,
// switching to Plan or fading imagery must not move a layer above routes
// and labels. Use the GL JS setters for the mutable parts of each style.
export function installLayer(map, spec, beforeId) {
  let previous = JSON.parse(spec);
  const { id } = previous;
  if (map.getLayer(id)) return;
  map.addLayer(previous, beforeId && map.getLayer(beforeId) ? beforeId : undefined);
  return {
    update(serialized) {
      if (serialized === spec || !map.getLayer(id)) return;
      const next = JSON.parse(serialized);
      for (const part of ['layout', 'paint']) {
        const old = previous[part] ?? {};
        const value = next[part] ?? {};
        const setter = part === 'paint' ? 'setPaintProperty' : 'setLayoutProperty';
        for (const key of Object.keys({ ...old, ...value })) {
          if (JSON.stringify(old[key]) !== JSON.stringify(value[key]))
            map[setter](id, key, value[key] ?? null);
        }
      }
      if (JSON.stringify(previous.filter) !== JSON.stringify(next.filter))
        map.setFilter(id, next.filter ?? null);
      previous = next;
      spec = serialized;
    },
    remove() {
      if (map.getLayer(id)) map.removeLayer(id);
    },
  };
}
