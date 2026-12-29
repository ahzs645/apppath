// Bring the current PGMaps outdoor camera, named buildings and path
// switch to the existing Field catalogue. Keep the release unchanged.
import { readFileSync as read } from 'node:fs';
import { join } from 'node:path';

export function campusAliases(host, reader) {
  const dir = join(reader, 'src/pages/dev-indoor-maps');
  return {
    'apppath-campus-location': join(host, 'pgmaps/locate.js'),
    'apppath-campus-labels': join(dir, 'campusLabels.ts'),
    'apppath-campus-marks': join(dir, 'campusMarks.ts'),
    'apppath-campus-ground': join(host, 'pgmaps/campus-ground.tsx'),
    'apppath-campus-drawing': join(reader, 'apps/mobile/src/indoor/grounds.ts'),
    'apppath-campus-look': join(dir, 'groundLook.ts'),
    'apppath-campus-tones': join(dir, 'groundTones.ts'),
  };
}

// Fail the build if a source upgrade moves an anchor.
function once(source, token) {
  const at = source.indexOf(token);
  if (at < 0 || source.indexOf(token, at + 1) >= 0) throw Error('Check PGMaps campus source for ' + token);
  return at;
}
function replace(source, token, value) {
  once(source, token);
  return source.replace(token, () => value);
}
function section(source, start, end) {
  const a = once(source, start),
    b = once(source, end);
  if (a >= b) throw Error('Check PGMaps campus section ' + start);
  return source.slice(a, b);
}

export function outdoorPaths(source) {
  const anchor = '  const [slopes, showSlopes] = useState(false)';
  return replace(
    replace(source, anchor, anchor + '\n  const [outdoorPaths, showOutdoorPaths] = useState(false)'),
    '    setSlopes: (enabled:',
    '    outdoorPaths,\n    showOutdoorPaths,\n    setSlopes: (enabled:',
  );
}

// The reference phone uses the next larger text size. Keep the authored
// control and symbol frames, line limits and disclosure alignment. The
// scale label uses tabular numerals and its own explicit line height.
export function mapControlType(source) {
  for (const [name, from, to] of [
    ['barTitle', 16, 17.75],
    ['barSub', 13, 14.5],
    ['actionText', 16, 17.75],
  ]) {
    const style = name + ': { fontSize: ';
    source = replace(source, style + from + ',', style + to + ',');
  }
  return source;
}

function indoorScreen(source) {
  const hook = '  const sheetOpen = !!c.panel';
  const probe = '  const legend =';
  const edit = (from, to) => {
    source = replace(source, from, to);
  };
  // Use one explicit location request on a foreground campus view only.
  // The Expo stub and app-wide position state stay untouched.
  edit(
    hook,
    hook +
      '\n  const locate=useCampusLocation(campus && shell.active && !sheetOpen && !!data && !c.failure,c.reset+c.reframe,shell.centre,CampusAlert.alert)',
  );
  edit('{campus && shell.fix ? (', '{campus ? (');
  edit("name: { fontSize: 16, fontWeight: '600' }", "name: { fontSize: 17.75, fontWeight: '600' }");
  edit('onPress={() => shell.fix && shell.centre(shell.fix.lon, shell.fix.lat)}', 'onPress={locate}');
  edit(probe, '  const paths = c.outdoorPaths || !!grades || (!!to && !levelOf(to))\n' + probe);
  edit("!(grades && entry.id === 'path')", "!(entry.id === 'path' && (grades || !paths))");
  edit("!(trip && entry.id === 'approach')", "!(entry.id === 'approach' && (trip || !paths))");
  edit('      grades,\n      trip,', '      grades,\n      paths,\n      trip,');
  edit('    grades,\n    trip,', '    grades,\n    paths,\n    trip,');
  // Reserve the initial two control rows and footer in the overview. The
  // legend occupies a corner. Use measured space for routes and rooms.
  edit(
    '      top: Math.min(header + 24,',
    '      top: Math.min((campus && !trip && !target ? insets.top + 100 : header) + 24,',
  );
  edit(
    '      bottom: Math.min(footer + 40,',
    '      bottom: Math.min((campus && !trip && !target ? above + 76 : footer) + 40,',
  );
  edit(
    '[header, footer, height, insets.left, insets.right, sideWidth]',
    '[header, footer, height, insets.top, insets.left, insets.right, sideWidth, above, campus, trip, target]',
  );
  return (
    "import {Alert as CampusAlert} from 'react-native'\nimport {useCampusLocation} from 'apppath-campus-location'\nimport {levelOf} from './model'\n" +
    source
  );
}

