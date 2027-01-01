// The parts that need no browser: links, limits, the choice of files and what
// is found in Swift source. `node --test scripts/apps/github/github.test.js`
import assert from 'node:assert/strict';
import test from 'node:test';
import { choose, foldersOf, kindOf, licenceOf, limits } from './files.js';
import { readLink, splitRest, writeLink } from './link.js';
import { filesOf, onlyCode, opensAlone, readProject, wordsOf } from './swift.js';
import { commit, orchard } from './stand-in.js';

const at = (repo, ref = '', path = '') => ({ repo, ref, path });
test('links to a repository, a version and a folder', () => {
  for (const [text, found] of Object.entries({
    'https://github.com/owner/name': at('owner/name'),
    ' github.com/owner/name.git ': at('owner/name'),
    'http://www.github.com/owner/name/?tab=readme#top': at('owner/name'),
    'git@github.com:owner/name.git': at('owner/name'),
    'owner/name': at('owner/name'),
    'owner/na.me_1@v1.2': at('owner/na.me_1', 'v1.2'),
    [`owner/name@${commit}`]: at('owner/name', commit),
    [`owner/name@${commit}/App/Views`]: at('owner/name', commit, 'App/Views'),
    [`https://github.com/owner/name/commit/${commit.toUpperCase()}`]: at('owner/name', commit),
    'https://github.com/owner/name/tree/main': at('owner/name', 'main'),
    'https://github.com/owner/name/tree/HEAD/App': at('owner/name', 'HEAD', 'App'),
    [`https://github.com/owner/name/tree/${commit}/My%20App`]: at('owner/name', commit, 'My App'),
    'https://github.com/owner/name/releases/tag/v1': at('owner/name', 'v1'),
    'https://github.com/owner/name/tree/main/App': { repo: 'owner/name', rest: 'main/App' },
    'https://github.com/owner/name/blob/a/b/C.swift': { repo: 'owner/name', rest: 'a/b/C.swift' },
    'https://raw.githubusercontent.com/owner/name/refs/heads/main/A.swift': {
      repo: 'owner/name',
      rest: 'main/A.swift',
    },
    'https://github.com/owner/name/pull/3': at('owner/name'),
  }))
    assert.deepEqual(readLink(text), found, text);
});
test('what is not a link to a repository', () => {
  for (const text of [
    '',
    undefined,
    'hello',
    'https://github.com/owner',
    'https://gitlab.com/owner/name',
    'https://github.com.evil.example/owner/name',
    'https://evil.example/github.com/owner/name',
    'javascript:alert(1)',
    'owner/name@a..b',
    'owner/name@someone:main',
    'owner/..',
    '-owner/name',
    'https://github.com/owner/name/tree/main/x%2F..%2Fy',
    'https://github.com/owner/name/tree/main/x%00',
    `owner/name@${commit}/a/../b`,
    'https://github.com/owner/name/tree/%E0%A4%A',
    'x'.repeat(2000),
  ])
    assert.throws(() => readLink(text), { kind: 'link' }, String(text).slice(0, 60));
});
test('a branch with a slash, and the address of the page', () => {
  assert.deepEqual(splitRest('try/new/App/Views', ['try', 'try/new', 'try/newer']), {
    ref: 'try/new',
    path: 'App/Views',
  });
  assert.deepEqual(splitRest('try/new', ['try/new']), { ref: 'try/new', path: '' });
  assert.equal(splitRest('try/newer', ['try/new']), undefined);
  const query = writeLink(new URLSearchParams(), {
    repo: 'a/b',
    sha: commit,
    path: 'App',
    screen: 'Home view',
  });
  assert.equal(String(query), `repo=a%2Fb%40${commit}&path=App&screen=Home+view`);
  assert.deepEqual(readLink(query.get('repo')), at('a/b', commit));
});

