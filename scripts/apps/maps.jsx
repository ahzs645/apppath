import React, {
  createContext,
  useContext,
  useRef,
  useState,
  forwardRef,
  useEffect,
  useImperativeHandle,
} from 'react';
import { View, Image } from 'react-native-web';
import { Protocol } from 'pmtiles';
import { createPortal } from 'react-dom';
import { attachCompass } from './pgmaps/compass.js';
import { installLayer } from './pgmaps/layer-style.js';
import { dispatchMapPress } from './pgmaps/source-hit.js';
import { sourceRef } from './pgmaps/source-ref.js';
import { cachedMapPNG } from './memory-files.js';
import { mapImages } from './pgmaps/image-source.js';
import { watchStyleFailures } from './pgmaps/style-failure.js';
import { createStaticMapImage } from './pgmaps/static-image.js';
import { cameraOptions, initialCamera, mapBounds as bounds, applyGestures } from './pgmaps/camera.js';
import { registerTerrainMap } from './pgmaps/terrain.js';
import { roadLabelAnchor } from './pgmaps/campus-ground-data.js';
import { normalizePolygons } from './pgmaps/polygons.js';
import { trackCredits, readCredits, MapInformation } from './controls/attribution.jsx';
// The native SDK installs PMTiles itself. Web MapLibre needs its protocol once per frame.
const images = mapImages(cachedMapPNG);
if (window.maplibregl) {
  window.maplibregl.addProtocol('pmtiles', new Protocol().tile);
  window.maplibregl.addProtocol(images.protocol, images.load);
}
const Context = createContext(null),
  SourceId = createContext(null);
