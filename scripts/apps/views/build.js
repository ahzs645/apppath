// This build has no dependency on dist/new, device captures or account data.
// The public phone loads real app routes. Only reviewed IDs select a shortcut.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sampleScreens } from '../instant/pack.js';
import { screens as phoneScreens } from '../phone/screens.js';
import { screens as androidScreens } from '../android-ui/screens.js';
import { composeAsset, composeFiles } from '../compose/assets.js';
import { buildAtlas } from '../atlas/build.js';
import { flowText, packPictures, siteFlowRows } from '../board/pack.js';
import { packHistory } from '../history/pack.js';
import { publishModels, withDevicer } from '../devices/site.js';

const root = fileURLToPath(new URL('.', import.meta.url));
const read = (file) => readFileSync(join(root, file), 'utf8');
const data = (file) => JSON.parse(read(file));
const groups = data('../pgmaps/pages.json');
const maps = data('../pgmaps/catalogue.json');
const projects = data('../pgmaps/projects.json');
const stories = new Map(data('story-titles.json').map(([id, label, list]) => [id, { label, list }]));
const library = data('library.json');
const panels = Object.fromEntries(
  Object.values(groups)
    .flat()
    .filter((row) => row[3])
    .map(([id, , , via]) => [id, via]),
);

// The instant preview needs its engine, which is built on its own.
export const hasInstant = (site) => existsSync(join(site, 'lab/instant/engine.wasm.gz'));

// The whole phone, with the apps on its home screen.
export const hasPhone = (site) => existsSync(join(site, 'lab/phone/phone.js'));

export const hasAndroid = (site) => existsSync(join(site, 'lab/tcger-android/app.wasm.gz'));

export function catalogue({ instant = false, android = false, phone = false } = {}) {
  const rows = [],
    ids = new Set();
  function add(row) {
    assert.match(row.id, /^[a-z][a-zA-Z0-9_-]*$/);
    assert(!ids.has(row.id) && row.title && row.group);
    ids.add(row.id);
    rows.push(row);
  }
  for (const [id, title, group, route] of library) {
    assert.match(id, /^uikit-[a-z0-9-]+$/);
    if (Array.isArray(route)) {
      assert(route.length > 0 && route.length <= 8);
      for (const step of route) {
        assert(step.marker && step.name);
        assert(Object.keys(step).every((k) => ['name', 'marker', 'pricing', 'tab'].includes(k)));
      }
    } else if (route) {
      if (route.picks) {
        assert.deepEqual(Object.keys(route), ['picks']);
        assert.equal(id, 'uikit-pick-' + route.picks.join('-'));
        assert(
          [1, 2].includes(route.picks.length) &&
            route.picks.every((n) => Number.isInteger(n) && n >= 1 && n <= 8),
        );
      } else {
        assert.deepEqual(Object.keys(route), ['query']);
        assert.match(route.query, /^(?:[a-z]{1,2}| )$/);
        assert.equal(id, 'uikit-search-case-' + (route.query === ' ' ? 'space' : route.query));
      }
    }
    add({ id, title, group, app: 'TCGer', url: 'lab/tcger-ios/?ap-view=' + id });
  }
  if (instant)
    for (const name of sampleScreens())
      add({
        id:
          'instant-' +
          name
            .normalize('NFD')
            .replace(/[^\w ]/g, '')
            .toLowerCase()
            .replaceAll(' ', '-'),
        title: name === 'TCGer' ? 'Whole app' : name,
        group: 'Instant Swift preview',
        app: 'TCGer',
        url: 'lab/instant/?' + new URLSearchParams({ view: name }),
        note: 'Drawn from the Swift source without compiling it. An estimate.',
      });
  if (phone)
    for (const [show, title, group] of phoneScreens)
      add({
        id: 'phone-' + show.replaceAll(':', '-'),
        title,
        group,
        app: 'iPhone',
        url: 'lab/phone/?' + new URLSearchParams({ show }),
      });
  if (android)
    for (const [id, title, view] of androidScreens)
      add({
        id,
        title,
        group: 'TCGer for Android',
        app: 'Android',
        url: 'lab/tcger-android/?' + new URLSearchParams({ view }),
      });
  const pg = (id, title, group, query, extra = {}) =>
    add({
      id,
      title,
      group,
      app: 'PGMaps',
      url: 'lab/pgmaps-uikit/?' + new URLSearchParams(query),
      ...extra,
    });
  const roots = { ...groups, 'Map catalogue': maps, ...projects };
  const known = new Set(
    Object.values(roots)
      .flat()
      .map(([id]) => id),
  );
  for (const [group, pages] of Object.entries(roots)) {
    for (const [id, title, note, via] of pages) {
      assert(!via || known.has(via));
      pg(id, title, group, via ? { page: via, 'ap-view': id } : { page: id }, note ? { note } : {});
      if (group !== 'Map stories') continue;
      const { label, list } = stories.get(id);
      const mode = id === 'project-flight-paths' ? 'flat' : 'map';
      assert.equal(list.length === 0, mode === 'flat');
      const extra = { story: title, parent: id };
      pg(id + '--' + mode, label, group, { page: id, map: mode }, extra);
      list.forEach((chapter, index) => {
        const n = index + 1;
        pg(
          id + '--chapter-' + n,
          chapter,
          group,
          { page: id, chapter: n },
          { ...extra, chapter: n, total: list.length },
        );
      });
    }
  }
  assert.equal(stories.size, projects['Map stories'].length);
  assert.equal(Object.keys(panels).length, 44);
  assert.equal(rows.filter((row) => row.chapter).length, 329);
  return rows;
}

