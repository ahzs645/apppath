import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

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
