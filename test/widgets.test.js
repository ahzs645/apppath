import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { checkout } from '../scripts/apps/checkout.js';
import {
  canStack,
  changedWidget,
  folded,
  folderOf,
  iconToWidget,
  placed,
  renamed,
  restacked,
  settled,
  shownIn,
  sorted,
  stacked,
  widgetToIcon,
  withoutApps,
} from '../scripts/apps/phone/items.js';
import { paginate } from '../scripts/apps/phone/layout.js';
import { screens } from '../scripts/apps/phone/screens.js';
import { bestFace, learned, likelyOnes, news, wanted } from '../scripts/apps/phone/smart.js';
import { chosenOnes, fileOf, sayReport, viewOf } from '../scripts/apps/widgets/check.js';
import { findWidgets } from '../scripts/apps/widgets/find.js';
import { localWidgets } from '../scripts/apps/widgets/pack.js';
import { adapted, plainPreview, previewOf, source } from '../scripts/apps/widgets/swift.js';
import { bindersOf, dataOf, screenOf, start } from '../scripts/apps/widgets/tcger.js';

const files = {
  'W/Bundle.swift': `@main struct Fruits: WidgetBundle {
  var body: some Widget { PearWidget(); AppleWidget(); PickControl() }
}`,
  'W/Apple.swift': `struct AppleWidget: Widget {
  var body: some WidgetConfiguration {
    AppIntentConfiguration(kind: "apple", intent: AppleIntent.self, provider: AppleProvider()) { AppleView(entry: $0) }
      .configurationDisplayName("Apples, (red)") // .description("not this")
      .description("How many are left.")
      .supportedFamilies([.systemSmall, .accessoryCircular, .systemExtraLarge])
  }
}
struct AppleProvider: AppIntentTimelineProvider {}
struct AppleIntent: WidgetConfigurationIntent {
  @Parameter(title: "Which tree", default: .old) var tree: Tree
  @Parameter(title: "Basket") var basket: BasketEntity?
}
enum Tree: String, AppEnum {
  case old, young
  static var caseDisplayRepresentations: [Tree: DisplayRepresentation] = [.old: "The old one", .young: "The young one"]
}
struct BasketEntity: AppEntity { static var defaultQuery = BasketQuery() }
struct BasketQuery: EntityQuery {}
#Preview("a", as: .systemSmall) { AppleWidget() } timeline: { AppleEntry(left: 3) }`,
  'W/Pear.swift': `struct PearWidget: Widget {
  let kind = "pear"
  var body: some WidgetConfiguration { StaticConfiguration(kind: kind, provider: PearProvider()) { PearView($0) } }
}
struct PearProvider: TimelineProvider {}
struct PearActivity: Widget { var body: some WidgetConfiguration { ActivityConfiguration(for: A.self) { _ in Text("no") } } }
struct PickControl: ControlWidget {
  var body: some ControlWidgetConfiguration {
    StaticControlConfiguration(kind: "pick") {
      ControlWidgetButton(action: OpenURLIntent(URL(string: "fruit://pick")!)) { Label("Pick", systemImage: "leaf.fill") }
    }.displayName("Pick fruit")
  }
}`,
};

test('Widgets are found with their names, sizes and choices, in the order of the bundle', () => {
  const [pear, apple, pick, ...rest] = findWidgets(files);
  assert.deepEqual(rest, []);
  assert.deepEqual([pear.type, pear.name], ['PearWidget', 'Pear']);
  assert.deepEqual(pear.families, ['systemSmall', 'systemMedium', 'systemLarge']);
  assert.equal(pear.provider, 'PearProvider()');
  assert.deepEqual([apple.name, apple.description], ['Apples, (red)', 'How many are left.']);
  // One that this phone has no place for is left out.
  assert.deepEqual(apple.families, ['systemSmall', 'accessoryCircular']);
  assert.equal(apple.shown, 'timeline: { AppleEntry(left: 3) }');
  const [tree, basket] = apple.parameters;
  assert.deepEqual([tree.title, tree.usual], ['Which tree', '.old']);
  assert.deepEqual(tree.choices, [
    ['.old', 'The old one'],
    ['.young', 'The young one'],
  ]);
  assert.deepEqual([basket.title, basket.query], ['Basket', 'BasketQuery']);
  assert.deepEqual([pick.name, pick.control], ['Pick fruit', { symbol: 'leaf.fill', url: 'fruit://pick' }]);
  assert.deepEqual(findWidgets({ 'a.swift': 'struct Home: View {}', 'b.txt': 'struct W: Widget {}' }), []);
});

