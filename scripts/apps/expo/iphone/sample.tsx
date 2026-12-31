// The app that scripts/apps/test-expo-iphone.js puts in a project. Its website and its
// iPhone app differ, and it holds what a browser lays out in another way than an iPhone.
import { useState } from 'react';
import { Alert, FlatList, Platform, Pressable, Text, View, useColorScheme } from 'react-native';
import PagerView from 'react-native-pager-view';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Header } from './Header';

const rows = [...Array(60).keys()];
function App() {
  const dark = useColorScheme() === 'dark';
  const [page, setPage] = useState(0);
  const [said, say] = useState('nothing');
  const color = dark ? '#fff' : '#000';
  return (
    <View style={{ flex: 1, backgroundColor: dark ? '#000' : '#fff' }}>
      <Header color={color} />
      <Text style={{ color, paddingHorizontal: 20 }}>{`${Platform.OS} page ${page} said ${said}`}</Text>
      <PagerView style={{ flex: 1 }} onPageSelected={(event) => setPage(event.nativeEvent.position)}>
        {/* The inner view has no height of its own. On an iPhone its list scrolls all the same. */}
        <View key="list">
          <View>
            <FlatList
              data={rows}
              keyExtractor={String}
              // A new function each time, which React Native allows.
              onViewableItemsChanged={() => {}}
              renderItem={({ item }) => <Text style={{ color, padding: 14 }}>{'Row ' + item}</Text>}
            />
          </View>
        </View>
        <View key="ask" style={{ padding: 20 }}>
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              Alert.alert('Delete it?', 'It is gone for good.', [
                { text: 'Cancel', style: 'cancel', onPress: () => say('no') },
                { text: 'Delete', style: 'destructive', onPress: () => say('yes') },
              ])
            }
          >
            <Text style={{ color: '#5e5ce6', fontSize: 17 }}>Ask</Text>
          </Pressable>
        </View>
      </PagerView>
    </View>
  );
}
export default () => (
  <SafeAreaProvider>
    <App />
  </SafeAreaProvider>
);