export const viewerFiles = [
  'theme.css',
  'views.css',
  'views.js',
  'apk.css',
  'apk.js',
  'wasmdroid.js',
  'ready.js',
  'credits.js',
  'programs.js',
  'ride.js',
  'feedback.js',
  'film.js',
  'settings.js',
  'options.js',
  'shelf.js',
  'shot.js',
  'still.js',
  'tools.js',
  'recorder.js',
  'export-test.js',
  'devices.js',
  'bend.js',
  'keys.js',
  'look.js',
  'agent-panel.js',
  'app-menu.js',
  'sizers.js',
  'draw.js',
  'network-panel.js',
  'slow-motion.js',
  'panel.js',
  'phone-bar.js',
  'phone-case.js',
  'place-map.js',
  'preferences.js',
  'workspace-file.js',
  'fold.js',
  'fold-picture.js',
  'checks.js',
  'compose-checks.js',
  'alignment.js',
  'accessibility.js',
  'source.js',
  'sources.json',
  'swift-words.json',
  'kotlin-words.json',
  'components.json',
  'parts.js',
];
export const boardFiles = [
  'arrows.js',
  'board.css',
  'board.js',
  'camera.js',
  'capture.js',
  'changes.js',
  'details.js',
  'flow-panel.js',
  'flows.js',
  'keep-canvas.js',
  'inspect.js',
  'layout.js',
  'links.js',
  'measure.js',
  'notes.js',
  'panel.js',
  'past.js',
  'path.js',
  'ways.js',
  'pictures.js',
  'versions.js',
];
export const variantFiles = ['index.html', 'variants.css', 'variants.js'];
export const runFiles = [
  'index.html',
  'run.css',
  'page.js',
  'show.js',
  'one-file.js',
  'words.js',
  'issue.js',
  'scrub.js',
  'format.js',
  'mask.js',
  'record.js',
  'phone.js',
  'replay.js',
  'store.js',
];
// A run says which code the site was built from.
function builtFrom() {
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  try {
    const changed = git('status', '--porcelain', '--untracked-files=no', '--', '.', '../../..') !== '';
    return { commit: git('rev-parse', 'HEAD'), ...(changed && { changed }) };
  } catch {
    return {};
  }
}
export function buildRuns(site) {
  const dir = join(site, 'lab/run');
  mkdirSync(dir, { recursive: true });
  for (const name of runFiles) copyFileSync(join(root, '../run', name), join(dir, name));
  copyFileSync(join(root, '../licenses/atlas-loop.txt'), join(dir, 'atlas-loop-LICENSE.txt'));
  writeFileSync(join(dir, 'site.json'), JSON.stringify(builtFrom()) + '\n');
}
// The page for a link to a repository. It needs the instant preview's engine.
export const githubFiles = [
  'index.html',
  'github.css',
  'page.js',
  'link.js',
  'files.js',
  'read.js',
  'swift.js',
  'parse.js',
  'phone/index.html',
  'phone/phone.js',
];
export const compareFiles = [
  'index.html',
  'compare.css',
  'compare.js',
  'difference.js',
  'github.js',
  'phones.js',
  'words.js',
];
// Code and design by others that the comparison is made after.
export const compareNotices = () =>
  [
    ['difference.js is made after visualDiff.js of https://github.com/aleqsio/screenmap', 'screenmap'],
    ['The design is made after https://github.com/rio-sanjuan/screen-atlas', 'screen-atlas'],
  ]
    .map(([title, name]) => title + '\n\n' + read('../licenses/' + name + '.txt'))
    .join('\n\n');

