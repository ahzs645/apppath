import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { listReviews } from '../src/reviews.js';
import { getRuntime, validateAction } from '../src/runtimes/index.js';

test('the two app comparisons link all five profiles to the expected source and steps', async () => {
  const sources = JSON.parse(await readFile('sources.json', 'utf8'));
  const reviews = (await listReviews()).filter((r) => r.dir.startsWith('showcase/'));
  for (const [project, steps] of Object.entries({ tcger: ['demo', 'workspace'], pgmaps: ['globe', 'map'] })) {
    const group = reviews.filter((r) => r.meta.project === project);
    assert.deepEqual(group.map((r) => r.meta.platform).sort(), [
      'android',
      'desktop-web',
      'ios',
      'iphone-web',
      'pixel-web',
    ]);
    assert.ok(group[0].meta.runId);
    assert.equal(new Set(group.map((r) => r.meta.runId)).size, 1);
    assert.deepEqual(
      Object.keys(group[0].doc.screens).filter((id) => group.every((r) => Object.hasOwn(r.doc.screens, id))),
      steps,
    );
    const hashes = new Set();
    for (const { meta, doc } of group) {
      const web = meta.platform.endsWith('-web');
      assert.equal(doc.repo, 'https://github.com/' + sources[project].repo);
      assert.equal(doc.platform, meta.platform === 'desktop-web' ? 'desktop-web' : 'mobile');
      for (const id of steps) {
        const { sha256, provenance } = doc.screens[id].variants.light;
        assert.equal(provenance.runtime, web ? 'Chromium' : getRuntime('openpeach-app').title);
        assert.equal(
          provenance.sourceRevision,
          web ? 'public deployment (revision unknown)' : sources[project].revision,
        );
        hashes.add(sha256);
      }
    }
    assert.equal(hashes.size, group.length * steps.length);
  }
});

test('native button actions require a nonempty label and ignore unrelated fields', () => {
  assert.deepEqual(validateAction({ type: 'press', label: 'Flat map', extra: 123 }), {
    type: 'press',
    label: 'Flat map',
  });
  for (const label of [undefined, 42, '', '   '])
    assert.throws(() => validateAction({ type: 'press', label }));
});
