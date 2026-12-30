import { readFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Keep the native import sheet, map, layer controls, index reader and trail
// tools. Only the browser's picker replaces the storage transaction. Anchor
// each edit to the pinned source so an upstream change fails the build.
export function localMiniSource(path, source) {
  const name = basename(path);
  const edit = (from, to) => {
    if (source.split(from).length !== 2)
      throw Error('Check PGMaps local mini map hook in ' + name + ' for ' + from);
    source = source.replace(from, () => to);
  };
  const after = (anchor, code) => edit(anchor, anchor + code);
  const before = (anchor, code) => edit(anchor, code + anchor);
  switch (name) {
    case 'tiles.ts':
      // Use the same GL JS protocol registry as the mounted map.
      edit("import * as maplibregl from 'maplibre-gl'", 'const maplibregl = window.maplibregl');
      // GL JS may include a rejected request's message in a console event.
      // Keep file and decoder details inside the reader.
      edit(
        '      throw error',
        "      throw signal.aborted ? new DOMException('Cancelled', 'AbortError') : Error('Cannot read local map tile.')",
      );
      break;
    case 'MiniApps.tsx':
      source = "import { openLocalMiniMap } from 'apppath-mini-local'\n" + source;
      edit("progress(typeof source === 'string' ? 'Downloading…' : 'Opening ZIP…')", "progress('Opening ZIP…')");
      edit(
        `await importMiniApp(typeof source === 'object' ? source.file : source, {
        signal: controller.signal,
        progress,
        review,
        expectedId: packageId,
      })`,
        'await openLocalMiniMap(controller.signal, progress)',
      );
      edit('if (!saved) return', 'if (!saved || controller.signal.aborted) return');
      edit(
        '      setRows((previous) => [saved, ...(previous ?? []).filter((entry) => entry.key !== saved.key)])\n',
        '',
      );
      // Validate pasted links with Field's parser. Neither a shared link
      // nor a pasted one can turn into a fetch, a redirect or an upload.
      edit(
        'const { url: link, driveDownload } = fieldMiniMapLink(input)',
        'fieldMiniMapLink(input)',
      );
      edit("driveDownload ? 'Download from Google Drive?' : 'Download mini map?'", "'Open a local ZIP?'");
      edit(
        "const message = driveDownload ? driveNotice : 'Field will download and store a copy on this device.\\n\\n' + link",
        "const message = 'This viewer cannot download links. Save the ZIP to your device first, then choose Open ZIP.'",
      );
      edit(
        "{ text: 'Download', onPress: () => void add(link) }",
        "{ text: 'Open ZIP', onPress: () => void add() }",
      );
      edit('onPress={() => void add(url)}', 'onPress={() => void add()}');
      edit('{shared.action}', 'Open ZIP from device');
      edit(
        '{shared.description}',
        'Save this ZIP to your device first. This viewer does not download links.',
      );
      // A trip or list link would open the library, which reads it from the network.
      edit(
        `if (isLibraryAddress(input)) {
      onLibrary(input.trim())
      setClosing(true)
      return
    }`,
        `if (isLibraryAddress(input)) {
      Alert.alert('Open this link in PGMaps', 'This viewer cannot open trip and list links.')
      return
    }`,
      );
      edit(
        "'. Anyone with the Drive link must be able to download the file.'",
        "'. Save linked files to your device before opening them.'",
      );
      after(
        '              Open ZIP\n            </ListItem>',
        `
            <FieldGroup.SectionFooter>
              <Text>Choose a PGMaps ZIP to view in this tab until closed. Online streets, weather and location are off.</Text>
            </FieldGroup.SectionFooter>`,
      );
      break;
    case 'MapCatalogue.tsx':
      // Maps also exposes the current mini map, even when it was never
      // added to the library. Do not offer default or deletion actions.
      edit(
        '    const home = app.key === miniDefault(w.library.home)',
        '    const temporary = !!app.localArchive\n    const home = !temporary && app.key === miniDefault(w.library.home)',
      );
      edit(
        "        downloaded\n        id={'mini-map-' + app.manifest.id}",
        "        downloaded={!temporary}\n        id={temporary ? 'mini-map-local' : 'mini-map-' + app.manifest.id}",
      );
      edit(
        "        actions={actions}\n        summary={(home ? 'Default · ' : '')",
        "        actions={temporary ? actions.filter(({id}) => id === 'open' || id === 'manage') : actions}\n        summary={(temporary ? 'Temporary · ' : home ? 'Default · ' : '')",
      );
      break;
    case 'useMapWorkspace.ts':
      // A local map belongs only to Explore. Keep Field's own camera,
      // notes and recording controls when switching tabs.
      edit(
        'const fieldMiniMap = fieldSource || offline ||',
        'const fieldMiniMap = miniMap?.localArchive || fieldSource || offline ||',
      );
      break;
    case 'files.ts':
      after(
        'export async function readMiniMapIndex(app: SavedMiniApp) {',
        `
  if (app.localArchive) {
    const { index } = app.localArchive
    return index ? parseMiniMapIndex(await index.text(), app.manifest) : undefined
  }`,
      );
      after(
        'export async function readSavedHiking(app: SavedMiniApp) {',
        '\n  if (app.localArchive) return app.localArchive.hiking',
      );
      break;
    case 'MiniAppViewer.tsx':
      source = "import { LocalMiniViewer } from 'apppath-mini-viewer'\n" + source;
      edit(
        'export function MiniAppViewer({',
        `export function MiniAppViewer(props: Props) {
  return props.app.localArchive
    ? <LocalMiniViewer Viewer={NativeMiniMap} {...props} />
    : <NativeMiniMap {...props} />
}
function NativeMiniMap({`,
      );
      after('  const { manifest } = app', '\n  const temporary = !!app.localArchive');
      edit("const local = background === 'local'", "const local = temporary || background === 'local'");
      // The native offline fallback still requests glyphs. Omit its font
      // endpoint and let GL JS render labels with a local system font.
      const glyphs = "glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf'";
      edit(glyphs, '...(temporary ? {} : { ' + glyphs + ' })');
      after(
        '                      ...label.layout,',
        "\n                      ...(temporary ? { 'text-font': ['sans-serif'] } : {}),",
      );
      edit('[dark, local],', '[dark, local, temporary],');
      edit(
        "url={'pmtiles://' + app.uri}",
        "{...(temporary ? app.localSource : { url: 'pmtiles://' + app.uri })}",
      );
      after(
        '  const getTiles = useMemo(() => {',
        '\n    if (temporary) return () => Promise.resolve(app.localArchive.tiles)',
      );
      // Never send a trail to the online elevation service. A walk can still
      // start from a place on the local map, without requesting a fix.
      edit(
        '() => terrainTarget(pick, terrain), [pick, terrain]',
        '() => temporary ? undefined : terrainTarget(pick, terrain), [pick, terrain, temporary]',
      );
      before(
        '      if (fix && Date.now() - fix.at < miniMapLocationAge)',
        "      if (temporary) throw Error('Choose a start on the map.')\n",
      );
      after('  function openLoop() {', "\n    if (temporary) planner.chooseStart('place')");
      edit('<LoopPlan planner={planner}', '<LoopPlan temporary={temporary} planner={planner}');
      edit('<TrailSheet\n', '<TrailSheet temporary={temporary}\n');
      edit('<ParkingSheet\n', '<ParkingSheet temporary={temporary}\n');
      before(
        "            <ListItem\n              leading={<RowIcon name={{ ios: home ? 'star.fill'",
        `
            {temporary ? <FormText>This map stays in this tab until closed. Online services are off.</FormText> : <>
`,
      );
      after(
        "              {local ? 'Show streets' : 'Hide streets'}\n            </ListItem>",
        '\n            </>}',
      );
      break;
    case 'TrailSheet.tsx':
      after('export function TrailSheet({', '\n  temporary = false,');
      after('}: TrailProps & {', ' temporary?: boolean;');
      edit('{trail.estimated ? <InfoPopover', '{!temporary && trail.estimated ? <InfoPopover');
      edit(
        '<LocalWeather at={trail.at} location={row.region} />',
        '{!temporary && <LocalWeather at={trail.at} location={row.region} />}',
      );
      break;
    case 'LoopPlan.tsx':
      edit(
        `  planner: p,
  rating,
  onDone,
  startWalk,
}: {`,
        `  planner: p,
  rating,
  onDone,
  startWalk,
  temporary = false,
}: {
  temporary?: boolean`,
      );
      // A local map asks for no location. A start is chosen on the map.
      edit(
        'options={loopStarts}',
        "options={temporary ? loopStarts.filter(({ value }) => value !== 'here') : loopStarts}",
      );
      break;
    case 'ParkingSheet.tsx':
      edit(
        `  close,
  onPlan,
}: {`,
        `  close,
  onPlan,
  temporary = false,
}: {
  temporary?: boolean`,
      );
      before(
        '        <ListItem\n          leading={<RowIcon name={ROW_ICONS.directions}',
        `
        {temporary ? <Text>Directions and sharing are off for local files.</Text> : <>
`,
      );
      before('      </FieldGroup.Section>', '        </>}\n');
      break;
    default:
      throw Error('Unsupported PGMaps mini map module ' + name);
  }
  return source;
}

// build.js also applies localMiniSource to files.ts and MiniAppViewer.tsx
// before the existing sample-loop hooks. Neither hook alters the store build.
export function installLocalMiniMaps(build, root) {
  const dir = dirname(fileURLToPath(import.meta.url));
  const mobile = join(root, 'src/miniapps');
  const catalogue = join(root, 'src/features/map/MapCatalogue.tsx');
  const workspace = join(root, 'src/maps/useMapWorkspace.ts');
  const tiles = resolve(root, '../../src/pages/mini-apps/tiles.ts');
  build.onResolve({ filter: /^apppath-mini-local$/ }, () => ({ path: join(dir, 'mini-local.js') }));
  build.onResolve({ filter: /^apppath-mini-viewer$/ }, () => ({ path: join(dir, 'mini-viewer.jsx') }));
  build.onLoad(
    { filter: /\/(?:MiniApps|TrailSheet|LoopPlan|ParkingSheet|MapCatalogue)\.tsx$/ },
    ({ path }) => {
      if (dirname(path) !== mobile && path !== catalogue) return;
      return { contents: localMiniSource(path, readFileSync(path, 'utf8')), loader: 'tsx' };
    },
  );
  build.onLoad({ filter: /\/(?:mini-apps\/tiles|maps\/useMapWorkspace)\.ts$/ }, ({ path }) => {
    if (path !== tiles && path !== workspace) return;
    return { contents: localMiniSource(path, readFileSync(path, 'utf8')), loader: 'ts' };
  });
}
