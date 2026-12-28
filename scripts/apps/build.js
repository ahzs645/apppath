import { build } from 'esbuild';
import { resolve, dirname, join } from 'node:path';
import { readFileSync as read, writeFileSync as write, mkdirSync } from 'node:fs';
const host = resolve('scripts/apps');
for (const id of ['tcger-web', 'pgmaps-web']) {
  const [app] = id.split('-'),
    pg = app === 'pgmaps';
  const repo = resolve(process.env.MOBILE_SOURCES || '.sources/mobile', app),
    root = join(repo, 'apps/mobile'),
    out = resolve('dist/pages/lab', id);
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
        'apppath-pgmaps-launch': host + '/pgmaps/launch.js',
        '@': repo + '/src',
        'bc-climate': repo + '/vendor/bcdatamapper/datascrapers/climate/climatedata-ca/bc-climate',
      }
    : {
        '@tcg/api-types': packages + '/api-types/src/index.ts',
        '@tcg/client-runtime': packages + '/client-runtime/src',
        '@tcg/client-ui': packages + '/client-ui/src',
      };
  const errors = new Map(),
    external = new Set();
  mkdirSync(out, { recursive: true });
  const result = await build({
    banner: { js: '(()=>{const require=name=>globalThis.AppPathModules[name];' },
    footer: {
      js: 'globalThis.__OPENPEACH_STATIC_APP_MODULE__=MobileApp;globalThis.mountMobile?.(MobileApp.default);})();',
    },
    assetNames: 'assets/[name]-[hash]',
    publicPath: './',
    external: ['react', 'react/jsx-runtime'],
    entryPoints: [root + '/src/App.tsx'],
    outfile: out + '/bundle.js',
    bundle: true,
    write: false,
    format: 'iife',
    globalName: 'MobileApp',
    metafile: true,
    logLevel: 'silent',
    minify: true,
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
      '.mp3': 'file',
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
          if (pg) {
            b.onLoad({ filter: /\/apps\/mobile\/src\/App\.tsx$/ }, ({ path }) => {
              const code = read(path, 'utf8');
              const anchor = '  const pages = useMapPages(';
              if (code.split(anchor).length !== 2) throw Error('Check PGMaps launch hook');
              const launch =
                '  usePreviewRoute(!!state,workspace,navigation,setMiniApps,showCloudburst,openSpecialist,layers)\n';
              return {
                contents:
                  "import {usePreviewRoute} from 'apppath-pgmaps-launch'\n" +
                  code.replace(anchor, launch + anchor),
                loader: 'tsx',
              };
            });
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
              external.add(arg.path);
              return { path: arg.path, external: true };
            },
          );
        },
      },
    ],
  }).catch((e) => {
    for (const m of e.errors) errors.set(m.text, m.location?.file);
  });

  if (!result) throw Error(JSON.stringify([...errors].slice(0, 15)));
  const pathsUsed = Object.keys(result.metafile.inputs).filter((x) => x.startsWith('.sources/'));
  if (!pathsUsed.some((p) => p.endsWith('/' + app + '/apps/mobile/src/App.tsx'))) throw Error('Missing root');
  console.log(id, pathsUsed.length, 'upstream modules');
  for (const file of result.outputFiles) {
    mkdirSync(dirname(file.path), { recursive: true });
    write(file.path, file.contents);
  }
  write('dist/' + id + '-meta.json', JSON.stringify(result.metafile));
}
