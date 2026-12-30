import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { checkSwiftEvidence, swiftCameraSize, swiftCaptures, swiftPNG } from './swift-evidence.js';
import { verifySwiftResults } from './verify-swift.js';

function sample(id = 'project-binder-rescan') {
  const build = id.split('-')[0];
  const rect = build === 'project' ? [0, 0, 402, 874] : [0, 62, 440, 956];
  const text = ['Binder', 'No games', 'Roughly fit the page · Tap to scan'];
  const desired = {
    id, expected: ['Binder', 'No games', 'Behind sheet'], absent: [], keyboard: 0,
    camera: id === 'project-binder-rescan',
    sheet: { rect, markers: ['Binder', 'No games'] },
  };
  const item = {
    id, build, token: 'current', passed: true, state: 'ready', labels: 12,
    keyboard: 0, missing: [], unexpected: [], icons: [],
    sheet: { rect, index: 7, visible: true, settled: true, labels: text.length, text },
    ...(desired.camera ? { camera: [402, 874] } : {}),
  };
  return { item, desired };
}

test('the visible sheet must match even when backdrop labels pass and the keyboard is closed', () => {
  const { item, desired } = sample();
  checkSwiftEvidence(item, desired);
  const check = (changes) => checkSwiftEvidence({ ...item, sheet: { ...item.sheet, ...changes } }, desired);
  check({ rect: [0, 1, 402, 874] });
  assert.throws(() => checkSwiftEvidence({ ...item, sheet: undefined }, desired), /foreground sheet/);
  assert.throws(() => check({ text: ['Binder', 'Other', 'Hidden'] }), /Wrong foreground/);
  assert.throws(() => check({ visible: false }), /Offscreen/);
  assert.throws(() => check({ settled: false }), /transitioning/);
  assert.throws(() => check({ rect: [0, 62, 402, 874] }), /Sheet moved/);
  assert.throws(() => check({ rect: [0, 0, 402, 1200] }), /bounds/);
  assert.throws(() => check({ rect: [0, NaN, 402, 874] }), /bounds/);
  assert.throws(() => check({ rect: [0, 0, 402] }), /bounds/);
  assert.throws(() => check({ labels: 4 }), /foreground text/);
  assert.throws(() => check({ text: ['Binder', 'No games', 1] }), /foreground text/);
  assert.throws(() => check({ index: -1 }), /sheet index/);
  assert.throws(() => checkSwiftEvidence({ ...item, keyboard: 180 }, desired));
  assert.throws(() => checkSwiftEvidence({ ...item, icons: ['missing'] }, desired));
});

test('older sheet references need all expected labels and only approved prices accept locale aliases', () => {
  const { item, desired } = sample('release-sealed-catalog');
  desired.expected = ['MSRP $3.99', 'Other'];
  item.sheet.text = ['MSRP US$3.99', 'Done'];
  item.sheet.labels = 2;
  desired.sheet.markers = ['MSRP $3.99'];
  checkSwiftEvidence(item, desired);
  delete desired.sheet.markers;
  assert.throws(() => checkSwiftEvidence(item, desired), /Wrong foreground/);
  desired.expected = ['MSRP $3.99', 'Done'];
  checkSwiftEvidence(item, desired);
  item.sheet.text[0] = 'MSRP US$3.98';
  assert.throws(() => checkSwiftEvidence(item, desired), /Wrong foreground/);
  delete desired.sheet;
  item.sheet.text[1] = 'Another sheet';
  assert.throws(() => checkSwiftEvidence(item, desired), /No expected label/);
  delete item.sheet;
  checkSwiftEvidence(item, desired);
});

test('the serialized camera probe accepts only a full-size SwiftAnywhere sample image', () => {
  const image = { op: 'image', src: 'surface:sc-camera-2', w: 402, h: 874 };
  assert.equal(runInNewContext('(' + swiftCameraSize + ')()', { window: {} }), undefined);
  const inspect = (...ops) => {
    const host = {
      renderer: { _backdropList: { ops } },
      list: { ops: [image] },
      device: { width: 402, height: 874 },
    };
    return runInNewContext('(' + swiftCameraSize + ')()', { window: { __scHost: host } });
  };
  assert.equal(inspect({ ...image, src: 'symbol:camera' }), undefined);
  assert.equal(inspect({ ...image, op: 'text' }), undefined);
  assert.equal(inspect({ ...image, h: 300 }), undefined);
  assert.equal(inspect({ ...image, w: 401 }), undefined);
  assert.equal(inspect({ ...image, w: Infinity }), undefined);
  assert.deepEqual([...inspect({ ...image, h: 873 }, image)], [402, 873]);
  const { item, desired } = sample();
  for (const camera of [true, [], [402, 0], [402, 874, 5], ['402', 874], [402, Infinity]]) {
    assert.throws(() => checkSwiftEvidence({ ...item, camera }, desired), /camera size/);
  }
  assert.throws(() => checkSwiftEvidence({ ...item, camera: undefined }, desired), /Recheck/);
});

