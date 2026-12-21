import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TextInput,
  Switch,
  Pressable,
  ActivityIndicator,
  Modal,
} from 'react-native-web';
import { SymbolView } from './icons.jsx';
export function Glass({ style, children, tintColor, glassEffectStyle }) {
  return (
    <View
      testID={glassEffectStyle === 'clear' ? 'glass-clear' : 'glass'}
      style={[{ backgroundColor: tintColor || (PEACH ? 'rgba(250,252,255,.84)' : 'transparent') }, style]}
    >
      {children}
    </View>
  );
}
export function MapTabs({ tabs, selectedTab, onSelectionChange }) {
  return (
    <View
      testID="glass-tabs"
      style={{
        position: 'absolute',
        bottom: 17,
        left: 14,
        right: 14,
        flexDirection: 'row',
        padding: 5,
        borderRadius: 35,
        backgroundColor: 'rgba(252,253,255,.76)',
      }}
    >
      {tabs.map((t) => (
        <Pressable
          key={t.id}
          accessibilityLabel={t.title}
          accessibilityState={{ selected: selectedTab === t.id }}
          testID={selectedTab === t.id ? 'current-' + t.id : 'tab-' + t.id}
          accessibilityRole="button"
          onPress={() => onSelectionChange({ nativeEvent: { tab: t.id } })}
          style={{
            alignItems: 'center',
            padding: 7,
            flex: 1,
            borderRadius: 30,
            backgroundColor: selectedTab === t.id ? '#1677ed22' : 'transparent',
          }}
        >
          <SymbolView name={t.ios} size={21} tintColor={selectedTab === t.id ? '#0674fa' : '#26303b'} />
          <Text
            style={{ fontSize: 12, color: selectedTab === t.id ? '#056ada' : '#26303b', fontWeight: '600' }}
          >
            {t.title}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
function useNativeState(initial) {
  const [value, set] = useState(initial);
  return useMemo(() => ({ value, get: () => value, set, setValue: set }), [value]);
}
const part = (p) => (typeof p === 'string' || typeof p === 'number' ? <Text>{p}</Text> : p);
const group = ({ children, style, spacing }) => (
  <View style={[{ gap: spacing ?? 3 }, style]}>{React.Children.map(children, part)}</View>
);
const row = (p) => group({ ...p, style: [{ flexDirection: 'row', alignItems: 'center' }, p.style] });
const button = ({ label, title, children, onPress, systemImage, disabled, modifiers = [] }) => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel={modifiers.find((m) => m?.name === 'accessibilityLabel')?.args[0]}
    disabled={disabled}
    onPress={onPress}
    style={{ padding: 8, flexDirection: 'row', alignItems: 'center', gap: 5 }}
  >
    {systemImage && <SymbolView name={systemImage} />}
    {React.Children.map(children ?? label ?? title, part)}
  </Pressable>
);
function Sheet({ isPresented, onIsPresentedChange, onDismiss, children }) {
  if (!isPresented) return null;
  const close = () => {
    onIsPresentedChange?.(false);
    onDismiss?.();
  };
  return (
    <Modal visible transparent onRequestClose={close}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable onPress={close} style={{ flex: 1 }} />
        <Glass style={{ maxHeight: 720, borderRadius: 27, padding: 15, backgroundColor: '#f4f7faf5' }}>
          <Pressable onPress={close}>
            <Text style={{ alignSelf: 'center', fontSize: 24 }}>━</Text>
          </Pressable>
          <ScrollView>{children}</ScrollView>
        </Glass>
      </View>
    </Modal>
  );
}
function field({ value, text, placeholder, onValueChange, onChangeText, ...p }) {
  return (
    <TextInput
      style={{ minHeight: 36, padding: 8 }}
      value={value?.value ?? text?.value ?? value ?? text}
      placeholder={placeholder}
      onChangeText={(s) => {
        value?.set?.(s);
        text?.set?.(s);
        onValueChange?.(s);
        onChangeText?.(s);
      }}
    />
  );
}
function Popover({ children, isPresented, onIsPresentedChange }) {
  const [trigger, content] = React.Children.toArray(children);
  return (
    <>
      {trigger}
      <Sheet isPresented={isPresented} onIsPresentedChange={onIsPresentedChange}>
        {content}
      </Sheet>
    </>
  );
}
function Menu({ children, label, title, systemImage, onPrimaryAction, testID }) {
  const [open, set] = useState(false);
  return (
    <>
      <Pressable testID={testID} onLongPress={() => set(true)} onPress={onPrimaryAction || (() => set(true))}>
        {label ? part(label) : systemImage ? <SymbolView name={systemImage} /> : part(title || '•••')}
      </Pressable>
      <Sheet isPresented={open} onIsPresentedChange={set}>
        <Pressable onPress={() => set(false)}>
          {React.Children.map(children, (c) =>
            c?.props?.onPress
              ? React.cloneElement(c, {
                  onPress: () => {
                    set(false);
                    c.props.onPress();
                  },
                })
              : c,
          )}
        </Pressable>
      </Sheet>
    </>
  );
}
function Picker({ children, onValueChange, selectedValue, accessibilityLabel }) {
  const opts = React.Children.toArray(children);
  return (
    <Menu label={opts.find((c) => c.props.value === selectedValue)?.props.label || accessibilityLabel}>
      {opts.map((c) => React.cloneElement(c, { onPress: () => onValueChange?.(c.props.value) }))}
    </Menu>
  );
}
function NavigationStack({ path = [], onPathChange, children }) {
  const parts = React.Children.toArray(children);
  if (!path.length)
    return <View style={{ flex: 1 }}>{parts.filter((p) => p.type !== ui.NavigationDestination)}</View>;
  const dest = parts.find((p) => p.props.value === path.at(-1));
  return (
    <View style={{ flex: 1 }}>
      <Pressable
        accessibilityRole="button"
        onPress={() => onPathChange(path.slice(0, -1))}
        style={{ padding: 12 }}
      >
        <Text style={{ color: '#007aff', fontSize: 17 }}>‹ Back</Text>
      </Pressable>
      {dest?.props.children}
    </View>
  );
}
function Toolbar({ children }) {
  const parts = React.Children.toArray(children);
  return (
    <View style={{ flex: 1, paddingTop: PEACH ? 52 : 12, backgroundColor: '#f3f4f8' }}>
      {parts.find((p) => p.type === ui.Toolbar.Content)}
      <ScrollView contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 125 }}>
        {parts.filter((p) => p.type !== ui.Toolbar.Content)}
      </ScrollView>
    </View>
  );
}
function section({ children, title, header, footer }) {
  return (
    <View style={{ marginVertical: 6, gap: 5 }}>
      {part(header ?? title)}
      <View style={{ backgroundColor: 'white', borderRadius: 18, padding: 12, gap: 9 }}>
        {React.Children.map(children, part)}
      </View>
      {part(footer)}
    </View>
  );
}
const slot = (extras = {}) => Object.assign((p) => group(p), extras);
export const ui = {
  Column: group,
  FieldGroup: slot({ Section: section, SectionFooter: group, Title: Text }),
  Row: row,
  Text,
  TextInput: field,
  Switch,
  ScrollView,
  Host: group,
  Spacer: () => <View style={{ flex: 1 }} />,
  RNHostView: group,
  Button: button,
  BottomSheet: Sheet,
  Group: group,
  Form: slot({ Section: section }),
  VStack: group,
  HStack: row,
  ListItem: slot({ Title: Text, Subtitle: Text, Leading: group, Trailing: group }),
  TabView: slot({ Tab: group }),
  Toolbar: Object.assign(Toolbar, {
    Content: (p) =>
      row({ ...p, style: { paddingHorizontal: 12, justifyContent: 'space-between', flexWrap: 'wrap' } }),
  }),
  ToolbarItem: group,
  NavigationStack,
  NavigationDestination: ({ isPresented, children }) => (isPresented ? children : null),
  Menu,
  Popover: Object.assign(Popover, { Trigger: group, Content: group }),
  Collapsible: group,
  TextField: field,
  Image: ({ systemName }) => <SymbolView name={systemName} />,
  Divider: () => <View style={{ height: 1, backgroundColor: '#ddd' }} />,
  Picker: Object.assign(Picker, { Item: button }),
  ProgressView: ActivityIndicator || (() => <Text>…</Text>),
  Slider: () => null,
  Stepper: button,
  useNativeState,
};
const factory = new Proxy(
  {},
  {
    get:
      (_, name) =>
      (...args) => ({ name, args }),
  },
);
export const modifiers = new Proxy(
  { Animation: factory, shapes: factory },
  { get: (o, k) => o[k] ?? factory[k] },
);