test('An answer reaches the Swift only as a known choice or as words in quotes', () => {
  const [, apple] = findWidgets(files);
  const swift = (chosen) => previewOf(apple, { family: 'systemSmall', chosen });
  assert.match(swift({ tree: '.young' }), /intent\.tree = \.young\n/);
  assert.match(swift({ tree: 'exit(1)' }), /intent\.tree = \.old\n/);
  assert.match(swift({ basket: 'a"]; exit(1)' }), /entities\(for: \["a\\"\]; exit\(1\)"\]\)/);
  assert.match(
    plainPreview(apple, 'accessoryCircular', 'x'),
    /as: \.accessoryCircular\) .*AppleEntry\(left: 3\)/,
  );
  assert.equal(
    adapted('a\n.widgetURL(b)\nUserDefaults(suiteName: "g")'),
    'a\n.appPathWidgetURL(b)\nappPathSuite(suiteName: "g")',
  );
  assert.match(
    source('', { suite: 's', values: { a: [1], b: true } }),
    /"\[1\]"\.data[^\n]*"a"[\s\S]*true, forKey: "b"/,
  );
});

test('The home screen fills page after page, and nothing covers anything', () => {
  const small = (id, size) => ({ id, size });
  const items = [
    small('a', 'systemLarge'),
    small('b', 'systemSmall'),
    small('c'),
    small('d', 'systemMedium'),
  ];
  const room = { columns: 4, rows: 6 };
  const pages = paginate(items, room);
  assert.deepEqual(
    pages.map((page) => page.map(({ item, column, row }) => [item.id, column, row])),
    [
      [
        ['a', 0, 0],
        ['b', 0, 4],
        ['c', 2, 4],
      ],
      [['d', 0, 0]],
    ],
  );
  // On its side there is no room for a large one.
  assert.equal(paginate(items, { columns: 8, rows: 2 })[0][0].size, 'systemMedium');
  for (const columns of [4, 6, 8])
    for (const rows of [2, 3, 4, 6])
      for (const page of paginate(items, { columns, rows })) {
        const cells = page.flatMap(({ column, row, wide, tall }) =>
          Array.from({ length: wide * tall }, (_, i) => [column + (i % wide), row + Math.floor(i / wide)]),
        );
        assert.equal(new Set(cells.map(String)).size, cells.length);
        assert(cells.every(([x, y]) => x < columns && y < rows));
      }
  assert.deepEqual(paginate([], room), [[]]);
});

const icon = (app) => ({ id: 'app-' + app, app });
const ids = (list) => list.map(({ id }) => id).join(' ');

test('Things move on the home screen, into the dock and out of it', () => {
  const both = { home: ['a', 'b', 'c', 'd'].map(icon), dock: ['x', 'y', 'z'].map(icon) };
  const at = (...args) => {
    const next = placed(both, ...args);
    return [next.home, next.dock].map((list) => list.map(({ app }) => app || 'w').join(''));
  };
  assert.deepEqual(at('app-a', 'home', 'app-c'), ['bcad', 'xyz']);
  assert.deepEqual(at('app-d', 'home', 'app-a'), ['dabc', 'xyz']);
  assert.deepEqual(at('app-b', 'dock', 'app-y'), ['acd', 'xbyz']);
  assert.deepEqual(at('app-x', 'home'), ['abcdx', 'yz']);
  assert.equal(placed(both, 'nothing', 'home', 'app-a'), both);
  // The dock has four places, and none for a widget.
  const full = placed(both, 'app-a', 'dock');
  assert.equal(full.dock.length, 4);
  assert.equal(placed(full, 'app-b', 'dock'), full);
  const widget = { ...both, home: [{ id: 'w', kind: 'clock', size: 'systemSmall' }] };
  assert.equal(placed(widget, 'w', 'dock'), widget);
  // An app that is new comes last, one that is gone leaves, and none is there twice.
  const { home, dock } = settled(
    { home: [icon('old'), icon('b'), { id: 'w', kind: 'clock' }, icon('c')], dock: [icon('c')] },
    ['a', 'b', 'c'],
  );
  assert.deepEqual([ids(home), ids(dock)], ['app-b w app-a', 'app-c']);
});

test('Icons make a folder, and it goes with its last app', () => {
  const both = { home: ['a', 'b', 'c'].map(icon), dock: ['x'].map(icon) };
  const one = folded(both, 'app-c', 'app-a', 'Letters');
  const [folder, ...others] = one.home;
  assert.deepEqual([folder.folder, folder.name, ids(others)], [['a', 'c'], 'Letters', 'app-b']);
  const two = folded(one, 'app-x', folder.id, 'Other');
  assert.deepEqual([folderOf(two, 'x').folder, folderOf(two, 'x').name], [['a', 'c', 'x'], 'Letters']);
  assert.equal(two.dock.length, 0);
  // Nothing goes into itself, and a folder does not go into another one.
  assert.equal(folded(both, 'app-a', 'app-a', ''), both);
  assert.equal(folded(one, folder.id, 'app-b', ''), one);
  assert.deepEqual(folderOf(sorted(two, folder.id, 'x', 'a'), 'x').folder, ['x', 'a', 'c']);
  assert.equal(renamed(two, folder.id, ' Mine ').home[0].name, 'Mine');
  assert.equal(renamed(two, folder.id, '  ').home[0].name, 'Letters');
  // Out of the folder, and the last one takes the place of it.
  const out = placed(two, 'app-a', 'home', 'app-b');
  assert.deepEqual(
    out.home.map(({ app, folder }) => app || folder.join('')),
    ['cx', 'a', 'b'],
  );
  const last = withoutApps(out, ['c']);
  assert.equal(ids(placed(last, 'app-x', 'home', 'app-a').home), 'app-x app-a app-b');
  assert.equal(ids(placed(last, 'app-x', 'home', folder.id).home), 'app-x app-a app-b');
  // The whole folder can be in the dock. An app that is gone leaves it.
  const docked = placed(two, folder.id, 'dock');
  assert.equal(docked.dock[0].folder.length, 3);
  assert.deepEqual(settled(docked, ['b', 'c']).dock[0].folder, ['c']);
  assert.equal(settled(docked, ['b']).dock.length, 0);
});

test('Icons turn into widgets and back, and widgets into stacks', () => {
  const before = [icon('a'), icon('b'), icon('c')];
  const grown = iconToWidget(before, 'b', { kind: 'bee', size: 'systemExtraLargePortrait' });
  assert.deepEqual([grown[1].kind, grown[1].as, grown.length], ['bee', 'b', 3]);
  // Its app is there, so it does not come again at the end.
  assert.equal(settled({ home: grown, dock: [] }, ['a', 'b', 'c']).home.length, 3);
  // The largest one fills the page.
  assert.deepEqual(
    paginate(grown, { columns: 4, rows: 6 }).map((page) => page.length),
    [1, 1, 1],
  );
  assert.deepEqual(widgetToIcon(grown, grown[1].id, 'b'), before);
  // The icon was also elsewhere. There is only one afterwards.
  assert.deepEqual(widgetToIcon([...grown, icon('b')], grown[1].id, 'b'), before);

  const small = (id) => ({ id, kind: id, size: 'systemSmall', chosen: {} });
  const list = [small('x'), icon('a'), small('y'), { ...small('z'), size: 'systemMedium' }];
  assert(canStack(list[0], list[2]) && !canStack(list[0], list[3]) && !canStack(list[0], list[1]));
  const [, stack, ...rest] = stacked(list, 'x', 'y');
  assert.equal(rest.length, 1);
  assert.deepEqual(
    stack.stack.map(({ kind }) => kind),
    ['x', 'y'],
  );
  assert.equal(stacked(list, 'x', 'z'), list);
  assert.equal(shownIn({ ...stack, at: 9 }).kind, 'y');
  const chosen = changedWidget([stack], stack.stack[1].id, { chosen: { city: 'Oslo' } });
  assert.deepEqual(chosen[0].stack[1].chosen, { city: 'Oslo' });
  const [alone] = restacked([stack], stack.id, stack.stack.slice(1));
  assert.deepEqual([alone.kind, alone.size, alone.stack], ['y', 'systemSmall', undefined]);
  assert.deepEqual(restacked([stack], stack.id, []), []);
});

test('A report ties a widget to its file and its screen, and says what is wrong', () => {
  const views = [
    { id: 'trade', title: 'Trade', url: 'lab/tcger-ios/?ap-view=uikit-trade' },
    { id: 'lists', title: 'Lists', url: 'lab/instant/?view=Wishlists' },
  ];
  assert.equal(viewOf(views, '../tcger-ios/?ap-scheme=dark&ap-view=uikit-trade'), undefined);
  assert.equal(viewOf(views, '/lab/tcger-ios/?ap-scheme=dark&ap-view=uikit-trade').id, 'trade');
  assert.equal(viewOf(views, 'lab/instant/?view=Wishlists').id, 'lists');
  const widget = {
    kind: 'tcger:A',
    name: 'Apples',
    app: 'tcger',
    description: 'Red ones',
    file: 'TCGer/A.swift',
  };
  assert.equal(fileOf(widget), 'mobile-apps/ios/TCGer/TCGerWidgets/A.swift');
  assert.deepEqual(chosenOnes([widget], 'apples tcger'), [widget]);
  assert.throws(() => chosenOnes([widget], 'pears'), /There are: Apples/);
  const text = sayReport({
    failed: 1,
    problems: [],
    rows: [
      {
        ...{ widget, file: 'A.swift', notes: [] },
        checks: [{ what: 'Small, light', ok: false, problem: 'The picture is empty.' }],
        opens: [
          { choice: 'One', missing: 'No camera.' },
          { choice: 'Two', missing: 'No camera.' },
          { choice: 'Three', title: 'Trade', view: 'trade', both: ['8'] },
        ],
      },
    ],
  });
  assert.match(text, /1 did not pass/);
  assert.match(text, /✖ Small, light: The picture is empty\./);
  assert.match(text, /Opens One, Two: No camera; Three: “Trade” \(trade\), which also says “8”/);
});

test('The sample data is what the compiled TCGer starts with', () => {
  const swift = readFileSync('scripts/apps/ios/App.swift', 'utf8');
  const found = [
    ...swift.matchAll(/Collection\(id: "([^"]+)", colorHex: "([^"]+)", cards: \[([\s\S]*?)\n {8}\]\)/g),
  ];
  const totals = found.map(([, name, colorHex, cards]) => {
    const all = [...cards.matchAll(/price: ([\d.]+), copies: (\d+)/g)].map(([, a, b]) => [
      Number(a),
      Number(b),
    ]);
    return {
      name,
      uniqueCards: all.length,
      totalCopies: all.reduce((sum, [, copies]) => sum + copies, 0),
      totalValue: all.reduce((sum, [price, copies]) => sum + price * copies, 0),
      colorHex,
    };
  });
  assert.deepEqual(
    bindersOf().map(({ id, ...binder }) => binder),
    totals,
  );
  assert.equal(dataOf().values['widget.totalValue'], 129);
});

test('What you change in TCGer is what its widgets read', () => {
  const [first] = start.collections;
  const made = { name: ' My / new  binder?', colorHex: '90CAF9', cards: [{ ...first.cards[0], copies: 4 }] };
  const saved = { showPricing: false, collections: [made, first] };
  const { values } = dataOf(saved);
  assert.deepEqual(
    [values['widget.totalBinders'], values['widget.totalCopies'], values['widget.showPricing']],
    [2, 12, false],
  );
  const [binder] = values['widget.binders'];
  assert.deepEqual(
    [binder.uniqueCards, binder.totalCopies, binder.totalValue, binder.colorHex],
    [1, 4, 56, '#90CAF9'],
  );
  // Its name makes a link, and the link opens the binder with that name.
  const { url } = screenOf('tcger://binder/' + binder.id, saved);
  assert.equal(new URL(url, 'https://a.example/').searchParams.get('ap-binder'), made.name);
  assert.match(screenOf('tcger://binder/gone', saved).url, /uikit-collections$/);
  const other = { ...saved, collections: [{ ...made, name: '漢字 & é' }] };
  const link = 'tcger://binder/' + bindersOf(other)[0].id;
  assert.match(decodeURIComponent(screenOf(link, other).url), /ap-binder=漢字/);
});

test('The phone learns which app you use when', () => {
  const day = 24 * 3600 * 1000;
  const at = (date, hour) => new Date(2026, 5, date, hour).getTime();
  // Photos on weekday mornings and PGMaps in the evening. The 8th of June is a Monday.
  const uses = [8, 9, 10].flatMap((date) => [
    ['photos', at(date, 8), 1],
    ['pgmaps', at(date, 18), 1],
  ]);
  assert.equal(likelyOnes(uses, at(11, 8))[0], 'photos');
  assert.equal(likelyOnes(uses, at(11, 18))[0], 'pgmaps');
  assert.deepEqual(likelyOnes(uses, at(11, 13)), []);
  // Less on a weekend, and less after some weeks.
  assert(wanted(uses, at(13, 8)).photos < wanted(uses, at(12, 8)).photos / 2);
  assert(wanted(uses, at(11, 8) + 28 * day).photos < wanted(uses, at(11, 8)).photos / 2);
  // Close to midnight is close to the time after it.
  assert(wanted([['notes', at(8, 23), 1]], at(10, 0)).notes > 0.3);
  assert.equal(learned(Array(200).fill(['a', 0, 1]), 'b', 5).length, 200);
  assert.deepEqual(learned([], 'b', 5), [['b', 5, 1]]);
});

test('Smart Rotate turns for a reason, and stays when there is none', () => {
  const now = new Date(2026, 5, 11, 7, 30).getTime();
  const state = { uses: [], notes: [], alarms: [] };
  const faces = ['clock', 'photos', 'notes', 'tcger'];
  assert.equal(bestFace(faces, 1, state, now), undefined);
  // A new note, a change in TCGer, an alarm that is near, a picture from the camera.
  const note = { id: 'a', changed: now - 60000 };
  assert.equal(bestFace(faces, 1, { ...state, notes: [note] }, now), 2);
  assert.equal(bestFace(faces, 1, { ...state, tcger: { at: now - 60000 } }, now), 3);
  assert.equal(bestFace(faces, 1, { ...state, alarms: [{ on: true, time: '07:40' }] }, now), 0);
  assert.equal(bestFace(faces, 2, { ...state, uses: [['camera', now - 60000, 1]] }, now), 1);
  // The welcome note is nobody's, and an alarm that is off or far does not count.
  assert.equal(news('notes', { notes: [{ id: 'welcome', changed: now }] }, now), 0);
  assert.equal(news('clock', { alarms: [{ on: false, time: '07:40' }] }, now), 0);
  assert.equal(news('clock', { alarms: [{ on: true, time: '09:00' }] }, now), 0);
  // One that shows stays, unless another is clearly better.
  const both = { ...state, tcger: { at: now - 60000 }, notes: [note] };
  assert.equal(bestFace(faces, 3, both, now), 3);
  assert.equal(bestFace(faces, 2, both, now), 2);
});

test('A link of a widget goes to a screen of this phone, or says why not', () => {
  assert.match(screenOf('tcger://binder/trade-binder').url, /^lab\/tcger-ios\/.*uikit-trade$/);
  assert.match(screenOf('tcger://wishlist/anything').url, /^lab\/instant\/\?view=Wishlists$/);
  for (const link of ['tcger://scan?game=mtg', 'https://tcger.example/scan']) assert(screenOf(link).missing);
  for (const link of ['tcger://nowhere', 'nonsense']) assert.deepEqual(screenOf(link), {});
});

test(
  'The viewer lists each widget that TCGer has',
  { skip: !existsSync(join(checkout('tcger'), '.git')) },
  () => {
    const found = findWidgets(JSON.parse(localWidgets()).sources);
    assert.deepEqual(
      screens.filter(([show]) => show.startsWith('widgets:')).map(([show, title]) => [show.slice(8), title]),
      found.map(({ type, name }) => [type, 'TCGer: ' + name]),
    );
  },
);
