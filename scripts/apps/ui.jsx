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
// A native state handle keeps its identity across edits. PGMaps puts these
// handles in effect dependency arrays, including the effect that clears search.
function useNativeState(initial) {
  const [value, set] = useState(initial);
  const handle = useMemo(() => ({ get: () => handle.value, set, setValue: set }), []);
  handle.value = value;
  return handle;
}
const mod = (mods, name) => mods?.find((m) => m?.name === name)?.args[0];
const labelOf = (p) => p.accessibilityLabel || mod(p.modifiers, 'accessibilityLabel');
const inactive = (p) => p.disabled || mod(p.modifiers, 'disabled');
const part = (p) => (typeof p === 'string' || typeof p === 'number' ? <Text>{p}</Text> : p);
const group = ({ children, style, spacing, alignment }) => (
  <View style={[{ gap: spacing ?? 3, alignItems: alignment === 'center' ? 'center' : undefined }, style]}>
    {React.Children.map(children, part)}
  </View>
);
const row = (p) =>
  group({ ...p, style: [{ flexDirection: 'row', alignItems: 'center', flexShrink: 1 }, p.style] });
function button(props) {
  const { label, title, children, onPress, systemImage, modifiers, role, testID } = props;
  const iconOnly = mod(modifiers, 'labelStyle') === 'iconOnly' && systemImage;
  const caption = children ?? label ?? title ?? (role === 'close' ? 'Done' : '');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={labelOf(props) || label || (role === 'close' ? 'Close' : undefined)}
      testID={testID}
      disabled={inactive(props)}
      onPress={onPress}
      style={{
        minHeight: 38,
        padding: 8,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        opacity: inactive(props) ? 0.45 : 1,
      }}
    >
      {systemImage && <SymbolView name={systemImage} />}
      {!iconOnly &&
        (typeof caption === 'string' ? (
          <Text style={{ color: '#0069d9', fontSize: 16, flexShrink: 1 }}>{caption}</Text>
        ) : (
          React.Children.map(caption, part)
        ))}
    </Pressable>
  );
}
function ListItem(props) {
  const { leading, trailing, children, supportingText, onPress, onLongPress, testID } = props;
  const clickable = !!(onPress || onLongPress);
  const Item = clickable ? Pressable : View;
  const disabled = inactive(props);
  return (
    <Item
      testID={testID}
      accessibilityRole={clickable ? 'button' : undefined}
      accessibilityLabel={labelOf(props)}
      {...(clickable ? { onPress, onLongPress, disabled } : {})}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        minHeight: 40,
        paddingVertical: 5,
        gap: 10,
        opacity: disabled ? 0.5 : 1,
      }}
    >
      {part(leading)}
      <View style={{ flex: 1, gap: 3 }}>
        {typeof children === 'string' ? (
          <Text style={{ fontSize: 16 }}>{children}</Text>
        ) : (
          React.Children.map(children, part)
        )}
        {part(supportingText)}
      </View>
      {part(trailing)}
    </Item>
  );
}
// The OpenPeach RN renderer cannot consume the Modal host object as a
// React child. A screen-sized presenter keeps the same controls and events.
const Presenter = PEACH
  ? ({ children }) => (
      <View style={{ position: 'absolute', top: 0, left: 0, width: 402, height: 874, zIndex: 1000 }}>
        {children}
      </View>
    )
  : Modal;
