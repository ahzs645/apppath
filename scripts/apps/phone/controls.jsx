// The Controls app: React Native, SwiftUI and Expo's modules beside each other, the
// same parts that PGMaps and TCGer run on. Try one here before you use it in an app.
import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Image, Pressable, Text, View } from 'react-native-web';
import { presentAlert } from '../controls/alert.js';
import { haptics } from '../controls/haptics.js';
import { AppScrollView } from '../controls/scroll.jsx';
import { SymbolView } from '../icons.jsx';
import { Glass, ui, modifiers as m } from '../ui.jsx';
import { createExpoSystem } from '../system/expo.js';
import { withCamera } from '../system/camera-part.jsx';

const files = new Map();
const expo = withCamera(createExpoSystem(files), files);
const picker = expo['expo-image-picker'];
const camera = expo['expo-camera'];
const place = expo['expo-location'];
const notes = expo['expo-notifications'];
const face = expo['expo-local-authentication'];

const useDark = () => {
  const read = () => document.documentElement.dataset.appearance === 'dark';
  const [dark, set] = useState(read);
  useEffect(() => {
    const watch = new MutationObserver(() => set(read()));
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-appearance'] });
    return () => watch.disconnect();
  }, []);
  return dark;
};
const useInsets = () => {
  const [safe, set] = useState(() => window.appPathSafeArea || { top: 59, bottom: 34 });
  useEffect(() => {
    const update = () => set({ ...window.appPathSafeArea });
    addEventListener('apppath-insets', update);
    return () => removeEventListener('apppath-insets', update);
  }, []);
  return safe;
};
const Paint = React.createContext({});
const Card = ({ title, children }) => {
  const { card, note } = React.useContext(Paint);
  return (
    <View style={{ marginBottom: 24 }}>
      <Text
        accessibilityRole="header"
        style={{ color: note, fontSize: 17, fontWeight: '600', paddingHorizontal: 16, paddingBottom: 8 }}
      >
        {title}
      </Text>
      <View style={{ backgroundColor: card, borderRadius: 26, paddingHorizontal: 16, paddingVertical: 6 }}>
        {children}
      </View>
    </View>
  );
};
const Line = ({ label, value, onPress, children }) => {
  const { ink, note, tint } = React.useContext(Paint);
  const inside = (
    <>
      <Text style={{ color: onPress ? tint : ink, fontSize: 17, flex: 1 }}>{label}</Text>
      {value ? (
        <Text style={{ color: note, fontSize: 15, flexShrink: 1, textAlign: 'right' }}>{value}</Text>
      ) : null}
      {children}
    </>
  );
  const style = { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12 };
  return onPress ? (
    <Pressable accessibilityRole="button" onPress={onPress} style={style}>
      {inside}
    </Pressable>
  ) : (
    <View style={style}>{inside}</View>
  );
};

