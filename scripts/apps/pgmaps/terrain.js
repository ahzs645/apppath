// The PGMaps native module locates one map below its view ref. Keep each
// map local to that ref, including when a comparison view covers Field.
const terrainMaps = new WeakMap();

export function findTerrainHandle(view) {
  return view?.querySelector?.('.maplibregl-map') ?? null;
}

export function registerTerrainMap(map, MercatorCoordinate) {
  const container = map.getContainer();
  function covers({ x, y, z }, center) {
    const point = MercatorCoordinate.fromLngLat(center);
    const side = 2 ** z;
    const column = Math.floor(point.x * side);
    return ((column % side) + side) % side === x && Math.floor(point.y * side) === y;
  }
  const binding = { map, ground: null, covers };
  terrainMaps.set(container, binding);
  // GL JS 5 reports a height of zero while DEM tiles are missing. Accept
  // zero at sea level only after a decoded tile covers the camera centre.
  function loaded({ sourceId, tile, coord }) {
    if (!tile?.dem || sourceId !== map.getTerrain()?.source || !coord?.canonical) return;
    const { x, y, z } = coord.canonical;
    if (covers(coord.canonical, map.getCenter())) binding.ground = { sourceId, x, y, z };
  }
  map.on('sourcedata', loaded);
  return () => {
    map.off('sourcedata', loaded);
    terrainMaps.delete(container);
  };
}

export const terrainBridge = {
  // Software WebGL can block the main thread while painting the first
  // terrain frame. Allow time for the worker to return decoded tiles.
  // The native detach and cancellation paths remain in control.
  groundTimeout(handle) {
    const canvas = terrainMaps.get(handle)?.map.getCanvas?.();
    const gl = canvas?.getContext('webgl2');
    const debug = gl?.getExtension('WEBGL_debug_renderer_info');
    const renderer = gl?.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER);
    return /swiftshader|llvmpipe|softpipe|software rasterizer/i.test(renderer) ? 150000 : 45000;
  },
  async setTerrain(handle, source, exaggeration) {
    const binding = terrainMaps.get(handle);
    if (!binding || !Number.isFinite(exaggeration) || exaggeration < 0) return false;
    const { map } = binding;
    const active = map.getTerrain();
    if (!exaggeration) {
      if (active?.source === source) {
        map.setTerrain(null);
        binding.ground = null;
      }
      return true;
    }
    if (map.getSource(source)?.type !== 'raster-dem') return false;
    if (active?.source === source && active.exaggeration === exaggeration) return true;
    binding.ground = null;
    if (active) map.setTerrain(null);
    map.setTerrain({ source, exaggeration });
    return map.getTerrain()?.source === source;
  },
  async hasTerrainElevation(handle) {
    const binding = terrainMaps.get(handle);
    const source = binding?.map.getTerrain()?.source;
    if (!source) return false;
    const center = binding.map.getCenter();
    const height = binding.map.queryTerrainElevation(center);
    if (height !== 0) return Number.isFinite(height);
    // A pan can change the centre between the tile event and the readiness check.
    return binding.ground?.sourceId === source && binding.covers(binding.ground, center);
  },
};
