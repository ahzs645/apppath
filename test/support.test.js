import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (name) =>
  JSON.parse(readFileSync(new URL('../scripts/lab/support/' + name + '.json', import.meta.url)));
const projects = read('projects');
const byID = new Map(projects.map((p) => [p.id, p]));
const { targets, actions } = read('additional');

test('The full release checks submodules separately from the top-level module', () => {
  const release = read('release-imports');
  assert.equal(release.sources, 148);
  assert.equal(release.typechecked, false);
  assert.equal(Object.keys(release.imports).length, 26);
  assert.equal(Object.values(release.imports).filter((status) => status === 'ok').length, 21);
  assert.equal(release.imports.CoreImage, 'ok');
  assert.equal(release.imports['CoreImage.CIFilterBuiltins'], 'ok');
  assert.equal(release.imports.CoreML, 'missing');
  // The same sources pass once placeholders fill the missing frameworks.
  assert.deepEqual(release.withStubs, { errors: 0, files: 0, edited: 2, typechecked: true });
  assert.equal(release.imports.UIKit, 'ok');
});

test('Every UIKit comparison identifies the evidence and links to the project', () => {
  assert.equal(byID.size, projects.length);
  assert.equal(projects.length, 28);
  for (const project of projects) {
    assert.match(project.repo, /^https:\/\//);
    assert.ok(['tested', 'review'].includes(project.evidence));
    for (const key of ['id', 'name', 'surface', 'limits', 'kind'])
      assert.ok(project[key]?.trim(), project.id);
  }
});

test('Each compiler reports a result for each distinct probe', () => {
  const keys = read('probes').map((p) => p.key);
  assert.equal(new Set(keys).size, 15);
  const results = { ...read('wasm'), Piki: read('linux').Piki.checks };
  for (const [name, target] of Object.entries(targets)) {
    assert.equal(byID.get(target.project)?.evidence, 'tested', name);
    assert.deepEqual(Object.keys(target.checks).sort(), keys.slice().sort(), name);
    results[name] = keys.map((key) => target.checks[key]);
  }
  assert.equal(Object.keys(results).length, 10);
  for (const [name, checks] of Object.entries(results)) {
    assert.equal(checks.length, keys.length, name);
    for (const check of checks) assert.ok(check.trim() && !check.includes('/workspace/'), name);
  }
});

test('Runtime observations remain separate from compiler results', () => {
  assert.equal(new Set(actions.map((r) => r.project)).size, 4);
  for (const observation of actions) {
    assert.equal(byID.get(observation.project)?.evidence, 'tested');
    assert.equal(observation.frame.length, 4);
    for (const key of ['buttonCalls', 'onEditingEvent', 'navigation', 'onWrite'])
      assert.ok(Number.isInteger(observation[key]));
  }
  assert.equal(actions.find((r) => r.project === 'openkit').buttonCalls, 0);
  assert.equal(actions.find((r) => r.project === 'quill').buttonCalls, 2);
});