const pointXY = (point) => point && [point.x, point.y];
// A previous jump or ease can leave the viewport inset. GL JS adds
// fitBounds padding to those insets. PGMaps supplies the total space
// its controls need, so reserve only the remaining space at each edge.
// Preserve usable insets and avoid a second camera event.
export function fitCameraBounds(map, area, options) {
  if (!map) return;
  const requested = options?.padding;
  const retained = map.getPadding?.() ?? {};
  const amount = (edge) => (typeof requested === 'number' ? requested : requested?.[edge] ?? 0);
  const padding = {};
  let replacement;
  for (const [start, end, size] of [
    ['top', 'bottom', map.transform?.height],
    ['left', 'right', map.transform?.width],
  ]) {
    const held = (retained[start] ?? 0) + (retained[end] ?? 0);
    padding[start] = Math.max(0, amount(start) - (retained[start] ?? 0));
    padding[end] = Math.max(0, amount(end) - (retained[end] ?? 0));
    if (!(size > 0) || held + padding[start] + padding[end] < size) continue;

    // A portrait inset can consume the entire landscape viewport. Replace
    // only that axis, leaving one CSS pixel free as MLRN does on iOS.
    const total = amount(start) + amount(end);
    const scale = total >= size ? (size - 1) / total : 1;
    replacement ??= { ...retained };
    replacement[start] = amount(start) * scale;
    replacement[end] = amount(end) * scale;
    // GL JS 5.15 adds both sides to the held size in cameraForBounds.
    // A symmetric signed adjustment changes its size calculation without
    // shifting the centre. Only the final nonnegative insets reach the map.
    padding[start] = padding[end] = (total * scale - held) / 2;
  }
  if (replacement) {
    const target = map.cameraForBounds(bounds(area), { ...options, padding });
    if (!target) return map;
    const move = { ...target, ...options, padding: replacement };
    return move.linear ? map.easeTo(move) : map.flyTo(move);
  }
  if (requested && Object.values(retained).some((value) => value > 0))
    return map.fitBounds(bounds(area), { ...options, padding });
  return map.fitBounds(bounds(area), options);
}
const Camera = forwardRef(({ initialViewState, minZoom, maxZoom, maxBounds }, ref) => {
  const { holder } = useContext(Context);
  holder.initial ??= initialViewState;
  holder.limits = { minZoom, maxZoom, maxBounds };
  useEffect(() => {
    const map = holder.map;
    if (!map) return;
    if (minZoom != null && minZoom !== map.getMinZoom()) map.setMinZoom(minZoom);
    if (maxZoom != null && maxZoom !== map.getMaxZoom()) map.setMaxZoom(maxZoom);
  }, [holder, minZoom, maxZoom]);
  useImperativeHandle(
    ref,
    () => ({
      jumpTo: async (target) => holder.map?.jumpTo(cameraOptions(target)),
      flyTo: async (target) => holder.map?.flyTo(cameraOptions(target)),
      easeTo: async (target) => holder.map?.easeTo(cameraOptions(target)),
      fitBounds: async (target, options) => fitCameraBounds(holder.map, target, cameraOptions(options)),
      zoomTo: async (zoom, options) => holder.map?.zoomTo(zoom, cameraOptions(options)),
      setStop: async ({ bounds: area, ...target }) => {
        const map = holder.map;
        const options = cameraOptions(target);
        if (area) fitCameraBounds(map, area, options);
        else if (target.easing === 'fly') map?.flyTo(options);
        else map?.easeTo(options);
      },
    }),
    [holder],
  );
  return null;
});
const Field = forwardRef((props, ref) => {
  const latest = useRef(props),
    holder = useRef({ handlers: new Map() }).current,
    container = useRef(),
    [loaded, update] = useState({ style: null, generation: 0 }),
    [information, setInformation] = useState(),
    [photo, setPhoto] = useState();
  latest.current = props;
  // Data (especially the extra campus drawing) can finish loading while
  // GL JS is replacing the basemap. Wait for the new style before adding
  // any sources, then give it a fresh generation for dependent layers.
  const prev = useRef(props.mapStyle);
  const epoch = loaded.style === props.mapStyle ? loaded.generation : 0;
  // FieldMap checks the renderer identity after asynchronous captures.
  useImperativeHandle(
    ref,
    () => ({
      getCenter: async () => holder.map?.getCenter().toArray(),
      getZoom: async () => holder.map?.getZoom(),
      getViewState: async () => holder.state?.(),
      getBounds: async () => holder.state?.().bounds,
      createStaticMapImage: (options) => createStaticMapImage(holder.map, options),
      showAttribution: async () => {
        const target = holder.map?.getContainer();
        if (!target) return;
        if (PEACH) window.alert(readCredits(target).text);
        else setInformation(target);
      },
      project: async (p) => pointXY(holder.map?.project(p)),
      unproject: async (p) => holder.map?.unproject(p).toArray(),
      queryRenderedFeatures: async (p, o) => holder.map?.queryRenderedFeatures(p, o) || [],
    }),
    [holder],
  );
  useEffect(() => {
    const target = PEACH ? document.createElement('div') : container.current;
    if (PEACH) {
      target.style.cssText = 'position:fixed;left:-500px;top:0;width:402px;height:874px';
      document.body.append(target);
    }
    const initial = holder.initial || {};
    const map = (holder.map = new window.maplibregl.Map({
      container: target,
      style: props.mapStyle,
      ...initialCamera(initial, holder.limits, window.maplibregl.LngLat),
      canvasContextAttributes: { preserveDrawingBuffer: PEACH },
      attributionControl: false,
    }));
    if (!initial.bounds && initial.padding) map.jumpTo({ padding: initial.padding });
    map.addControl(new window.maplibregl.AttributionControl({ compact: true }), 'top-left');
    // FieldMap, ProjectComparison and the specialist maps supply their own
    // information buttons. Still collect source changes from GL JS.
    const unregisterTerrain = !PEACH && registerTerrainMap(map, window.maplibregl.MercatorCoordinate);
    const stopCredits = !PEACH ? trackCredits(target, props.attribution !== false) : undefined;
    holder.state = () => ({
      center: map.getCenter().toArray(),
      zoom: map.getZoom(),
      bounds: map.getBounds().toArray().flat(),
      pitch: map.getPitch(),
      bearing: map.getBearing(),
    });
    // A mounted canvas can still be empty. A new style invalidates the
    // previous paint, including when switching between map presets.
    const markPending = () => {
      target.dataset.mapDrawing = 'pending';
    };
    markPending();
    map.on('style.load', () => {
      markPending();
      const style = prev.current;
      const roadLabel = roadLabelAnchor(map.getStyle());
      update((v) => ({ style, generation: v.generation + 1, roadLabel }));
      latest.current.onDidFinishLoadingStyle?.();
    });
    const stopStyleFailures = watchStyleFailures(map, () => latest.current.onDidFailLoadingMap?.());
    map.on('error', (e) => console.warn('MapLibre', e.error.message));
    for (const [event, key] of [
      ['movestart', 'onRegionWillChange'],
      ['move', 'onRegionIsChanging'],
      ['moveend', 'onRegionDidChange'],
    ])
      map.on(event, (e) =>
        latest.current[key]?.({ nativeEvent: { ...holder.state(), userInteraction: !!e.originalEvent } }),
      );
    map.on('click', (event) => dispatchMapPress(map, event, holder.handlers, latest.current.onPress));
    let pending;
    map.on('idle', () => {
      if (target.dataset.mapDrawing) delete target.dataset.mapDrawing;
      latest.current.onDidFinishRenderingMapFully?.();
    });
    const repaint = () => map.triggerRepaint();
    if (!PEACH) {
      map.on('render', () => window.appPathMapFrame?.(map.getCanvas()));
      window.addEventListener('apppath-map-repaint', repaint);
    }
    if (PEACH)
      map.on('render', () => {
        if (!pending)
          pending = setTimeout(() => {
            pending = null;
            if (holder.map) setPhoto(map.getCanvas().toDataURL('image/jpeg', 0.9));
          }, 300);
      });

    const resize = new ResizeObserver(() => map.resize());
    resize.observe(target);
    return () => {
      clearTimeout(pending);
      if (unregisterTerrain) unregisterTerrain();
      stopStyleFailures();
      stopCredits?.();
      resize.disconnect();
      if (!PEACH) {
        window.removeEventListener('apppath-map-repaint', repaint);
        window.appPathMapFrame?.(map.getCanvas(), true);
      }
      map.remove();
      holder.map = null;
      if (PEACH) target.remove();
    };
  }, []);
  useEffect(() => {
    if (holder.map) applyGestures(holder.map, props);
  }, [holder, props.touchPitch, props.touchRotate]);
  const compassTop = (props.compassPosition?.top ?? 8) + (window.appPathSafeArea?.top ?? 10);
  const compassRight = (props.compassPosition?.right ?? 8) + (window.appPathSafeArea?.right ?? 0);
  useEffect(() => {
    if (PEACH || !holder.map || !props.compass) return;
    return attachCompass(
      holder.map,
      window.maplibregl.NavigationControl,
      { top: compassTop, right: compassRight },
      props.compassHiddenFacingNorth,
    );
  }, [holder, props.compass, props.compassHiddenFacingNorth, compassTop, compassRight]);
  useEffect(() => {
    if (prev.current !== props.mapStyle) {
      prev.current = props.mapStyle;
      if (container.current) container.current.dataset.mapDrawing = 'pending';
      // A style diff removes PGMaps sources without firing style.load.
      // Reload so the epoch above reinstalls layers, markers, and images.
      if (holder.map.getTerrain()) holder.map.setTerrain(null);
      holder.map.setStyle(props.mapStyle, { diff: false });
    }
  }, [props.mapStyle]);
  // Field keeps its background map mounted while a separate floor drawing
  // or a comparison takes over. Hide that map and its tab stops only when
  // Field says so. A passive overlay can still leave the map accessible.
  const hidden =
    props['aria-hidden'] == null
      ? props.accessibilityElementsHidden === true || props.importantForAccessibility === 'no-hide-descendants'
      : props['aria-hidden'] === true || props['aria-hidden'] === 'true';
  return (
    <View style={props.style} pointerEvents={props.pointerEvents} aria-hidden={hidden}>
      {PEACH ? (
        photo ? (
          <Image
            testID="map-photo"
            style={{ position: 'absolute', top: 0, left: 0, width: 402, height: 874 }}
            imageBase64={photo.split(',')[1]}
            source={{ uri: photo }}
          />
        ) : null
      ) : (
        <div ref={container} inert={hidden} style={{ position: 'absolute', inset: 0 }} />
      )}
      <Context.Provider value={{ holder, epoch, roadLabel: epoch ? loaded.roadLabel : undefined }}>
        {props.children}
      </Context.Provider>
      {!PEACH && information && <MapInformation container={information} onClose={() => setInformation(null)} />}
    </View>
  );
});
function source(type) {
  return forwardRef(function Source(
    {
      id,
      children,
      data,
      url,
      coordinates,
      tiles,
      tileSize,
      tolerance,
      encoding,
      minzoom,
      maxzoom,
      attribution,
      cluster,
      clusterProperties,
      clusterRadius,
      clusterMaxZoom,
      hitbox,
      onPress,
    },
    ref,
  ) {
    data = React.useMemo(() => {
      const value = typeof data === 'string' && data.trimStart().startsWith('{') ? JSON.parse(data) : data;
      return type === 'geojson' ? normalizePolygons(value) : value;
    }, [data]);
    const { holder, epoch } = useContext(Context),
      [ready, set] = useState(0);
    const press = useRef();
    press.current = { onPress, hitbox };
    useEffect(() => {
      holder.handlers.set(id, press);
      return () => holder.handlers.delete(id);
    }, [id, holder]);
    useImperativeHandle(ref, () => sourceRef(holder, id, type), [holder, id, type]);
    const image = useRef();
    const initialData = useRef();
    const sourceURL = type === 'image' ? undefined : url;
    const corners = type === 'image' && JSON.stringify(coordinates);
    useEffect(() => {
      const m = holder.map;
      if (!epoch || !m) return;
      if (type === 'image') {
        const item = images.attach(m, id);
        image.current = item;
        return () => {
          image.current = undefined;
          item.remove(holder.map === m);
        };
      }
      if (!m.getSource(id)) {
        m.addSource(
          id,
          JSON.parse(
            JSON.stringify({
              type,
              data,
              url,
              coordinates,
              tiles,
              tileSize,
              tolerance,
              encoding,
              minzoom,
              maxzoom,
              attribution,
              ...(cluster && { cluster, clusterProperties, clusterRadius, clusterMaxZoom }),
            }),
          ),
        );
        if (type === 'geojson') initialData.current = { source: m.getSource(id), data };
      }
      set(epoch);
      return () => {
        initialData.current = undefined;
        if (!holder.map || !m.getSource(id)) return;
        for (const l of m.getStyle()?.layers || []) if (l.source === id) m.removeLayer(l.id);
        if (type === 'raster-dem' && m.getTerrain()?.source === id) m.setTerrain(null);
        m.removeSource(id);
      };
    }, [epoch, id, sourceURL, cluster, clusterRadius, clusterMaxZoom, tolerance, encoding]);
    useEffect(() => {
      if (!image.current) return;
      if (image.current.update(url, coordinates)) set(epoch);
      else console.warn('Map image unavailable', id);
    }, [epoch, id, url, corners]);
    useEffect(() => {
      // addSource already submitted this data. A second setData queues
      // another full parse and tile index in GL JS, even for the same URL.
      const initial = initialData.current;
      initialData.current = undefined;
      if (!epoch || !data) return;
      const current = holder.map?.getSource(id);
      if (initial && initial.source === current && initial.data === data) return;
      current?.setData?.(data);
    }, [data, id, epoch, holder]);
    return ready && ready === epoch ? <SourceId.Provider value={id}>{children}</SourceId.Provider> : null;
  });
}
function Layer({
  id,
  type,
  source,
  'source-layer': nativeSourceLayer,
  sourceLayer = nativeSourceLayer,
  paint,
  layout,
  filter,
  minzoom,
  maxzoom,
  beforeId,
}) {
  const { holder, epoch } = useContext(Context),
    parent = useContext(SourceId);
  const spec = JSON.stringify({
    id,
    type,
    source: source || parent,
    'source-layer': sourceLayer,
    paint,
    layout,
    filter,
    minzoom,
    maxzoom,
  });
  const installed = useRef();
  useEffect(() => {
    const m = holder.map;
    if (!epoch || !m) return;
    const layer = installLayer(m, spec, beforeId);
    installed.current = layer;
    return () => {
      installed.current = undefined;
      if (holder.map) layer?.remove();
    };
  }, [holder, epoch, id, type, source, parent, sourceLayer, minzoom, maxzoom, beforeId]);
  useEffect(() => {
    installed.current?.update(spec);
  }, [spec]);
  return null;
}
function Marker({ id, lngLat, anchor, offset, children, onPress, pointerEvents, accessibilityLabel }) {
  const { holder, epoch } = useContext(Context);
  const [element] = useState(() => document.createElement('div'));
  const press = useRef(onPress);
  press.current = onPress;
  const interactive = !!onPress && pointerEvents !== 'none';
  const [lng, lat] = lngLat;
  const [dx, dy] = offset ?? [0, 0];
  useEffect(() => {
    if (!holder.map || !epoch) return;
    element.style.pointerEvents = pointerEvents === 'none' ? 'none' : 'auto';
    element.style.cursor = interactive ? 'pointer' : '';
    element.dataset.mapMarker = id;
    const pin = new window.maplibregl.Marker({ element, anchor, offset: [dx, dy] })
      .setLngLat([lng, lat]).addTo(holder.map);
    if (accessibilityLabel) element.setAttribute('aria-label', accessibilityLabel);
    if (interactive && accessibilityLabel) {
      // A name plate duplicates the corresponding numbered button. Keep
      // just the named button in the tab order. Both accept taps.
      element.setAttribute('role', 'button');
      element.tabIndex = 0;
    }
    const click = (e) => {
      if (!interactive) return;
      e.stopPropagation();
      press.current?.({ nativeEvent: { id, lngLat: [lng, lat] } });
    };
    const key = (e) => {
      if (!interactive || e.repeat || !['Enter', ' '].includes(e.key)) return;
      e.preventDefault();
      click(e);
    };
    element.addEventListener('keydown', key);
    element.addEventListener('click', click);
    return () => {
      element.removeEventListener('keydown', key);
      element.removeEventListener('click', click);
      for (const attr of ['role', 'tabindex', 'aria-label']) element.removeAttribute(attr);
      pin.remove();
    };
  }, [holder, element, epoch, id, anchor, dx, dy, lng, lat, interactive, pointerEvents, accessibilityLabel]);
  return createPortal(children, element);
}

