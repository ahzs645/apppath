// What App Review can refuse and the source already shows: Apple's functions
// that need a reason in PrivacyInfo.xcprivacy, and private parts of iOS. The
// idea is from sdk-surface, which reads the built app on a Mac. This reads only
// the Swift and Objective-C source, so libraries are not covered.
//   https://github.com/baekjosh/sdk-surface
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

// Apple's list: "Describing use of required reason API".
const reasons = {
  FileTimestamp: {
    title: 'dates of files',
    uses: /\b(?:contentModificationDateKey|creationDateKey|fileModificationDate|NSFileCreationDate|NSFileModificationDate|getattrlist(?:bulk|at)?|fgetattrlist)\b|\bFileAttributeKey\.(?:creationDate|modificationDate)\b|\battributesOfItem\b[^\n]*\.(?:creationDate|modificationDate)\b|(?<![\w.])(?:l|f)?stat(?:at)?\(/,
  },
  SystemBootTime: {
    title: 'time since the start of the phone',
    uses: /\bsystemUptime\b|\bmach_absolute_time\b/,
  },
  DiskSpace: {
    title: 'free space',
    uses: /\bvolume(?:Available|Total)Capacity\w*Key\b|\bvolumeAvailableCapacity\w*\b|\.systemFreeSize\b|\.systemSize\b|(?<![\w.])f?statv?fs\(/,
  },
  ActiveKeyboards: { title: 'the keyboards in use', uses: /\bactiveInputModes\b/ },
  UserDefaults: {
    title: 'saved settings',
    uses: /\bUserDefaults\b|\bNSUserDefaults\b|@AppStorage\b|@SceneStorage\b/,
  },
};
const hidden = [
  [/Selector\(\s*\(?\s*"_|NSSelectorFromString\(\s*@?"_/, 'calls a private function by name'],
  [/(?:forKey|forKeyPath):\s*@?"_/, 'reads or sets a private value'],
  [/PrivateFrameworks|LSApplicationWorkspace|MobileGestalt/, 'names a private part of iOS'],
  [/"(?:App-)?[Pp]refs:(?:root)?/, 'opens a private address of Settings'],
  [/(?<![\w.])dlsym\(/, 'looks up a function while the app runs'],
];

// Comments say things that the code does not do. Lines keep their numbers.
export const withoutComments = (text) =>
  text.replace(/"(?:\\.|[^"\\\n])*"|\/\/[^\n]*|\/\*[^]*?\*\//g, (part) =>
    part[0] === '"' ? part : part.replace(/[^\n]/g, ' '),
  );

const skip = /^(?:\.|node_modules$|Pods$|build$|DerivedData$|vendor$|dist$)|Tests$/;
function* files(folder) {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (skip.test(entry.name)) continue;
    const path = join(folder, entry.name);
    if (entry.isDirectory()) yield* files(path);
    else if (entry.isFile()) yield path;
  }
}

export function reviewSource(root) {
  const all = [...files(root)];
  // Each app and extension has its own file, in its own folder.
  const targets = all
    .filter((path) => path.endsWith('/PrivacyInfo.xcprivacy') || path.endsWith('\\PrivacyInfo.xcprivacy'))
    .map((path) => {
      const text = readFileSync(path, 'utf8').replace(/<!--[^]*?-->/g, '');
      return {
        path,
        folder: dirname(path),
        has: new Set([...text.matchAll(/NSPrivacyAccessedAPICategory(\w+)/g)].map((match) => match[1])),
      };
    })
    .sort((a, b) => b.folder.length - a.folder.length);
  // An Expo app has its file made during the build, from what its settings say.
  const builds = all
    .filter((path) => /[\\/]app\.(?:json|config\.[cm]?[jt]s)$/.test(path))
    .map(dirname)
    .filter((folder) =>
      all.some(
        (path) =>
          !relative(folder, path).startsWith('..') &&
          /\.(?:json|[cm]?[jt]s)$/.test(path) &&
          readFileSync(path, 'utf8').includes('privacyManifests'),
      ),
    );
  const code = all.filter((path) => /\.(?:swift|mm?|h)$/.test(path));
  const missing = new Map();
  const found = [];
  for (const path of code) {
    const lines = withoutComments(readFileSync(path, 'utf8')).split('\n');
    const target = targets.find(({ folder }) => !relative(folder, path).startsWith('..'));
    const made = !target && builds.some((folder) => !relative(folder, path).startsWith('..'));
    lines.forEach((line, i) => {
      const place = `${relative(root, path)}:${i + 1}`;
      for (const [use, why] of hidden) if (use.test(line)) found.push({ place, why });
      for (const [category, { uses }] of Object.entries(reasons)) {
        if (!uses.test(line) || made || target?.has.has(category)) continue;
        const key = (target ? relative(root, target.path) : '') + '\n' + category;
        if (!missing.has(key)) missing.set(key, []);
        missing.get(key).push(place);
      }
    });
  }
  return {
    files: code.length,
    manifests: targets.length,
    made: builds.map((folder) => relative(root, folder) || '.'),
    missing: [...missing].map(([key, places]) => {
      const [manifest, category] = key.split('\n');
      return { manifest, category, title: reasons[category].title, places };
    }),
    hidden: found,
  };
}

export function sayReview({ files, manifests, made = [], missing, hidden }) {
  if (!files) return 'There is no Swift or Objective-C source here.';
  const list = (places) =>
    places
      .slice(0, 6)
      .map((place) => '    ' + place)
      .concat(places.length > 6 ? `    and ${places.length - 6} more` : [])
      .join('\n');
  const parts = missing.map(
    ({ manifest, category, title, places }) =>
      `The app reads ${title}, but ${manifest ? manifest + ' does not say why' : 'no PrivacyInfo.xcprivacy covers this code'}.\n  It needs NSPrivacyAccessedAPICategory${category} with a reason.\n${list(places)}`,
  );
  parts.push(...hidden.map(({ place, why }) => `${place} ${why}.`));
  return [
    ...(parts.length ? parts : ['Nothing found.']),
    ...(made.length
      ? [`The build makes the privacy file of ${made.join(' and ')}, so look at the built app for that one.`]
      : []),
    `Read ${files} source files and ${manifests} privacy files. Libraries and the built app are not covered. On a Mac, sdk-surface checks those.`,
  ].join('\n\n');
}
