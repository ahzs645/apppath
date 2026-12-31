// Builds an app as separate modules, so that one edited file can be replaced
// in a running phone. It uses the published bundle's own esbuild settings,
// including the changes AppPath makes to some files.
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { extname, isAbsolute, resolve } from 'node:path';
import { appBundle } from '../bundle.js';
import { traceSources } from '../source-lines.js';
import { refreshCalls } from './refresh-calls.js';

const own = (path) => /\.[jt]sx?$/.test(path) && !path.includes('/node_modules/');
const inner = Symbol('inner');

// AppPath changes some files of PGMaps for the browser, and checks that each
// change still fits. In a checkout that you are editing one may not. The file is
// then used as it is, which is better than no app. Without the launch hook no
// view could open its screen, so that one stays an error.
export async function loadOrLeave(load, args, unfitted) {
  try {
    const result = await load(args);
    if (result) unfitted.delete(args.path);
    return result;
  } catch (error) {
    if (!/^Check PGMaps (?!launch hook)/.test(error.message)) throw error;
    unfitted.set(
      args.path,
      error.message
        .replace(/^Check PGMaps /, '')
        .split('\n')[0]
        .slice(0, 120),
    );
    // The next loader reads the file.
    return undefined;
  }
}

// `at` is the last commit, laid out in a folder of its own. `home` gives the name
// in there of a file that a link led back to the checkout.
export function createModules(id, { at, home = (path) => path } = {}) {
  const unfitted = new Map();
  const bundle = appBundle(id, { at });
  const lines = traceSources(bundle);
  const { options, repo, root } = bundle;
  // Known modules by id. `path` is what to rebuild when the file changes.
  const known = new Map();
  const names = new Map();
  const files = new Map();

  function remember(found) {
    const key = [found.namespace, found.path, found.suffix].join('\0');
    if (!names.has(key)) {
      const name = 'hot:' + names.size;
      names.set(key, name);
      known.set(name, { ...found, name });
    }
    return names.get(key);
  }

  const split = {
    name: 'separate-modules',
    setup(b) {
      b.onResolve({ filter: /.*/ }, async (args) => {
        if (args.pluginData === inner) return;
        if (args.kind === 'entry-point') {
          const module = known.get(args.path);
          if (!module) return;
          const { path, namespace, suffix, pluginData, sideEffects } = module;
          return { path, namespace, suffix, pluginData, sideEffects };
        }
        // Style sheets and addresses inside one stay with esbuild.
        if (/^(?:import-rule|url-token|composes-from)$/.test(args.kind)) return;
        const found = await b.resolve(args.path, {
          importer: args.importer,
          namespace: args.namespace,
          resolveDir: args.resolveDir,
          kind: args.kind,
          pluginData: inner,
        });
        if (found.errors.length) return { errors: found.errors };
        if (found.external) return { path: found.path, external: true };
        if (['', 'file'].includes(found.namespace)) found.path = home(found.path);
        // A package can turn a Node module off for browsers.
        const off = ['', 'file'].includes(found.namespace) && !isAbsolute(found.path);
        return { path: remember(off ? { ...found, namespace: 'off', suffix: '' } : found), external: true };
      });
      b.onLoad({ filter: /.*/, namespace: 'off' }, () => ({ contents: 'module.exports = {}' }));
    },
  };
  // Add React Refresh's calls to whatever each loader returns, and to the
  // files that no loader touches.
  const extend = (contents, path) => (own(path) ? contents + '\n;' + refreshCalls(contents) : contents);
  const plugins = options.plugins.map((plugin) => ({
    ...plugin,
    setup: (b) =>
      plugin.setup({
        ...b,
        onLoad: (filter, load) =>
          b.onLoad(filter, async (args) => {
            const result = await loadOrLeave(load, args, unfitted);
            return typeof result?.contents === 'string' && args.namespace === 'file' && !args.suffix
              ? { ...result, contents: extend(result.contents, args.path) }
              : result;
          }),
      }),
  }));
  const refresh = {
    name: 'react-refresh',
    setup: (b) =>
      b.onLoad({ filter: /\.[jt]sx?$/, namespace: 'file' }, ({ path, suffix }) =>
        own(path) && !suffix
          ? { contents: extend(readFileSync(path, 'utf8'), path), loader: extname(path).slice(1) }
          : undefined,
      ),
  };

  // Build these modules and whatever they newly import.
  async function make(ids) {
    const made = new Map();
    let next = ids;
    while (next.length) {
      const before = known.size;
      const result = await build({
        ...options,
        banner: undefined,
        footer: undefined,
        globalName: undefined,
        entryPoints: next.map((name) => ({ in: name, out: name.slice(4) })),
        outdir: resolve('dist/hot', id),
        entryNames: '[name]',
        format: 'cjs',
        minify: false,
        legalComments: 'none',
        plugins: [split, ...plugins, refresh],
      });
      for (const file of result.outputFiles) {
        const name = file.path.match(/dist\/hot\/[^/]+\/(\d+)\.js$/)?.[1];
        if (!name) {
          files.set(file.path.split('/dist/hot/' + id + '/')[1], file.contents);
          continue;
        }
        // esbuild leaves out the export of a data file that is built alone.
        const data = !/\bexports\b/.test(file.text) && file.text.match(/^var (\w+_default) = /m)?.[1];
        made.set('hot:' + name, file.text + (data ? `module.exports = ${data};\n` : ''));
      }
      // A style sheet has no script. Its styles are in the site's bundle.css.
      for (const name of next) if (!made.has(name)) made.set(name, 'module.exports = {};');
      next = [...known.keys()].slice(before);
    }
    // A Node-style import of a module that was ESM in its source.
    for (const [name, code] of made) known.get(name).modern = /__toCommonJS\(/.test(code);
    for (const [name, code] of made)
      made.set(
        name,
        lines
          .shorten(code)
          .replace(/(__toESM\(require\("(hot:\d+)"\)), 1\)/g, (text, start, target) =>
            known.get(target).modern ? start + ')' : text,
          ),
      );
    return made;
  }

  const entry = remember({ path: root + '/src/App.tsx', namespace: 'file', suffix: '' });
  return {
    id,
    repo,
    root,
    entry,
    make,
    files,
    unfitted,
    // The modules made from a file on disk.
    from: (path) => [...known.values()].filter((module) => module.path === path).map(({ name }) => name),
    // A file that was removed, once nothing imports it any more.
    forget(path) {
      for (const [key, name] of names)
        if (known.get(name).path === path) {
          names.delete(key);
          known.delete(name);
        }
    },
    paths: () => [...new Set([...known.values()].filter((m) => m.namespace === 'file').map((m) => m.path))],
    describe: (name) => lines.locate(known.get(name).path, 1).replace(/:1$/, ''),
    locate: lines.locate,
  };
}

export const asScript = (made) =>
  'window.appPathHot.define({\n' +
  [...made]
    .map(([name, code]) => `${JSON.stringify(name)}(require,module,exports,$refresh){${code}\n}`)
    .join(',\n') +
  '});';
