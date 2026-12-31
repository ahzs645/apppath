globalThis.process ??= { env: { NODE_ENV: 'production' } };
import React, * as R from 'react';
import * as jsx from 'react/jsx-runtime';
import * as Native from 'react-native-web';
import { createRoot } from 'react-dom/client';
import { AppScrollView, AppAnimatedScrollView } from './controls/scroll.jsx';
import { presentAlert } from './controls/alert.js';
import { createOpenURL } from './controls/linking.js';
import { withCreditMotion } from './controls/credit-motion.js';
import { isolateWidget, useDOMWindow } from './controls/dom.jsx';
import { platformColor } from './controls/native/colors.js';
import { prepareSQLite, services } from './services.js';
import { files } from './memory-files.js';
import { withCamera } from './system/camera-part.jsx';
import { ui, modifiers, Glass, MapTabs } from './ui.jsx';
import { lucide, SymbolView } from './icons.jsx';
import { maps } from './maps.jsx';
import { findTerrainHandle, terrainBridge } from './pgmaps/terrain.js';
import { MapExportPreview } from './pgmaps/lab-preview.jsx';
import { RideControl } from './pgmaps/ride-controls.tsx';
const noop = () => {};
const safe = window.appPathSafeArea ?? { top: PEACH ? 54 : 10, bottom: PEACH ? 28 : 12, left: 0, right: 0 },
  frame = { x: 0, y: 0, width: window.innerWidth || 402, height: window.innerHeight || 874 };
function subscribeInsets(update){
  window.addEventListener('apppath-insets',update);
  return ()=>window.removeEventListener('apppath-insets',update);
}
function useSafeAreaInsets(){
  if(PEACH)return safe;
  return R.useSyncExternalStore(subscribeInsets,()=>window.appPathSafeArea??safe);
}
function useSafeAreaFrame(){
  if(PEACH)return frame;
  const {width,height}=Native.useWindowDimensions();
  return R.useMemo(()=>({x:0,y:0,width,height}),[width,height]);
}
const safeModule = {
  initialWindowMetrics: { frame, insets: safe },
  useSafeAreaFrame,
  useSafeAreaInsets,
  SafeAreaView: ({ edges = ['top', 'bottom'], style, ...props }) => {
    const safe=useSafeAreaInsets();
    return (
    <Native.View
      {...props}
      style={[
        style,
        edges.includes('top') && { paddingTop: safe.top + 4 },
        edges.includes('bottom') && { paddingBottom: safe.bottom },
      ]}
    />
  );},
  SafeAreaProvider: ({ children, onLayout }) => (
    <Native.View style={{ flex: 1 }} onLayout={onLayout}>
      {children}
    </Native.View>
  ),
};
// Only the UIKit page has one.
const { NativeText = Native.Text } = Native;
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
// iOS scales text with the reader's setting. React Native reports the scale
// with the window's size.
const phone = PEACH ? undefined : window.AppPathDevice?.settings;
const withScale = (size) => (phone ? { ...size, fontScale: phone.fontScale() } : size);
function useWindowDimensions() {
  R.useSyncExternalStore(phone?.subscribe ?? (() => noop), phone?.fontScale ?? (() => 1));
  return withScale(Native.useWindowDimensions());
}
const iOS = '27.2';
const rn = {
  ...Native,
  ...(phone && {
    useWindowDimensions,
    Dimensions: Object.assign(Object.create(Native.Dimensions), {
      get: (name) => withScale(Native.Dimensions.get(name)),
    }),
    PixelRatio: class extends Native.PixelRatio {
      static getFontScale = phone.fontScale;
    },
  }),
  ...(!PEACH && mapsApp && { findNodeHandle: findTerrainHandle, Text: NativeText }),
  // An iPhone draws a hairline a third of a point wide. A browser rounds this
  // one up to a single pixel of the screen.
  ...(!PEACH && mapsApp && {
    StyleSheet: Object.assign(Object.create(Native.StyleSheet), { hairlineWidth: 0.5 }),
  }),
  useColorScheme: !PEACH && document.documentElement.dataset.storeView
    ? ()=>document.documentElement.dataset.appearance : Native.useColorScheme,
  ScrollView: PEACH ? Native.ScrollView : AppScrollView,
  ...(!PEACH && mapsApp && { Animated: { ...Native.Animated, ScrollView: AppAnimatedScrollView } }),
  LayoutAnimation: Native.LayoutAnimation || {
    configureNext: noop,
    create: noop,
    Presets: {},
    Types: {},
    Properties: {},
  },
  Platform: mapsApp
    ? {
        ...Native.Platform,
        OS: 'ios',
        Version: iOS,
        isPad: false,
        isTV: false,
        isVision: false,
        constants: {
          systemName: 'iOS',
          osVersion: iOS,
          interfaceIdiom: 'phone',
          isMacCatalyst: false,
          isTesting: false,
          forceTouchAvailable: false,
          reactNativeVersion: { major: 0, minor: 88, patch: 2 },
        },
        select: (o) => o.ios ?? o.native ?? o.default,
      }
    : Native.Platform,
  ActivityIndicator: Native.ActivityIndicator || (() => <Native.Text>…</Native.Text>),
  NativeModules: Native.NativeModules || {},
  // React Native Web has none of these.
  useAnimatedValue: (start) => R.useState(() => new Native.Animated.Value(start))[0],
  useAnimatedValueXY: (start) => R.useState(() => new Native.Animated.ValueXY(start))[0],
  BackHandler: { addEventListener: () => ({ remove: noop }) },
  PlatformColor: (...names) => platformColor(isDark(), ...names),
  DynamicColorIOS: ({ light, dark }) => (isDark() ? dark : light),
  Appearance: { ...Native.Appearance, setColorScheme: noop },
  Linking: {
    ...Native.Linking,
    getInitialURL: async () => null,
    // The Device panel opens a link as Safari or Messages would.
    addEventListener(type, listener) {
      if (type !== 'url') return { remove: noop };
      const open = (event) => listener({ url: event.detail });
      window.addEventListener('apppath-link', open);
      return { remove: () => window.removeEventListener('apppath-link', open) };
    },
    openURL: createOpenURL(window),
  },
  Alert: {
    alert: !PEACH && mapsApp && window.AppPathDevice && typeof globalThis.HTMLDialogElement?.prototype?.showModal==='function'
      ? presentAlert : (title, message, actions) => {
      const ok = window.confirm([title, message].filter(Boolean).join('\n'));
      (ok
        ? actions?.findLast((a) => a.style !== 'cancel')
        : actions?.find((a) => a.style === 'cancel')
      )?.onPress?.();
    },
  },
};
if (!PEACH && mapsApp) rn.LayoutAnimation = withCreditMotion(rn.LayoutAnimation);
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
const nativeViews = new Map([['PGMapsMapTabs', MapTabs]]);
if (!PEACH && mapsApp && !location.pathname.includes('pgmaps-store') && !document.documentElement.dataset.storeView)
  nativeViews.set('PGMapsRideButton', RideControl);
