import { build } from 'esbuild';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

import { checkout } from './sources.js';
export async function prepareMobile(project, platform, out) {
  if (!['tcger', 'pgmaps'].includes(project) || !['ios', 'android'].includes(platform))
    throw Error('Choose tcger or pgmaps and ios or android');
  const { source, git, cwd } = checkout(project);
  if (git('rev-parse', 'HEAD') !== source.revision)
    throw Error('Sync ' + project + ' before running this preview.');
  const root = resolve(cwd),
    mobile = resolve(root, source.mobile);

  const isTC = project === 'tcger';
  const pkg = JSON.parse(await readFile(mobile + '/package.json', 'utf8'));
  const name = source.name + ' • ' + (isTC ? 'Collection' : 'Flight paths');
  const file = (path) => resolve('scripts/native', path);
  await mkdir(out, { recursive: true });
  await writeFile(
    out + '/package.json',
    JSON.stringify({
      name,
      main: 'App.js',
      dependencies: { 'react-native': pkg.dependencies['react-native'] },
    }),
  );
  const aliases = isTC
    ? Object.fromEntries(
        [
          'expo',
          'expo-file-system',
          'expo-crypto',
          'expo-document-picker',
          'expo-local-authentication',
          'expo-image-manipulator',
          'expo-sqlite/kv-store',
        ].map((k) => [k, file('device.js')]),
      )
    : {
        '@': root + '/src',
        '@pgmaps/geo-toolkit/calculations/geo': root + '/packages/geo-toolkit/src/calculations/geo.ts',
        '@expo/ui': file('controls.jsx'),
        'pg-project': mobile + '/src/projects/ProjectViewer.tsx',
        'pg-flight-data': out + '/flight-paths.json',
      };
  if (!isTC)
    await writeFile(out + '/flight-paths.json', git('show', 'HEAD:public/data/projects/flight-paths.json'));
  await build({
    entryPoints: [isTC ? mobile + '/src/App.tsx' : file('pgmaps.jsx')],
    outfile: out + '/App.js',
    bundle: true,
    format: 'esm',
    target: 'es2022',
    resolveExtensions: [
      '.' + platform + '.tsx',
      '.' + platform + '.ts',
      '.native.tsx',
      '.native.ts',
      '.tsx',
      '.ts',
      '.jsx',
      '.js',
      '.json',
    ],
    jsx: 'automatic',
    alias: aliases,
    mainFields: ['module', 'main'],
    define: {
      __DEV__: 'false',
      'process.env.NODE_ENV': '"production"',
      'process.env.EXPO_PUBLIC_API_BASE_URL': '""',
    },
    external: [
      'react',
      'react-native',
      'react-native-safe-area-context',
      'react-native-svg',
      'expo-secure-store',
      'expo-camera',
      'expo-image-picker',
      'expo-sharing',
    ],
    plugins: isTC
      ? [
          {
            name: 'tcger-native-controls',
            setup(b) {
              b.onResolve({ filter: /^react-native$/ }, ({ importer }) =>
                importer.endsWith('/client-ui/src/ui.tsx') ? { path: file('tc-controls.jsx') } : undefined,
              );
            },
          },
        ]
      : [
          {
            name: 'pgmaps-flight-screen',
            setup(b) {
              b.onLoad({ filter: /\/ProjectViewer\.tsx$/ }, async ({ path }) => ({
                loader: 'tsx',
                contents: (await readFile(path, 'utf8')) + '\nexport { GlobeView };',
              }));
              b.onResolve({ filter: /.*/ }, ({ path, importer }) => {
                if (importer.endsWith('/FlightGlobe.tsx') && path === 'react-native-svg')
                  return { path: file('flight-svg.jsx') };
                if (!importer.endsWith('ProjectViewer.tsx')) return;
                if (['../tools/controls', '../components/native/SegmentedPicker'].includes(path))
                  return { path: file('controls.jsx') };
                if (
                  [
                    './LinkedAtlas',
                    './ProjectComparison',
                    '@pgmaps/atlas/model',
                    '../components/native/Sheet',
                  ].includes(path)
                )
                  return { path, namespace: 'unused' };
              });
              b.onLoad({ filter: /.*/, namespace: 'unused' }, () => ({
                contents:
                  'export const LinkedAtlas=null, ProjectComparison=null, prepareAtlas=null, Sheet=null;',
              }));
            },
          },
        ],
  });
  return source.revision;
}
