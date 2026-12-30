// Fit PGMaps' campus map to a browser: ask before using the location, frame
// the outdoor map as the phone does, and leave taps to the 3D floor when it
// covers the buildings. Everything else is PGMaps' own.
import { readFileSync as read } from 'node:fs';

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

function indoorScreen(source) {
  const hook = '  const sheetOpen = !!c.panel';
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
    "import {Alert as CampusAlert} from 'react-native'\nimport {useCampusLocation} from 'apppath-campus-location'\n" +
    source
  );
}

function campusLayers(source) {
  // iOS corrects the zoom for a tilt that changes in the same move. GL JS
  // takes the zoom as given, as Android does.
  source = replace(source, "'../components/native/tiltZoom'", "'../components/native/tiltZoom.android'");
  // The native source press bubbles to FieldMap. GL JS dispatches once.
  // Leave the building fill in place, but let FieldMap pass taps through
  // to PGMaps' floor hit tester while its WebGL drawing covers the fill.
  const outdoorPress = 'onPress={({ nativeEvent: { features, lngLat } }) => {';
  return replace(source, outdoorPress, outdoorPress.replace('onPress={', 'onPress={mesh ? undefined : '));
}

export function installCampus(build) {
  build.onLoad({ filter: /\/apps\/mobile\/src\/indoor\/(IndoorMap|CampusLayers)\.tsx$/ }, ({ path }) => {
    const source = read(path, 'utf8');
    return {
      contents: path.endsWith('/IndoorMap.tsx') ? indoorScreen(source) : campusLayers(source),
      loader: 'tsx',
    };
  });
}
