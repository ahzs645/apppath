// Finds the apps and the screens in Swift source, by reading it as text. It
// does not have to be right about everything: the engine draws what it can, and
// a screen that was missed can often still be reached inside the app.

// The name that instant/page/phone.js opens its sample screens from, and the
// folder in front of every file there.
export const root = 'TCGer/';
export const wrapper = root + 'AppPathPreviews.swift';
export const wholeApp = 'Whole app';
const most = 300;

/** The same text with blanks for comments and strings, so that a search finds only code. */
export function onlyCode(text) {
  const out = [];
  let at = 0;
  const blank = (from, to) => out.push(text.slice(from, to).replace(/[^\n]/g, ' '));
  function string(hashes) {
    const long = text.startsWith('"""', at);
    const end = (long ? '"""' : '"') + '#'.repeat(hashes);
    const inside = '\\' + '#'.repeat(hashes) + '(';
    let from = at;
    at += long ? 3 : 1;
    while (at < text.length) {
      if (text.startsWith(inside, at)) {
        at += inside.length;
        blank(from, at);
        code(')');
        from = at;
      } else if (text.startsWith(end, at)) {
        at += end.length;
        break;
      } else if (!hashes && text[at] === '\\') at += 2;
      else if (!long && text[at] === '\n') break;
      else at++;
    }
    blank(from, at);
  }
  function code(close) {
    let depth = 0;
    while (at < text.length) {
      const from = at;
      if (text.startsWith('//', at)) {
        const end = text.indexOf('\n', at);
        at = end < 0 ? text.length : end;
        blank(from, at);
      } else if (text.startsWith('/*', at)) {
        let nested = 0;
        do {
          if (text.startsWith('/*', at)) (nested++, (at += 2));
          else if (text.startsWith('*/', at)) (nested--, (at += 2));
          else at++;
        } while (nested && at < text.length);
        blank(from, at);
      } else if (text[at] === '"') string(0);
      else if (text[at] === '#' && /^#+"/.test(text.slice(at, at + 12))) {
        const [hashes] = text.slice(at).match(/^#+/);
        out.push(' '.repeat(hashes.length));
        at += hashes.length;
        string(hashes.length);
      } else {
        const letter = text[at++];
        out.push(letter);
        if (close && letter === '(') depth++;
        if (close && letter === ')' && !depth--) return;
      }
    }
  }
  // Interpolation inside interpolation goes deep only in text made to break this.
  try {
    code();
  } catch {
    return '';
  }
  return out.join('');
}

const opens = { '}': '{', ')': '(', ']': '[' };
/** For each opening bracket the place where it closes. One walk through the text. */
function closings(code) {
  const ends = new Map(),
    open = [];
  for (let at = 0; at < code.length; at++) {
    const letter = code[at];
    if ('({['.includes(letter)) open.push(at);
    else if (opens[letter]) {
      // Code inside #if can leave one open. The next that fits closes both.
      const from = open.findLastIndex((place) => code[place] === opens[letter]);
      if (from >= 0 && open.length - from < 50) {
        ends.set(open[from], at);
        open.length = from;
      }
    }
  }
  return ends;
}
/** The body with blanks for all that is inside brackets of its own. */
function top(code) {
  let depth = 0,
    out = '';
  for (const letter of code) {
    if (')}]'.includes(letter)) depth--;
    out += depth > 0 && letter !== '\n' ? ' ' : letter;
    if ('({['.includes(letter)) depth++;
  }
  return out;
}

// Every part of this has a limit, so that no text can make the search slow.
const kindsOfType =
  /((?:@[\w.]{1,60}(?:\([^)\n]{0,200}\))?\s{1,40}){0,8})((?:(?:public|private|fileprivate|internal|final|open|nonisolated)\s{1,9}){0,4})\b(struct|class|enum|actor|extension)\s{1,9}([\w.]{1,120})\s{0,9}(<[^{}]{0,300}?>)?\s{0,9}(?::([^{}]{0,600}?))?\{/g;
const mostTypes = 1500;
/** Every type in a file with its body, also those inside others. */
function typesOf(file, text, code) {
  const found = [];
  const ends = closings(code);
  const inside = [];
  for (const match of code.matchAll(kindsOfType)) {
    if (found.length >= mostTypes) break;
    const open = match.index + match[0].length - 1;
    const close = ends.get(open);
    if (close === undefined) continue;
    while (inside.length && inside.at(-1) < open) inside.pop();
    const [, marks, access, word, name, generic, parents = ''] = match;
    found.push({
      file,
      name,
      word,
      main: /@main\b/.test(marks),
      hidden: /private/.test(access),
      generic: !!generic,
      nested: inside.length > 0,
      parents: parents
        .replace(/\bwhere\b[^]*/, '')
        .split(/[,&]/)
        .map((parent) => parent.trim().split('.').at(-1)),
      get code() {
        return code.slice(open + 1, close);
      },
      get text() {
        return text.slice(open + 1, close);
      },
    });
    inside.push(close);
  }
  return found;
}

const own =
  /@(?:Environment|EnvironmentObject|FocusState|GestureState|AccessibilityFocusState|Namespace|AppStorage|SceneStorage|Query|FetchRequest|SectionedFetchRequest|ScaledMetric|UIApplicationDelegateAdaptor|FocusedValue|FocusedBinding)\b/;
/** Does Type() work, as far as its text says? */
export function opensAlone({ code, generic }) {
  if (generic) return false;
  const flat = top(code);
  const ends = closings(code);
  const inits = [...code.matchAll(/(?:^|[\s;}])init\s*[?!]?\s*\(/g)]
    // Not those of a type inside this one.
    .filter(({ index, 0: text }) => flat.slice(index, index + text.length).includes('init'))
    .map(({ index, 0: text }) => {
      const open = index + text.length - 1;
      return code.slice(open + 1, ends.get(open));
    });
  if (inits.length)
    return inits.some((list) => {
      const names = top(list)
        .split(',')
        .filter((part) => part.trim());
      return names.every((part) => part.includes('='));
    });
  // A stored value without a value of its own has to come from outside.
  for (const [line] of flat.matchAll(/(?:^|\n|;)[^\n;]*?\b(?:let|var)\s+\w+[^\n;]*/g)) {
    if (/\b(?:static|lazy)\s/.test(line) || own.test(line)) continue;
    const [, word, rest] = line.match(/\b(let|var)\s+\w+([^\n]*)/);
    if (/=|\{/.test(rest)) continue;
    // The mark can be on the line before.
    const before = flat
      .slice(0, flat.indexOf(line) + 1)
      .trimEnd()
      .split('\n')
      .at(-1);
    if (/^\s*@[\w.]+(?:\s*\([^\n]*\))?\s*$/.test(before) && own.test(before)) continue;
    if (word === 'var' && /\?\s*$/.test(rest) && !/@Binding|@Bindable|@ObservedObject/.test(line)) continue;
    return false;
  }
  return true;
}

/** "HomeListView" as words: "Home list view". */
export function wordsOf(name) {
  const words = name
    .replace(/_/g, ' ')
    .replace(/([a-z\d])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .trim()
    .split(/\s+/);
  return words.map((word, i) => (i && !/^[A-Z\d]{2,}$/.test(word) ? word.toLowerCase() : word)).join(' ');
}

const folderOf = (name) => name.slice(0, Math.max(0, name.lastIndexOf('/')));
const isIn = (name, folder) => !folder || name.startsWith(folder + '/');
/** The highest folder of each @main that has no other @main in it. */
function homes(mains) {
  for (const main of mains) {
    const parts = folderOf(main.file).split('/').filter(Boolean);
    const others = mains.filter((other) => other !== main);
    for (let n = 0; n <= parts.length; n++) {
      const folder = parts.slice(0, n).join('/');
      if (others.some(({ file }) => isIn(file, folder))) continue;
      main.home = folder;
      break;
    }
  }
}

// The scene that an app opens with, as a view that the engine can draw. What the
// app keeps for its scenes comes along.
function sceneView({ name, code, text }) {
  const ends = closings(code);
  const body = code.match(/\bvar\s+body\s*:\s*some\s+Scene\s*\{/);
  if (!body) return undefined;
  const start = body.index + body[0].length - 1;
  const end = ends.get(start) ?? -1;
  const scene = code.slice(start, end);
  const group = scene.match(/\b(?:WindowGroup|Window)\b\s*/);
  if (!group || end < 0) return undefined;
  let open = start + group.index + group[0].length;
  if (code[open] === '(') open = (ends.get(open) ?? code.length) + 1;
  while (/\s/.test(code[open])) open++;
  const close = code[open] === '{' && ends.get(open);
  if (!close) return undefined;
  const content = text.slice(open + 1, close);
  // What the app gives to all its views: on the scene, or on its first view.
  const given = new Map();
  const take = (from, to) => {
    const level = top(code.slice(from, to));
    for (const { index, 0: step, 1: word } of level.matchAll(
      /\.(modelContainer|environmentObject|environment)\s*\(/g,
    )) {
      const first = from + index + step.length - 1;
      const last = ends.get(first);
      if (last) given.set('.' + word + text.slice(first, last + 1), from > close);
    }
  };
  take(open + 1, close);
  take(close + 1, end);
  const lines = (all) =>
    [...given]
      .filter(([, scene]) => all || scene)
      .map(([line]) => '\n            ' + line)
      .join('');
  const kept = (text.slice(0, body.index) + text.slice(end + 1)).replace(
    /^[^\n]*@(?:UIApplicationDelegateAdaptor|Environment\(\\\.scenePhase\))[^\n]*$/gm,
    (line) => (/scenePhase/.test(line) ? line : ''),
  );
  const view = (title, more, inside, modifiers) =>
    `struct ${title}: View {\n${kept}\n${more}    var body: some View {\n        Group {${inside}}${modifiers}\n    }\n}\n`;
  return {
    name: wholeApp,
    code:
      view('AppPathWholeApp', '', content, lines(false)) +
      // A screen that opens by itself gets the same from the app.
      (given.size
        ? view(
            'AppPathInApp<Screen: View>',
            '    @ViewBuilder var screen: () -> Screen\n',
            ' screen() ',
            lines(true),
          )
        : ''),
    view: 'AppPathWholeApp()',
    gives: given.size > 0,
  };
}

const quoted = (text) => JSON.stringify(text.replace(/[\\"\n]/g, ' ').trim());
/** The #Preview parts of a file and what a PreviewProvider shows. */
function previewsIn(file, text, code, types) {
  const found = [];
  if (!/#Preview\b|\bPreviewProvider\b/.test(code)) return found;
  const ends = closings(code);
  for (const { index, 0: start } of code.matchAll(/#Preview\b\s*/g)) {
    let open = index + start.length;
    let title;
    if (code[open] === '(') {
      const close = ends.get(open) ?? open;
      title = text.slice(open + 1, close).match(/^\s*"((?:[^"\\]|\\.)*)"/)?.[1];
      open = close + 1;
      while (/\s/.test(code[open])) open++;
    }
    const close = code[open] === '{' ? (ends.get(open) ?? -1) : -1;
    if (close > 0)
      found.push({ file, title, body: text.slice(open + 1, close), code: code.slice(open + 1, close) });
  }
  for (const type of types.filter(({ parents }) => parents.includes('PreviewProvider'))) {
    const start = type.code.match(/\bstatic\s+var\s+previews\s*:\s*some\s+View\s*\{/);
    if (!start) continue;
    const open = start.index + start[0].length - 1;
    const close = closings(type.code).get(open);
    if (close)
      found.push({ file, body: type.text.slice(open + 1, close), code: type.code.slice(open + 1, close) });
  }
  // A UIKit preview returns a view controller, which the engine cannot draw.
  return found.filter(({ code }) => !/\bUI\w*(?:Controller|View)\s*\(/.test(code) && code.trim());
}

const large =
  /\.navigationTitle\b|\bNavigation(?:Stack|View|SplitView)\b|\b(?:List|Form|TabView|ScrollView)\b\s*[({]|\.toolbar\b/;
const hasStack = /\bNavigation(?:Stack|View|SplitView)\b/;

/**
 * The apps and screens in `files`, { name: text }. Without `app` it takes the
 * first app. Returns the names of the files that this app does not use, because
 * two apps in a repository often have types with the same name.
 */
export function readProject(files, app) {
  const types = [],
    previews = [],
    imports = new Map();
  let swiftUI = 0,
    uiKit = 0;
  const codes = new Map();
  for (const [file, text] of Object.entries(files)) {
    if (typeof text !== 'string' || !file.endsWith('.swift')) continue;
    const code = onlyCode(text);
    codes.set(file, code);
    const here = typesOf(file, text, code);
    types.push(...here);
    previews.push(...previewsIn(file, text, code, here));
    for (const [, name] of code.matchAll(
      /^\s*(?:@\w+\s+)*import\s+(?:(?:struct|class|enum|func)\s+)?(\w+)/gm,
    ))
      imports.set(name, [...(imports.get(name) || []), file]);
    if (/\bimport\s+SwiftUI\b/.test(code)) swiftUI++;
    if (/\bimport\s+UIKit\b/.test(code)) uiKit++;
  }
  const mains = types.filter(({ main }) => main);
  homes(mains);
  const scenes = mains.filter(({ parents }) => parents.includes('App'));
  const allNames = Object.keys(files);
  const apps = scenes
    .map(({ name, file, home }) => ({
      name: wordsOf(name.replace(/App$/, '') || name),
      file,
      files: allNames.filter((one) => isIn(one, home ?? folderOf(file))).length,
    }))
    .sort((a, b) => b.files - a.files);
  const chosen = apps.find(({ file }) => file === app) || apps[0];
  // The folders of the other apps, widgets and watch apps are not this app's.
  // Without a SwiftUI app, its screens can be anywhere, except in a widget.
  const others = mains.filter(
    ({ file, parents }) =>
      file !== chosen?.file &&
      (chosen || parents.some((parent) => /^(?:App|Widget|WidgetBundle)$/.test(parent))),
  );
  const without = new Set(others.map(({ file }) => file));
  for (const { home } of others)
    if (home) for (const name of allNames) if (isIn(name, home)) without.add(name);

  const names = new Set();
  const screens = [];
  let extra = '';
  const add = (row) => {
    if (screens.length >= most) return;
    let name = row.name.slice(0, 80);
    for (let n = 2; names.has(name); n++) name = row.name.slice(0, 76) + ' ' + n;
    names.add(name);
    screens.push({ ...row, name });
  };
  const main = chosen && scenes.find(({ file }) => file === chosen?.file);
  const whole = main && sceneView(main);
  if (whole) {
    extra = whole.code;
    add({ name: whole.name, group: 'App', view: whole.view, file: main.file });
  }
  const views = types.filter(({ file, parents }) => parents.includes('View') && !without.has(file));
  const byName = new Map(views.map((view) => [view.name, view]));
  const shown = new Set();
  for (const { file, title, body, code } of previews) {
    if (without.has(file)) continue;
    const words = (code.match(/\b[A-Z]\w*/g) || []).filter((word) => byName.has(word));
    const shows = byName.get(words[0]);
    // This one is there already.
    if (words.length === 1 && !without.has(shows.file)) shown.add(shows.name);
    add({
      name:
        title ||
        (shows && !/Preview|Wrapper|Host/.test(shows.name) && wordsOf(shows.name)) ||
        wordsOf(
          file
            .split('/')
            .at(-1)
            .replace(/\.swift$/, ''),
        ),
      group: 'Previews in the code',
      view: body,
      file,
    });
  }
  let needs = 0;
  const rows = [];
  for (const view of views) {
    if (view.nested || view.word !== 'struct' || shown.has(view.name)) continue;
    if (!opensAlone(view)) {
      needs++;
      continue;
    }
    const screen = large.test(view.code) || /(?:Screen|Page|Tab)$/.test(view.name);
    const stack = /\.navigationTitle\b|\.toolbar\b/.test(view.code) && !hasStack.test(view.code);
    const alone = stack ? `NavigationStack { ${view.name}() }` : view.name + '()';
    rows.push({
      name: wordsOf(view.name),
      group: screen ? 'Screens' : 'Parts',
      view: whole?.gives ? `AppPathInApp { ${alone} }` : alone,
      file: view.file,
    });
  }
  const order = (a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
  for (const group of ['Screens', 'Parts'])
    rows
      .filter((row) => row.group === group)
      .sort(order)
      .forEach(add);
  return {
    app: chosen,
    apps,
    screens,
    needs,
    without: [...without],
    swiftUI,
    uiKit,
    views: views.length,
    missing: missingOf({ types, imports, codes, without, files }),
    text:
      'import SwiftUI\n' +
      extra +
      screens.map(({ name, view }) => `#Preview(${quoted(name)}) {\n    ${view}\n}\n`).join(''),
  };
}

// What comes with iOS. Anything else that is imported and has no folder in the
// repository is a package from elsewhere.
const system = new Set(
  (
    'Accelerate Accessibility AppIntents AppKit ARKit AudioToolbox AuthenticationServices AVFoundation AVFAudio AVKit ' +
    'BackgroundTasks CallKit Charts CloudKit Combine Contacts ContactsUI CoreBluetooth CoreData CoreFoundation CoreGraphics ' +
    'CoreHaptics CoreImage CoreLocation CoreLocationUI CoreMedia CoreML CoreMotion CoreNFC CoreSpotlight CoreTelephony CoreText ' +
    'CoreTransferable CoreVideo CryptoKit Darwin DeveloperToolsSupport DeviceCheck Dispatch EventKit EventKitUI FamilyControls ' +
    'Foundation FoundationModels GameController GameKit HealthKit HealthKitUI HomeKit ImageIO ImagePlayground Intents IOKit ' +
    'LinkPresentation LocalAuthentication MapKit MediaPlayer MessageUI Messages Metal MetalKit MetricKit ModelIO ' +
    'MultipeerConnectivity MusicKit NaturalLanguage NearbyInteraction Network NetworkExtension Notifications Observation ' +
    'ObjectiveC os OSLog PassKit PDFKit PencilKit Photos PhotosUI PlaygroundSupport QuartzCore QuickLook RealityKit ReplayKit SafariServices ' +
    'SceneKit ScreenTime Security SensitiveContentAnalysis simd Social Spatial Speech SpriteKit StoreKit Swift SwiftData ' +
    'SwiftUI Symbols Synchronization SystemConfiguration Testing TipKit Translation UIKit UniformTypeIdentifiers UserNotifications ' +
    'UserNotificationsUI Vision VisionKit VideoToolbox WatchConnectivity WatchKit WeatherKit WebKit WidgetKit XCTest ActivityKit ' +
    'AdServices AdSupport AppTrackingTransparency CompositorServices RealityFoundation CFNetwork CommonCrypto Compression'
  ).split(' '),
);
const areas = [
  ['maps', /\bMap\s*[({]|\bMKMapView\b/, 'MapKit'],
  ['web pages', /\bWebView\s*\(|\bWKWebView\b/, 'WebKit'],
  ['video', /\bVideoPlayer\s*\(|\bAVPlayerLayer\b/, 'AVKit'],
  ['the camera', /\bAVCaptureSession\b|\bUIImagePickerController\b/, ''],
  ['3D', /\b(?:RealityView|SceneView|ARView|MTKView|SCNView)\b/, ''],
];
function missingOf({ types, imports, codes, without, files }) {
  const used = [...codes].filter(([file]) => !without.has(file));
  const folders = new Set(Object.keys(files).flatMap((name) => name.split('/').slice(0, -1)));
  const isUsed = (list) => list.some((file) => !without.has(file));
  return {
    packages: [...imports]
      .filter(
        ([name, list]) => !system.has(name) && !name.startsWith('_') && !folders.has(name) && isUsed(list),
      )
      .map(([name]) => name)
      .sort(),
    // UIKit inside SwiftUI is a grey box.
    uiKit: types.filter(
      ({ file, parents }) =>
        !without.has(file) && parents.some((parent) => /^UIView(?:Controller)?Representable$/.test(parent)),
    ).length,
    areas: areas.filter(([, pattern]) => used.some(([, code]) => pattern.test(code))).map(([name]) => name),
    // The engine has no font for these.
    asian: used.some(([file]) => /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(files[file])),
    web: used.some(([, code]) => /\bAsyncImage\s*\(/.test(code)),
  };
}
