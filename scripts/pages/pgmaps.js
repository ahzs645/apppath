// Stage an iOS/Android browser build from Field's own app, storage and navigation code.
import { build } from 'esbuild';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { checkout } from '../sources.js';
const { cwd, source, git } = checkout('pgmaps');
if (git('rev-parse', 'HEAD') !== source.revision) throw Error('Sync pgmaps first');
const data = 'vendor/bcdatamapper';
if (
  git('-C', data, 'rev-parse', 'HEAD') !== git('rev-parse', 'HEAD:' + data) ||
  git('-C', data, 'status', '--porcelain')
)
  throw Error('Run npm run setup:pages to prepare the pinned PGMaps data');
const pg = resolve(cwd, 'apps/mobile'),
  src = join(pg, 'src');
const dir = resolve('dist/field-preview');
mkdirSync(dir, { recursive: true });
writeFileSync(
  dir + '/package.json',
  JSON.stringify({ name: 'PGMaps Field', main: 'App.js', dependencies: { 'react-native': '0.88.2' } }),
);
const input = readFileSync(src + '/App.tsx', 'utf8');
function section(from, to) {
  const start = input.indexOf(from),
    end = input.indexOf(to, start + from.length);
  if (start < 0 || end < 0) throw Error('Update Field bindings for ' + from);
  return input.slice(start, end);
}
// Keep the real bootstrap, context providers and workspace. Replace the device-specific
// screen host, including MapLibre, CoreLocation and Expo UI, at the boundary.
const entry =
  section('import { Boundary', 'function MapScreen(')
    .replace('  useCableLayoutSelfCheck()', '')
    .replace(/function useCableLayoutSelfCheck\(\) \{[\s\S]*?\n\}/, '')
    .replace(/<Boundary>|<\/Boundary>/g, '')
    .replace(' onLayout={SplashScreen.hide}', '')
    .replace('Appearance.setColorScheme(', 'Appearance?.setColorScheme?.(') +
  '\nimport { BrowserMap } from "browser-maps"\nfunction MapScreen({store}){\n' +
  section('  const { state, packs', '  const updates =') +
  '  const map=useRef(null),navigation=useNavigation()\n' +
  '  const workspace=useMapWorkspace({state,update,map,navigation,fieldBounds:null,drawingArea:false,drawArea:()=>{}})\n' +
  '  return <BrowserMap store={store} workspace={workspace} selected={workspace.tab} onSelect={workspace.navigate} />\n}';
const files = resolve('scripts/pages');
const alias = {
  'browser-maps': files + '/Field.jsx',
  field: src,
  '@': resolve(cwd, 'src'),
  feed: resolve(cwd, 'vendor/bcdatamapper/datascrapers'),
};
const replacements = {
  'storage/expoStorage':
    "import {EMPTY_STATE} from 'field/storage/state'; export async function loadState(){return {state:EMPTY_STATE,save:async()=>{},close:async()=>{}}}",
  'components/native/Sheet': 'export const supportsPeek=false,tableUsesSheet=false',
  'offline/useDownloads': 'export function useDownloads(){return {areas:[]}}',
  'tools/registry': 'export const nativeTools=()=>[]',
  'ski/storage': 'export const savedRides=()=>[]',
  'maps/datasets': 'export {readDataset} from "browser-maps"',
  'components/haptics': 'export const haptic={press(){},select(){},done(){},warn(){},refused(){}}',
  'features/diagnostics/log': 'export const record=()=>{}',
  'offline/files': 'export function readArea(){throw Error("Offline packs require the device app")}',
  'projects/archive': 'export const validMap=()=>false, storedMap=()=>undefined',
  'maps/projects': "export const exampleLayer='Examples',orderProjects=x=>x",
};
const mock = Object.fromEntries(Object.entries(replacements).map(([id, v]) => [join(src, id), v]));
const result = await build({
  stdin: { contents: entry, resolveDir: src, sourcefile: 'App.tsx', loader: 'tsx' },
  bundle: true,
  metafile: true,
  treeShaking: true,
  format: 'esm',
  minifySyntax: true,
  target: 'es2022',
  jsx: 'automatic',
  outfile: dir + '/App.js',
  nodePaths: [pg + '/node_modules'],
  alias,
  loader: { '.geojson': 'json' },
  external: ['react', 'react-native', 'react-native-svg', 'react-native-safe-area-context'],
  define: {
    __DEV__: 'false',
    'process.env.NODE_ENV': '"production"',
    'process.env.EXPO_PUBLIC_PGMAPS_SITE': '""',
  },
  plugins: [
    {
      name: 'field-devices',
      setup(b) {
        b.onResolve({ filter: /^\./ }, ({ path, resolveDir }) => {
          const id = resolve(resolveDir, path);
          if (mock[id]) return { path: id, namespace: 'device' };
        });
        b.onLoad({ filter: /.*/, namespace: 'device' }, ({ path }) => ({
          contents: mock[path],
          resolveDir: src,
        }));
        b.onResolve({ filter: /^(expo($|-)|@expo|@maplibre)/ }, ({ path }) => ({ path, namespace: 'expo' }));
        b.onLoad({ filter: /.*/, namespace: 'expo' }, () => ({
          contents:
            'export const requireOptionalNativeModule=()=>null,requireNativeView=()=>null,requireNativeModule=()=>null,randomUUID=()=>crypto.randomUUID()',
        }));
      },
    },
  ],
});
console.log(
  'PGMaps source files:',
  Object.keys(result.metafile.inputs).filter((f) => f.includes('apps/mobile/src')).length,
);