const expo = {
  requireOptionalNativeModule: (name) => (nativeViews.has(name) ? { available: true } : null),
  requireNativeView: (name) => nativeViews.get(name) ?? (() => null),
};
// Some chart packages import the default component as CommonJS while the
// mobile app uses named ESM components. Both imports must be renderable.
function Svg({ style, children, accessibilityLabel, testID, ...props }) {
  if (PEACH) return null;
  return (
    <svg
      aria-label={accessibilityLabel}
      role={accessibilityLabel ? 'img' : undefined}
      data-testid={testID}
      fontFamily="var(--app-font, -apple-system, system-ui, sans-serif)"
      {...props}
      style={Native.StyleSheet.flatten(style)}
    >
      {children}
    </svg>
  );
}
// RN Web understands aria-hidden, including on Animated.View. PGMaps
// mounts its library tabs while a map is open and marks them as hidden
// using iOS props. Translate those props without wrapping native views
// (their refs are used to resize, animate and scroll the original node).
function nativeVisibility(render) {
  return (type, props, key) => {
    if (props?.['aria-hidden'] == null &&
        (props?.accessibilityElementsHidden || props?.importantForAccessibility === 'no-hide-descendants')) {
      // A warm page must also leave the tab order. Captions and
      // decorative wrappers can be aria-hidden while still accepting taps.
      props = { ...props, 'aria-hidden': true,
        ...(props.pointerEvents === 'none' ? { inert:true } : {}) };
    }
    return render(type, props, key);
  };
}
// A story or a full-screen page can request a different status-bar style
// from the map behind it. Ignore pages PGMaps is keeping warm offscreen.
function StatusBar({style='auto',hidden=false}){
  if(PEACH || !window.appPathSafeArea)return null;
  R.useLayoutEffect(()=>{
    function refresh(){
      const top=Array.from(document.querySelectorAll('[data-ios-status]')).filter(el=>!el.closest('[aria-hidden=true]')).at(-1);
      const mode=top?.dataset.iosStatus||'auto';
      if(document.documentElement.dataset.statusStyle!==mode)
        document.documentElement.dataset.statusStyle=mode;
    }
    const observer=new MutationObserver(refresh);
    observer.observe(document.getElementById('mobile')||document.body,{subtree:true,attributes:true,attributeFilter:['aria-hidden']});
    refresh();
    return ()=>{observer.disconnect();queueMicrotask(refresh)};
  },[style,hidden]);
  return <span hidden data-ios-status={hidden?'hidden':style}/>;
}
// The bundles name the place in the source of each element. Remember it by
// the element's props, which React keeps on the fibre behind a DOM node.
const places = new WeakMap();
const render = !PEACH && mapsApp
  ? { ...jsx, jsx: nativeVisibility(jsx.jsx), jsxs: nativeVisibility(jsx.jsxs) }
  : jsx;
