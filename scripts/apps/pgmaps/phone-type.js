// Small differences between how iOS and a browser draw PGMaps' own text. The
// sizes are the app's: iOS 27.2 draws them as authored at the usual text size (L).
import { readFileSync as read } from 'node:fs';

// Fail the build if a source upgrade moves an anchor.
function edit(source, changes) {
  for (const [from, to, count = 1] of changes) {
    if (source.split(from).length !== count + 1) throw Error('Check PGMaps text size for ' + from);
    source = source.replaceAll(from, () => to);
  }
  return source;
}

// iOS fits a symbol to its frame, so the chevron is as wide as its size.
export const mapLegend = (source) =>
  edit(source, [
    ['            size={15}\n', '            size={15}\n            variant="fitted"\n'],
    ['          size={12}\n', '          size={12}\n          variant="fitted"\n'],
  ]);

export const resultGrid = (source) =>
  edit(source, [
    // Fixed-width figures widen the hyphen in some browser fonts. Only the
    // columns of numbers need them.
    [
      "value: { flex: 1, fontSize: 15, fontVariant: ['tabular-nums'] }",
      'value: { flex: 1, fontSize: 15 }',
    ],
    [
      "textAlign: reason ? 'center' : numeric ? 'right' : 'left',",
      "textAlign: reason ? 'center' : numeric ? 'right' : 'left',\n                    fontVariant: numeric ? ['tabular-nums'] : undefined,",
    ],
  ]);

export function installPhoneType(build) {
  for (const [filter, change] of [
    [/\/apps\/mobile\/src\/maps\/Legend\.tsx$/, mapLegend],
    [/\/apps\/mobile\/src\/features\/map\/ResultGrid\.tsx$/, resultGrid],
  ])
    build.onLoad({ filter }, ({ path }) => ({ contents: change(read(path, 'utf8')), loader: 'tsx' }));
}
