import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { committedFiles, followCode, layOut, readCode } from '../scripts/apps/workspace/code.js';

const git = (folder, ...args) =>
  execFileSync(
    'git',
    [
      ...['-C', folder, '-c', 'user.name=Test', '-c', 'user.email=test@example.com'],
      ...['-c', 'protocol.file.allow=always', ...args],
    ],
    { stdio: ['ignore', 'pipe', 'ignore'] },
  );
const write = (folder, files) => {
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, name)), { recursive: true });
    writeFileSync(join(folder, name), text);
  }
};
const start = (folder, files) => {
  mkdirSync(folder, { recursive: true });
  git(folder, 'init', '-q', '-b', 'main');
  write(folder, files);
  git(folder, 'add', '-A');
  git(folder, 'commit', '-q', '-m', 'First');
  return folder;
};
const temporary = (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'apppath-code-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  return folder;
};
// Every file with its text, through the links.
function textsIn(folder, at = '') {
  return readdirSync(join(folder, at))
    .filter((name) => name !== '.git')
    .flatMap((name) => {
      const path = at ? at + '/' + name : name;
      return statSync(join(folder, path)).isDirectory()
        ? textsIn(folder, path)
        : [[path, readFileSync(join(folder, path), 'utf8')]];
    })
    .sort();
}
// What Git itself says that a commit has.
function exported(repo, to) {
  mkdirSync(to, { recursive: true });
  execFileSync('tar', ['-x', '-C', to], { input: git(repo, 'archive', '--format=tar', 'HEAD') });
  return textsIn(to);
}
const said = ({ files }) => files.map(({ path, state, staged, unstaged }) => [path, state, staged, unstaged]);

test('says what is not committed, and lays out the commit as Git would', async (t) => {
  const at = temporary(t);
  const repo = start(join(at, 'app'), {
    '.gitattributes': '*.bat eol=crlf\n',
    '.gitignore': 'made/\n',
    'a.txt': 'one\n',
    'both.txt': 'one\n',
    'deep/er/b.txt': 'one\n',
    'deep/same.txt': 'same\n',
    'gone/only.txt': 'one\n',
    'old name.txt': 'long enough to be found again\nas the same file\n',
    'run.bat': 'one\n',
    'Übung mit Leer.txt': 'one\n',
    'z.txt': 'one\n',
  });
  write(repo, { 'made/package.txt': 'from an install\n' });
  assert.deepEqual(said(await readCode(repo)), []);

  write(repo, { 'a.txt': 'two\n', 'both.txt': 'two\n', 'run.bat': 'two\r\n', 'Übung mit Leer.txt': 'two\n' });
  git(repo, 'add', 'both.txt');
  write(repo, { 'both.txt': 'three\n', 'deep/er/b.txt': 'two\n', 'new/file.txt': 'new\n' });
  git(repo, 'mv', 'old name.txt', 'deep/new name.txt');
  rmSync(join(repo, 'gone'), { recursive: true });
  const index = readFileSync(join(repo, '.git/index'));
  const code = await readCode(repo);
  assert.deepEqual(said(code), [
    ['a.txt', 'changed', false, true],
    ['both.txt', 'changed', true, true],
    ['deep/er/b.txt', 'changed', false, true],
    ['deep/new name.txt', 'renamed', true, false],
    ['gone/only.txt', 'deleted', false, true],
    ['new/file.txt', 'new', false, true],
    ['run.bat', 'changed', false, true],
    ['Übung mit Leer.txt', 'changed', false, true],
  ]);
  assert.equal(code.branch, 'main');
  assert.equal(code.title, 'First');
  assert.match(code.state, /^[0-9a-f]{7}$/);

  const folder = layOut(repo, join(at, 'out'), await committedFiles(repo, code));
  const texts = textsIn(folder);
  // What Git ignores is there too, because a build needs installed packages.
  assert.deepEqual(texts.filter(([name]) => name.startsWith('made/')).length, 1);
  assert.deepEqual(
    texts.filter(([name]) => !name.startsWith('made/')),
    exported(repo, join(at, 'git')),
  );
  // The checkout and its index are as they were.
  assert.deepEqual(readFileSync(join(repo, '.git/index')), index);
  assert.equal(readFileSync(join(repo, 'both.txt'), 'utf8'), 'three\n');
  rmSync(folder, { recursive: true });
  assert(existsSync(join(repo, 'deep/same.txt')), 'Removing the copy removed a file of the checkout');

  // The same commit with other changes is other code.
  write(repo, { 'a.txt': 'four\n' });
  assert.notEqual((await readCode(repo)).state, code.state);
});

