// Host only the Field app's flight screen. No fake map layer or GPS data.
import { View, Text, Platform } from 'react-native';
import { GlobeView } from 'pg-project';
import flight from 'pg-flight-data';
const display = { kind: 'globe', config: flight.globeMap, hub: 'LHR', routes: true, airports: true };
export default function FlightPreview() {
  return (
    <View style={{ flex: 1, backgroundColor: '#f3f5fa', paddingTop: Platform.OS === 'ios' ? 54 : 36 }}>
      <View
        style={{
          paddingHorizontal: 20,
          paddingTop: 10,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <Text style={{ fontWeight: '700', color: '#173457', fontSize: 21 }}>{flight.title}</Text>
        <Text style={{ fontWeight: '600', fontSize: 13, color: '#416186' }}>PGMaps Field</Text>
      </View>
      <GlobeView display={display} />
    </View>
  );
}
