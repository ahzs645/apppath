// A small React Native TV app for the test. It is AppPath's own.
import React, { useState } from 'react';
import { AppRegistry, Platform, Pressable, Text, useTVEventHandler, View } from 'react-native';

function Card({ name, press, first }) {
  return (
    <Pressable
      hasTVPreferredFocus={first}
      onPress={() => press(name)}
      style={({ focused }) => ({
        width: 400,
        height: 220,
        margin: 24,
        borderRadius: 24,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: focused ? '#fff' : '#33415c',
        transform: [{ scale: focused ? 1.08 : 1 }],
      })}
    >
      {({ focused }) => <Text style={{ fontSize: 48, color: focused ? '#111' : '#fff' }}>{name}</Text>}
    </Pressable>
  );
}

function App() {
  const [pressed, press] = useState('nothing');
  const [last, hear] = useState('none');
  useTVEventHandler(({ eventType }) => hear(eventType));
  return (
    <View style={{ flex: 1, paddingVertical: 60, paddingHorizontal: 80, backgroundColor: '#111827' }}>
      <Text style={{ fontSize: 76, color: '#fff' }}>Hello TV</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', width: 900 }}>
        {['One', 'Two', 'Three', 'Four'].map((name) => (
          <Card key={name} name={name} press={press} first={name === 'Two'} />
        ))}
      </View>
      <Text style={{ fontSize: 29, color: '#fff' }}>pressed {pressed}</Text>
      <Text style={{ fontSize: 29, color: '#fff' }}>last {last}</Text>
      <Text style={{ fontSize: 29, color: '#fff' }}>tv {String(Platform.isTV)}</Text>
    </View>
  );
}

AppRegistry.registerComponent('Sample', () => App);