test('archived scanner visits still require a sample image, without changing the saved traces', () => {
  const row = Object.freeze({ id: 'project-scanner' });
  const session = (id, camera) => ({ captures: [{ id, camera }] });
  const checks = {
    project: { sessions: {
      scanner: { captures: [row] },
      sharedSession: session('project-scanner-share'),
      scanOptions: session('project-scanner-printing'),
      scanModes: session('project-scanner-mode'),
      binderRescan: session('project-binder-rescan'),
      codes: session('project-codes-camera'),
      sealed: session('project-sealed-scan'),
    } },
    release: { sessions: {
      setScanner: session('release-set-scanner'),
      scanner: session('release-scanner'),
      other: session('release-explicit', true),
      scanOptions: session('release-other'),
    } },
  };
  const captures = swiftCaptures(checks);
  assert.deepEqual([...captures.values()].filter((c) => c.camera).map((c) => c.id), [
    'project-scanner', 'project-scanner-share', 'project-scanner-printing', 'project-scanner-mode',
    'project-binder-rescan', 'release-set-scanner', 'release-scanner', 'release-explicit',
  ]);
  assert.equal(row.camera, undefined);
});

test('rerun targets only current failures and unmeasured scanners, and drops passing retries', () => {
  const pending = sample();
  const failure = sample('release-binder-middle');
  const other = sample('project-other');
  const stale = sample('release-old');
  const cases = [pending, failure, other, stale];
  const captures = new Map(cases.map(({ desired }) => [desired.id, desired]));
  const known = cases.map(({ item }) => item);
  const rerun = (...items) => verifySwiftResults([{ engine: 'Chromium', items }], known, captures, { rerun: true });
  const failed = { ...failure.item, passed: false };
  assert.deepEqual(rerun(failed, { ...stale.item, token: 'obsolete', passed: false }), [
    pending.item.id, failure.item.id,
  ]);
  assert.deepEqual(rerun(failed, failure.item, { ...pending.item, camera: undefined }), [pending.item.id]);
  assert.deepEqual(rerun(failed, failure.item, pending.item), []);
});

test('strict PNG mode checks dimensions, body pixels, digest and the latest report directory', {
  skip: !existsSync(new URL('../../node_modules/fast-png', import.meta.url)) && 'Run scripts/apps/setup.sh first',
}, (t) => {
  const { encode } = createRequire(import.meta.url)('fast-png');
  const folder = mkdtempSync(join(tmpdir(), 'swift-checks-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const { item, desired } = sample();
  const width = 402, height = 874, channels = 3;
  const data = new Uint8Array(width * height * channels).fill(175);
  const make = () => Buffer.from(encode({ data, width, height, channels }));
  data[13] = 0;
  assert.throws(() => swiftPNG(item, make()), /Blank/);
  data[width * 105 * channels] = 0;
  const bytes = make();
  assert.throws(() => swiftPNG(item, bytes.subarray(0, 32)), /incomplete/);
  assert.throws(() => swiftPNG({ build: 'release' }, bytes), /dimensions/);
  const current = { ...item, picture: swiftPNG(item, bytes) };
  const captures = new Map([[item.id, desired]]);
  const run = (row, dir = folder) => ({ engine: 'Chromium', items: [row], folder: dir });
  const review = (...runs) => verifySwiftResults(runs, [item], captures, { requirePNG: true });
  assert.equal(review(run(item)).issues[0].reason, 'Missing Swift PNG');
  const target = join(folder, item.id + '.png');
  writeFileSync(target, bytes);
  assert.equal(review(run(item)).pictures, 1);
  assert.equal(review(run(item)).digests, 0);
  assert.equal(review(run(item), run(current)).digests, 1);
  assert.equal(review(run(item), run(current, join(folder, 'later'))).verified, 0);
  data[width * 210 * channels] = 23;
  writeFileSync(target, make());
  assert.match(review(run(current)).issues[0].reason, /changed after capture/);
});

test('offline verification handles a partial run, stale launches and a later targeted retry', () => {
  const { item, desired } = sample();
  const captures = new Map([[item.id, desired]]);
  const report = (...items) => ({ engine: 'Chromium', items });
  const before = report(
    { ...item, camera: undefined },
    { ...item, token: 'old' },
    { id: 'project-example-isolated-test' },
    { id: 'uikit-recent' },
  );
  const check = (...runs) => verifySwiftResults(runs, [item], captures);
  const prior = check(before);
  assert.equal(prior.checked, 1);
  assert.equal(prior.verified, 0);
  assert.match(prior.issues[0].reason, /Missing sample camera/);
  assert.deepEqual(check(before, report(item)), {
    checked: 1, verified: 1, sheets: 1, cameras: 1, stale: 1, issues: [],
  });
  assert.equal(check(report(item), report({ ...item, passed: false })).verified, 0);
  assert.equal(check(report({ ...item, state: 'manual' })).verified, 0);
});
