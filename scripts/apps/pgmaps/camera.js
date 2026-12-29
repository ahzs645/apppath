// MapLibre Native serializes absent values away. GL JS treats a present
// undefined bearing or pitch as a number, which can produce a NaN camera.
export function cameraOptions(target) {
  if (!target) return target;
  const options = Object.fromEntries(Object.entries(target).filter(([, value]) => value != null));
  if (options.easing === 'linear') options.easing = (t) => t;
  else if (typeof options.easing === 'string') delete options.easing;
  return options;
}

export const mapBounds = (area) =>
  area?.length === 4
    ? [
        [area[0], area[1]],
        [area[2], area[3]],
      ]
    : area;

// GL JS ignores constructor-level padding. A bounds fit uses fitBoundsOptions,
// while a resumed centre needs its own padded viewport after construction.
export function initialCamera(initial = {}, limits = {}, LngLat) {
  const { padding, bounds, ...view } = cameraOptions(initial);
  const { minZoom, maxZoom, maxBounds } = limits;
  const options = cameraOptions({ ...view, minZoom, maxZoom });
  if (bounds) {
    options.bounds = mapBounds(bounds);
    options.fitBoundsOptions = cameraOptions({ padding, pitch: view.pitch, bearing: view.bearing });
  }
  // iOS restricts the camera centre to the ski hill. GL JS maxBounds
  // constrains every visible corner and can force an unwanted zoom-in.
  if (maxBounds) {
    const [[west, south], [east, north]] = mapBounds(maxBounds);
    options.transformCameraUpdate = ({ center: { lng, lat } }) => {
      if (lng >= west && lng <= east && lat >= south && lat <= north) return {};
      return {
        center: new LngLat(Math.max(west, Math.min(east, lng)), Math.max(south, Math.min(north, lat))),
      };
    };
  }
  return options;
}

// Framing downloads and flat ski maps restrict tilt and rotation. Keep
// pinch zoom, panning, and programmatic camera changes available.
export function applyGestures(map, { touchPitch = true, touchRotate = true }) {
  map.touchPitch[touchPitch ? 'enable' : 'disable']();
  const rotation = touchRotate ? 'enableRotation' : 'disableRotation';
  map.touchZoomRotate[rotation]();
  map.keyboard[rotation]();
  map.dragRotate[touchRotate ? 'enable' : 'disable']();
}
