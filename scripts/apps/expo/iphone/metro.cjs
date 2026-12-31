// Expo's web version of a project, made from the project's iPhone files.
//
// A web build takes Header.web.tsx before Header.tsx, and Platform.OS is 'web'. Then an
// app that has two layouts shows its website. Here the project's own code is read as on
// an iPhone, and its packages as in a browser, because a browser has to run them.
// Expo reads this file when EXPO_OVERRIDE_METRO_CONFIG names it. The project is not changed.
const { existsSync, readdirSync, readFileSync, realpathSync } = require('node:fs');
const { createRequire } = require('node:module');
const { dirname, join, sep } = require('node:path');
const { pathToFileURL } = require('node:url');

const here = realpathSync(__dirname);
const parts = join(here, 'parts') + sep;
const first = (files) => files.find((file) => existsSync(file));

/** The project's own Metro settings, or Expo's usual ones. */
async function settingsOf(project) {
  const names = ['js', 'cjs', 'mjs', 'ts', 'cts', 'mts', 'json'].map((end) =>
    join(project, 'metro.config.' + end),
  );
  const file = first(names);
  if (!file)
    return createRequire(join(project, 'package.json'))('expo/metro-config').getDefaultConfig(project);
  if (file.endsWith('.json')) return JSON.parse(readFileSync(file, 'utf8'));
  const found = await import(pathToFileURL(file).href);
  const config = found.default ?? found;
  return typeof config === 'function' ? config({}) : config;
}

const ends = ['tsx', 'ts', 'jsx', 'js'];
const native =
  /\b(?:requireNative(?:Module|View|ViewManager|Component)|codegenNativeComponent|TurboModuleRegistry)\b/;
const refuses = /not (?:available|implemented|supported)|unsupported|unavailable/i;
const has = (file, words) => words.test(readFileSync(file, 'utf8'));

const plain = new Map();
/** A package of plain JavaScript. With Swift code or files for the web it is not one. */
function isPlain(path) {
  const cut = path.lastIndexOf(sep + 'node_modules' + sep) + 14;
  const folder = path.slice(0, cut) + /^(?:@[^/\\]+[/\\])?[^/\\]+/.exec(path.slice(cut))[0];
  if (!plain.has(folder))
    plain.set(
      folder,
      !existsSync(join(folder, 'ios')) &&
        !readdirSync(folder, { recursive: true }).some((file) =>
          /\.podspec$|\.(?:web|native|ios)\.[jt]sx?$/.test(file),
        ),
    );
  return plain.get(folder);
}
// All that such a file does is to stop.
const stop = /throw new Error\(['"`][^'"`]{0,60}\bnot (?:implemented|available|supported) on (?:the )?web/i;
const stops = (file) => {
  const code = readFileSync(file, 'utf8').replace(/\/\*[^]*?\*\/|\/\/.*/g, '');
  return code.length < 700 && stop.test(code) && code.split(/\bfunction\b|=>/).length < 3;
};
const chosen = new Map();
/** The iPhone file in the place of a web file, or the same file if there is none. */
function iphoneFile(path) {
  const found = /^(.*?)(\.web)?\.[jt]sx?$/.exec(path);
  if (!found) return path;
  if (chosen.has(path)) return chosen.get(path);
  const [, base, web] = found;
  const other = first(['.ios', '.native', ''].flatMap((kind) => ends.map((end) => base + kind + '.' + end)));
  // Swift or Objective-C code does the work of this one, so its web version is better, if it is one.
  const keep = !other || (web && !has(path, refuses) && has(other, native));
  const answer = keep ? path : other;
  chosen.set(path, answer);
  return answer;
}

// Packages that do less in a browser, or nothing. These parts do what the iPhone version does.
const stands = {
  'react-native-pager-view': 'pager.js',
  'react-native-keyboard-controller': 'keyboard.js',
  'expo-glass-effect': 'glass.js',
  'expo-web-browser': 'web-browser.js',
};

module.exports = async () => {
  const project = process.cwd();
  const config = await settingsOf(project);
  const before = config.resolver?.resolveRequest;
  const controls = join(here, '../../controls');
  const ours = (path) => path.startsWith(here + sep) || path.startsWith(controls + sep);
  const own = (path) => !path.includes(sep + 'node_modules' + sep) && !ours(path);
  const asIphone = (path) => own(path) || (!ours(path) && isPlain(path));
  const entry = join(project, 'package.json');

  function resolveRequest(context, name, platform) {
    const plain = (context, name) =>
      before ? before(context, name, platform) : context.resolveRequest(context, name, platform);
    if (platform !== 'web') return plain(context, name);
    const from = context.originModulePath;
    // The parts use the project's packages.
    if (ours(from)) {
      if (name.startsWith('.')) return { type: 'sourceFile', filePath: join(dirname(from), name) };
      return context.resolveRequest({ ...context, originModulePath: entry }, name, platform);
    }
    if (name === 'react-native')
      return {
        type: 'sourceFile',
        filePath: parts + (asIphone(from) ? 'react-native.js' : 'react-native-package.js'),
      };
    if (/^expo(?:-modules-core)?$/.test(name) && from !== entry)
      return { type: 'sourceFile', filePath: parts + name + '.js' };
    // Expo's compiler has already chosen one file of React Native Web for each name.
    const part = /^react-native-web\/dist\/(?:cjs\/)?(index(?:\.js)?|exports\/\w+)$/.exec(name)?.[1];
    if (part && (asIphone(from) || part === 'exports/FlatList')) {
      const file = part.startsWith('index')
        ? parts + 'react-native.js'
        : first([parts + part + '.js', join(controls, 'native', part.slice(8) + '.jsx')]);
      if (file) return { type: 'sourceFile', filePath: file };
    }
    if (name === 'react-native-reanimated' && own(from))
      return { type: 'sourceFile', filePath: parts + 'reanimated.js' };
    if (stands[name]) return { type: 'sourceFile', filePath: parts + stands[name] };
    let result;
    try {
      result = plain(context, name);
    } catch (error) {
      // A project can refuse a package on the web that its iPhone files use.
      if (!before) throw error;
      try {
        result = context.resolveRequest(context, name, platform);
      } catch {
        throw error;
      }
    }
    if (result?.type !== 'sourceFile') return result;
    if (!own(result.filePath)) {
      // A package that has a file for the web only to stop there would stop the app too.
      return /\.web\.[jt]sx?$/.test(result.filePath) && stops(result.filePath)
        ? { type: 'sourceFile', filePath: parts + 'nothing.js' }
        : result;
    }
    return { ...result, filePath: iphoneFile(result.filePath) };
  }
  return {
    ...config,
    watchFolders: [...(config.watchFolders ?? []), here, controls],
    resolver: { ...config.resolver, resolveRequest },
    // Another key, so that the usual web version does not find these files in the cache.
    cacheVersion: (config.cacheVersion ?? '') + ':apppath-iphone',
  };
};
module.exports.iphoneFile = iphoneFile;
