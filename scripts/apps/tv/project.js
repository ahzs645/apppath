// A React Native TV project as one script and one page.
import { context } from 'esbuild';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const ours = createRequire(import.meta.url);
const parts = {
  'react-native': 'react-native.jsx',
  'react-native-tvos': 'react-native.jsx',
  '@react-native-community/netinfo': 'netinfo.js',
  'react-native-tcp-socket': 'tcp-socket.js',
  'react-native-webview': 'webview.jsx',
};
// One React for the app and for React Native for Web.
const shared = /^(?:react|react-dom|react-native-web)(?:\/.*)?$/;

/** What `folder` is, or an error that says what is missing. */
export function projectAt(folder) {
  const root = resolve(folder);
  const file = join(root, 'package.json');
  if (!existsSync(file)) throw Error(`There is no package.json in ${root}`);
  const { name, dependencies = {} } = JSON.parse(readFileSync(file, 'utf8'));
  if (!dependencies['react-native']) throw Error(`${root} is not a React Native project`);
  const entry = ['index.js', 'index.tsx', 'index.ts', 'index.jsx']
    .map((it) => join(root, it))
    .find(existsSync);
  if (!entry) throw Error(`${root} has no index.js`);
  if (!existsSync(join(root, 'node_modules')))
    throw Error(`Install the project’s packages first: cd ${root} && npm install`);
  const tv = /react-native-tvos/.test(dependencies['react-native']);
  // The name that people see.
  const about = join(root, 'app.json');
  const title = (existsSync(about) && JSON.parse(readFileSync(about, 'utf8')).displayName) || name;
  return { root, name, title, entry, tv };
}

const inPlace = (root) => ({
  name: 'tv',
  setup(build) {
    build.onResolve({ filter: /^[^./]/ }, ({ path }) => {
      if (Object.hasOwn(parts, path)) return { path: join(here, 'parts', parts[path]) };
      if (shared.test(path))
        return { path: ours.resolve(path === 'react-native-web' ? 'react-native-web/dist/index.js' : path) };
    });
    // Parts of React Native that only a phone has.
    build.onResolve({ filter: /^react-native\/Libraries\// }, ({ path }) => ({ path, namespace: 'none' }));
    build.onLoad({ filter: /.*/, namespace: 'none' }, () => ({ contents: 'export default {}' }));
  },
});

export const pageOf = ({ name }) => `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>${name.replace(/[<&]/g, '')}</title>
    <style>
      html, body, #root { height: 100%; margin: 0; }
      body { overflow: hidden; background: #000; font-family: system-ui; }
      #root { display: flex; }
      :focus { outline: 0; }
    </style>
  </head>
  <body><div id="root"></div><script src="./app.js"></script></body>
</html>
`;

/** Builds the project now and after each change. `ready` gets the script, or the errors. */
export async function followProject(project, ready) {
  const work = await context({
    absWorkingDir: project.root,
    stdin: {
      // The app's own entry registers it. A TV starts what was registered.
      contents: `import { AppRegistry } from 'react-native';
const register = AppRegistry.registerComponent;
let last;
AppRegistry.registerComponent = (name, part) => register(last = name, part);
require(${JSON.stringify(project.entry)});
AppRegistry.runApplication(last, { rootTag: document.getElementById('root') });`,
      resolveDir: here,
      loader: 'js',
    },
    bundle: true,
    write: false,
    format: 'iife',
    target: 'es2022',
    jsx: 'automatic',
    sourcemap: 'inline',
    logLevel: 'silent',
    outfile: 'app.js',
    mainFields: ['browser', 'module', 'main'],
    conditions: ['browser', 'import', 'react-native'],
    resolveExtensions: ['.tvos', '.ios', '.native', '.web', '']
      .flatMap((kind) => ['.tsx', '.ts', '.jsx', '.js'].map((end) => kind + end))
      .concat('.json'),
    loader: {
      '.js': 'jsx',
      '.png': 'dataurl',
      '.jpg': 'dataurl',
      '.gif': 'dataurl',
      '.webp': 'dataurl',
      '.ttf': 'dataurl',
    },
    define: { global: 'globalThis', __DEV__: 'true', 'process.env.NODE_ENV': '"development"' },
    plugins: [
      inPlace(project.root),
      {
        name: 'ready',
        setup: (build) =>
          void build.onEnd(({ errors, outputFiles }) => ready({ errors, script: outputFiles?.[0]?.text })),
      },
    ],
  });
  await work.watch();
  return () => work.dispose();
}
