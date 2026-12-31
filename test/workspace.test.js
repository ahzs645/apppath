import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { strToU8, zipSync } from 'fflate';
import { loadOrLeave } from '../scripts/apps/hot/modules.js';
import { connect } from '../scripts/apps/workspace/cli.js';
import { reviewSource, sayReview } from '../scripts/apps/workspace/review.js';
import { repoName, sayStamp, sourceOf, stampOf } from '../scripts/apps/workspace/source.js';
import {
  allWorkspaces,
  createWorkspace,
  findWorkspace,
  unpack,
  workspaceAt,
  workspaceFor,
} from '../scripts/apps/workspace/workspace.js';

const temporary = (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'apppath-workspace-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  return folder;
};
const git = (folder, ...args) =>
  execFileSync('git', ['-C', folder, '-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();
function repository(folder, address = 'https://user:secret-token@github.com/ahzs645/TCGer.git') {
  mkdirSync(folder, { recursive: true });
  git(folder, 'init', '-q', '-b', 'main');
  writeFileSync(join(folder, 'a.txt'), 'one');
  git(folder, 'add', '.');
  git(folder, 'commit', '-q', '-m', 'First');
  if (address) git(folder, 'remote', 'add', 'origin', address);
  return folder;
}
const note = (said) => JSON.stringify([{ view: 'uikit-home', text: said, spot: [1, 2] }]);

test('names a repository without what is private in its address', () => {
  for (const [address, name] of [
    ['https://github.com/ahzs645/TCGer.git', 'ahzs645/TCGer'],
    ['https://user:token@github.com/ahzs645/TCGer', 'ahzs645/TCGer'],
    ['git@github.com:ahzs645/TCGer.git', 'ahzs645/TCGer'],
    ['ssh://git@ssh.github.com:443/ahzs645/TCGer.git', 'ahzs645/TCGer'],
    ['https://x-token:abc@gitlab.com/group/part/app.git', 'gitlab.com/group/part/app'],
    ['https://example.com/a/b.git?token=abc', 'example.com/a/b'],
    ['/home/me/app', undefined],
    ['file:///home/me/app', undefined],
    ['', undefined],
  ])
    assert.equal(repoName(address), name, address);
});

test('reads the branch, the commit and what is not committed', (t) => {
  const folder = repository(join(temporary(t), 'app'));
  const commit = git(folder, 'rev-parse', 'HEAD');
  let source = sourceOf(folder);
  assert.deepEqual(stampOf(source), { repo: 'ahzs645/TCGer', branch: 'main', commit });
  assert.equal(source.pushed, undefined);
  git(folder, 'update-ref', 'refs/remotes/origin/main', commit);
  assert.equal(sourceOf(folder).pushed, true);
  git(folder, 'commit', '-q', '--allow-empty', '-m', 'Mine');
  assert.equal(sourceOf(folder).pushed, false);
  git(folder, 'reset', '-q', '--hard', commit);
  writeFileSync(join(folder, 'a.txt'), 'two');
  source = sourceOf(folder);
  assert.equal(source.changes, 1);
  assert.equal(
    sayStamp(source),
    `ahzs645/TCGer · main · ${commit.slice(0, 7)} with changes that are not committed`,
  );
  // On no branch.
  git(folder, 'checkout', '-q', '--detach');
  assert.equal(sourceOf(folder).branch, undefined);
  const plain = temporary(t);
  assert.deepEqual(Object.keys(sourceOf(plain)), ['folder']);
});

test('stays out of the repository, and finds the same one for another clone', (t) => {
  const at = temporary(t);
  const home = join(at, 'home');
  const folder = repository(join(at, 'any name'));
  const made = createWorkspace({ name: 'TCGer', app: 'tcger', source: sourceOf(folder), home });
  made.keep('notes', note('Larger'));
  assert.equal(git(folder, 'status', '--porcelain'), '');
  assert.deepEqual(readdirSync(folder).sort(), ['.git', 'a.txt']);
  // Neither the address nor the place on this computer is in what is shared.
  const shared = readFileSync(join(made.folder, 'workspace.json'), 'utf8');
  assert.doesNotMatch(shared, /secret-token|any name/);
  const clone = repository(join(at, 'clone'), 'git@github.com:ahzs645/TCGer.git');
  assert.equal(workspaceFor(sourceOf(clone), allWorkspaces(home)).about.id, made.about.id);
  const other = repository(join(at, 'other'), 'git@github.com:ahzs645/PGMaps.git');
  assert.equal(workspaceFor(sourceOf(other), allWorkspaces(home)), undefined);
});

test('each thing keeps the commit that it was made at', (t) => {
  const at = temporary(t);
  const home = join(at, 'home');
  const folder = repository(join(at, 'app'));
  const made = createWorkspace({ name: 'TCGer', app: 'tcger', source: sourceOf(folder), home });
  const [one] = JSON.parse(note('One'));
  const [two] = JSON.parse(note('Two'));
  const first = git(folder, 'rev-parse', 'HEAD');
  made.keep('notes', JSON.stringify([one]));
  git(folder, 'checkout', '-q', '-b', 'feature/x');
  git(folder, 'commit', '-q', '--allow-empty', '-m', 'Second');
  const second = git(folder, 'rev-parse', 'HEAD');
  made.opened(sourceOf(folder));
  made.keep('notes', JSON.stringify([one, two]));
  const again = workspaceAt(made.folder);
  assert.equal(again.stampFor('notes', JSON.stringify(one)).commit, first);
  assert.equal(again.stampFor('notes', JSON.stringify(two)).commit, second);
  assert.equal(again.stampFor('notes', JSON.stringify(two)).branch, 'feature/x');
  assert.deepEqual(
    again.about.used.map(({ commit }) => commit),
    [first, second],
  );
  // What is removed leaves nothing behind.
  again.keep('notes', JSON.stringify([two]));
  assert.equal(again.stampFor('notes', JSON.stringify(one)), undefined);
  // The files of an agent too.
  writeFileSync(join(again.place('flows'), 'a.txt'), '=== Flow: A');
  again.stampFiles();
  assert.equal(again.stampFor('agent-flows', 'a.txt\n=== Flow: A').commit, second);
  assert.deepEqual(again.counts(), { notes: 1, links: 0, workflows: 1, versions: 0, runs: 0 });
});

test('one that is not tied remembers no repository', (t) => {
  const at = temporary(t);
  const home = join(at, 'home');
  const folder = repository(join(at, 'app'));
  const made = createWorkspace({ name: 'Ideas', app: 'tcger', source: sourceOf(folder), tied: false, home });
  made.keep('notes', note('One'));
  assert.equal(made.about.source, undefined);
  assert.equal(made.stampFor('notes', JSON.stringify(JSON.parse(note('One'))[0])), undefined);
  assert.equal(workspaceFor(sourceOf(folder), allWorkspaces(home)), undefined);
  assert.equal(findWorkspace('Ideas', home).about.id, made.about.id);
  // It can be tied later, and untied again.
  made.tie(true);
  made.opened(sourceOf(folder));
  assert.equal(made.about.source.repo, 'ahzs645/TCGer');
  made.tie(false);
  assert.doesNotMatch(readFileSync(join(made.folder, 'workspace.json'), 'utf8'), /ahzs645/);
});

test('goes to another computer as one file', (t) => {
  const at = temporary(t);
  const folder = repository(join(at, 'app'));
  const made = createWorkspace({
    name: 'TCGer',
    app: 'tcger',
    source: sourceOf(folder),
    home: join(at, 'a'),
  });
  made.keep('notes', note('One'));
  made.keep('links', '=== Links\na -> b: tap "B"\n');
  writeFileSync(join(made.place('agent'), 'now.json'), '{}');
  mkdirSync(join(made.place('runs'), 'r-1'));
  writeFileSync(join(made.folder, 'runs/r-1/run.json'), '{}');
  made.runs({ url: 'http://127.0.0.1:1/', pid: process.pid });
  const there = unpack(made.pack(), { home: join(at, 'b') });
  assert.equal(there.list('notes'), note('One'));
  assert.equal(there.about.source.repo, 'ahzs645/TCGer');
  for (const name of ['local.json', 'server.json', 'agent', 'runs'])
    assert(!existsSync(join(there.folder, name)), name);
  assert.throws(() => unpack(made.pack(), { home: join(at, 'b') }), /already have/);
  const whole = unpack(made.pack({ runs: true }), { home: join(at, 'c') });
  assert(existsSync(join(whole.folder, 'runs/r-1/run.json')));
});

test('does not unpack what does not belong', (t) => {
  const home = join(temporary(t), 'home');
  const about = strToU8('{"format":"apppath-workspace-1","id":"x","name":"../../out"}');
  for (const name of [
    '../out.txt',
    'flows/../../out.txt',
    '/out.txt',
    'flows/..txt/../a.txt',
    'run.sh',
    'local.json',
  ])
    assert.throws(
      () => unpack(zipSync({ 'workspace.json': about, [name]: strToU8('x') }), { home }),
      /not a workspace/,
      name,
    );
  assert.throws(() => unpack(zipSync({ 'notes.json': about }), { home }), /not a workspace/);
  assert(!existsSync(home));
  const made = unpack(zipSync({ 'workspace.json': about }), { home });
  assert.equal(join(home, readdirSync(home)[0]), made.folder);
});

test('names of lists and folders are fixed', (t) => {
  const made = createWorkspace({ name: 'A', app: 'tcger', home: temporary(t) });
  assert.throws(() => made.keep('../notes', '[]'), /No such list/);
  assert.throws(() => made.place('../x'), /No such part/);
  assert.throws(() => made.keep('notes', 'not json'));
  assert.equal(made.list('notes'), undefined);
  assert.equal(createWorkspace({ name: 'A', app: 'tcger', home: join(made.folder, '..') }).about.name, 'A 2');
});

test('adds itself to the tools of a repository only when asked, and keeps the others', (t) => {
  const folder = temporary(t);
  const file = join(folder, '.mcp.json');
  writeFileSync(file, '{"mcpServers":{"mine":{"command":"x"}},"other":1}');
  connect(folder);
  const config = JSON.parse(readFileSync(file, 'utf8'));
  assert.deepEqual(config, {
    mcpServers: { mine: { command: 'x' }, apppath: { command: 'apppath', args: ['mcp'] } },
    other: 1,
  });
  assert.match(connect(folder), /already/);
  writeFileSync(file, '{ // a comment\n}');
  assert.throws(() => connect(folder), /left as it is/);
  assert.equal(readFileSync(file, 'utf8'), '{ // a comment\n}');
});

test('finds what App Review can refuse in the source', (t) => {
  const root = temporary(t);
  const put = (name, text) => {
    mkdirSync(join(root, name, '..'), { recursive: true });
    writeFileSync(join(root, name), text);
  };
  put('App/PrivacyInfo.xcprivacy', '<string>NSPrivacyAccessedAPICategoryUserDefaults</string>');
  put(
    'App/A.swift',
    'let a = UserDefaults.standard\n// systemUptime\nlet b = [.contentModificationDateKey]\nlet url = "https://a.b/c"; let c = ProcessInfo.processInfo.systemUptime\n',
  );
  put('Widget/PrivacyInfo.xcprivacy', '<!-- NSPrivacyAccessedAPICategoryUserDefaults -->');
  put('Widget/B.swift', '@AppStorage("x") var x = 1\nview.perform(Selector(("_private")))\n');
  put('AppTests/C.swift', 'mach_absolute_time()');
  put('expo/app.json', '{"expo":{"plugins":["./plugin.js"]}}');
  put('expo/plugin.js', 'config.ios.privacyManifests = {}');
  put('expo/D.swift', 'UserDefaults.standard');
  const found = reviewSource(root);
  assert.deepEqual(
    found.missing.map(({ manifest, category, places }) => [manifest, category, ...places]).sort(),
    [
      ['App/PrivacyInfo.xcprivacy', 'FileTimestamp', 'App/A.swift:3'],
      ['App/PrivacyInfo.xcprivacy', 'SystemBootTime', 'App/A.swift:4'],
      ['Widget/PrivacyInfo.xcprivacy', 'UserDefaults', 'Widget/B.swift:1'],
    ],
  );
  assert.deepEqual(found.hidden, [{ place: 'Widget/B.swift:2', why: 'calls a private function by name' }]);
  assert.deepEqual(found.made, ['expo']);
  assert.match(sayReview(found), /NSPrivacyAccessedAPICategoryFileTimestamp/);
});

test('a change that no longer fits leaves the file, except for the launch hook', async () => {
  const unfitted = new Map();
  const fails = (message) => () => {
    throw Error(message);
  };
  const args = { path: '/app/MapChrome.tsx' };
  assert.equal(await loadOrLeave(fails('Check PGMaps notice anchor'), args, unfitted), undefined);
  assert.deepEqual([...unfitted], [['/app/MapChrome.tsx', 'notice anchor']]);
  assert.deepEqual(await loadOrLeave(() => ({ contents: 'x' }), args, unfitted), { contents: 'x' });
  assert.equal(unfitted.size, 0);
  await assert.rejects(loadOrLeave(fails('Check PGMaps launch hook'), args, unfitted), /launch hook/);
  await assert.rejects(loadOrLeave(fails('Something else'), args, unfitted), /Something else/);
});

const flowText = (name, tap) => `=== Flow: ${name}\n=== Start: uikit-home\nHome -> Next: tap "${tap}"\n`;
test('adds what is in a file and changes nothing that is there', (t) => {
  const at = temporary(t);
  const commit = 'a'.repeat(40);
  const theirs = createWorkspace({
    name: 'Theirs',
    app: 'tcger',
    source: { repo: 'ahzs645/TCGer', branch: 'idea', commit },
    home: join(at, 'a'),
  });
  theirs.keep('notes', note('New'));
  theirs.keep('flows', JSON.stringify([{ name: 'Search', text: flowText('Search', 'Search Cards') }]));
  // An agent wrote this one to a file, with a link after it.
  writeFileSync(
    join(theirs.place('flows'), 'agent.txt'),
    flowText('Open', 'Settings') + '=== Links\nuikit-home -> uikit-search: note "Here"\n',
  );
  const bytes = theirs.pack();

  const own = flowText('Search', 'Something else');
  const mine = createWorkspace({
    name: 'Mine',
    app: 'tcger',
    source: { repo: 'ahzs645/TCGer', branch: 'main', commit: 'b'.repeat(40) },
    home: join(at, 'b'),
  });
  mine.keep('flows', JSON.stringify([{ name: 'Search', text: own }]));
  const { results } = mine.add(bytes);
  assert.deepEqual(
    Object.entries(results).map(([name, { added }]) => [name, added]),
    [
      ['notes', 1],
      ['links', 1],
      ['flows', 2],
      ['versions', 0],
    ],
  );
  const flows = JSON.parse(mine.list('flows'));
  assert.deepEqual(
    flows.map(({ name }) => name),
    ['Search', 'Search 2', 'Open'],
  );
  assert.equal(flows[0].text, own);
  // The note keeps the commit that it was made at.
  assert.equal(mine.stampFor('notes', JSON.stringify(JSON.parse(mine.list('notes'))[0])).commit, commit);
  const again = mine.add(bytes).results;
  assert(Object.values(again).every(({ added }) => added === 0));

  const maps = createWorkspace({ name: 'Maps', app: 'pgmaps', home: join(at, 'c') });
  assert.throws(() => maps.add(bytes), /for another app/);
});

test('has a workspace for TCGer and one for PGMaps, with nothing private in them', () => {
  const root = join(import.meta.dirname, '../workspaces');
  for (const app of ['tcger', 'pgmaps']) {
    const folder = join(root, app);
    assert.equal(workspaceAt(folder).about.app, app);
    const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', folder], {
      encoding: 'utf8',
    });
    // Versions hold the app's source, and runs its pictures and requests.
    assert.doesNotMatch(files, /local\.json|server\.json|versions|runs\/|agent\//);
    // It goes to somebody else like any other one.
    assert(workspaceAt(folder).pack().length > 100);
  }
});