test('sees an edit in a submodule, and a submodule at another commit', async (t) => {
  const at = temporary(t);
  const kit = start(join(at, 'kit'), { 'src/kit.txt': 'one\n', 'src/other.txt': 'one\n' });
  const repo = start(join(at, 'app'), { 'app.txt': 'one\n' });
  git(repo, 'submodule', 'add', '-q', kit, 'packages/kit');
  git(repo, 'commit', '-q', '-m', 'Kit');
  assert.deepEqual(said(await readCode(repo)), []);
  const inside = join(repo, 'packages/kit');
  write(inside, { 'src/kit.txt': 'two\n' });
  git(inside, 'commit', '-q', '-am', 'Not the one that the app asks for');
  write(inside, { 'src/other.txt': 'two\n', 'src/new.txt': 'new\n' });
  const code = await readCode(repo);
  assert.deepEqual(
    code.files.map(({ path, state }) => [path, state]),
    [
      ['packages/kit/src/kit.txt', 'changed'],
      ['packages/kit/src/new.txt', 'new'],
      ['packages/kit/src/other.txt', 'changed'],
    ],
  );
  const folder = layOut(repo, join(at, 'out'), await committedFiles(repo, code));
  assert.deepEqual(textsIn(join(folder, 'packages/kit')), [
    ['src/kit.txt', 'one\n'],
    ['src/other.txt', 'one\n'],
  ]);
});

test('knows a merge, a folder without Git and one without a commit', async (t) => {
  const at = temporary(t);
  const repo = start(join(at, 'app'), { 'a.txt': 'one\n' });
  git(repo, 'checkout', '-q', '-b', 'idea');
  write(repo, { 'a.txt': 'idea\n' });
  git(repo, 'commit', '-q', '-am', 'Idea');
  git(repo, 'checkout', '-q', 'main');
  write(repo, { 'a.txt': 'main\n' });
  git(repo, 'commit', '-q', '-am', 'Main');
  assert.throws(() => git(repo, 'merge', 'idea'));
  const code = await readCode(repo);
  assert.equal(code.doing, 'a merge');
  assert.deepEqual(said(code), [['a.txt', 'conflict', false, true]]);
  const folder = layOut(repo, join(at, 'out'), await committedFiles(repo, code));
  assert.deepEqual(textsIn(folder), [['a.txt', 'main\n']]);

  mkdirSync(join(at, 'plain'));
  assert.deepEqual(await readCode(join(at, 'plain')), { git: false, files: [] });
  mkdirSync(join(at, 'empty'));
  git(join(at, 'empty'), 'init', '-q');
  write(join(at, 'empty'), { 'a.txt': 'one\n' });
  const empty = await readCode(join(at, 'empty'));
  assert.equal(empty.commit, undefined);
  assert.deepEqual(said(empty), [['a.txt', 'new', false, true]]);
  const follow = followCode(join(at, 'empty'));
  t.after(follow.close);
  await assert.rejects(follow.committed(), /no commit yet/);
});

test('notices a commit and another branch by itself', async (t) => {
  const repo = start(join(temporary(t), 'app'), { 'a.txt': 'one\n' });
  const heard = [];
  const follow = followCode(repo, { changed: (now, { moved }) => heard.push([now.files.length, moved]) });
  t.after(follow.close);
  await follow.ready;
  const until = async (test) => {
    for (let i = 0; i < 100 && !test(); i++) await new Promise((done) => setTimeout(done, 30));
    assert(test(), JSON.stringify(heard));
  };
  write(repo, { 'a.txt': 'two\n' });
  follow.soon();
  await until(() => heard.length === 1);
  git(repo, 'commit', '-q', '-am', 'Second');
  await until(() => heard.at(-1)[0] === 0 && heard.some(([, moved]) => moved));
  const { commit } = follow.now;
  git(repo, 'checkout', '-q', 'HEAD~1');
  await until(() => follow.now.commit !== commit);
  assert.equal(follow.now.branch, undefined);
  renameSync(join(repo, 'a.txt'), join(repo, 'b.txt'));
  const { folder } = await follow.committed();
  assert.deepEqual(textsIn(folder), [['a.txt', 'one\n']]);
  follow.close();
  assert(!existsSync(folder), 'The copy stays behind');
});
