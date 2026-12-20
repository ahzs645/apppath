import { MapSurface } from './MapSurface.jsx';
import { useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { transit } from 'field/maps/local';
import { TRANSIT_ASSIGNMENTS_PATH } from '@/maps/pgdata/transit/network';
import { destinations } from 'field/components/native/MapNavigation.types';
import { withObservation, withoutObservation } from 'field/storage/state';
import { makeObservation } from 'field/observations/model';
import { MAP_APPS } from '@/lib/mapApps/catalogue';
import routes from 'feed/transit/output/prince_george_gtfs_routes.geojson';
import assignments from 'feed/transit/source/bc_transit_pg_stops.geojson';
import city from 'feed/citypg/output/transit_bus_stops.geojson';
import summary from 'feed/transit/output/prince_george_gtfs_summary.json';
export async function readDataset(id) {
  const places = await transit({
    geo: async () => routes.features,
    json: async (path) =>
      path === TRANSIT_ASSIGNMENTS_PATH ? assignments : path.endsWith('summary.json') ? summary : city,
  });
  return { places: id === 'transit' ? places : places.filter((p) => p.geometry?.type === 'Point') };
}
const blue = '#1557a6',
  ink = '#132c43';
const label = (text, size = 15, color = ink, weight = '600') => (
  <Text style={{ fontSize: size, color, fontWeight: weight }}>{text}</Text>
);
function Row({ title, hint, press }) {
  return (
    <Pressable
      accessibilityLabel={title}
      onPress={press}
      style={{
        backgroundColor: '#e9f2fa',
        padding: 14,
        borderRadius: 14,
        marginBottom: 10,
        width: 356,
        height: 72,
      }}
    >
      {label(title, 17, blue)}
      {label(hint, 13, '#405f75', '400')}
    </Pressable>
  );
}
export function BrowserMap({ store, workspace: w, selected, onSelect }) {
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState(0);
  const [place, setPlace] = useState(null);
  const { state, update } = store;
  const pick = (t) => {
    setZoom(1);
    setPlace(null);
    setOffset(0);
    onSelect(t);
  };
  if (!state) return <View>{label('Opening Field')}</View>;
  const field = selected === 'field',
    saved = selected === 'saved',
    maps = selected === 'maps';
  const shown = w.results.filter((p) => p.geometry?.type === 'Point');
  const notes = state.observations;
  const add = () =>
    update((s) =>
      withObservation(
        s,
        makeObservation(
          {
            issueId: null,
            checkId: null,
            coordinate: [-122.74965, 53.91288],
            source: 'map',
            note: 'Downtown stop ' + (notes.length + 1),
          },
          crypto.randomUUID(),
          new Date(),
        ),
      ),
    );
  return (
    <View style={{ width: 402, height: 874, backgroundColor: '#fff', paddingTop: 76, paddingHorizontal: 23 }}>
      {label('PGMAPS   /   FIELD', 13, blue)}
      {label(
        maps ? 'Maps' : saved ? 'Saved' : field ? 'Field notes' : place ? 'Stop details' : w.app.title,
        29,
        ink,
        '700',
      )}
      <View style={{ height: 595, marginTop: 16 }}>
        {!maps && !field && !saved ? (
          <MapSurface routes={routes} points={shown} selected={place} zoom={zoom} choose={setPlace} />
        ) : null}
        {maps ? (
          MAP_APPS.filter((a) => ['explorer', 'transit'].includes(a.id)).map((a) => (
            <Row
              key={a.id}
              title={a.title}
              hint={a.summary}
              press={() => {
                setOffset(0);
                setPlace(null);
                w.open(a.id);
              }}
            />
          ))
        ) : saved ? (
          <View>
            {!w.saved.length
              ? label('Save a stop or map from Explore.')
              : w.saved.slice(0, 4).map((item, i) => (
                  <View key={i}>
                    <Row
                      title={item.title}
                      hint="Open saved map"
                      press={() => {
                        setPlace(shown.find((p) => p.title === item.title) ?? null);
                        setOffset(0);
                        w.visit(item);
                      }}
                    />
                    <Pressable
                      accessibilityLabel="Remove"
                      onPress={() => w.remove(item)}
                      style={{ height: 38 }}
                    >
                      {label('Remove', 14, blue)}
                    </Pressable>
                  </View>
                ))}
          </View>
        ) : field ? (
          <View>
            {label('Prince George • Sample position', 15)}
            <Row title="Add field note" hint="Use the demo map position" press={add} />
            {notes
              .slice(-5)
              .reverse()
              .map((n) => (
                <Row
                  key={n.id}
                  title={n.note}
                  hint="Tap to remove this note"
                  press={() => update((s) => withoutObservation(s, n.id))}
                />
              ))}
          </View>
        ) : place ? (
          <View>
            <Row title="Back to stops" hint={w.app.title} press={() => setPlace(null)} />
            {label(place.title, 19)}
            {place.detail.slice(0, 4).map((d, i) => (
              <View key={i} style={{ marginVertical: 4 }}>
                {label(d, 14)}
              </View>
            ))}
            <Row
              title="Save stop"
              hint="Add to Saved"
              press={() => {
                setPlace(null);
                w.save(place);
              }}
            />
          </View>
        ) : (
          <View>
            {label(
              w.error ||
                (w.pending ? 'Loading…' : w.results.length + ' records • Tap the map to pick a stop'),
              14,
            )}
            {shown.slice(offset, offset + 2).map((p, i) => (
              <Row key={i} title={p.title} hint={p.layer + '   /   View details'} press={() => setPlace(p)} />
            ))}
            <View style={{ flexDirection: 'row', marginBottom: 10 }}>
              {['Next stops', 'Zoom in', 'Zoom out'].map((name, i) => (
                <Pressable
                  key={i}
                  accessibilityLabel={name}
                  onPress={() =>
                    i === 0
                      ? setOffset(offset + 2 >= shown.length ? 0 : offset + 2)
                      : setZoom(i === 1 ? Math.min(6, zoom + 1) : Math.max(1, zoom - 1))
                  }
                  style={{
                    width: 114,
                    height: 45,
                    marginRight: 6,
                    borderRadius: 13,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: blue,
                  }}
                >
                  {label(name, 14, 'white')}
                </Pressable>
              ))}
            </View>
            <Row title="Save map" hint={w.app.title} press={() => w.save()} />
          </View>
        )}
      </View>
      <View
        style={{ flexDirection: 'row', width: 356, backgroundColor: '#eef3f7', borderRadius: 16, padding: 4 }}
      >
        {destinations.map((t) => (
          <Pressable
            key={t.id}
            accessibilityLabel={t.title}
            onPress={() => pick(t.id)}
            style={{
              width: 87,
              height: 48,
              borderRadius: 12,
              justifyContent: 'center',
              alignItems: 'center',
              backgroundColor: selected === t.id ? blue : '#eef3f7',
            }}
          >
            {label(t.title, 15, selected === t.id ? '#fff' : blue)}
          </Pressable>
        ))}
      </View>
    </View>
  );
}