const list = Object.entries(orchard).map(([name, text]) => ({ name, size: text.length }));
const names = (files) => files.map(({ name }) => name).sort();
test('the choice of files', () => {
  const all = choose([
    ...list,
    { name: 'Pods/Some/Some.swift', size: 10 },
    { name: 'Package.swift', size: 10 },
    { name: 'server/data.json', size: 10 },
    { name: 'Orchard/en.lproj/Localizable.strings', size: 10 },
    { name: 'Orchard/fr.lproj/Localizable.strings', size: 10 },
    { name: 'Orchard/Huge.swift', size: limits.file + 1 },
  ]);
  assert.deepEqual(
    names(all.read).filter((name) => !name.startsWith('Orchard/')),
    ['OrchardWidget/Widget.swift', 'server/data.json'],
  );
  assert(names(all.read).includes('Orchard/en.lproj/Localizable.strings'));
  assert(!names(all.read).includes('Orchard/fr.lproj/Localizable.strings'));
  assert.deepEqual(all.left, ['Orchard/Huge.swift']);
  assert.deepEqual(names(all.pictures), ['Orchard/Assets.xcassets/pear.imageset/pear.png']);
  assert.equal(all.licence, 'LICENSE');
  assert.equal(choose(list, 'Orchard/Views').swift, 2);
  assert.equal(choose(list, 'Orch').swift, 0);
  // A server beside the app keeps its files.
  const app = [
    { name: 'ios/App.xcodeproj/project.pbxproj', size: 1 },
    { name: 'ios/App/App.swift', size: 1 },
    { name: 'ios/Resources/words.json', size: 1 },
    { name: 'server/words.json', size: 1 },
  ];
  assert.deepEqual(names(choose(app).read), ['ios/App/App.swift', 'ios/Resources/words.json']);
});
test('the limits', () => {
  const many = (n, size, folder = 'A') =>
    Array.from({ length: n }, (_, i) => ({ name: `${folder}/F${i}.swift`, size }));
  assert(!choose(many(limits.files, 100)).tooLarge);
  assert(choose(many(limits.files + 1, 100)).tooLarge);
  assert(choose(many(9, limits.file)).tooLarge);
  const data = choose([
    ...many(1, 1),
    ...Array.from({ length: 50 }, (_, i) => ({ name: `A/${i}.json`, size: 90_000 })),
  ]);
  assert(data.size <= limits.data + 1 && data.left.length > 0);
  const rows = foldersOf([
    ...many(limits.files + 1, 10),
    ...many(3, 10, 'B/Small'),
    { name: 'B/Small/Small.xcodeproj/project.pbxproj', size: 1 },
  ]);
  assert.deepEqual(rows[0], { path: 'B/Small', files: 3, size: 30, app: true });
});
test('other kinds of projects, and licences', () => {
  const kind = (names, packages) =>
    kindOf(
      names.map((name) => ({ name, size: 1 })),
      packages,
    ).kind;
  assert.equal(kind(['package.json'], '{"dependencies":{"expo":"1"}}'), 'React Native');
  assert.equal(kind(['pubspec.yaml', 'ios/Runner/AppDelegate.swift']), 'Flutter');
  assert.equal(kind(['app/src/Main.kt']), 'Android (Kotlin)');
  assert.equal(kind(['index.html']), 'Web');
  assert.equal(kind(['README.md']), '');
  assert.equal(licenceOf(orchard.LICENSE), 'MIT');
  assert.equal(licenceOf('Apache License\n   Version 2.0, January 2004'), 'Apache 2.0');
  assert.equal(licenceOf('Ask me first'), 'Its own');
  assert.equal(licenceOf(undefined), '');
});