function Images({ images, onImageMissing }) {
  const { holder, epoch } = useContext(Context);
  const missing = useRef(onImageMissing);
  missing.current = onImageMissing;
  const registered = useRef(new Set());
  useEffect(() => {
    const map = holder.map;
    if (!map || !epoch) return;
    const ask = ({ id }) => missing.current?.({ nativeEvent: { image: id } });
    map.on('styleimagemissing', ask);
    const installed = registered.current;
    return () => {
      map.off('styleimagemissing', ask);
      for (const key of installed) if (holder.map && map.hasImage(key)) map.removeImage(key);
      installed.clear();
    };
  }, [holder, epoch]);
  useEffect(() => {
    const map = holder.map;
    if (!map || !epoch) return;
    let active = true;
    for (const [id, source] of Object.entries(images || {})) {
      const url = typeof source === 'string' ? source : source?.uri;
      if (!url || map.hasImage(id)) continue;
      map
        .loadImage(url)
        .then(({ data }) => {
          if (!active || map.hasImage(id)) return;
          map.addImage(id, data);
          registered.current.add(id);
        })
        .catch((error) => console.warn('Map image', id, error.message));
    }
    return () => {
      active = false;
    };
  }, [holder, epoch, images]);
  return null;
}

export const maps = {
  Map: Field,
  useRoadLabelAnchor: () => useContext(Context)?.roadLabel,
  Camera,
  Layer,
  GeoJSONSource: source('geojson'),
  ImageSource: source('image'),
  RasterDEMSource: source('raster-dem'),
  RasterSource: source('raster'),
  VectorSource: source('vector'),
  Marker: PEACH ? () => null : Marker,
  Images,
};
