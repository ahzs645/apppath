// React Native equivalents for the Expo UI controls used by PGMaps Flight paths.
import { View, Text as Label, Pressable, ScrollView, Switch as Toggle } from 'react-native';
const ink = '#14243b',
  tint = '#1d61bd';
export const RNHostView = View;
export const Host = ScrollView;
export function Text({ children }) {
  return <Label style={{ fontSize: 15, color: ink, fontWeight: '600' }}>{children}</Label>;
}
export function FieldGroup({ children }) {
  return <View style={{ paddingHorizontal: 16, gap: 14, paddingBottom: 28 }}>{children}</View>;
}
FieldGroup.Section = ({ children, title }) => (
  <View style={{ padding: 15, backgroundColor: '#ffffff', borderRadius: 14, gap: 12 }}>
    {title ? <Text>{title}</Text> : null}
    {children}
  </View>
);
FieldGroup.SectionFooter = ({ children }) => <View style={{ paddingTop: 2 }}>{children}</View>;
const row = { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 32 };
export function Menu({ title, options, value, onChange }) {
  return (
    <Pressable accessibilityRole="button" onPress={() => onChange((value + 1) % options.length)} style={row}>
      <Label style={{ color: ink, fontSize: 14 }}>{title}</Label>
      <Label style={{ color: tint, fontSize: 14 }}>{options[value]} ›</Label>
    </Pressable>
  );
}
export function SegmentedPicker({ options, value, onChange }) {
  return (
    <View style={{ flexDirection: 'row', borderRadius: 10, padding: 3, backgroundColor: '#e6edf8' }}>
      {options.map((o) => (
        <Pressable
          key={o.value}
          accessibilityRole="button"
          onPress={() => onChange(o.value)}
          style={{
            flex: 1,
            paddingVertical: 9,
            borderRadius: 8,
            alignItems: 'center',
            backgroundColor: o.value === value ? tint : 'transparent',
          }}
        >
          <Label style={{ fontWeight: '600', fontSize: 15, color: o.value === value ? 'white' : ink }}>
            {o.label}
          </Label>
        </Pressable>
      ))}
    </View>
  );
}
export function Switch({ label, value, onValueChange }) {
  return (
    <View style={row}>
      <Label style={{ color: ink, fontSize: 14 }}>{label}</Label>
      <Toggle value={value} onValueChange={onValueChange} />
    </View>
  );
}
export function ListItem({ children, onPress }) {
  return (
    <Pressable onPress={onPress} style={row}>
      <Text>{children}</Text>
    </Pressable>
  );
}
export function Slider({ value, min, max, step, onValueChange }) {
  return (
    <View style={row}>
      {[-1, 1].map((d) => (
        <Pressable
          key={d}
          onPress={() => onValueChange(Math.min(max, Math.max(min, value + step * d)))}
          style={{ padding: 8 }}
        >
          <Text>{d > 0 ? '+' : '−'}</Text>
        </Pressable>
      ))}
    </View>
  );
}