const swift = Object.fromEntries(choose(list).read.map(({ name }) => [name, orchard[name]]));
test('the app and its screens', () => {
  const { app, apps, screens, needs, without, missing, text } = readProject(swift);
  assert.equal(apps.length, 1);
  assert.equal(app.name, 'Orchard');
  assert(without.includes('OrchardWidget/Widget.swift'));
  assert.deepEqual(
    screens.map(({ name, group }) => [group, name]),
    [
      ['App', 'Whole app'],
      ['Previews in the code', '<img src=x onerror=window.hacked=1>'],
      ['Screens', 'Home view'],
      ['Widgets', 'Fruit left, small'],
      ['Widgets', 'Fruit left, medium'],
    ],
  );
  assert.equal(needs, 1);
  assert.deepEqual(missing.packages, ['PackageFromElsewhere']);
  // A screen alone gets what the app gives, and the bar that its title needs.
  assert.match(text, /AppPathInApp \{ NavigationStack \{ HomeView\(\) \} \}/);
  assert.match(text, /\.environment\(basket\)/);
  assert(!/WindowGroup|some Scene/.test(text));
  // A widget has the files of its extension, where the app has a view of the same name.
  assert(!/FruitWidget/.test(text));
  const project = readProject(swift);
  const inApp = filesOf(project, swift, 'Home view');
  const widget = filesOf(project, swift, 'Fruit left, medium');
  const own = 'TCGer/OrchardWidget/Widget.swift';
  assert(!(own in inApp) && own in widget);
  const home = Object.keys(inApp).find((name) => /struct HomeView/.test(inApp[name]));
  assert(home && !(home in widget));
  assert.match(
    widget['TCGer/AppPathPreviews.swift'],
    /#Preview\("Fruit left, medium", as: \.systemMedium\) \{ FruitWidget\(\) \} timeline: \{ FruitEntry\(left: 7\) \}/,
  );
});
test('a widget beside a UIKit app has the files that they share', () => {
  const files = {
    'App/AppDelegate.swift': 'import UIKit\n@main class AppDelegate: UIResponder, UIApplicationDelegate {}',
    'App/Shared/Model.swift': 'struct Model { var count = 3 }',
    'Extension/Widget.swift': `import WidgetKit
@main struct CountWidget: Widget {
  var body: some WidgetConfiguration { StaticConfiguration(kind: "c", provider: P()) { _ in Text("\\(Model().count)") } }
}`,
  };
  const project = readProject(files);
  assert.deepEqual(
    project.screens.map(({ name }) => name),
    ['Count, small', 'Count, medium', 'Count, large'],
  );
  const own = filesOf(project, files, 'Count, small');
  assert('TCGer/App/Shared/Model.swift' in own && !('TCGer/App/AppDelegate.swift' in own));
});
test('which views open alone', () => {
  const alone = (code) => opensAlone({ code });
  assert(alone('var body: some View { Text("a") }'));
  assert(
    alone(
      '@State private var a = 1\n @Environment(\\.dismiss) var dismiss\n @Query var items: [Item]\n var b: Int?',
    ),
  );
  assert(alone('@Environment(Store.self)\n private var store'));
  assert(alone('var sum: Int { 1 }\n static let a: Int\n init(a: Int = 1) {}'));
  assert(!alone('let a: Int'));
  assert(!alone('@Binding var on: Bool'));
  assert(!alone('@ObservedObject var model: Model'));
  assert(!alone('let action: () -> Void'));
  assert(!alone('init(a: Int) { }'));
  assert(!opensAlone({ code: '', generic: true }));
});
test('comments and strings are not code', () => {
  const text = 'let a = "}{ \\(f("x")) \\" {" /* { /* } */ */ // {\nlet b = #"a " { "#\n"""\n{ "q" \n"""';
  const code = onlyCode(text);
  assert.equal(code.length, text.length);
  assert.equal(code.replace(/\s+/g, ' ').trim(), 'let a = f( )) let b =');
  assert.equal(wordsOf('HTMLPageView2'), 'HTML page view2');
});
test('text that is made to be slow or deep is read in time', () => {
  for (const [part, n] of [
    ['struct A: B, ', 70_000],
    ['struct A {', 90_000],
    ['@a(', 300_000],
    ['"\\(', 300_000],
    ['#Preview(', 100_000],
    ['/*', 450_000],
    ['struct A<', 90_000],
    ['public ', 130_000],
    ['var body: some Scene {', 40_000],
  ]) {
    const began = performance.now();
    readProject({ 'A.swift': part.repeat(n) });
    const took = performance.now() - began;
    assert(took < 4000, `${part} took ${Math.round(took)} ms`);
  }
});
