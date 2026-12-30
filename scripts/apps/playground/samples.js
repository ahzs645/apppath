export const samples = {
  counter: {
    title: 'Glass and haptics',
    code: `import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { GlassView } from 'expo-glass-effect';
import { SymbolView } from 'expo-symbols';

// Tap Add a few times, then edit a colour. The count stays.
export default function App() {
  const [cards, setCards] = useState(3);
  function add() {
    setCards(cards + 1);
    Haptics.impactAsync('medium');
  }
  return (
    <View style={styles.page}>
      <View style={[styles.card, { backgroundColor: '#5e5ce6' }]} />
      <View style={[styles.card, { backgroundColor: '#ff9f0a', left: 150, top: 330 }]} />
      <Text style={styles.count}>{cards}</Text>
      <Text style={styles.label}>cards in this binder</Text>
      <Pressable accessibilityRole="button" onPress={add} style={styles.button}>
        <GlassView isInteractive style={styles.glass}>
          <SymbolView name="plus" size={20} tintColor="#0a5f4b" />
          <Text style={styles.add}>Add</Text>
        </GlassView>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#f2f2f7', alignItems: 'center' },
  card: { position: 'absolute', left: 60, top: 250, width: 190, height: 260, borderRadius: 24 },
  count: { fontSize: 72, fontWeight: '700', marginTop: 90 },
  label: { fontSize: 17, color: '#636366' },
  button: { position: 'absolute', bottom: 330 },
  glass: { flexDirection: 'row', gap: 8, alignItems: 'center', borderRadius: 26, paddingHorizontal: 26, height: 52 },
  add: { fontSize: 17, fontWeight: '600', color: '#0a5f4b' },
});
`,
  },
  list: {
    title: 'A list that bounces',
    code: `import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const stops = ['Spruceland', 'Pine Centre', 'College Heights', 'UNBC', 'Hart', 'Downtown', 'Westgate'];

// Scroll past the top or bottom to see it bounce.
export default function App() {
  const safe = useSafeAreaInsets();
  return (
    <ScrollView style={styles.page} contentContainerStyle={{ padding: 16, paddingTop: safe.top + 8 }}>
      <Text style={styles.title}>Stops</Text>
      {[...stops, ...stops, ...stops].map((stop, i) => (
        <View key={i} style={styles.row}>
          <Text style={styles.name}>{stop}</Text>
          <Text style={styles.time}>{(i * 7) % 60} min</Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#f2f2f7' },
  title: { fontSize: 34, fontWeight: '700', marginBottom: 12 },
  row: { backgroundColor: '#fff', padding: 16, borderRadius: 14, marginBottom: 8, flexDirection: 'row' },
  name: { flex: 1, fontSize: 17 },
  time: { fontSize: 17, color: '#8e8e93' },
});
`,
  },
};
