// The reference phone uses the next larger text size. Give PGMaps' own map
// controls, legend and table the sizes that iOS gives them there. Their frames,
// line limits and alignment stay as authored, and the Device panel's text size
// still multiplies them.
import { readFileSync as read } from 'node:fs';

// React Native's scale for that size (`XL` in ../controls/settings.js).
const larger = 1.118;
const size = (points) => Math.round(points * larger * 4) / 4;

// Fail the build if a source upgrade moves an anchor.
function edit(source, changes) {
  for (const [from, to, count = 1] of changes) {
    if (source.split(from).length !== count + 1) throw Error('Check PGMaps text size for ' + from);
    source = source.replaceAll(from, () => to);
  }
  return source;
}

export function mapControlType(source) {
  return edit(
    source,
    [
      ['barTitle', 16, 17.75],
      ['barSub', 13, 14.5],
      ['actionText', 16, 17.75],
    ].map(([name, from, to]) => [`${name}: { fontSize: ${from},`, `${name}: { fontSize: ${to},`]),
  );
}

// The scale label uses tabular numerals and its own explicit line height.
const mapScale = (source) =>
  edit(source, [['label: { fontSize: 11, lineHeight: 13,', 'label: { fontSize: 12.25, lineHeight: 14,']]);

// Only the card on the map. The legend sheet is a list of its own.
export function mapLegend(source) {
  const start = source.indexOf('export function LegendGroup(');
  const end = source.indexOf('export function Legend(');
  if (start < 0 || end < start) throw Error('Check the PGMaps legend card');
  const card = edit(source.slice(start, end), [
    ['fontSize: 14,', `fontSize: ${size(14)},`, 2],
    ['fontSize: 13', `fontSize: ${size(13)}`, 2],
    ['fontSize: 12,', `fontSize: ${size(12)},`, 2],
    ['fontSize: 11,', `fontSize: ${size(11)},`],
  ]);
  // iOS fits a symbol to its frame, so the chevron is as wide as its size.
  return edit(source.slice(0, start) + card + source.slice(end), [
    ['            size={15}\n', '            size={15}\n            variant="fitted"\n'],
    ['          size={12}\n', '          size={12}\n          variant="fitted"\n'],
  ]);
}

export const resultGrid = (source) =>
  edit(source, [
    [
      'const { fontScale, height } = useWindowDimensions()',
      `const { fontScale: chosen, height } = useWindowDimensions()\n  const fontScale = chosen * ${larger}`,
    ],
    // Fixed-width figures widen the hyphen in some browser fonts. Only the
    // columns of numbers need them.
    [
      "value: { flex: 1, fontSize: 15, fontVariant: ['tabular-nums'] }",
      `value: { flex: 1, fontSize: ${size(15)} }`,
    ],
    [
      "textAlign: reason ? 'center' : numeric ? 'right' : 'left',",
      "textAlign: reason ? 'center' : numeric ? 'right' : 'left',\n                    fontVariant: numeric ? ['tabular-nums'] : undefined,",
    ],
    ["fontWeight: '600', fontSize: 14 }", `fontWeight: '600', fontSize: ${size(14)} }`],
    [
      "empty: { textAlign: 'center', margin: 30, fontSize: 16 }",
      `empty: { textAlign: 'center', margin: 30, fontSize: ${size(16)} }`,
    ],
  ]);

export function installPhoneType(build) {
  for (const [filter, change] of [
    [/\/apps\/mobile\/src\/components\/MapScale\.tsx$/, mapScale],
    [/\/apps\/mobile\/src\/maps\/Legend\.tsx$/, mapLegend],
    [/\/apps\/mobile\/src\/features\/map\/ResultGrid\.tsx$/, resultGrid],
  ])
    build.onLoad({ filter }, ({ path }) => ({ contents: change(read(path, 'utf8')), loader: 'tsx' }));
}
