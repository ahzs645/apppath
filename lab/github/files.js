// Which files of a repository are read, and what kind of app it holds. All of
// this is decided from the list of names and sizes, before anything is read.

// Most of a list that GitHub gives, and most that a phone can use. An engine
// with 8 MB of source takes seconds for each screen.
export const limits = {
  files: 1200,
  file: 1_000_000,
  total: 8_000_000,
  data: 1_500_000,
  picture: 6_000_000,
  pictures: 40_000_000,
  list: 20_000_000,
};
export const megabytes = (bytes) =>
  bytes < 950_000 ? Math.max(1, Math.round(bytes / 1000)) + ' KB' : (bytes / 1e6).toFixed(1) + ' MB';

// Nothing in these belongs to the app itself.
const skipped =
  /(?:^|\/)(?:\.[^/]+|Pods|Carthage|DerivedData|node_modules|build|vendor|third[_-]?party|fastlane|[^/]*(?:Tests?|Specs|Mocks))\//i;
const isSwift = (name) => /\.swift$/.test(name) && !/(?:^|\/)Package(?:@[^/]*)?\.swift$/.test(name);
// The words of the app in English. An old project has a folder for each language.
const isWords = (name) =>
  /\.xcstrings$/.test(name) ||
  (/\.strings$/.test(name) && !/(?:^|\/)(?!en\.|Base\.)[^/]+\.lproj\//.test(name));
const isAsset = (name) => /(?:set|xcassets)\/Contents\.json$/.test(name) || /set\/[^/]+\.svg$/i.test(name);
const isData = (name) =>
  /\.json$/.test(name) && !/(?:^|\/)(?:package(?:-lock)?|tsconfig[^/]*|Project)\.json$/i.test(name);
export const isPicture = (name) => /\.imageset\/[^/]+\.(?:png|jpe?g|pdf)$/i.test(name);
const sum = (list) => list.reduce((all, { size }) => all + (size || 0), 0);

// The folder that holds all of these, with a slash at its end.
function sharedFolder(names) {
  let [folder = ''] = names;
  folder = folder.slice(0, folder.lastIndexOf('/') + 1);
  for (const name of names)
    while (!name.startsWith(folder)) folder = folder.slice(0, folder.lastIndexOf('/', folder.length - 2) + 1);
  return folder;
}

const marks = /^(?:[^/]+\.(?:xcodeproj|xcworkspace)\/.*|Package\.swift|project\.yml|Podfile)$/;
// Pictures are often in a folder beside the source, so look for the project above it.
function projectOf(folder, list) {
  const up = (one) => one.slice(0, one.lastIndexOf('/', one.length - 2) + 1);
  for (let at = folder; ; at = up(at)) {
    if (list.some(({ name }) => name.startsWith(at) && marks.test(name.slice(at.length)))) return at;
    if (!at) return up(folder);
  }
}

/**
 * What to read of `list`, [{ name, size }]. Swift comes first. When the rest
 * does not fit any more, it says so in `left`.
 */
export function choose(list, path = '') {
  const inside = path ? list.filter(({ name }) => name === path || name.startsWith(path + '/')) : list;
  const own = inside.filter(
    ({ name }) => !skipped.test('/' + name.slice(path ? path.lastIndexOf('/') + 1 : 0)),
  );
  const swift = own.filter(({ name, size }) => isSwift(name) && size <= limits.file);
  const read = [...swift];
  // Beside the app there can be a server or a website with files of its own.
  const home = projectOf(sharedFolder(swift.map(({ name }) => name)), list);
  let room = Math.min(limits.total - sum(swift), 3 * limits.data);
  let data = limits.data;
  const left = own.filter(({ name, size }) => isSwift(name) && size > limits.file).map(({ name }) => name);
  if (swift.length && swift.length <= limits.files && room >= 0)
    for (const wanted of [isAsset, isWords, isData])
      for (const file of own.filter(({ name }) => name.startsWith(home) && wanted(name))) {
        const isTooMuch = file.size > room || (wanted === isData && file.size > data);
        if (read.length >= limits.files || file.size > limits.file / 2 || isTooMuch) {
          left.push(file.name);
          continue;
        }
        if (wanted === isData) data -= file.size;
        room -= file.size;
        read.push(file);
      }
  return {
    read,
    left,
    swift: swift.length,
    size: sum(read),
    tooLarge: swift.length > limits.files || sum(swift) > limits.total,
    pictures: own.filter(
      ({ name, size }) => name.startsWith(home) && isPicture(name) && size <= limits.picture,
    ),
    licence: list.find(({ name }) => /^(?:LICEN[SC]E|COPYING)(?:\.(?:md|txt))?$/i.test(name))?.name,
  };
}

/** Folders with Swift in them, for a repository that is too large as a whole. */
export function foldersOf(list, path = '', most = 12) {
  const start = path ? path + '/' : '';
  const folders = new Map();
  // An app has its Xcode project or its package beside it. Those are the best guess.
  const roots = new Set(
    list.flatMap(({ name }) => {
      const [, root] =
        name.match(/^(.*?)(?:^|\/)(?:[^/]+\.xcodeproj\/project\.pbxproj|Package\.swift)$/) || [];
      return root !== undefined && root.startsWith(path) && root !== path ? [root] : [];
    }),
  );
  for (const { name, size } of choose(list, path).swift ? list : []) {
    if (!name.startsWith(start) || !isSwift(name) || skipped.test('/' + name)) continue;
    const next = name.slice(start.length).split('/');
    const names = new Set(next.length > 1 ? [start + next[0]] : []);
    for (const root of roots) if (name.startsWith(root + '/')) names.add(root);
    for (const folder of names) {
      const row = folders.get(folder) || { path: folder, files: 0, size: 0, app: roots.has(folder) };
      row.files++;
      row.size += size;
      folders.set(folder, row);
    }
  }
  const fits = ({ files, size }) => files <= limits.files && size <= limits.total;
  return [...folders.values()]
    .sort((a, b) => fits(b) - fits(a) || b.app - a.app || b.files - a.files)
    .slice(0, most);
}

/** The kind of app that a repository without SwiftUI holds, in words. */
export function kindOf(list, packages = '') {
  const has = (pattern) => list.some(({ name }) => pattern.test(name) && !skipped.test('/' + name));
  if (/"(?:expo|react-native)"\s*:/.test(packages))
    return {
      kind: 'React Native',
      why: 'AppPath can show it from your own computer with “npm run expo”, not from a link yet.',
    };
  if (has(/(?:^|\/)pubspec\.yaml$/))
    return { kind: 'Flutter', why: 'Flutter apps have to be compiled first. AppPath cannot do that.' };
  if (has(/\.kt$/))
    return { kind: 'Android (Kotlin)', why: 'Kotlin has to be compiled first. A web page cannot do that.' };
  if (has(/\.swift$/)) return { kind: 'Swift', why: 'It has no SwiftUI view that AppPath could draw.' };
  if (has(/\.(?:m|mm|xib|storyboard)$/))
    return { kind: 'Objective-C', why: 'It has to be compiled first. A web page cannot do that.' };
  if (has(/(?:^|\/)package\.json$/) || has(/(?:^|\/)index\.html$/))
    return { kind: 'Web', why: 'AppPath shows apps written in SwiftUI from a link, not websites.' };
  return { kind: '', why: 'There is no Swift in it. AppPath shows apps written in SwiftUI from a link.' };
}

/** The name of a licence from the first lines of its file. */
export function licenceOf(text) {
  const start = String(text || '')
    .slice(0, 3000)
    .replace(/\s+/g, ' ');
  for (const [name, words] of [
    ['MIT', /Permission is hereby granted, free of charge[\s\S]*without restriction/i],
    ['Apache 2.0', /Apache License,? Version 2\.0/i],
    ['MPL 2.0', /Mozilla Public License,? (?:Version|v\.?) ?2\.0/i],
    ['AGPL 3', /GNU AFFERO GENERAL PUBLIC LICENSE Version 3/i],
    ['LGPL', /GNU LESSER GENERAL PUBLIC LICENSE/i],
    ['GPL 3', /GNU GENERAL PUBLIC LICENSE Version 3/i],
    ['GPL 2', /GNU GENERAL PUBLIC LICENSE Version 2/i],
    ['BSD', /Redistribution and use in source and binary forms/i],
    ['ISC', /Permission to use, copy, modify, and\/or distribute this software/i],
    ['Unlicense', /This is free and unencumbered software released into the public domain/i],
    ['CC0', /CC0 1\.0 Universal/i],
  ])
    if (words.test(start)) return name;
  return text ? 'Its own' : '';
}
