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
const Context = createContext(null),
  SourceId = createContext(null);
const bounds = (b) =>
  b?.length === 4
    ? [
        [b[0], b[1]],
        [b[2], b[3]],
      ]
    : b;
const Camera = forwardRef(({ initialViewState }, ref) => {
  const { holder } = useContext(Context);
  holder.initial ??= initialViewState;
  useImperativeHandle(
    ref,
    () =>
      Object.fromEntries(
        ['jumpTo', 'flyTo', 'easeTo', 'fitBounds', 'zoomTo'].map((method) => [
          method,
          (target, options) => {
            const args = method === 'fitBounds' ? [bounds(target), options] : [target, options];
            if (typeof target?.easing === 'string') args[0] = { ...target, easing: undefined };
            holder.map?.[method](...args);
          },
        ]),
      ),
    [holder],
  );
  return null;
});
const Field = forwardRef((props, ref) => {
  const latest = useRef(props),
    holder = useRef({}).current,
    container = useRef(),
    [epoch, update] = useState(0),
    [photo, setPhoto] = useState();
  latest.current = props;
  useImperativeHandle(ref, () => ({
    getCenter: async () => holder.map?.getCenter().toArray(),
    getZoom: async () => holder.map?.getZoom(),
    getViewState: async () => holder.state?.(),
    getBounds: async () => holder.state?.().bounds,
    project: async (p) => holder.map?.project(p).toArray(),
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
    map.on('click', (e) =>
      latest.current.onPress?.({ nativeEvent: { point: e.point.toArray(), lngLat: e.lngLat.toArray() } }),
    );
    let pending;
    map.on('idle', () => latest.current.onDidFinishRenderingMapFully?.());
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
      resize.disconnect();
      map.remove();
      holder.map = null;
      if (PEACH) target.remove();
    };
  }, []);
  const prev = useRef(props.mapStyle);
  useEffect(() => {
    if (prev.current !== props.mapStyle) {
      prev.current = props.mapStyle;
      holder.map.setStyle(props.mapStyle);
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
    </View>
  );
});
function source(type) {
  return function Source({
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
  }) {
    data = React.useMemo(
      () => (typeof data === 'string' && data.trimStart().startsWith('{') ? JSON.parse(data) : data),
      [data],
    );
    const { holder, epoch } = useContext(Context),
      [ready, set] = useState(0);
    useEffect(() => {
      const m = holder.map;
      if (!epoch || !m) return;
      if (!m.getSource(id))
        m.addSource(
          id,
          JSON.parse(
            JSON.stringify({ type, data, url, coordinates, tiles, tileSize, minzoom, maxzoom, attribution }),
          ),
        );
      set(epoch);
      return () => {
        if (!holder.map || !m.getSource(id)) return;
        for (const l of m.getStyle()?.layers || []) if (l.source === id) m.removeLayer(l.id);
        m.removeSource(id);
      };
    }, [epoch, id, url]);
    useEffect(() => {
      if (data) holder.map?.getSource(id)?.setData?.(data);
    }, [data, id]);
    return ready && ready === epoch ? <SourceId.Provider value={id}>{children}</SourceId.Provider> : null;
  };
}
function Layer({ id, type, source, sourceLayer, paint, layout, filter, minzoom, maxzoom, beforeId }) {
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
export const maps = {
  Map: Field,
  Camera,
  Layer,
  GeoJSONSource: source('geojson'),
  ImageSource: source('image'),
  RasterDEMSource: source('raster-dem'),
  RasterSource: source('raster'),
  VectorSource: source('vector'),
  Marker: () => null,
  Images: () => null,
};
