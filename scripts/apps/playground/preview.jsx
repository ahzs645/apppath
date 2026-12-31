// Runs inside a sandboxed frame without an origin. It cannot read the site's
// storage or the page around it. Code arrives by message.
import { Refresh, sign } from './refresh.js';
import * as React from 'react';
import * as jsx from 'react/jsx-runtime';
import { createRoot } from 'react-dom/client';
import * as Native from 'react-native-web';
import { haptics } from '../controls/haptics.js';
import { AppScrollView } from '../controls/scroll.jsx';
import { SymbolView, lucide } from '../icons.jsx';
import { Glass, ui, modifiers } from '../ui.jsx';
import { createExpoSystem } from '../system/expo.js';
import { withCamera } from '../system/camera-part.jsx';

const files = new Map();

const useSafeAreaInsets = () =>
  React.useSyncExternalStore(
    (update) => {
      addEventListener('apppath-insets', update);
      return () => removeEventListener('apppath-insets', update);
    },
    () => window.appPathSafeArea,
  );
const modules = {
  // The camera, photos, place, sharing, notifications and Face ID.
  ...withCamera(createExpoSystem(files), files),
  react: React,
  'react/jsx-runtime': jsx,
  'react-native': {
    ...Native,
    ScrollView: AppScrollView,
    Platform: { ...Native.Platform, OS: 'ios', Version: 26, select: (o) => o.ios ?? o.native ?? o.default },
  },
  'react-native-safe-area-context': {
    useSafeAreaInsets,
    SafeAreaProvider: ({ children }) => children,
    SafeAreaView({ style, ...props }) {
      const { top, bottom } = useSafeAreaInsets();
      return <Native.View {...props} style={[{ paddingTop: top, paddingBottom: bottom }, style]} />;
    },
  },
  'expo-haptics': haptics,
  'expo-glass-effect': { GlassView: Glass, GlassContainer: Native.View, isLiquidGlassAvailable: () => true },
  'expo-symbols': { SymbolView },
  'lucide-react-native': lucide,
  'expo-status-bar': { StatusBar: () => null },
  '@expo/ui/swift-ui': ui,
  '@expo/ui/swift-ui/modifiers': modifiers,
};

const send = (message) => parent.postMessage(message, '*');
const describe = (error) => String(error?.message || error).slice(0, 2000);
let failed = false;
class Boundary extends React.Component {
  state = { error: null };
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error) {
    failed = true;
    send({ type: 'error', message: describe(error) });
  }
  render() {
    return this.state.error ? null : this.props.children;
  }
}

let root,
  current,
  attempt = 0;
function run(code) {
  const exports = {};
  const require = (name) => {
    if (Object.hasOwn(modules, name)) return modules[name];
    throw Error(
      `"${name}" is not available here. Use ${Object.keys(modules)
        .filter((name) => !name.includes('runtime'))
        .join(', ')}.`,
    );
  };
  new Function('require', 'exports', 'module', '$refresh', code)(require, exports, { exports }, sign);
  const App = exports.default;
  if (!App) throw Error('Export a component: export default function App() { … }');
  const known =
    current &&
    Refresh.getFamilyByType(App) &&
    Refresh.getFamilyByType(App) === Refresh.getFamilyByType(current);
  root ??= createRoot(document.getElementById('mobile'));
  Refresh.performReactRefresh();
  // React Refresh swaps known components in place. Anything else mounts anew.
  if (!known || failed) {
    if (failed || current) attempt++;
    failed = false;
    current = App;
    root.render(
      <Boundary key={attempt}>
        <App />
      </Boundary>,
    );
  }
}

addEventListener('error', (event) => {
  // Browsers report a delayed resize callback this way. Nothing failed.
  if (/^ResizeObserver loop/.test(event.message)) return;
  send({ type: 'error', message: describe(event.error || event.message) });
});
addEventListener('unhandledrejection', (event) => send({ type: 'error', message: describe(event.reason) }));
let queue = Promise.resolve();
addEventListener('message', ({ source, data }) => {
  if (source !== parent) return;
  if (data?.type === 'start')
    queue = window.AppPathDevice.initialize('pgmaps', {
      fonts: data.font ? { substitute: data.font } : undefined,
    }).then(() => send({ type: 'started' }));
  else if (data?.type === 'run')
    queue = queue.then(() => {
      try {
        run(data.code);
        send({ type: 'ran', id: data.id });
      } catch (error) {
        send({ type: 'error', message: describe(error) });
      }
    });
});
send({ type: 'ready' });
