globalThis.process ??= { env: { NODE_ENV: 'production' } };
import React, * as R from 'react';
import * as jsx from 'react/jsx-runtime';
import * as Native from 'react-native-web';
import { createRoot } from 'react-dom/client';
import { services } from './services.js';
import { ui, modifiers, Glass, MapTabs } from './ui.jsx';
import { lucide, SymbolView } from './icons.jsx';
import { maps } from './maps.jsx';
const noop = () => {};
const safe = { top: PEACH ? 54 : 10, bottom: PEACH ? 28 : 12, left: 0, right: 0 },
  frame = { x: 0, y: 0, width: 402, height: 874 };
const safeModule = {
  initialWindowMetrics: { frame, insets: safe },
  useSafeAreaFrame: () => frame,
  useSafeAreaInsets: () => safe,
  SafeAreaView: ({ edges = ['top', 'bottom'], style, ...props }) => (
    <Native.View
      {...props}
      style={[
        style,
        edges.includes('top') && { paddingTop: safe.top + 4 },
        edges.includes('bottom') && { paddingBottom: safe.bottom },
      ]}
    />
  ),
  SafeAreaProvider: ({ children, onLayout }) => (
    <Native.View style={{ flex: 1 }} onLayout={onLayout}>
      {children}
    </Native.View>
  ),
};
const mapsApp = location.pathname.includes('pgmaps-');
// Only the public PGMaps site gets an embedded document. The document has
// its own origin, no native bridge, and cannot navigate the surrounding app.
function OnlineDocument({ source, style, onMessage }) {
  let url;
  try {
    url = new URL(source?.uri);
  } catch {
    return <Native.Text>This document needs the device app.</Native.Text>;
  }
  if (!mapsApp || url.protocol !== 'https:' || url.username || url.password)
    return <Native.Text>This document cannot open in the preview.</Native.Text>;
  const external = url.origin !== 'https://pgmaps.ahmadjalil.com' || location.origin === url.origin;
  if (external || PEACH)
    return (
      <Native.View style={[style, { backgroundColor: '#fff', justifyContent: 'center', padding: 20 }]}>
        <Native.Pressable
          accessibilityRole="link"
          onPress={() => window.open(url.href, '_blank', 'noopener,noreferrer')}
        >
          <Native.Text style={{ color: '#007aff', fontSize: 16 }}>
            Open {url.hostname} in a browser ↗
          </Native.Text>
        </Native.Pressable>
      </Native.View>
    );
  return (
    <Native.View style={[style, { backgroundColor: '#fff' }]}>
      <iframe
        src={url.href}
        title="PGMaps online workspace"
        referrerPolicy="no-referrer"
        sandbox="allow-scripts allow-same-origin"
        style={{ width: '100%', flex: 1, border: 0, minHeight: 0 }}
        onLoad={() => {
          // Only signal document load. There is no cross-origin script injection.
          if (/^\/dev\/ski-hills\/?$/.test(url.pathname))
            onMessage?.({ nativeEvent: { url: url.href, data: 'ski-document' } });
        }}
      />
      <a
        href={url.href}
        target="_blank"
        rel="noreferrer"
        style={{ color: '#08614e', textAlign: 'center', font: '14px system-ui', padding: 9 }}
      >
        Open on {url.hostname} ↗
      </a>
    </Native.View>
  );
}
const rn = {
  ...Native,
  LayoutAnimation: Native.LayoutAnimation || {
    configureNext: noop,
    create: noop,
    Presets: {},
    Types: {},
    Properties: {},
  },
  Platform: mapsApp
    ? { ...Native.Platform, OS: 'ios', Version: 26, select: (o) => o.ios ?? o.native ?? o.default }
    : Native.Platform,
  ActivityIndicator: Native.ActivityIndicator || (() => <Native.Text>…</Native.Text>),
  NativeModules: Native.NativeModules || {},
  BackHandler: { addEventListener: () => ({ remove: noop }) },
  PlatformColor: (name) =>
    ({
      label: '#17191e',
      systemBackground: '#fff',
      secondaryLabel: '#555b67',
      secondarySystemBackground: '#f4f5fa',
    })[name] || '#1173ee',
  Appearance: { ...Native.Appearance, setColorScheme: noop },
  Linking: {
    ...Native.Linking,
    getInitialURL: async () => null,
    addEventListener: () => ({ remove: noop }),
    openURL: (url) => {
      if (/^https?:/.test(url)) window.open(url, '_blank', 'noopener');
    },
  },
  Alert: {
    alert: (title, message, actions) => {
      const ok = window.confirm([title, message].filter(Boolean).join('\n'));
      (ok
        ? actions?.findLast((a) => a.style !== 'cancel')
        : actions?.find((a) => a.style === 'cancel')
      )?.onPress?.();
    },
  },
};
if (PEACH && !mapsApp) {
  rn.Text = R.forwardRef(({ children, style, ...props }, ref) => (
    <Native.Text {...props} ref={ref} style={[style, children === 'TCGer' && { width: 72 }]}>
      {children}
    </Native.Text>
  ));
  rn.Pressable = R.forwardRef(({ style, accessibilityLabel, ...props }, ref) => {
    const adapt = (state) => {
      const flat = Native.StyleSheet.flatten(typeof style === 'function' ? style(state) : style) || {};
      const intrinsic = flat.minHeight === 44 && flat.paddingHorizontal === 14 && accessibilityLabel;
      return [
        flat,
        intrinsic && { width: Math.min(315, Math.max(90, accessibilityLabel.length * 8 + 44)), height: 44 },
        flat.flex === undefined && flat.width === undefined && flat.paddingVertical === 10 && { width: 100 },
      ];
    };
    return <Native.Pressable {...props} accessibilityLabel={accessibilityLabel} style={adapt} ref={ref} />;
  });
}
if (!mapsApp) {
  const Input = rn.TextInput;
  rn.TextInput = R.forwardRef((props, ref) => (
    <Input
      {...props}
      ref={ref}
      {...(props.secureTextEntry ||
      ['API address', 'Email', 'Username', 'Password'].includes(props.accessibilityLabel)
        ? { editable: false, placeholder: 'Disabled in comparison' }
        : {})}
    />
  ));
}
const svg = Object.fromEntries(
  [
    'Svg',
    'Polygon',
    'G',
    'Path',
    'Line',
    'Image',
    'Circle',
    'Defs',
    'Ellipse',
    'LinearGradient',
    'RadialGradient',
    'Rect',
    'Stop',
    'Text',
  ].map((name) => [name, PEACH ? () => null : name[0].toLowerCase() + name.slice(1)]),
);
const expo = {
  requireOptionalNativeModule: (name) => (name === 'PGMapsMapTabs' ? { available: true } : null),
  requireNativeView: (name) => (name === 'PGMapsMapTabs' ? MapTabs : () => null),
};
// Some chart packages import the default component as CommonJS while the
// mobile app uses named ESM components. Both imports must be renderable.
function Svg({ style, children, ...props }) {
  if (PEACH) return null;
  return (
    <svg {...props} style={Native.StyleSheet.flatten(style)}>
      {children}
    </svg>
  );
}
window.AppPathModules = {
  ...services,
  'lucide-react-native': lucide,
  react: R,
  'react/jsx-runtime': jsx,
  'react-native': rn,
  'react-native-safe-area-context': safeModule,
  'react-native-svg': Object.assign(Svg, svg, { __esModule: true, default: Svg, Svg }),
  expo,
  'expo/dom': { useDOMImperativeHandle: R.useImperativeHandle },
  'expo-glass-effect': { GlassView: Glass, GlassContainer: Native.View, isLiquidGlassAvailable: () => true },
  'expo-symbols': { SymbolView },
  '@expo/ui': ui,
  '@expo/dom-webview': { DomWebView: OnlineDocument },
  '@expo/ui/swift-ui': ui,
  '@expo/ui/swift-ui/modifiers': modifiers,
  '@maplibre/maplibre-react-native': maps,
};
if (!PEACH)
  window.mountMobile = (App) => {
    createRoot(document.getElementById('mobile')).render(<App />);
  };

if (!PEACH) {
  document.addEventListener(
    'pointermove',
    (e) => {
      const control = e.target.closest('[data-testid^=glass]');
      if (control) {
        const r = control.getBoundingClientRect();
        control.style.setProperty('--hot', (100 * (e.clientX - r.left)) / r.width + '%');
      }
    },
    { passive: true },
  );
}
import { installLenses } from './lens.js';
if (!PEACH && mapsApp) installLenses();
