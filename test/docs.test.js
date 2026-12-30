import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import test from 'node:test';

const root = join(import.meta.dirname, '..');
const read = (file) => readFileSync(join(root, file), 'utf8');
const guides = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '*.md'], {
  cwd: root,
  encoding: 'utf8',
})
  .trim()
  .split('\n')
  .filter((file) => existsSync(join(root, file)));
const prose = (file) => read(file).replace(/```[^]*?```/g, '');

// As GitHub names the headings of a page.
function anchors(file) {
  const seen = new Map();
  return new Set(
    [...prose(file).matchAll(/^#{1,6} (.+)$/gm)].map(([, title]) => {
      const name = title
        .trim()
        .toLowerCase()
        .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/[^\p{L}\p{N}\s_-]/gu, '')
        .replaceAll(' ', '-');
      const count = seen.get(name) ?? 0;
      seen.set(name, count + 1);
      return count ? name + '-' + count : name;
    }),
  );
}
const links = (file) =>
  [...prose(file).matchAll(/\]\(([^)\s]+)\)/g)]
    .map(([, to]) => to)
    .filter((to) => !/^[a-z]+:/.test(to))
    .map((to) => {
      const [path, anchor] = to.split('#');
      return { to, path: path ? normalize(join(dirname(file), decodeURI(path))) : file, anchor };
    });

test('every link in the guides leads somewhere', () => {
  const broken = [];
  for (const file of guides)
    for (const { to, path, anchor } of links(file)) {
      if (!existsSync(join(root, path))) broken.push(file + ': ' + to);
      else if (anchor && path.endsWith('.md') && !anchors(path).has(anchor)) broken.push(file + ': ' + to);
    }
  assert.deepEqual(broken, []);
});

test('every guide can be reached from the README', () => {
  const found = new Set(['README.md']);
  for (const file of found)
    for (const { path } of links(file)) if (path.endsWith('.md') && guides.includes(path)) found.add(path);
  assert.deepEqual(
    guides.filter((file) => !found.has(file)),
    [],
  );
});

test('the commands in the guides exist', () => {
  const { scripts } = JSON.parse(read('package.json'));
  const missing = guides.flatMap((file) =>
    [...read(file).matchAll(/npm run (?:-s |--silent )?([a-z][\w:-]*)/g)]
      .filter(([, name]) => !scripts[name])
      .map(([, name]) => file + ': ' + name),
  );
  assert.deepEqual(missing, []);
});

test('the agent guide lists the tools that the server has', () => {
  const server = read('scripts/apps/agent/server.js');
  const tools = [
    ...server.slice(server.indexOf('const tools = {')).matchAll(/^  (\w+): \{\n    description/gm),
  ].map((m) => m[1]);
  assert.ok(tools.length > 20);
  const rows = [...read('scripts/apps/AGENT.md').matchAll(/^\| (`\w+`(?:, `\w+`)*) +\|/gm)].flatMap(
    ([, names]) => [...names.matchAll(/\w+/g)].map(([name]) => name),
  );
  assert.deepEqual(rows.sort(), tools.sort());
});

test('the settings in the developer guide are used', () => {
  const code = execFileSync(
    'git',
    ['grep', '-hoE', '(APPPATH_[A-Z]+|[A-Z]+_[A-Z]+|SCREENSHOTS)', '--', '*.js', '*.sh'],
    { cwd: root, encoding: 'utf8', maxBuffer: 2 ** 26 },
  ).split('\n');
  const used = new Set(code);
  const listed = [
    ...read('DEVELOPING.md')
      .split('## Settings')[1]
      .split('## ')[0]
      .matchAll(/`([A-Z_]{8,})`/g),
  ].map((m) => m[1]);
  assert.ok(listed.length > 5);
  assert.deepEqual(
    listed.filter((name) => !used.has(name)),
    [],
  );
});

test('the credits name every notice that is kept here', () => {
  const credits = read('CREDITS.md');
  for (const name of ['screen-atlas', 'screenmap', 'atlas-loop'])
    assert.match(credits, new RegExp('licenses/' + name));
});