function campusLayers(source, next) {
  const edit = (from, to) => {
    source = replace(source, from, to);
  };
  edit(
    "import { onScreen, spreadNumbers } from '@/pages/dev-indoor-maps/campusLabels'",
    `import { buildingLabel, buildingNames, onScreen, placeNumbers } from 'apppath-campus-labels'
import { markKinds, OUTDOOR_ZOOM } from 'apppath-campus-marks'
import { CampusGround, useCampusGround } from 'apppath-campus-ground'
import { StyleSheet } from 'react-native'
import { SymbolView } from 'expo-symbols'
import { ROW_ICONS } from '../components/native/RowIcon'
import { drawingAppearance } from '@/pages/dev-indoor-maps/presentation'
const noExtraMarks = []`,
  );
  // Copy the upstream renderer including text, badge colours, tap actions,
  // collision rules, and camera subscriptions. The older visitor file has
  // no mark layer, so pass an empty list of competing landmarks.
  const markers = (code) => section(code, 'type CameraView =', 'function Endpoint(');
  edit(markers(source), markers(next));
  edit(
    '<BuildingNumbers buildings={data.buildings}',
    '<BuildingNumbers dark={dark} marks={noExtraMarks} buildings={data.buildings}',
  );
  // Both maps use 512px projection units. GL JS takes zoom directly, even
  // during a pitch change, so no native altitude adjustment is required.
  const framed = section(next, '    const framed =', '    if (!points?.length) {');
  edit(
    '    if (!points?.length) {',
    replace(framed, 'zoom: zoomTo(zoom)', 'zoom') + '    if (!points?.length) {',
  );
  edit('bounds: campusBounds, easing:', ' ...framed(campusBounds, 13, 20), easing:');

  edit(
    '  if (!data) return null',
    '  const ground = useCampusGround(!!data)\n  if (!data) return null',
  );
  edit(
    '      <GeoJSONSource\n        id="campus"',
    '      <CampusGround ground={ground} dark={dark} palette={palette}/>\n      <GeoJSONSource\n        id="campus"',
  );
  edit('id="campus-roads"', `id="campus-roads" layout={{ visibility: ground ? 'none' : 'visible' }}`);
  edit("'fill-opacity': 0.8,", "'fill-opacity': ground ? 1 : 0.8,");
  edit('  visible: boolean', '  paths: boolean\n  visible: boolean');
  // The native source press bubbles to FieldMap. GL JS dispatches once.
  // Leave the building fill in place, but let FieldMap pass taps through
  // to PGMaps' floor hit tester while its WebGL drawing covers the fill.
  const outdoorPress = 'onPress={({ nativeEvent: { features, lngLat } }) => {';
  edit(outdoorPress, outdoorPress.replace('onPress={', 'onPress={mesh ? undefined : '));
  edit('          if (floor) return', '          if (floor || !overlay.paths) return');
  edit('visibility: !floor && !trip ?', 'visibility: overlay.paths && !floor && !trip ?');
  edit(
    'id="campus-path-targets"',
    `id="campus-path-targets" layout={{ visibility: overlay.paths ? 'visible' : 'none' }}`,
  );
  edit(
    "layout={{ 'line-join': 'round', 'line-cap': 'round' }}",
    "layout={{ visibility: overlay.paths ? 'visible' : 'none', 'line-join': 'round', 'line-cap': 'round' }}",
  );
  return source;
}

export function installCampus(build, reader) {
  const dir = join(reader, 'src/pages/dev-indoor-maps');
  const drawing = join(reader, 'apps/mobile/src/indoor/grounds.ts');
  // The iPhone app imports both drawings as text. Resolve them next to
  // the matching site helper without changing the rest of the catalogue.
  build.onLoad({ filter: /\/apps\/mobile\/src\/indoor\/grounds\.ts$/ }, ({path}) => {
    if (path !== drawing) return;
    const license = read(join(reader, 'LICENSE'), 'utf8');
    const contents = read(path, 'utf8').replaceAll('@/pages/dev-indoor-maps/', './');
    return { contents: '/*!\n' + license + '\n*/\n' + contents, loader: 'ts', resolveDir: dir };
  });
  build.onLoad({ filter: /\/apps\/mobile\/src\/components\/MapScale\.tsx$/ }, ({ path }) => ({
    contents: replace(
      read(path, 'utf8'),
      'label: { fontSize: 11, lineHeight: 13,',
      'label: { fontSize: 12.25, lineHeight: 14,',
    ),
    loader: 'tsx',
  }));
  const current = (name) => read(join(reader, 'apps/mobile/src/indoor', name), 'utf8');
  build.onLoad(
    {
      filter:
        /\/apps\/mobile\/src\/(indoor\/(IndoorMap|CampusLayers|CampusSheet)|components\/FieldMap)\.tsx$/,
    },
    ({ path }) => {
      const source = read(path, 'utf8');
      let contents;
      if (path.endsWith('/IndoorMap.tsx')) contents = indoorScreen(source);
      else if (path.endsWith('/CampusLayers.tsx'))
        contents = campusLayers(source, current('CampusLayers.tsx'));
      else if (path.endsWith('/CampusSheet.tsx')) {
        const guard = '      <Switch testID="indoor-slopes"';
        const paths = section(
          current('CampusSheet.tsx'),
          '      <Switch\n        testID="indoor-paths"',
          guard,
        );
        contents = replace(source, guard, paths + guard);
      } else {
        contents = replace(source, 'campusView.update(v)', 'campusView.update(v, true)');
      }
      return { contents, loader: 'tsx' };
    },
  );
}
