import { installLocalMiniMaps, localMiniSource } from './pgmaps/mini-loader.js';
import { installMiniWorker } from './pgmaps/mini-worker-loader.js';
import { installCampus } from './pgmaps/campus-loader.js';
import { installPhoneType, mapControlType } from './pgmaps/phone-type.js';
import { widgets, rideScreenErrors } from './pgmaps/widget-loader.js';
import { installLabExport } from './pgmaps/lab-export-loader.js';
import { installParcelReads } from './pgmaps/parcel-loader.js';
import { installTableBounds } from './pgmaps/table-loader.js';
import { installStoryMap } from './pgmaps/story-loader.js';
import { installWheel } from './pgmaps/wheel-loader.js';
import { installWinterRange } from './pgmaps/winter-range-loader.js';
import { installRide } from './pgmaps/ride-loader.js';
// The esbuild settings that turn each upstream app into a web bundle. The
// published build and the hot reload server share them.
import { resolve, dirname, join } from 'node:path';
import { existsSync, readFileSync as read } from 'node:fs';
import { checkout } from './checkout.js';
const host = resolve('scripts/apps');

// `at` is another folder with the same app, such as its last commit.
export function appBundle(id, { snapshot = false, at } = {}) {
  const [app] = id.split('-'),
    pg = app === 'pgmaps';
  const repo =
      at || (snapshot ? resolve(process.env.PGMAPS_RELEASE || '.sources/store/pgmaps') : checkout(app)),
    root = join(repo, 'apps/mobile');
  const packages = resolve(repo, 'packages');
  const paths = pg ? JSON.parse(read(root + '/tsconfig.json')).compilerOptions.paths : {};
  const remap = Object.fromEntries(
    Object.entries(paths)
      .filter(([name]) => name.startsWith('@') && !name.endsWith('*'))
      .map(([name, [file]]) => [name, resolve(root, file)]),
  );
  const alias = pg
    ? {
        ...remap,
        ...(snapshot
          ? { '@pgmaps/geo-toolkit/terrain': packages + '/geo-toolkit/src/terrain/index.ts' }
          : {}),
        'apppath-pgmaps-launch': host + '/pgmaps/launch.js',
        'apppath-campus-location': host + '/pgmaps/locate.js',
        'apppath-pgmaps-hubs': host + '/pgmaps/hubs.js',
        'apppath-pgmaps-store': host + '/pgmaps/store-view.js',
        '@': repo + '/src',
        // PGMaps draws its campus badges from single files of its own Lucide version.
        'lucide-react/dist': host + '/node_modules/lucide-react-field/dist',
        'bc-climate': repo + '/vendor/bcdatamapper/datascrapers/climate/climatedata-ca/bc-climate',
      }
    : {
        '@tcg/api-types': packages + '/api-types/src/index.ts',
        '@tcg/client-runtime': packages + '/client-runtime/src',
        '@tcg/client-ui': packages + '/client-ui/src',
      };
  const options = {
    banner: { js: '(()=>{const require=name=>globalThis.AppPathModules[name];' },
    footer: {
      js: 'globalThis.__OPENPEACH_STATIC_APP_MODULE__=MobileApp;globalThis.mountMobile?.(MobileApp.default);})();',
    },
    assetNames: 'assets/[name]-[hash]',
    publicPath: './',
    external: ['react', 'react/jsx-runtime'],
    entryPoints: [root + '/src/App.tsx'],
    bundle: true,
    write: false,
    format: 'iife',
    globalName: 'MobileApp',
    metafile: true,
    logLevel: 'silent',
    minify: true,
    // The host gives the app its native modules. A browser cannot import them.
    supported: { 'dynamic-import': false },
    nodePaths: [host + '/node_modules'],
    resolveExtensions: [
      '.ios.tsx',
      '.ios.ts',
      '.native.tsx',
      '.native.ts',
      '.web.tsx',
      '.web.ts',
      '.tsx',
      '.ts',
      '.jsx',
      '.js',
      '.json',
    ],
    jsx: 'automatic',
    legalComments: 'eof',
    tsconfigRaw: { compilerOptions: { jsx: 'react-jsx' } },
    alias,
    define: {
      __DEV__: 'false',
      'process.env.NODE_ENV': '"production"',
      'process.env.EXPO_PUBLIC_API_BASE_URL': '""',
      'process.env.EXPO_PUBLIC_PGMAPS_SITE': '"https://pgmaps.ahmadjalil.com"',
    },
    loader: {
      '.geojson': 'text',
      '.bin': 'file',
      '.zip': 'file',
      '.png': 'dataurl',
      '.webp': 'dataurl',
      '.jpg': 'dataurl',
      '.svg': 'dataurl',
      '.ttf': 'dataurl',
      '.glb': 'dataurl',
      '.gz': 'binary',
    },
    plugins: [
      {
        name: 'bridges',
        setup(b) {
          // The review is visual. Do not extract or ship audio banks
          // with the app, including imports made by optional widgets.
          b.onLoad({ filter: /\.(?:mp3|m4a|wav|ogg)$/i }, () => ({
            contents: 'export default "";',
            loader: 'js',
          }));
          // Metro picks `name@3x.png` for `name.png` and tells React Native its scale.
          b.onResolve({ filter: /^\.\.?\/.*\.png$/ }, ({ path, resolveDir }) => {
            const file = resolve(resolveDir, path);
            const large = file.replace(/\.png$/, '@3x.png');
            if (!existsSync(file) && existsSync(large)) return { path: large, namespace: 'scaled' };
          });
          b.onLoad({ filter: /.*/, namespace: 'scaled' }, ({ path }) => ({
            contents: JSON.stringify({
              uri: 'data:image/png;base64,' + read(path, 'base64'),
              scale: 3,
            }),
            loader: 'json',
            watchFiles: [path],
          }));
          if (pg) {
            // The app carries its map lettering for use with no network. A page has the same
            // Noto Sans from the map's own server, which is also the app's fallback.
            if (!snapshot)
              b.onLoad({ filter: /\/apps\/mobile\/src\/maps\/bundledGlyphs\.ts$/ }, ({ path }) => {
                const source = read(path, 'utf8');
                for (const name of [
                  'bundledGlyphs(): string | undefined',
                  'prepareGlyphs(): Promise<string>',
                ])
                  if (source.split('export function ' + name).length !== 2)
                    throw Error('Check PGMaps map lettering');
                return {
                  contents:
                    "import { ONLINE_GLYPHS } from '../ski/style'\n" +
                    'export const bundledGlyphs = () => ONLINE_GLYPHS\n' +
                    'export const prepareGlyphs = async () => ONLINE_GLYPHS\n',
                  loader: 'ts',
                };
              });
            // The project reader's IEA records are not in the public build. Let
            // the reader take a local file in their place.
            if (!snapshot)
              b.onLoad({ filter: /\/apps\/mobile\/src\/projects\/explorerData\.ts$/ }, ({ path }) => {
                const source = read(path, 'utf8');
                const anchor = 'const input = await r.json(path).catch(';
                const missing =
                  "throw Error('Open the IEA project in PGMaps on the web and select your local snapshot.')";
                if (source.split(anchor).length !== 2 || source.split(missing).length !== 2)
                  throw Error('Check the PGMaps snapshot reader');
                return {
                  contents:
                    "import { localHubs, hubPrompt } from 'apppath-pgmaps-hubs'\n" +
                    source
                      .replace(anchor, 'const input = localHubs(w) ?? await r.json(path).catch(')
                      .replace(missing, 'throw Error(hubPrompt)'),
                  loader: 'ts',
                };
              });
            if (!snapshot) installCampus(b);
            if (!snapshot) installPhoneType(b);
            if (!snapshot) installRide(b, repo);
            // PGMaps' own public, fictional loop demonstration. Keep the
            // rest of the app's zip imports as URLs, including offline packs.
            b.onResolve({ filter: /^apppath-store-loop$/ }, () => ({
              path: join(repo, 'public/field/sample.pgmaps.zip'),
              namespace: 'store-loop',
            }));
            b.onLoad({ filter: /.*/, namespace: 'store-loop' }, ({ path }) => ({
              contents: read(path),
              loader: 'binary',
            }));
            // In PGMaps, map-data supplies both terrain and a native gzip
            // decoder. Only bind terrain here. Other imports retain PGMaps'
            // streaming, cancellable browser decoder.
            b.onResolve({ filter: /^\.\.\/\.\.\/modules\/map-data$/ }, ({ importer }) => {
              if (importer === join(root, 'src/maps/useNativeTerrain.ts'))
                return { path: 'apppath-map-terrain', external: true };
            });
            widgets(b, repo, !snapshot);
            // The web bridge fetches and decodes the first DEM tiles before
            // reporting a height. A cold software GL context can exceed the
            // native 5 s budget even when every response is successful.
            if (!snapshot)
              b.onLoad({ filter: /\/apps\/mobile\/src\/maps\/attachTerrain\.ts$/ }, ({ path }) => {
                const source = read(path, 'utf8');
                const deadline = 'const deadline = setTimeout(() => finish(false), patience)';
                if (source.split(deadline).length !== 2) throw Error('Check PGMaps elevation timeout');
                return {
                  contents: source.replace(
                    deadline,
                    deadline.replace('patience', 'waitForGround ? bridge.groundTimeout(tag) : patience'),
                  ),
                  loader: 'ts',
                };
              });
            if (!snapshot) installLabExport(b, root);
            if (!snapshot) installParcelReads(b, root);
            if (!snapshot) installTableBounds(b, root);
            if (!snapshot) installWheel(b, root);
            if (!snapshot) {
              installWinterRange(b, root);
              installStoryMap(b, root);
              installMiniWorker(b, repo);
              installLocalMiniMaps(b, root);
            }
            // Notice is an ordinary View, not a glass control. Include it
            // in the map attribution layout just like the position banner.
            b.onLoad({ filter: /\/apps\/mobile\/src\/components\/MapChrome\.tsx$/ }, ({ path }) => {
              const code = read(path, 'utf8');
              const marker = '<View style={[styles.notice,';
              if (code.split(marker).length !== 2) throw Error('Check PGMaps notice anchor');
              const chrome = snapshot ? code : mapControlType(code);
              return {
                contents: chrome.replace(marker, '<View testID="map-notice" style={[styles.notice,'),
                loader: 'tsx',
              };
            });
            b.onLoad({ filter: /\/apps\/mobile\/src\/App\.tsx$/ }, ({ path }) => {
              const code = read(path, 'utf8');
              const anchor = '  const pages = useMapPages(';
              if (code.split(anchor).length !== 2) throw Error('Check PGMaps launch hook');
              // The phone shows its location button once it has a position. A
              // browser only gives one after a press, so offer the same single,
              // confirmed request as the campus map until then.
              const button = '          {fix ? (\n            followable ? (';
              if (!snapshot && code.split(button).length !== 2) throw Error('Check PGMaps location button');
              const locate =
                '  const askPlace=followable && !location.fix && globalThis.window?.AppPathDevice?.settings?.place()===undefined\n' +
                '  const locate=useCampusLocation(askPlace,0,(lon,lat)=>map.current?.centre(lon,lat),Alert.alert)\n';
              const follow = '  const heading = useDeviceHeading({';
              if (!snapshot && code.split(follow).length !== 2) throw Error('Check PGMaps follow state');
              const screen = snapshot
                ? code
                : code
                    .replace(follow, locate + follow)
                    .replace(
                      button,
                      '          {askPlace ? <RoundButton symbol="centre" label="Centre on me" onPress={locate} /> : null}\n' +
                        button,
                    );
              const launch =
                (snapshot
                  ? ''
                  : '  usePreviewRoute(!!state,workspace,navigation,setMiniApps,showCloudburst,openSpecialist,layers)\n') +
                '  useStoreView(!!state,workspace,tools,map)\n';
              return {
                contents:
                  (snapshot
                    ? ''
                    : "import {usePreviewRoute} from 'apppath-pgmaps-launch'\nimport {useCampusLocation} from 'apppath-campus-location'\n") +
                  "import {useStoreView} from 'apppath-pgmaps-store'\n" +
                  screen.replace(anchor, launch + anchor),
                loader: 'tsx',
              };
            });
            b.onLoad({ filter: /\/apps\/mobile\/src\/miniapps\/files\.ts$/ }, ({ path }) => {
              const original = read(path, 'utf8');
              const code = snapshot ? original : localMiniSource(path, original);
              const fn = 'export async function readMiniMapIndex(app: SavedMiniApp) {';
              if (code.split(fn).length !== 2) throw Error('Check PGMaps sample trail index hook');
              return {
                contents: code.replace(
                  fn,
                  fn + '\n  if(app.sampleIndex) return parseMiniMapIndex(app.sampleIndex,app.manifest)',
                ),
                loader: 'ts',
              };
            });
            // In a comparison the surrounding page can show the same
            // credits with their actual links. Preserve the on-map copy
            // until it has confirmed that the source line is visible.
            if (snapshot)
              b.onLoad({ filter: /\/apps\/mobile\/src\/components\/MapScale\.tsx$/ }, ({ path }) => {
                const code = read(path, 'utf8');
                const credits =
                  '<Text pointerEvents="none" maxFontSizeMultiplier={1.2} style={[styles.credit';
                if (!code.includes(credits)) throw Error('Check map scale source credits');
                return {
                  contents: code
                    .replace(credits, credits.replace('<Text ', '<Text testID="street-credits" '))
                    .replace(
                      '<Animated.View pointerEvents="box-none"',
                      '<Animated.View testID="map-scale-reading" pointerEvents="box-none"',
                    ),
                  loader: 'tsx',
                };
              });
            b.onLoad({ filter: /\/apps\/mobile\/src\/miniapps\/MiniAppViewer\.tsx$/ }, ({ path }) => {
              const original = read(path, 'utf8');
              const code = snapshot ? original : localMiniSource(path, original);
              const anchor = '  const { trace, controller } = useTrailCursor(';
              const open = 'pending ??= openSavedTrailTiles(app.uri)';
              if (code.split(anchor).length !== 2 || code.split(open).length !== 2)
                throw Error('Check PGMaps sample trail hooks');
              return {
                contents:
                  "import {useStoreLoop} from 'apppath-pgmaps-store'\n" +
                  code
                    .replace(
                      anchor,
                      '  useStoreLoop(app,planner,openLoop,styleRevision,toggleLabels)\n' + anchor,
                    )
                    .replace(open, 'pending ??= app.sampleTiles?.() ?? openSavedTrailTiles(app.uri)'),
                loader: 'tsx',
              };
            });
            if (!snapshot) {
              // The gallery can choose the initial reader position, but no
              // link may alter a saved record. Keep upstream checkouts intact.
              b.onLoad({ filter: /\/apps\/mobile\/src\/tools\/Stories\.tsx$/ }, ({ path }) => {
                const source = read(path, 'utf8');
                const anchor = '  const preferred = value?.book';
                const cover = 'skipCover={!!start || !!saved?.chapter}';
                // On software renderers the first map paint competes with a
                // story download. Allow time for both. Switching projects
                // still cancels the previous read.
                const guide = 'useRead(props.downloaded ? undefined : request, readPublishedProject)';
                if ([anchor, cover, guide].some((text) => source.split(text).length !== 2))
                  throw Error('Check the story reader hook');
                return {
                  contents:
                    "import {useStoryDestination} from 'apppath-pgmaps-launch'\n" +
                    source
                      .replace(
                        anchor,
                        '  const fromGallery = useStoryDestination(project, scenes, reader)\n' + anchor,
                      )
                      .replace(
                        guide,
                        'useRead(props.downloaded ? undefined : request, readPublishedProject, 90000)',
                      )
                      .replace(cover, 'skipCover={fromGallery || !!start || !!saved?.chapter}'),
                  loader: 'tsx',
                };
              });
              // Use the browser's Reduce Motion setting as the initial value
              // of Cloudburst's own switch. Leave its rainfall solver, gestures
              // and the user's subsequent changes to Animate water intact.
              if (!snapshot)
                b.onLoad({ filter: /\/apps\/mobile\/src\/cloudburst\/Cloudburst\.tsx$/ }, ({ path }) => {
                  const source = read(path, 'utf8');
                  const initial = 'useState<Options>(defaults)';
                  if (source.split(initial).length !== 2) throw Error('Check Cloudburst motion settings');
                  return {
                    contents: source.replace(
                      initial,
                      "useState<Options>(() => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? {...defaults, motion:false} : defaults)",
                    ),
                    loader: 'tsx',
                  };
                });
              // Free ride loads the packaged hill, then waits for a first
              // frame. Shader compilation in a software renderer can outlast
              // the native timer. A new loading stage still resets the clock.
              if (!snapshot)
                b.onLoad({ filter: /\/apps\/mobile\/src\/ski\/RideScreen\.tsx$/ }, ({ path }) => {
                  const source = rideScreenErrors(read(path, 'utf8'));
                  const timer = "setError('The simulator took too long to start.'), 90000)";
                  if (source.split(timer).length !== 2) throw Error('Check the Free ride timeout');
                  // Give this spinner a styling hook and announce RideScreen's own messages.
                  const indicator = '<ActivityIndicator color={theme.tint} />}\n            <Text style=';
                  if (source.split(indicator).length !== 2)
                    throw Error('Check the Free ride progress indicator');
                  const progress =
                    '<ActivityIndicator testID="ride-progress" accessibilityLabel="Loading ride" ' +
                    'color={theme.tint} style={{color:theme.tint}} />}\n            <Text accessibilityLiveRegion="polite" style=';
                  return {
                    contents: source
                      .replace(timer, timer.replace('90000', '240000'))
                      .replace(indicator, progress),
                    loader: 'tsx',
                  };
                });
              // Loading a project guide and rendering its map have separate
              // timers. A large polygon layer can outlive the native 45 s
              // timer on a software GPU. Preserve abort on unmount and Retry.
              if (!snapshot)
                b.onLoad({ filter: /\/apps\/mobile\/src\/projects\/SceneControls\.tsx$/ }, ({ path }) => {
                  const source = read(path, 'utf8');
                  const timer = "report('The map took too long to load.')\n    }, 45000)";
                  if (source.split(timer).length !== 2) throw Error('Check the project map timeout');
                  const retry = '  const [retry, again] = useState(0)';
                  const button = '        {error ? (\n          <ListItem';
                  if (source.split(retry).length !== 2 || source.split(button).length !== 2)
                    throw Error('Check the PGMaps project reader actions');
                  const contents =
                    "import { hubPrompt, chooseHubs } from 'apppath-pgmaps-hubs'\n" +
                    source
                      .replace(timer, timer.replace('45000', '150000'))
                      .replace(retry, retry + "\n  const [fileMessage, setFileMessage] = useState('')")
                      .replace(
                        button,
                        `        {error === hubPrompt ? (
          <>
            <ListItem testID="choose-hub-file" onPress={() => chooseHubs(workspace, setFileMessage, again)}>
              Choose snapshot
            </ListItem>
            {!!fileMessage && <Text>{fileMessage}</Text>}
          </>
        ) : error ? (
          <ListItem`,
                      );
                  return { contents, loader: 'tsx' };
                });
              b.onLoad({ filter: /\/apps\/mobile\/src\/projects\/ProjectViewer\.tsx$/ }, ({ path }) => {
                const source = read(path, 'utf8');
                const anchor = 'const [flat, flatten] = useState(false)';
                if (source.split(anchor).length !== 2) throw Error('Check the globe projection hook');
                return {
                  contents:
                    "import {initialFlatMap} from 'apppath-pgmaps-launch'\n" +
                    source.replace(anchor, 'const [flat, flatten] = useState(initialFlatMap)'),
                  loader: 'tsx',
                };
              });
              // GeoMet can be unavailable in a browser session. Reuse the
              // app's shared, abortable loader for a manual retry or a network
              // reconnection. Preserve its previous successful time selection.
              b.onLoad({ filter: /\/apps\/mobile\/src\/weather\/useForecast\.ts$/ }, ({ path }) => {
                const source = read(path, 'utf8');
                const start = 'const refresh = setInterval(load, TIMES_REFRESH_MS)';
                const stop = 'clearInterval(refresh)';
                if (source.split(start).length !== 2 || source.split(stop).length !== 2)
                  throw Error('Check the PGMaps weather loader');
                return {
                  contents: source
                    .replace(
                      start,
                      start +
                        "\n    window.addEventListener('online',load)\n    window.addEventListener('apppath-forecast-retry',load)",
                    )
                    .replace(
                      stop,
                      stop +
                        "\n      window.removeEventListener('online',load)\n      window.removeEventListener('apppath-forecast-retry',load)",
                    ),
                  loader: 'ts',
                };
              });
              b.onLoad({ filter: /\/apps\/mobile\/src\/weather\/ForecastControls\.tsx$/ }, ({ path }) => {
                const source = read(path, 'utf8');
                const row = '{times.times.length > 1 && ready ? (';
                const message = '? times.error';
                if (source.split(row).length !== 2 || source.split(message).length !== 2)
                  throw Error('Check the PGMaps forecast controls');
                return {
                  contents: source
                    .replace(
                      message,
                      "? times.loading ? 'Reading forecast times…' : 'Forecast times are unavailable from GeoMet.'",
                    )
                    .replace(
                      row,
                      '{times.error && !times.loading && <ListItem testID="forecast-retry" onPress={()=>window.dispatchEvent(new Event(\'apppath-forecast-retry\'))}>Retry forecast</ListItem>}\n          ' +
                        row,
                    ),
                  loader: 'tsx',
                };
              });
            }
            // Browser fetch has a cache option. Sending a native Cache-Control
            // request header for update checks would force a CORS preflight.
            b.onLoad({ filter: /\/offline\/checkUpdates\.ts$/ }, ({ path }) => ({
              contents: read(path, 'utf8').replace(
                "headers: { 'Cache-Control': 'no-cache' }",
                "cache: 'no-cache'",
              ),
              loader: 'ts',
            }));
          }
          b.onLoad({ filter: /.*/ }, (args) =>
            args.suffix === '?raw' ? { contents: read(args.path, 'utf8'), loader: 'text' } : undefined,
          );
          b.onResolve(
            {
              filter:
                /^(lucide-react-native|pgmaps-ski-assets|expo($|-|\/)|@expo\/|react-native(-|$)|@maplibre\/maplibre-react-native)/,
            },
            (arg) => {
              return { path: arg.path, external: true };
            },
          );
        },
      },
    ],
  };
  return { id, app, repo, root, options };
}