function Controls() {
  const dark = useDark();
  const safe = useInsets();
  const paint = dark
    ? { page: '#000', card: '#1c1c1e', ink: '#fff', note: 'rgba(235,235,245,.6)', tint: '#0091ff' }
    : { page: '#f2f2f7', card: '#fff', ink: '#000', note: 'rgba(60,60,67,.6)', tint: '#0069d9' };
  const [on, setOn] = useState(true);
  const [level, setLevel] = useState(0.4);
  const [count, setCount] = useState(3);
  const [size, setSize] = useState('m');
  const [text, setText] = useState('');
  const [sheet, setSheet] = useState(false);
  const [said, say] = useState({});
  const [picture, setPicture] = useState(null);
  const [shooting, setShooting] = useState(false);
  const shutter = React.useRef(null);
  const [scrolled, setScrolled] = useState(false);
  const tell = (key, value) => say((before) => ({ ...before, [key]: value }));
  const done = ({ canceled, assets }) => !canceled && setPicture(assets[0]);
  if (shooting)
    return (
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        <camera.CameraView ref={shutter} style={{ flex: 1 }} facing="back" />
        <View
          style={{
            position: 'absolute',
            bottom: safe.bottom + 24,
            left: 0,
            right: 0,
            flexDirection: 'row',
            justifyContent: 'center',
            gap: 16,
          }}
        >
          {[
            ['Close', () => setShooting(false)],
            [
              'Take the photo',
              async () => {
                setPicture(await shutter.current.takePictureAsync());
                setShooting(false);
              },
            ],
          ].map(([label, press]) => (
            <Pressable key={label} accessibilityRole="button" onPress={press}>
              <Glass
                isInteractive
                style={{ height: 50, borderRadius: 25, paddingHorizontal: 22, justifyContent: 'center' }}
              >
                <Text style={{ color: '#fff', fontSize: 17, fontWeight: '600' }}>{label}</Text>
              </Glass>
            </Pressable>
          ))}
        </View>
      </View>
    );
  return (
    <Paint.Provider value={paint}>
      <AppScrollView
        style={{ flex: 1, backgroundColor: paint.page }}
        scrollEventThrottle={16}
        onScroll={({ nativeEvent }) => setScrolled(nativeEvent.contentOffset.y > 34)}
        contentContainerStyle={{ padding: 16, paddingTop: safe.top + 12, paddingBottom: safe.bottom + 24 }}
      >
        <Text
          accessibilityRole="header"
          style={{ color: paint.ink, fontSize: 34, fontWeight: '700', padding: 4, paddingBottom: 14 }}
        >
          Controls
        </Text>
        <Card title="Values">
          <ui.Switch label="Switch" value={on} onValueChange={setOn} />
          <Line label="Slider" value={Math.round(level * 100) + '%'} />
          <ui.Slider value={level} onValueChange={setLevel} min={0} max={1} label="Slider" />
          <ui.Stepper
            label={'Stepper: ' + count}
            value={count}
            onValueChange={setCount}
            min={0}
            max={9}
            step={1}
          />
          <View style={{ paddingVertical: 8 }}>
            <ui.Picker
              label="Size"
              selection={size}
              onSelectionChange={setSize}
              modifiers={[m.pickerStyle('segmented')]}
            >
              {[
                ['s', 'Small'],
                ['m', 'Middle'],
                ['l', 'Large'],
              ].map(([value, label]) => (
                <ui.Picker.Item key={value} value={value} label={label} />
              ))}
            </ui.Picker>
          </View>
          <View style={{ paddingVertical: 8 }}>
            <ui.TextField placeholder="Write something" value={text} onValueChange={setText} />
          </View>
          <ui.ProgressView value={level} label="Progress" />
          <View style={{ height: 10 }} />
        </Card>
        <Card title="Glass">
          <View
            style={{
              height: 96,
              borderRadius: 18,
              overflow: 'hidden',
              marginVertical: 8,
              backgroundImage: 'linear-gradient(110deg,#5e5ce6,#ff375f 50%,#ff9f0a)',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Pressable accessibilityRole="button" onPress={() => haptics.impactAsync('medium')}>
              <Glass
                isInteractive
                style={{
                  height: 52,
                  borderRadius: 26,
                  paddingHorizontal: 24,
                  flexDirection: 'row',
                  gap: 8,
                  alignItems: 'center',
                }}
              >
                <SymbolView name="hand.tap" size={20} tintColor={paint.ink} />
                <Text style={{ color: paint.ink, fontSize: 17, fontWeight: '600' }}>Tap for a haptic</Text>
              </Glass>
            </Pressable>
          </View>
        </Card>
        <Card title="Over the page">
          <Line
            label="Alert"
            value={said.alert}
            onPress={() =>
              presentAlert('Delete this trip?', 'You cannot undo this.', [
                { text: 'Cancel', style: 'cancel', onPress: () => tell('alert', 'Kept') },
                { text: 'Delete', style: 'destructive', onPress: () => tell('alert', 'Deleted') },
              ])
            }
          />
          <Line label="Sheet" onPress={() => setSheet(true)} />
          <Line
            label="Share"
            value={said.share}
            onPress={async () => {
              await expo['expo-sharing'].shareAsync(
                picture?.uri || new URL('controls.html', location.href).href,
              );
              tell('share', 'Closed');
            }}
          />
          <Line
            label="Notification in 2 seconds"
            value={said.note}
            onPress={async () => {
              const { granted } = await notes.requestPermissionsAsync();
              if (!granted) return tell('note', 'Not allowed');
              await notes.scheduleNotificationAsync({
                content: { title: 'Controls', body: 'This is what you asked for.' },
                trigger: { type: 'timeInterval', seconds: 2 },
              });
              tell('note', 'On its way');
            }}
          />
          <Line label="Settings of this app" onPress={() => window.AppPathDevice.system.openSettings()} />
        </Card>
        <Card title="Camera, photos and place">
          <Line
            label="Take a photo"
            onPress={async () => {
              const { granted } = await picker.requestCameraPermissionsAsync();
              if (granted) done(await picker.launchCameraAsync({}));
              else tell('camera', 'Not allowed');
            }}
            value={said.camera}
          />
          <Line
            label="Camera as a part of the page"
            onPress={async () => {
              const { granted } = await camera.Camera.requestCameraPermissionsAsync();
              if (granted) setShooting(true);
              else tell('camera', 'Not allowed');
            }}
          />
          <Line label="Choose a photo" onPress={async () => done(await picker.launchImageLibraryAsync({}))} />
          {picture && (
            <Image
              accessibilityLabel="The photo"
              source={{ uri: picture.uri }}
              style={{ height: 180, borderRadius: 18, marginVertical: 8 }}
              resizeMode="cover"
            />
          )}
          <Line
            label="Where am I?"
            value={said.place}
            onPress={async () => {
              const { granted } = await place.requestForegroundPermissionsAsync();
              if (!granted) return tell('place', 'Not allowed');
              const { coords } = await place.getCurrentPositionAsync({});
              tell(
                'place',
                `${coords.latitude.toFixed(4)}, ${coords.longitude.toFixed(4)} ±${Math.round(coords.accuracy)} m`,
              );
            }}
          />
          <Line
            label="Face ID"
            value={said.face}
            onPress={async () => {
              const { success, error } = await face.authenticateAsync({ promptMessage: 'Open' });
              tell('face', success ? 'It is you' : error);
            }}
          />
        </Card>
      </AppScrollView>
      {/* The title goes into the bar, as on the phone's other pages. */}
      <View
        aria-hidden
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: safe.top + 58,
          paddingTop: safe.top,
          alignItems: 'center',
          pointerEvents: 'none',
          backgroundImage: `linear-gradient(${paint.page} 60%, transparent)`,
          opacity: scrolled ? 1 : 0,
          transitionProperty: 'opacity',
          transitionDuration: '200ms',
        }}
      >
        <Text style={{ color: paint.ink, fontSize: 17, fontWeight: '600', lineHeight: 44 }}>Controls</Text>
      </View>
      <ui.BottomSheet isPresented={sheet} onIsPresentedChange={setSheet}>
        <ui.Group
          modifiers={[m.presentationDetents(['medium', 'large']), m.presentationDragIndicator('visible')]}
        >
          <View style={{ padding: 24, gap: 12 }}>
            <Text accessibilityRole="header" style={{ color: paint.ink, fontSize: 22, fontWeight: '700' }}>
              A sheet with two heights
            </Text>
            <Text style={{ color: paint.note, fontSize: 17 }}>Pull it up, or down to close it.</Text>
            <ui.Button
              label="Close"
              onPress={() => setSheet(false)}
              modifiers={[m.buttonStyle('borderedProminent')]}
            />
          </View>
        </ui.Group>
      </ui.BottomSheet>
    </Paint.Provider>
  );
}
window.AppPathDevice.initialize('pgmaps').then(() =>
  createRoot(document.getElementById('mobile')).render(<Controls />),
);
