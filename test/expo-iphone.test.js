import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';

test('an Expo project with its iPhone files keeps the web versions of its packages', async (t) => {
  const project = realpathSync(mkdtempSync(join(tmpdir(), 'apppath-expo-')));
  const before = process.cwd();
  t.after(() => (process.chdir(before), rmSync(project, { recursive: true })));
  const files = {
    'package.json': '{}',
    'metro.config.js': 'module.exports = { resolver: {}, watchFolders: ["/kept"] };',
    'App.tsx': '',
    'Header.web.tsx': '',
    'Header.tsx': '',
    'Tabs.web.tsx': '',
    'Tabs.tsx': '',
    'Tabs.ios.tsx': '',
    'Only.web.tsx': '',
    // The iPhone's is Swift, and the website has one that works.
    'Clip.web.tsx': 'export const Clip = 1',
    'Clip.tsx': "requireNativeViewManager('Clip')",
    'node_modules/list/index.web.js': '',
    'node_modules/list/index.js': '',
    'node_modules/film/index.web.js': "export default () => { throw new Error('Not implemented on web') }",
  };
  for (const [name, code] of Object.entries(files)) {
    mkdirSync(dirname(join(project, name)), { recursive: true });
    writeFileSync(join(project, name), code);
  }
  process.chdir(project);
  const config = await createRequire(import.meta.url)('../scripts/apps/expo/iphone/metro.cjs')();
  assert.ok(config.watchFolders.includes('/kept'));
  const context = {
    originModulePath: join(project, 'App.tsx'),
    resolveRequest: (_, filePath) => ({ type: 'sourceFile', filePath }),
  };
  const choose = (name, platform = 'web') =>
    config.resolver.resolveRequest(context, join(project, name), platform).filePath.slice(project.length + 1);
  assert.equal(choose('Header.web.tsx'), 'Header.tsx');
  assert.equal(choose('Tabs.web.tsx'), 'Tabs.ios.tsx');
  assert.equal(choose('Only.web.tsx'), 'Only.web.tsx');
  assert.equal(choose('Clip.web.tsx'), 'Clip.web.tsx');
  assert.equal(choose('node_modules/list/index.web.js'), 'node_modules/list/index.web.js');
  // A file that comes later counts too.
  writeFileSync(join(project, 'Header.ios.tsx'), '');
  assert.equal(choose('Header.web.tsx'), 'Header.ios.tsx');
  // Android and iOS builds of the project are as before.
  assert.equal(choose('Header.web.tsx', 'android'), 'Header.web.tsx');
  const film = config.resolver.resolveRequest(
    context,
    join(project, 'node_modules/film/index.web.js'),
    'web',
  );
  assert.match(film.filePath, /parts.nothing\.js$/);
});