function jsxDEV(type, props, key, many, place) {
  const element = (many ? render.jsxs : render.jsx)(type, props, key);
  if (place && element?.props) places.set(element.props, place);
  return element;
}
// The elements around a DOM node, nearest first.
if (!PEACH)
  window.appPathSource = (node) => {
    const key = Object.keys(node).find((name) => name.startsWith('__reactFiber$'));
    const found = [];
    for (let fibre = node[key]; fibre; fibre = fibre.return) {
      const place = fibre.memoizedProps && places.get(fibre.memoizedProps);
      if (place && found.at(-1)?.place !== place) found.push({ place, node: fibre.stateNode });
    }
    return found.map(({ place, node }) => ({ place, node: node instanceof Element ? node : null }));
  };
// Each component on the screen: where it is used, where its own code starts
// and the boxes of its elements.
if (!PEACH)
  window.appPathParts = () => {
    const root = document.getElementById('mobile');
    const key = Object.keys(root).find((name) => name.startsWith('__reactContainer$'));
    const placeOf = (fibre) => fibre?.memoizedProps && places.get(fibre.memoizedProps);
    const found = [];
    const elements = (fibre) => {
      if (fibre.stateNode instanceof Element) return [fibre.stateNode];
      const list = [];
      for (let child = fibre.child; child; child = child.sibling) list.push(...elements(child));
      return list;
    };
    const stack = [root[key]?.stateNode?.current || root[key]];
    while (stack.length) {
      const fibre = stack.pop();
      if (!fibre) continue;
      if (fibre.sibling) stack.push(fibre.sibling);
      // Pages that are kept behind the front one do not count.
      if (fibre.stateNode instanceof Element && fibre.stateNode.closest('[aria-hidden=true],[inert],[hidden]')) continue;
      if (fibre.child) stack.push(fibre.child);
      const used = typeof fibre.type !== 'string' && placeOf(fibre);
      if (!used) continue;
      // The first element of its own code. One of React Native has none.
      let inner = fibre.child;
      while (inner && !placeOf(inner) && !(inner.stateNode instanceof Element)) inner = inner.child;
      const body = placeOf(inner);
      if (!body || body === used) continue;
      const boxes = elements(fibre)
        .filter((el) => el.checkVisibility({ visibilityProperty: true }))
        .map((el) => el.getBoundingClientRect())
        .filter(({ width, height }) => width > 1 && height > 1)
        .map(({ x, y, width, height }) => [x, y, width, height]);
      if (boxes.length) found.push({ used, body, boxes });
    }
    return found;
  };
window.AppPathModules = {
  ...withCamera(services, files),
  'expo-status-bar': { StatusBar },
  'lucide-react-native': lucide,
  react: R,
  'react/jsx-runtime': render,
  'react/jsx-dev-runtime': { Fragment: jsx.Fragment, jsxDEV },
  'react-native': rn,
  'react-native-safe-area-context': safeModule,
  'react-native-svg': Object.assign(Svg, svg, { __esModule: true, default: Svg, Svg }),
  expo,
  'expo/dom': { isolateWidget, useDOMWindow, useDOMImperativeHandle: R.useImperativeHandle },
  'expo-glass-effect': { GlassView: Glass, GlassContainer: Native.View, isLiquidGlassAvailable: () => true },
  'expo-symbols': { SymbolView },
  '@expo/ui': ui,
  '@expo/dom-webview': { DomWebView: OnlineDocument },
  '@expo/ui/swift-ui': ui,
  '@expo/ui/swift-ui/modifiers': modifiers,
  '@maplibre/maplibre-react-native': maps,
  'apppath-map-terrain': { nativeMapData: PEACH ? null : terrainBridge },
  'apppath-map-export': { MapExportPreview: !PEACH && mapsApp ? MapExportPreview : null },
};
if (!PEACH)
  window.mountMobile = (App) => {
    // React Native turns `start` and `end` around with the language.
    const { lang, dir } = document.documentElement;
    const turned = dir === 'rtl';
    if (turned) Object.assign(Native.I18nManager, { isRTL: true, getConstants: () => ({ isRTL: true, doLeftAndRightSwapInRTL: true }) });
    const app = turned ? <Native.View dir="rtl" lang={lang} style={{ flex: 1 }}><App /></Native.View> : <App />;
    const mount=()=>createRoot(document.getElementById('mobile')).render(app);
    // Only the map app loads SQL.js. A failed database load must still
    // allow React to display the app's own error or offline state.
    if (typeof window.initSqlJs === 'function') return prepareSQLite().then(mount,mount);
    mount();
  };

function isDark() {return !PEACH && document.documentElement.dataset.appearance==='dark';}
if (!PEACH && !window.AppPathDevice) {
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
if (!PEACH && mapsApp && !window.AppPathDevice) installLenses();
