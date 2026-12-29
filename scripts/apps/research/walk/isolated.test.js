import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { encode } from 'fast-png';
import scanMatch from './scan-match.cjs';

function ids(...args) {
  const script = fileURLToPath(new URL('extra-previews.py', import.meta.url));
  const result = execFileSync('python3', ['-B', script, '--ids', ...args], {
    encoding: 'utf8',
    cwd: tmpdir(),
  });
  const names = result.trim().split('\n');
  for (const id of names) assert.match(id, /^(release|project)-example-isolated-[a-z0-9-]+$/);
  assert.equal(new Set(names).size, names.length);
  return names;
}

test('the isolated Swift lists work without private app builds and keep both revisions separate', () => {
  const basic = ids();
  const expanded = ids('--expanded');
  for (const [build, small, large] of [['release', 6, 23], ['project', 17, 73]]) {
    const belongs = (id) => id.startsWith(build + '-');
    assert.equal(basic.filter(belongs).length, small);
    assert.equal(expanded.filter(belongs).length, large);
    for (const scenario of ['scan-match', 'scan-removed'])
      assert(expanded.includes(build + '-example-isolated-' + scenario));
  }
  for (const id of basic) assert(expanded.includes(id), id);
});

test('the project printing picker requires the project edition even when the release card ID matches', () => {
  const file = fileURLToPath(new URL('inline-cases.py', import.meta.url));
  const check = String.raw`
import runpy, sys
inline = runpy.run_path(sys.argv[1])
def require(ok, message):
    if not ok:
        raise ValueError(message)
catalog = '''
Card(
    id: "sample-magic-lightning-bolt-m10",
    name: "Lightning Bolt",
    setName: "Magic 2010"
)
Card(
    id: "sample-magic-lightning-bolt-2xm",
    name: "Lightning Bolt",
    setName: "Double Masters 2022"
)
'''
inline['check_prints'](catalog, require)
markers = inline['INLINE']['inline-scanner-printing'][-1]
assert markers == ['Choose Printing', 'Magic 2010', 'Double Masters 2022']
for invalid in [catalog.replace(' 2022', ''), catalog.replace('-2xm', '-other')]:
    try:
        inline['check_prints'](invalid, require)
    except ValueError as error:
        assert 'sample-magic-lightning-bolt-2xm' in str(error)
    else:
        raise AssertionError("A different sample printing passed validation")
`;
  execFileSync('python3', ['-B', '-c', check, file], { cwd: tmpdir() });
});

test('measure the two sample cards without changing the Swift scroll view or other lazy rows', () => {
  const stage = fileURLToPath(new URL('../swiftanywhere.py', import.meta.url));
  const check = String.raw`
import runpy, sys
append = runpy.run_path(sys.argv[1])['append_preview_factory']
path = 'Views/ScannerSessionReviewView.swift'
factory = '\n    static func isolatedPicker(_ sample: CollectionCard, _ other: CollectionCard) -> AnyView {}'
for spacing in ['12', '__SCDesignValues.point("example", 12)']:
    text = r'''
LazyHStack(spacing: 8) { other() }
private struct ScannerMatchPickerView: View {
    ScrollView(.horizontal, showsIndicators: false) {
        LazyHStack(alignment: .top, spacing: SPACING) {
            ForEach(Array(topCandidates.enumerated()), id: \.element.id) { index, candidate in
                candidateButton(candidate, rank: index + 1, result: result)
            }
        }
        .padding(.vertical, 3)
    }
}
'''.replace('SPACING', spacing)
    assert append(path, text, factory) == text.replace('LazyHStack(alignment:', 'HStack(alignment:') + factory
    assert append(path, text, '') == text
    assert append('Views/ScannerSessionControls.swift', text, factory) == text + factory
    for broken in [text.replace('topCandidates', 'other'), text + text]:
        try:
            append(path, broken, factory)
        except ValueError as error:
            assert 'scanner match list' in str(error)
        else:
            raise AssertionError('Changed scanner source was not detected')
`;
  execFileSync('python3', ['-B', '-c', check, stage], { cwd: tmpdir() });
});

test('scan matches require both card bodies, ranks and visible summaries even with all Swift labels', t => {
  const { checkMatchCards, currentMatchCapture } = scanMatch;
  const dir = mkdtempSync(join(tmpdir(), 'match-captures-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const build of ['release', 'project']) {
    const [width, height, top, set] = build === 'release' ? [440, 956, 392, 'PR'] : [402, 874, 405, 'CEL'];
    const labels = ['99%', 'Top Matches', '#1', 'Charizard ex', 'PAF', '99%', '#2', 'Pikachu', set, '35%'];
    const data = new Uint8Array(width * height * 3).fill(255);
    const png = () => encode({ width, height, channels: 3, data });
    const rect = (x, y, w, h, rgb) => {
      for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++)
        data.set(rgb, (j * width + i) * 3);
    };
    // The original failing view exposed the rim of the outlined candidate.
    rect(16, top, 116, 3, [127, 195, 255]);
    assert.throws(() => checkMatchCards(png(), build, labels), /Clipped card preview/);
    for (const x of [16, 144]) {
      rect(x, top + 3, 116, 159, [248, 248, 248]);
      assert.throws(() => checkMatchCards(png(), build, labels), /Missing rank/);
      rect(x + 6, top + 6, 25, 16, [166, 166, 166]);
      for (const y of [171, 192]) rect(x, top + y, 44, 8, [140, 140, 140]);
      assert.throws(() => checkMatchCards(png(), build, labels), /Clipped match details/);
      rect(x, top + 212, 20, 8, [185, 185, 185]);
    }
    assert.throws(() => checkMatchCards(png(), build, labels.slice().reverse()), /Unexpected match order/);
    const capture = png();
    const result = checkMatchCards(capture, build, labels);
    assert.equal(result.top, top);
    assert.deepEqual(result.cards.map(card => card.name), ['Charizard ex', 'Pikachu']);
    const item = { id: build + '-example-isolated-scan-match', passed: true };
    const path = join(dir, item.id + '.png');
    writeFileSync(path, capture);
    assert(!currentMatchCapture(item, dir));
    item.matchCards = result;
    assert(currentMatchCapture(item, dir));
    writeFileSync(path, capture.subarray(0, 100));
    assert(!currentMatchCapture(item, dir));
    assert(currentMatchCapture({ id: build + '-example-isolated-scan-removed' }, dir));
  }
});