function Sheet({ isPresented, onIsPresentedChange, onDismiss, children }) {
  const shown = React.useRef(false);
  React.useEffect(() => {
    if (!isPresented && shown.current) onDismiss?.();
    shown.current = !!isPresented;
  }, [isPresented]);
  if (!isPresented) return null;
  const close = () => {
    onIsPresentedChange?.(false);
  };
  return (
    <Presenter visible transparent onRequestClose={close}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable onPress={close} style={{ flex: 1 }} />
        <Glass
          style={{
            maxHeight: '90%',
            borderTopLeftRadius: 27,
            borderTopRightRadius: 27,
            paddingTop: 4,
            backgroundColor: '#f4f7faf5',
          }}
        >
          <Pressable accessibilityRole="button" accessibilityLabel="Dismiss sheet" onPress={close}>
            <Text style={{ alignSelf: 'center', fontSize: 24 }}>━</Text>
          </Pressable>
          <ScrollView contentContainerStyle={{ paddingBottom: 18 }}>{children}</ScrollView>
        </Glass>
      </View>
    </Presenter>
  );
}
const field = React.forwardRef((props, ref) => {
  const {
    value,
    text,
    placeholder,
    onValueChange,
    onChangeText,
    onTextChange,
    onFocusChange,
    testID,
    autoFocus,
  } = props;
  const input = React.useRef(null);
  React.useImperativeHandle(
    ref,
    () => ({
      focus: async () => input.current?.focus(),
      blur: async () => input.current?.blur(),
      clear: async () => input.current?.clear(),
    }),
    [],
  );
  return (
    <TextInput
      ref={input}
      testID={testID}
      autoFocus={autoFocus}
      onFocus={() => onFocusChange?.(true)}
      onBlur={() => onFocusChange?.(false)}
      accessibilityLabel={labelOf(props) || placeholder}
      style={{
        minHeight: 40,
        flexGrow: 1,
        flexShrink: 1,
        minWidth: 0,
        fontSize: 16,
        padding: 9,
        backgroundColor: '#e7e9ee',
        borderRadius: 11,
      }}
      value={value?.value ?? text?.value ?? value ?? text}
      placeholder={placeholder}
      maxLength={props.maxLength}
      multiline={props.multiline}
      editable={!inactive(props)}
      onChangeText={(s) => {
        value?.set?.(s);
        text?.set?.(s);
        onValueChange?.(s);
        onChangeText?.(s);
        onTextChange?.(s);
      }}
    />
  );
});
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
function Menu({
  children,
  label,
  title,
  systemImage,
  onPrimaryAction,
  testID,
  modifiers,
  accessibilityLabel,
}) {
  const [open, set] = useState(false);
  return (
    <>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={
          accessibilityLabel ||
          mod(modifiers, 'accessibilityLabel') ||
          (typeof label === 'string' ? label : undefined)
        }
        style={{
          minHeight: 36,
          justifyContent: 'center',
          paddingHorizontal: typeof label === 'string' ? 7 : 0,
          flexShrink: 1,
        }}
        onLongPress={() => set(true)}
        onPress={onPrimaryAction || (() => set(true))}
      >
        {systemImage && mod(modifiers, 'labelStyle') === 'iconOnly' ? (
          <SymbolView name={systemImage} />
        ) : label ? (
          part(label)
        ) : systemImage ? (
          <SymbolView name={systemImage} />
        ) : (
          part(title || '•••')
        )}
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
function Picker(props) {
  const { children, selectedValue, selection, onSelectionChange, onValueChange, modifiers, testID } = props;
  const choices = React.Children.toArray(children).map((c) => ({
    value: c.props.value ?? mod(c.props.modifiers, 'tag'),
    label: c.props.label ?? c.props.children,
  }));
  const selected = selection ?? selectedValue;
  const pick = onSelectionChange ?? onValueChange;
  if (mod(modifiers, 'pickerStyle') === 'segmented')
    return (
      <View
        testID={testID}
        style={{ flexDirection: 'row', padding: 3, borderRadius: 11, backgroundColor: '#e5e7eb' }}
      >
        {choices.map((o) => (
          <Pressable
            key={o.value}
            accessibilityRole="button"
            accessibilityState={{ selected: selected === o.value }}
            disabled={inactive(props)}
            onPress={() => pick(o.value)}
            style={{
              flex: 1,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: 8,
              paddingVertical: 8,
              backgroundColor: selected === o.value ? 'white' : 'transparent',
            }}
          >
            {part(o.label)}
          </Pressable>
        ))}
      </View>
    );
  return (
    <Menu
      testID={testID}
      accessibilityLabel={labelOf(props)}
      label={choices.find((c) => c.value === selected)?.label || labelOf(props)}
    >
      {choices.map((o) => (
        <ui.Button key={o.value} label={o.label} onPress={() => pick?.(o.value)} />
      ))}
    </Menu>
  );
}
function Stepper({ label, testID, value, min = 0, max = 100, step = 1, onValueChange, ...props }) {
  return (
    <View testID={testID} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
      <Text style={{ flex: 1 }}>{label || value}</Text>
      {[-1, 1].map((direction) => {
        const next = Math.max(min, Math.min(max, value + direction * step));
        return (
          <Pressable
            key={direction}
            accessibilityRole="button"
            disabled={inactive(props) || next === value}
            accessibilityLabel={(direction < 0 ? 'Decrease ' : 'Increase ') + (label || 'value')}
            onPress={() => onValueChange(next)}
            style={{
              backgroundColor: '#e7e9ee',
              padding: 10,
              borderRadius: 10,
              opacity: next === value ? 0.4 : 1,
            }}
          >
            <Text style={{ fontSize: 18 }}>{direction < 0 ? '−' : '+'}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
function Slider(props) {
  const { min = 0, max = 1, step = 'any', testID, value, onValueChange } = props;
  const label = labelOf(props) || testID?.replaceAll('-', ' ') || 'Value';
  if (PEACH)
    return (
      <Stepper {...props} label={label + ' ' + value} step={step === 'any' ? (max - min) / 100 : step} />
    );
  return (
    <input
      type="range"
      data-testid={testID}
      aria-label={label}
      min={min}
      max={max}
      step={step}
      value={value}
      disabled={inactive(props)}
      onChange={(e) => onValueChange(e.target.valueAsNumber)}
      style={{ width: '100%', margin: 0, height: 36, accentColor: '#007aff' }}
    />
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
  const body = parts.find((p) => p.type !== ui.Toolbar.Content);
  const controls = parts.find((p) => p.type === ui.Toolbar.Content);
  // The Form can be inside a VStack when search is open.
  const forms = [body, ...React.Children.toArray(body?.props?.children)].filter(React.isValidElement);
  const form = forms.find((c) => mod(c.props.modifiers, 'navigationTitle'));
  const name = mod(form?.props.modifiers, 'navigationTitle');
  const search = form?.props.modifiers?.find((m) => m?.name === 'searchable')?.args;
  const custom = React.Children.toArray(controls?.props.children).some(
    (p) => p.props?.placement === 'principal',
  );
  return (
    <View style={{ flex: 1, paddingTop: PEACH ? 52 : 9, backgroundColor: '#f3f4f8' }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: 12,
          gap: 6,
          justifyContent: 'space-between',
        }}
      >
        {!!name && !custom && <Text style={{ fontSize: 22, fontWeight: '700', flexShrink: 1 }}>{name}</Text>}
        {controls}
      </View>
      {search && (
        <View style={{ paddingHorizontal: 14, paddingVertical: 6 }}>
          <ui.TextField text={search[0]} placeholder={search[1].prompt} onTextChange={search[1].onChange} />
        </View>
      )}
      <ScrollView contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 115 }}>{body}</ScrollView>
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
  Text: ({ textStyle, style, children, ...props }) => (
    <Text
      style={[{ flexShrink: 1 }, textStyle, style]}
      numberOfLines={props.numberOfLines ?? mod(props.modifiers, 'lineLimit')}
    >
      {children}
    </Text>
  ),
  TextInput: field,
  Switch: ({ label, ...props }) =>
    label ? (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 42 }}>
        <Text style={{ fontSize: 16, flex: 1 }}>{label}</Text>
        <Switch accessibilityLabel={label} {...props} />
      </View>
    ) : (
      <Switch {...props} />
    ),
  ScrollView,
  Host: group,
  Spacer: () => <View style={{ flex: 1 }} />,
  // A native grid waits for a nonzero host measurement before mounting its
  // virtualized rows. A nested ScrollView has no intrinsic height to offer.
  RNHostView: ({ children, matchContents, onLayout, style }) => (
    <View onLayout={onLayout} style={[!matchContents && onLayout && { height: 460 }, style]}>
      {children}
    </View>
  ),
  Button: button,
  BottomSheet: Sheet,
  Group: group,
  Form: slot({ Section: section }),
  VStack: group,
  HStack: row,
  ListItem: Object.assign(ListItem, { Title: Text, Subtitle: Text, Leading: group, Trailing: group }),
  TabView: slot({ Tab: group }),
  Toolbar: Object.assign(Toolbar, {
    Content: (p) => row({ ...p, style: { justifyContent: 'flex-end', flexWrap: 'wrap', flexShrink: 1 } }),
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
  Slider,
  Stepper,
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