// The solid phone is the only part with a library in it.
export const solidBundle = {
  ...withDevicer,
  entryPoints: [join(root, 'solid.js')],
  bundle: true,
  minify: true,
  format: 'esm',
  target: 'es2022',
  legalComments: 'none',
  banner: { js: '/* Includes three.js, MIT, Copyright 2010-2026 three.js authors. See three-LICENSE. */' },
  // The viewer has these already.
  external: ['./bend.js', './fold.js'],
};

// A workspace as one file, with the zip library in it.
export const packBundle = {
  entryPoints: [join(root, '../workspace/file.js')],
  bundle: true,
  minify: true,
  format: 'esm',
  target: 'es2022',
  legalComments: 'none',
  banner: { js: '/* Includes fflate, MIT, Copyright (c) 2023 Arjun Barrett. See licenses/fflate.txt. */' },
};

// Loads esbuild here, because the deployment reads this file without packages.
export async function buildViews(site) {
  const { buildSync } = await import('esbuild');
  const rows = catalogue({ instant: hasInstant(site), android: hasAndroid(site), phone: hasPhone(site) });
  const dir = join(site, 'lab/views');
  mkdirSync(dir, { recursive: true });
  for (const name of viewerFiles) copyFileSync(join(root, name), join(dir, name));
  mkdirSync(join(site, 'lab/compose/samples'), { recursive: true });
  for (const name of composeFiles)
    copyFileSync(join(root, '../compose', composeAsset(name)), join(site, 'lab/compose', name));
  buildSync({ ...solidBundle, outfile: join(dir, 'solid.js') });
  publishModels(site);
  buildSync({ ...packBundle, outfile: join(dir, 'workspace-pack.js') });
  copyFileSync(join(root, '../node_modules/three/LICENSE'), join(dir, 'three-LICENSE'));
  mkdirSync(join(site, 'lab/variants'), { recursive: true });
  for (const name of variantFiles)
    copyFileSync(join(root, '../variants', name), join(site, 'lab/variants', name));
  mkdirSync(join(site, 'lab/compare'), { recursive: true });
  for (const name of compareFiles)
    copyFileSync(join(root, '../compare', name), join(site, 'lab/compare', name));
  writeFileSync(join(site, 'lab/compare/NOTICES.txt'), compareNotices());
  // It reads TCGer the way that the instant preview does.
  mkdirSync(join(site, 'lab/instant/page'), { recursive: true });
  copyFileSync(join(root, '../instant/page/source.js'), join(site, 'lab/instant/page/source.js'));
  if (hasInstant(site)) {
    mkdirSync(join(site, 'lab/github/phone'), { recursive: true });
    for (const name of githubFiles)
      copyFileSync(join(root, '../github', name), join(site, 'lab/github', name));
  }
  // The viewer reads screens with the app map's own code, and the maps are there.
  buildAtlas(site);
  mkdirSync(join(site, 'lab/board'), { recursive: true });
  for (const name of boardFiles) copyFileSync(join(root, '../board', name), join(site, 'lab/board', name));
  writeFileSync(join(site, 'lab/board/flows.txt'), flowText());
  buildRuns(site);
  packPictures(site, [...rows, ...siteFlowRows(rows)]);
  packHistory(site);
  mkdirSync(join(site, 'lab/pgmaps'), { recursive: true });
  copyFileSync(join(root, '../pgmaps/ride-support.js'), join(site, 'lab/pgmaps/ride-support.js'));
  copyFileSync(join(root, 'index.html'), join(site, 'AppPath-Views.html'));
  writeFileSync(join(dir, 'catalogue.json'), JSON.stringify(rows) + '\n');
  for (const [file, source] of Object.entries(launchers())) writeFileSync(join(dir, file), source);
  console.log(
    'Published view catalogue',
    rows.length,
    'including',
    rows.filter(({ app }) => app === 'TCGer').length,
    'TCGer destinations',
  );
}

export function launchers() {
  const navigation = Object.fromEntries(
    library.filter((row) => row[3]).map(([id, , , route]) => [id, route]),
  );
  const trigger = read('../research/walk/launch-uikit.js');
  assert.equal(trigger.split('/*__NAVIGATION__*/{}').length, 2);
  return {
    'open-library.js':
      trigger.replace('/*__NAVIGATION__*/{}', () => JSON.stringify(navigation)) +
      '\nconst allowed = new Set(' +
      JSON.stringify(library.map((row) => row[0])) +
      ');\n' +
      read('open-library.js'),
    'open-panel.js':
      'const panels = ' +
      JSON.stringify(panels) +
      ';\n' +
      read('open-panel.js') +
      '\n' +
      read('../research/shortcuts.js'),
  };
}
