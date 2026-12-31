// The app that scripts/apps/test-expo.js opens. Put it in a new Expo project as App.tsx.
import { useState } from 'react';
import { Image, Pressable, ScrollView, Text, TextInput, View, useColorScheme } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

function Screen() {
  const safe = useSafeAreaInsets();
  const dark = useColorScheme() === 'dark';
  const [said, say] = useState('');
  const [uri, setUri] = useState('');
  const [asks, setAsks] = useState(false);
  const Row = ({ title, act }: { title: string; act: () => Promise<void> }) => (
    <Pressable
      accessibilityRole="button"
      onPress={() => act().catch((e) => say(String(e)))}
      style={{ padding: 16, backgroundColor: '#5e5ce6', borderRadius: 14, marginTop: 12 }}
    >
      <Text style={{ color: '#fff', fontSize: 17 }}>{title}</Text>
    </Pressable>
  );
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: dark ? '#000' : '#fff' }}
      contentContainerStyle={{ padding: 20, paddingTop: safe.top + 10 }}
    >
      <Text style={{ fontSize: 30, fontWeight: '700', color: dark ? '#fff' : '#000' }}>Hello Expo</Text>
      <Text style={{ color: '#888' }}>{`top ${safe.top} bottom ${safe.bottom}`}</Text>
      <Row
        title="Where"
        act={async () => {
          const { granted } = await Location.requestForegroundPermissionsAsync();
          if (!granted) return say('no');
          const { coords } = await Location.getCurrentPositionAsync({});
          say(coords.latitude.toFixed(3));
        }}
      />
      <Row
        title="Library"
        act={async () => {
          const r = await ImagePicker.launchImageLibraryAsync({});
          if (!r.canceled) setUri(r.assets[0].uri);
        }}
      />
      <Row
        title="Shoot"
        act={async () => {
          await ImagePicker.requestCameraPermissionsAsync();
          const r = await ImagePicker.launchCameraAsync({});
          if (!r.canceled) setUri(r.assets[0].uri);
        }}
      />
      <Row title="Name" act={async () => setAsks(true)} />
      {asks && (
        <TextInput
          accessibilityLabel="Your name"
          autoFocus
          style={{ padding: 14, marginTop: 12, backgroundColor: '#8883', borderRadius: 14 }}
        />
      )}
      <Text style={{ color: '#888', marginTop: 12 }}>{said}</Text>
      {uri ? (
        <Image accessibilityLabel="picked" source={{ uri }} style={{ height: 200, marginTop: 12 }} />
      ) : null}
    </ScrollView>
  );
}
export default function App() {
  return (
    <SafeAreaProvider>
      <Screen />
    </SafeAreaProvider>
  );
}
