// Lists the components in the source of each app: the file and lines of each,
// and which others it uses. The viewer looks up what a place on the screen
// belongs to. Run this again after changing a pinned app:
//   node scripts/apps/views/component-index.js
// With --coverage it compares the views that the source opens with the app map:
//   node scripts/apps/views/component-index.js --coverage
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// The code is formatted by a tool, so what starts at the margin ends there.
export function readTsx(text) {
  const lines = text.split('\n');
  const found = [];
  lines.forEach((line, i) => {
    const match = line.match(
      /^(?:export )?(?:default )?(?:async )?(?:function|const|class) ([A-Z][A-Za-z0-9]*)\b(?!.*[^=]=\s*[\d'"`[{])/,
    );
    if (!match || /^[A-Z0-9_]+$/.test(match[1])) return;
    let end = i;
    // A line such as "}: { title: string }) {" ends the list of what goes in, not the component.
    const goesOn = (next) => !/^[})\]]/.test(next) || /^[})\]].*[{([]\s*$/.test(next);
    if (!/;\s*$/.test(line)) while (end < lines.length - 1 && goesOn(lines[end + 1])) end++;
    const body = lines.slice(i, end + 1).join('\n');
    // A component has elements in it.
    if (/<[A-Za-z][\w.]*[\s/>]/.test(body.slice(line.length)))
      found.push([match[1], i + 1, Math.min(lines.length, end + 2), body, /<([A-Z][A-Za-z0-9]*)\b/g]);
  });
  return found;
}
export function readSwift(text) {
  const lines = text.split('\n');
  const found = [];
  lines.forEach((line, i) => {
    const match = line.match(
      /^(\s*)(?:(?:private|fileprivate|public|internal) )?struct (\w+)(?:<.*>)?\s*:.*\b(?:View|ViewModifier|ButtonStyle)\b/,
    );
    if (!match) return;
    const closes = match[1] + '}';
    let end = i;
    while (end < lines.length - 1 && lines[end] !== closes) end++;
    found.push([
      match[2],
      i + 1,
      end + 1,
      lines.slice(i + 1, end).join('\n'),
      /(?<![.\w])([A-Z]\w+)(?=\s*[({])/g,
    ]);
  });
  return found;
}
export function readKotlin(text) {
  const lines = text.split('\n');
  const found = [];
  lines.forEach((line, i) => {
    const match = line.match(
      /^(\s*)(?:@\w+(?:\([^)]*\))?\s+)*(?:(?:private|internal|public|inline)\s+)*fun (?:\w+\.)?([A-Z]\w*)\s*\(/,
    );
    // The mark can stand on its own line above.
    let first = i;
    while (first && /^\s*(?:@[\w.]+(?:\(.*\))?\s*)+$/.test(lines[first - 1])) first--;
    if (!match || !lines.slice(first, i + 1).some((one) => /@Composable\b/.test(one))) return;
    const closes = new RegExp('^' + match[1] + '\\}');
    // One without a body in braces, or all on one line, ends where it starts.
    let end = i;
    if (!/\}\s*$|\)\s*=\s*\S.*$/.test(line)) while (end < lines.length - 1 && !closes.test(lines[end])) end++;
    found.push([
      match[2],
      i + 1,
      end + 1,
      lines
        .slice(i, end + 1)
        .join('\n')
        .slice(line.indexOf('(')),
      /(?<![.\w])([A-Z]\w+)(?=\s*[({])/g,
    ]);
  });
  return found;
}

function* sourceFiles(roots, type) {
  for (const [prefix, folder, base] of roots) {
    if (!existsSync(folder)) continue;
    for (const name of readdirSync(folder, { recursive: true }).sort())
      if (type.test(name) && !/(?:^|\/)(?:node_modules|build|dist|__tests__)\/|\.test\.|Tests?\//.test(name))
        yield [prefix + base + name, readFileSync(join(folder, name), 'utf8')];
  }
}

function index(roots, type, read) {
  const files = {};
  const names = new Set();
  for (const [file, text] of sourceFiles(roots, type)) {
    const list = read(text);
    if (!list.length) continue;
    files[file] = list;
    for (const [component] of list) names.add(component);
  }
  return Object.fromEntries(
    Object.entries(files).map(([file, list]) => [
      file,
      list.map(([name, from, to, body, uses]) => [
        name,
        from,
        to,
        [...new Set([...body.matchAll(uses)].map(([, used]) => used))].filter(
          (used) => used !== name && names.has(used),
        ),
      ]),
    ]),
  );
}

// The views that the source opens as a sheet, a page or a tab. It looks for the
// words that open one and for the first view after them, so it finds too many
// rather than too few. The way of looking comes from app-map (app_map.py), MIT,
// Copyright (c) 2026 Paul Schmidt. See ../licenses/app-map-skill.txt.
const reach = 400;
const ways = {
  swift: [
    [/\.sheet\s*\(/g, 'sheet'],
    [/\.fullScreenCover\s*\(/g, 'full screen'],
    [/\.popover\s*\(/g, 'popover'],
    [/\.navigationDestination\s*\(/g, 'page'],
    [/\bNavigationLink\b/g, 'link'],
    [/\bTab\s*\(/g, 'tab'],
    [/\bcase \.\w+(?:, \.\w+)*:/g, 'choice'],
  ],
  tsx: [
    [/<(?:Modal|FullScreen|ModalSheet|BottomSheet|SidePanel|PageStack)\b/g, 'sheet'],
    [/<(?=[A-Z]\w*(?:Sheet|Screen|Page|Panel|Viewer|Dialog|Workspace)\b)/g, 'view'],
  ],
};
const isView = {
  swift: /(?:View|Sheet|Screen|Page|Panel)$/,
  tsx: /(?:Sheet|Screen|Page|Panel|Viewer|Dialog|Workspace)$/,
};
// Parts of a screen, however they are called.
const isPart = /(?:Row|Card|Cell|Badge|Chip|Label|Thumbnail|Image|Header|Footer|Icon|Button)(?:View)?$/;

export function readOpened(text, language, names) {
  const found = [];
  const openers = ways[language]
    .flatMap(([words, how]) => [...text.matchAll(words)].map((match) => ({ at: match.index, how, match })))
    .sort((a, b) => a.at - b.at);
  openers.forEach(({ at, how, match }, i) => {
    const from = at + match[0].length;
    // A choice ends at the next one. The words in a sheet's own brackets do not end it.
    const next = openers[i + 1]?.at ?? text.length;
    const part = text.slice(from, Math.min(from + reach, Math.max(next, from + (how === 'view' ? 60 : 0))));
    const used = [
      ...part.matchAll(language === 'tsx' ? /(?:^|<)([A-Z]\w+)\b/g : /(?<![.\w])([A-Z]\w+)(?=\s*[({])/g),
    ]
      .map(([, name]) => name)
      .find((name) => names.has(name) && isView[language].test(name) && !isPart.test(name));
    if (used) found.push({ view: used, how, line: text.slice(0, at).split('\n').length });
  });
  return found;
}

const android = 'mobile-apps/android/app/src/main/java/com/ahmadjalil/tcger/';
const mobile = resolve(process.env.MOBILE_SOURCES || '.sources/mobile');
const newer = resolve('.sources/field-update');
const source = 'apps/mobile/src/';
const sources = {
  pgmaps: {
    roots: [
      ['', join(mobile, 'pgmaps', source), source],
      ['newer/', join(newer, source), source],
    ],
    type: /\.tsx$/,
    read: readTsx,
    language: 'tsx',
    // The app's own sheets and pages that others are built from, and Android's.
    leave: /components\/native\/|\.android\.tsx$|(?:^|\/)dev\//,
  },
  tcger: {
    roots: [['', join(mobile, 'tcger/mobile-apps/ios/TCGer/TCGer'), 'TCGer/']],
    type: /\.swift$/,
    read: readSwift,
    language: 'swift',
    leave: /Debug/,
  },
  android: {
    roots: [['', resolve(process.env.TCGER_ANDROID || '.sources/tcger-android', android), android]],
    type: /\.kt$/,
    read: readKotlin,
  },
};

// Each view that is opened, and the component that opens it.
export function openedViews(app) {
  const { roots, type, read, language, leave } = sources[app];
  const files = [...sourceFiles(roots, type)].filter(([file]) => !leave.test(file));
  const parts = files.map(([file, text]) => [file, text, read(text)]);
  const names = new Set(parts.flatMap(([, , list]) => list.map(([name]) => name)));
  return parts.flatMap(([file, text, list]) =>
    readOpened(text, language, names).flatMap(({ view, how, line }) => {
      const from = list.filter(([, first, last]) => line >= first && line <= last).at(-1)?.[0];
      return view === from ? [] : [{ view, how, from, file, line }];
    }),
  );
}

// Compares them with a map whose screens list their components (`views`).
// What is only in the code is marked `code`, because nobody has seen it work.
export function coverageOf(map, opened) {
  const showing = (view) => map.screens.filter((screen) => screen.views?.includes(view)).map(({ id }) => id);
  const all = [...new Set(opened.map(({ view }) => view))].sort();
  const missing = all.filter((view) => !showing(view).length);
  const seen = new Set();
  const links = [];
  for (const { view, how, from, file, line } of opened) {
    const starts = showing(from);
    const ends = showing(view);
    const known = map.links.some(({ from: a, to: b }) => starts.includes(a) && ends.includes(b));
    // A sheet that lies over its own screen shows both views at once.
    if (!starts.length || known || ends.some((id) => starts.includes(id)) || seen.has(from + '>' + view))
      continue;
    seen.add(from + '>' + view);
    links.push({
      code: true,
      from: starts[0],
      ...(ends.length && { to: ends[0] }),
      view,
      how,
      place: file + ':' + line,
    });
  }
  return {
    coverage: {
      opened: all.length,
      onMap: all.length - missing.length,
      missing: missing.map((view) => {
        const { how, from, file, line } = opened.find((one) => one.view === view);
        return { view, how, ...(from && { from }), place: file + ':' + line };
      }),
    },
    codeLinks: links,
  };
}
export function printCoverage(map, most = Infinity) {
  const { opened, onMap, missing } = map.coverage;
  console.log(`${map.title}: ${onMap} of ${opened} views that the source opens are on the map.`);
  for (const { view, how, from, place } of missing.slice(0, most))
    console.log(`  ${view} (${how}${from ? ' in ' + from : ''}) ${place}`);
  if (missing.length > most)
    console.log(`  and ${missing.length - most} more, which npm run atlas:coverage lists`);
  console.log(`  ${map.codeLinks.length} links are known from the code only.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes('--coverage')) {
    const folder = new URL('../atlas/', import.meta.url);
    for (const name of readdirSync(new URL('apps/', folder)).sort()) {
      const { source: app } = JSON.parse(readFileSync(new URL('apps/' + name, folder), 'utf8'));
      const file = new URL('data/' + name, folder);
      if (!app || !existsSync(file)) continue;
      const map = JSON.parse(readFileSync(file, 'utf8'));
      Object.assign(map, coverageOf(map, openedViews(app)));
      writeFileSync(file, JSON.stringify(map) + '\n');
      printCoverage(map);
    }
  } else {
    const file = new URL('components.json', import.meta.url);
    const last = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
    // What is known of a source that is not on this computer stays.
    const kept = (app, roots) =>
      Object.fromEntries(
        Object.entries(last[app] || {}).filter(([path]) =>
          roots.some(([prefix, folder, base]) => path.startsWith(prefix + base) && !existsSync(folder)),
        ),
      );
    const list = Object.fromEntries(
      Object.entries(sources).map(([app, { roots, type, read }]) => [
        app,
        { ...index(roots, type, read), ...kept(app, roots) },
      ]),
    );
    writeFileSync(file, JSON.stringify(list).replaceAll(']]],"', ']]],\n"') + '\n');
    for (const [app, files] of Object.entries(list))
      console.log(
        app,
        Object.values(files).flat().length,
        'components in',
        Object.keys(files).length,
        'files',
      );
  }
}
