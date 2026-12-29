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
import { normalizePolygons } from './pgmaps/polygons.js';
import { trackCredits, readCredits, MapInformation } from './controls/attribution.jsx';
// The native SDK installs PMTiles itself. Web MapLibre needs its protocol once per frame.
if (window.maplibregl) window.maplibregl.addProtocol('pmtiles', new Protocol().tile);
const Context = createContext(null),
  SourceId = createContext(null);
const pointXY = (point) => point && [point.x, point.y];
const bounds = (b) =>
  b?.length === 4
    ? [
        [b[0], b[1]],
        [b[2], b[3]],
      ]
    : b;
// A previous jump or ease can leave the viewport inset. GL JS adds
// fitBounds padding to those insets. PGMaps supplies the total space
// its controls need, so reserve only the remaining space at each edge.
// Keep the existing viewport intact and avoid a second camera event.
export function fitCameraBounds(map, area, options) {
  if (!map) return;
  const requested = options?.padding;
  const retained = requested && map.getPadding?.();
  if (retained && Object.values(retained).some((value) => value > 0)) {
    const remaining = (key) => {
      const amount = typeof requested === 'number' ? requested : requested[key] ?? 0;
      return Math.max(0, amount - (retained[key] ?? 0));
    };
    const padding = {
      top: remaining('top'),
      right: remaining('right'),
      bottom: remaining('bottom'),
      left: remaining('left'),
    };
    return map.fitBounds(bounds(area), { ...options, padding });
  }
  return map.fitBounds(bounds(area), options);
}
const Camera = forwardRef(({ initialViewState }, ref) => {
  const { holder } = useContext(Context);
  holder.initial ??= initialViewState;
  // MapLibre GL tests for the *presence* of pitch/bearing. RN serializes
  // undefined fields away. Passing them through would produce a NaN camera.
  function cameraOptions(target) {
    if (!target || typeof target !== 'object') return target;
    return Object.fromEntries(
      Object.entries(target).filter(
        ([key, value]) => value != null && !(key === 'easing' && typeof value === 'string'),
      ),
    );
  }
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
    [epoch, update] = useState(0),
    [information, setInformation] = useState(),
    [photo, setPhoto] = useState();
  latest.current = props;
  useImperativeHandle(ref, () => ({
    getCenter: async () => holder.map?.getCenter().toArray(),
    getZoom: async () => holder.map?.getZoom(),
    getViewState: async () => holder.state?.(),
    getBounds: async () => holder.state?.().bounds,
    showAttribution: async () => {
      const info=readCredits(holder.map?.getContainer());
      if(PEACH)window.alert(info.text);
      else setInformation(info);
    },
    project: async (p) => pointXY(holder.map?.project(p)),
    unproject: async (p) => holder.map?.unproject(p).toArray(),
    queryRenderedFeatures: async (p, o) => holder.map?.queryRenderedFeatures(p, o) || [],
  }));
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
      ...initial,
      bounds: bounds(initial.bounds),
      canvasContextAttributes: { preserveDrawingBuffer: PEACH },
      attributionControl: false,
    }));
    map.addControl(new window.maplibregl.AttributionControl({ compact: true }), 'top-left');
    const stopCredits=!PEACH && window.appPathUIKit ? trackCredits(target):undefined;
    holder.state = () => ({
      center: map.getCenter().toArray(),
      zoom: map.getZoom(),
      bounds: map.getBounds().toArray().flat(),
      pitch: map.getPitch(),
      bearing: map.getBearing(),
    });
    map.on('style.load', () => {
      update((v) => v + 1);
      latest.current.onDidFinishLoadingStyle?.();
    });
    map.on('error', (e) => console.warn('MapLibre', e.error.message));
    for (const [event, key] of [
      ['movestart', 'onRegionWillChange'],
      ['move', 'onRegionIsChanging'],
      ['moveend', 'onRegionDidChange'],
    ])
      map.on(event, (e) =>
        latest.current[key]?.({ nativeEvent: { ...holder.state(), userInteraction: !!e.originalEvent } }),
      );
    map.on('click', (e) => {
      const nativeEvent = { point: pointXY(e.point), lngLat: e.lngLat.toArray() };
      // Only the topmost interactive source gets the tap. Sending an extra map
      // tap would immediately dismiss the selection or cancel cluster zoom.
      const hits = map.queryRenderedFeatures(e.point);
      const hit = hits.find((feature) => holder.handlers.get(feature.source)?.current);
      if (hit) {
        const features = hits.filter((f) => f.source === hit.source);
        holder.handlers.get(hit.source).current({
          nativeEvent: { ...nativeEvent, features },
          stopPropagation: () => e.originalEvent.stopPropagation(),
        });
      } else latest.current.onPress?.({ nativeEvent });
    });
    let pending;
    map.on('idle', () => latest.current.onDidFinishRenderingMapFully?.());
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
  const prev = useRef(props.mapStyle);
  useEffect(() => {
    if (prev.current !== props.mapStyle) {
      prev.current = props.mapStyle;
      // A style diff removes PGMaps sources without firing style.load.
      // Reload so the epoch above reinstalls layers, markers, and images.
      holder.map.setStyle(props.mapStyle, { diff: false });
    }
  }, [props.mapStyle]);
  return (
    <View style={props.style} pointerEvents={props.pointerEvents}>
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
        <div ref={container} style={{ position: 'absolute', inset: 0 }} />
      )}
      <Context.Provider value={{ holder, epoch }}>{props.children}</Context.Provider>
      {!PEACH && information && <MapInformation info={information} onClose={()=>setInformation(null)}/>}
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
      minzoom,
      maxzoom,
      attribution,
      cluster,
      clusterProperties,
      clusterRadius,
      clusterMaxZoom,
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
    const press = useRef(onPress);
    press.current = onPress;
    useEffect(() => {
      holder.handlers.set(id, press);
      return () => holder.handlers.delete(id);
    }, [id, holder]);
    useImperativeHandle(
      ref,
      () => ({
        getClusterLeaves: (...args) => holder.map?.getSource(id)?.getClusterLeaves(...args),
        getClusterExpansionZoom: (...args) => holder.map?.getSource(id)?.getClusterExpansionZoom(...args),
      }),
      [holder, id],
    );
    useEffect(() => {
      const m = holder.map;
      if (!epoch || !m) return;
      if (!m.getSource(id))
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
              minzoom,
              maxzoom,
              attribution,
              ...(cluster && { cluster, clusterProperties, clusterRadius, clusterMaxZoom }),
            }),
          ),
        );
      set(epoch);
      return () => {
        if (!holder.map || !m.getSource(id)) return;
        for (const l of m.getStyle()?.layers || []) if (l.source === id) m.removeLayer(l.id);
        m.removeSource(id);
      };
    }, [epoch, id, url, cluster, clusterRadius, clusterMaxZoom]);
    useEffect(() => {
      if (data) holder.map?.getSource(id)?.setData?.(data);
    }, [data, id]);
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
  useEffect(() => {
    const m = holder.map;
    if (!epoch || !m || m.getLayer(id)) return;
    m.addLayer(JSON.parse(spec), beforeId && m.getLayer(beforeId) ? beforeId : undefined);
    return () => {
      if (holder.map && m.getLayer(id)) m.removeLayer(id);
    };
  }, [spec, epoch, beforeId]);
  return null;
}
function Marker({ id, lngLat, anchor, offset, children, onPress, pointerEvents, accessibilityLabel }) {
  const { holder, epoch } = useContext(Context);
  const [element] = useState(() => document.createElement('div'));
  useEffect(() => {
    if (!holder.map || !epoch) return;
    element.style.pointerEvents = pointerEvents === 'none' ? 'none' : 'auto';
    if (accessibilityLabel) element.setAttribute('aria-label', accessibilityLabel);
    const pin = new window.maplibregl.Marker({ element, anchor, offset }).setLngLat(lngLat).addTo(holder.map);
    const click = (e) => {
      if (!onPress) return;
      e.stopPropagation();
      onPress({ nativeEvent: { id, lngLat } });
    };
    element.addEventListener('click', click);
    return () => {
      element.removeEventListener('click', click);
      pin.remove();
    };
  }, [holder, element, epoch, id, anchor, offset, lngLat, onPress, pointerEvents, accessibilityLabel]);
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
