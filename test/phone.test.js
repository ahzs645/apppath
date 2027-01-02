import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { isOurs, joined, upstreamOf, withInsets } from '../scripts/apps/expo/server.js';
import { phoneOptions, usualPhone } from '../scripts/apps/phone/options.js';
import { screens } from '../scripts/apps/phone/screens.js';
import * as paper from '../scripts/apps/phone/paper.js';
import * as split from '../scripts/apps/phone/split.js';
import { letGo } from '../scripts/apps/phone/gesture.js';
import { nameOf, twinOf } from '../scripts/apps/views/app-menu.js';
import { catalogue } from '../scripts/apps/views/build.js';
import { options, optionValue, sayOption } from '../scripts/apps/views/options.js';

const flick = (changes) => letGo({ up: 0, across: 0, velocity: 0, height: 874, apps: 2, ...changes });

test('Every option has a usual value that it accepts, and words for each value', () => {
  for (const [key, option] of Object.entries({ ...options, ...phoneOptions })) {
    assert(option.title && option.group, key);
    if (option.values) {
      assert(option.values.includes(option.usual), key);
      for (const value of option.values) assert(sayOption(option, value), `${key} ${value}`);
    }
    if (option.range) assert(option.usual >= option.range[0] && option.usual <= option.range[1], key);
  }
  assert.equal(optionValue(options.ask, 'allow'), 'allow');
  assert.equal(optionValue(options.ask, 'nonsense'), options.ask.usual);
  assert.deepEqual(Object.keys(usualPhone).sort(), Object.keys(phoneOptions).sort());
});

test('A swipe up goes home, rests in the open apps or goes back', () => {
  assert.equal(flick({ up: 200, velocity: 1.2 }), 'home');
  assert.equal(flick({ up: 200 }), 'switcher');
  assert.equal(flick({ up: 600 }), 'home');
  assert.equal(flick({ up: 10 }), 'back');
  assert.equal(flick({ up: 5, across: 120 }), 'before');
  assert.equal(flick({ up: 5, across: -120 }), 'after');
  assert.equal(flick({ up: 5, across: -120, apps: 1 }), 'back');
});

test('The phone and TCGer on both systems are in the catalogue', () => {
  const rows = catalogue({ phone: true, android: true, instant: true });
  const phone = rows.filter(({ app }) => app === 'iPhone');
  assert.equal(phone.length, screens.length);
  assert(phone.every(({ url }) => url.startsWith('lab/phone/?show=')));
  assert.equal(new Set(rows.map(({ id }) => id)).size, rows.length);
  assert(!catalogue({}).some(({ app }) => app === 'iPhone'));

  const row = (id) => rows.find((one) => one.id === id);
  assert.equal(twinOf(rows, row('uikit-settings'), 'Android').id, 'android-settings');
  assert.equal(twinOf(rows, row('android-binders'), 'TCGer').id, 'uikit-collections');
  assert.equal(twinOf(rows, row('android-sets'), 'TCGer').title, 'Sets');
  // Another app starts at its first screen, also with a screen of the same name.
  assert.equal(twinOf(rows, row('uikit-settings'), 'iPhone').id, phone[0].id);
  assert.equal(nameOf('Android'), 'TCGer for Android');
  assert.equal(nameOf('PGMaps'), 'PGMaps');
});

test('The Expo server puts the phone before the app and keeps the rest as it is', () => {
  assert.equal(upstreamOf('8081').href, 'http://localhost:8081/');
  assert.equal(upstreamOf('exp://192.168.1.4:8081').href, 'http://192.168.1.4:8081/');
  assert.throws(() => upstreamOf('file:///etc/passwd'));
  for (const path of ['/lab/phone/', '/AppPath-Views.html', '/apppath']) assert(isOurs(path), path);
  for (const path of ['/', '/index.bundle', '/label', '/apppaths']) assert(!isOurs(path), path);
  const page = joined('<!doctype html><html><head lang="en"><script src="/app.js"></script></head></html>');
  assert(
    page.indexOf('join.js') < page.indexOf('/app.js') && page.indexOf('join.js') > page.indexOf('<head'),
  );
  assert.equal(joined('Bundling failed'), 'Bundling failed');
  assert.equal(
    withInsets('padding: env( safe-area-inset-top, 4px)'),
    'padding: var(--safe-area-inset-top, 4px)',
  );
});

test('The phone names no file that is missing', () => {
  const guide = readFileSync('scripts/apps/PHONE.md', 'utf8');
  for (const { title } of Object.values(options)) assert(title.length < 34, title);
  for (const name of ['phone/main.jsx', 'phone/windows.js', 'system/install.js'])
    assert(guide.includes(name) && existsSync('scripts/apps/' + name), name);
});

