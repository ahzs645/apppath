// Keep the ref alive while a style reload replaces the underlying source.
// The trail reader retries an empty tile set and checks each fragment's
// length itself. A rendered hit would omit hidden or clipped line sections.
export function sourceRef(holder, id, type) {
  if (type === 'vector') {
    return {
      async querySourceFeatures({ sourceLayer, filter }) {
        const map = holder.map;
        if (!map?.getSource(id)) return [];
        return map.querySourceFeatures(id, { sourceLayer, filter });
      },
    };
  }
  return {
    getClusterLeaves: (...args) => holder.map?.getSource(id)?.getClusterLeaves(...args),
    getClusterExpansionZoom: (...args) => holder.map?.getSource(id)?.getClusterExpansionZoom(...args),
  };
}