test('Split View gives each of two apps half of the open iPhone Duo', () => {
  assert(split.canSplit('duo', 951, 669));
  for (const other of [
    ['duo', 669, 951],
    ['duo', 466, 678],
    ['17-pro', 874, 402],
  ])
    assert(!split.canSplit(...other), other.join());
  const [left, right] = split.sides.map((side) => split.boxOfSide(side, 951));
  assert.deepEqual([left.left, left.width, right.left], [0, 468.5, 482.5]);
  assert.deepEqual(
    [100, 475, 900].map((x) => split.sideAt(x, 951)),
    ['left', undefined, 'right'],
  );
  const one = split.inHalf(null, 'notes', 'left');
  assert.equal(split.freeSide(one), 'right');
  const two = split.inHalf(one, 'photos', 'right');
  assert.deepEqual([two.left, two.right, split.freeSide(two)], ['notes', 'photos', undefined]);
  // To the other half they change places, and a pair stays one.
  const turned = split.inHalf({ ...two, paired: true }, 'photos', 'left');
  assert.deepEqual(turned, { left: 'photos', right: 'notes', paired: true });
  assert.equal(split.inHalf(turned, 'clock', 'left').paired, false);
  assert.deepEqual(split.inHalf(one, 'notes', 'right'), { left: null, right: 'notes', paired: false });
  assert.deepEqual(split.outOfHalf(two, 'notes'), { left: null, right: 'photos', paired: false });
  assert.equal(split.outOfHalf(one, 'notes'), null);
  // An app is in one pair at most.
  const pairs = split.paired(split.paired([], two), { left: 'clock', right: 'notes' });
  assert.deepEqual(pairs, [['clock', 'notes']]);
  assert.equal(split.pairOf(pairs, 'notes'), pairs[0]);
  assert.deepEqual(split.unpaired(pairs, 'clock'), []);
});

test('A wallpaper has a picture for the lock screen and one for the home screen', () => {
  const near = (hex, [r, g, b], most, what) => {
    const own = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
    const off = Math.max(...[r, g, b].map((n, i) => Math.abs(n - own[i])));
    assert(off <= most, `${what}: ${own} instead of ${[r, g, b]}`);
  };
  for (const hex of ['#74a7ff', '#ffa57d', '#000000', '#ffffff', '#808080'])
    assert.equal(paper.hexOfHsl(paper.hslOf(hex)), hex);
  // The top and the bottom of these in the iOS 27.2 Simulator, without the shade of its buttons.
  const measured = [
    ['#70a2f9', 'vibrant', [68, 206, 246], [150, 147, 249]],
    ['#70a2f9', 'tone', [142, 189, 245], [33, 77, 183]],
    ['#70a2f9', 'bright', [220, 185, 242], [4, 128, 250]],
    ['#f79f77', 'vibrant', [246, 158, 178], [231, 170, 63]],
    ['#f79f77', 'tone', [245, 182, 142], [159, 68, 13]],
    ['#f79f77', 'deep', [89, 78, 3], [121, 4, 1]],
    ['#f79f77', 'vapour', [96, 123, 94], [175, 178, 146]],
  ];
  for (const [colour, style, top, bottom] of measured) {
    const [first, last] = paper.endsOf(colour, style);
    // The top of Deep does not follow one rule for both colours.
    near(first, top, style === 'deep' ? 55 : 30, `${colour} ${style} top`);
    near(last, bottom, 30, `${colour} ${style} bottom`);
  }
  assert.equal(paper.shade('#74a7ff', 0), '#ffffff');
  assert.equal(paper.shade('#74a7ff', 0.5), '#74a7ff');

  const first = paper.usualPapers()[0];
  assert.equal(paper.homeArt(first), first.art);
  assert(paper.canBlur(first));
  const plain = { ...first, home: { kind: 'colour', colour: '#123456' } };
  assert.deepEqual(paper.homeArt(plain), { kind: 'colour', colour: '#123456', style: 'solid' });
  assert(!paper.canBlur(plain));
  assert.equal(paper.fromName('photo:a')[0].art.photo, 'a');
  assert.equal(paper.fromName('lake')[0].art.scene, 'lake');

  // A new one is the one in use. Its neighbour follows when it goes, and one always stays.
  const next = paper.newPaper(paper.offers.colour[0]);
  let state = paper.withPaper({ papers: [first], paper: 'first' }, next);
  assert.deepEqual([state.papers.length, paper.paperOf(state)], [2, next]);
  assert.equal(paper.withPaper(state, { ...next, clock: {} }).papers.length, 2);
  state = paper.withoutPaper(state, next.id);
  assert.deepEqual(state, { papers: [first], paper: 'first' });
  assert.deepEqual(paper.withoutPaper(state, 'first'), state);

  assert.equal(paper.styleBeside({ kind: 'colour', style: 'tone' }, 1), 'deep');
  assert.equal(paper.styleBeside({ kind: 'colour', style: 'vibrant' }, -1), 'vibrant');
  assert.equal(paper.styleBeside({ kind: 'photo' }, 1), 'mono');
});
