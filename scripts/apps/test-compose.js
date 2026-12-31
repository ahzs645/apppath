// Read and edit a temporary Kotlin project without a site build, Gradle or an APK.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { cp, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { sampleDir } from './compose/assets.js';

const project = await mkdtemp(join(tmpdir(), 'apppath-compose-'));
const folder = join(project, 'app/src/main/java');
const file = join(folder, 'Collection.kt');
const wrapper = join(project, 'gradlew');
let server, browser;
try {
  await cp(join('scripts/apps/compose', sampleDir), folder, { recursive: true });
  const original = await readFile(file, 'utf8');
  await writeFile(wrapper, '#!/bin/sh\ntouch "$0.started"\nexit 1\n', { mode: 0o755 });
  await writeFile(join(folder, 'notes.txt'), 'Unrelated project notes');
  await writeFile(join(folder, 'Model.kt'), 'data class Model(val count: Int)');
  let site = await startSourceServer(project);
  const headers = { 'X-AppPath': 'compose' };
  assert.equal((await fetch(site + 'files')).status, 403);
  const sources = await fetch(site + 'files?path=java/notes.txt', { headers });
  assert.equal(sources.status, 200);
  const { files } = await sources.json();
  assert.deepEqual(Object.keys(files).sort(), [
    'java/Collection.kt',
    'java/MainActivity.kt',
    'java/Preferences.kt',
  ]);
  assert.equal(files['java/Collection.kt'], original);
  assert.equal((await fetch(site + 'java/notes.txt', { headers })).status, 404);

  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, colorScheme: 'light' });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin === new URL(site).origin && !/\.(apk|wasm|wasm\.gz)$/.test(url.pathname))
      return route.continue();
    errors.push('Unexpected request ' + url.href);
    return route.abort();
  });
  const capture = async (name) => {
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), name);
    if (process.env.SCREENSHOTS)
      await page.screenshot({ path: join(process.env.SCREENSHOTS, name + '.png') });
  };
  await page.goto(site + '?watch=1');
  await page.locator('html[data-compose=ready]').waitFor();
  await page.evaluate(() => (window.samePage = true));
  const choose = async (name) => {
    const option = page.locator('#screen option[value*="' + name + '"]').first();
    await page.locator('#screen').selectOption(await option.getAttribute('value'));
  };
  const content = page.locator('#content');
  const text = (label) => content.getByText(label, { exact: true });
  await choose('CollectionScreen');
  const add = content.getByRole('button', { name: 'Add a card' });
  await add.click();
  await text('1 card').waitFor();
  await add.click();
  await text('2 cards').waitFor();
  const distance = async (name) =>
    (await text('2 cards').boundingBox()).y - (await text(name).boundingBox()).y;
  const before = await distance('Card counter');
  await capture('counter');

  // An editor may save by renaming a new file over the old one.
  const edited = original
    .replace('Card counter', 'Local cards')
    .replace(
      'Spacer(Modifier.height(24.dp))',
      'Text("Added on save")\n        Spacer(Modifier.height(36.dp))',
    );
  await writeFile(file + '.tmp', edited);
  const start = Date.now();
  await rename(file + '.tmp', file);
  await text('Added on save').waitFor();
  const elapsed = Date.now() - start;
  assert(await text('2 cards').isVisible());
  assert((await distance('Local cards')) > before);
  await capture('edited');

  const problem = page.locator('#problem');
  await writeFile(file, edited.trimEnd().slice(0, -1));
  await problem.waitFor();
  assert.match(await problem.innerText(), /Collection\.kt/);
  assert(await text('Local cards').isVisible());
  assert(await text('2 cards').isVisible());
  await capture('broken');
  await writeFile(file, original);
  await problem.waitFor({ state: 'hidden' });
  await text('Card counter').waitFor();
  assert(await text('2 cards').isVisible());
  await add.press('Enter');
  await text('3 cards').waitFor();
  await page.locator('#source').fill(original.replace('Card counter', 'Tab only'));
  await text('Tab only').waitFor();
  assert.equal(await readFile(file, 'utf8'), original);
  await page.locator('#revert').click();
  await text('Card counter').waitFor();
  assert(await text('3 cards').isVisible());

  // A save can remove the current file and then put back the very same bytes.
  await rename(file, file + '.tmp');
  await problem.waitFor();
  await rename(file + '.tmp', file);
  await problem.waitFor({ state: 'hidden' });
  assert(await text('3 cards').isVisible());

  // A long screen should stay scrolled even when the DOM is redrawn.
  const long = original.replace('Text("Card counter"', 'Text("Row")\n'.repeat(55) + 'Text("Long list"');
  await writeFile(file, long);
  await text('Long list').waitFor();
  await content.evaluate((node) => (node.scrollTop = 400));
  const scroll = () => content.evaluate((node) => node.scrollTop);
  const position = await scroll();
  assert(position > 0);
  await writeFile(file, long.replace('Long list', 'Updated list'));
  await text('Updated list').waitFor();
  assert.equal(await scroll(), position);
  await writeFile(file, original);
  await text('Card counter').waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await capture('counter-narrow');
  await choose('PreferencesScreen');
  await text('8 copies · $90.00').waitFor();
  const toggle = content.getByRole('switch', { name: 'Show prices' });
  await toggle.click();
  await text('8 copies').waitFor();
  assert.equal(await toggle.getAttribute('aria-checked'), 'false');
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 320, height: 740 });
  await page.locator('#size').selectOption('2');
  await capture('preferences-dark');
  await page.locator('#switch').click();
  await page.locator('#source').waitFor();
  await capture('editor-dark');
  await page.locator('#open').click();
  await capture('choose-dark');
  await page.keyboard.press('Escape');
  await page.locator('#pick').waitFor({ state: 'hidden' });

  // A local file or folder is a snapshot and must stay separate from the
  // watched source, even when a screen in it has exactly the same name.
  const pick = async (key, files) => {
    await page.locator('#open').click();
    const chooser = page.waitForEvent('filechooser');
    await page.locator('#pick [value="' + key + '"]').click();
    await (await chooser).setFiles(files);
  };
  await page.setViewportSize({ width: 1350, height: 900 });
  await pick('directory', project);
  await text('Card counter').waitFor();
  await text('0 cards').waitFor();
  assert.match(await page.locator('#screen').inputValue(), /^Opened here\//);
  await page.locator('#screen').selectOption('java/Collection.kt#CollectionScreen');
  await text('3 cards').waitFor();
  const local = (source) => ({ name: 'Pair.kt', mimeType: 'text/plain', buffer: Buffer.from(source) });
  const pair = [
    '@Composable fun PairScreen() {',
    '  Column {',
    '    Text("Paired")',
    '    Counter("Left")',
    '    Counter("Right")',
    '  }',
    '}',
    '@Composable fun Counter(label: String) {',
    '  var count by remember { mutableStateOf(0) }',
    '  Button(onClick = { count++ }) { Text("$label $count") }',
    '}',
  ].join('\n');
  const editor = page.locator('#source');
  await pick('file', local(pair.slice(0, -1)));
  await problem.waitFor();
  assert.match(await problem.innerText(), /Pair.kt/);
  assert(await text('3 cards').isVisible());
  await editor.fill(pair);
  await text('Right 0').click();
  await text('Right 1').waitFor();
  await editor.fill(pair.replace('Text("Paired")', 'Text("Moved")\n'));
  await text('Moved').waitFor();
  assert(await text('Right 1').isVisible());
  assert(await text('Left 0').isVisible());
  await editor.fill(pair.replace('Paired', 'Aligned').replace('Left")\n    Counter', 'Left"); Counter'));
  await text('Aligned').waitFor();
  assert(await text('Right 1').isVisible());
  await text('Left 0').click();
  await text('Left 1').waitFor();
  await text('Right 1').waitFor();
  await page.locator('#reset').click();
  await text('Left 0').click();
  await text('Left 1').waitFor();
  assert(await text('Right 0').isVisible());
  await capture('siblings');
  const activity = [
    'class DemoActivity { fun onCreate() { setContent {',
    '  var tab by remember { mutableStateOf("start") }',
    '  Scaffold(topBar = { TopAppBar(title = { Text("Library") }) }) { padding ->',
    '    when (tab) {',
    '      "start" -> Button(onClick = { tab = "books" }) { Text("View books") }',
    '      else -> LazyColumn {',
    '        itemsIndexed(listOf("Fiction", "Travel")) { i, category -> Text("$i $category") }',
    '      }',
    '    }',
    '  }',
    '} } }',
  ].join('\n');
  await pick('file', { ...local(activity), name: 'DemoActivity.kt' });
  await text('Library').waitFor();
  await text('View books').click();
  await text('1 Travel').waitFor();
  assert(await text('0 Fiction').isVisible());
  assert(!(await text('View books').isVisible()));
  assert(!(await problem.isVisible()), await problem.textContent());
  await capture('activity');
  await page.emulateMedia({ colorScheme: 'light' });
  await page.locator('#size').selectOption('1');
  await capture('activity-light');
  // Choose a private helper in the caller's file, forward its content
  // and keep an enum selection through a label edit.
  const menu = [
    'enum class Page(val title: String) { OPEN("Open"), ALL("All books") }',
    '@Composable fun ReadingScreen() {',
    '  var page by remember { mutableStateOf(Page.OPEN) }',
    '  Frame { Heading(); Text(page.title) }',
    '  when (page) {',
    '    Page.OPEN -> Button(onClick = { page = Page.ALL }) { Text("Next") }',
    '    Page.ALL -> LazyColumn {',
    '      items(listOf(Pair("Available", "Today"))) { (what, date) -> Text("$what $date") }',
    '    }',
    '  }',
    '}',
    '@Composable fun Frame(content: @Composable () -> Unit) { Column(content = content) }',
    '@Composable private fun Heading() = Text("Reading")',
  ].join('\n');
  await pick('file', [
    { ...local(menu), name: 'Reading.kt' },
    { ...local('@Composable private fun Heading() = Text("Other")'), name: 'Other.kt' },
  ]);
  await text('Reading').waitFor();
  await text('Next').click();
  await text('All books').waitFor();
  await text('Available Today').waitFor();
  await editor.fill(menu.replace('All books', 'Complete list'));
  await text('Complete list').waitFor();
  assert(await text('Available Today').isVisible());
  assert(!(await text('Other').isVisible()));
  assert(await page.evaluate(() => window.samePage));
  // A project can already be incomplete when the watcher starts.
  await rm(join(folder, 'MainActivity.kt'));
  await rm(join(folder, 'Preferences.kt'));
  const unfinished = original.replace('"Card counter"', '"Missing quote');
  await writeFile(file, unfinished);
  await page.reload();
  await page.locator('html[data-compose=error]').waitFor();
  assert.equal(await editor.inputValue(), unfinished);
  assert.match(await problem.innerText(), /Collection\.kt.*quote/);
  await writeFile(file, edited);
  await text('Added on save').waitFor();
  await writeFile(file, edited.replace('CollectionScreen', 'RepairedScreen'));
  await page.locator('html[data-function=RepairedScreen]').waitFor();
  assert(await text('Added on save').isVisible());
  assert.deepEqual(errors, []);
  assert(!existsSync(wrapper + '.started'), 'Source preview ran Gradle');
  console.log(
    'OK Kotlin redraw, state, recovery, switch, folder, file and siblings. Save to screen',
    elapsed,
    'ms',
  );
  // Optionally report how far Source gets with a real checkout. Only the
  // temporary copy above is edited. The supplied checkout is read-only.
  if (process.argv[2]) {
    await page.goto('about:blank');
    await stopSourceServer();
    site = await startSourceServer(process.argv[2]);
    await review(page, site);
    assert.deepEqual(errors, []);
    assert(!existsSync(wrapper + '.started'));
  }
} finally {
  await browser?.close();
  await stopSourceServer();
  await rm(project, { recursive: true });
}

function startSourceServer(input) {
  server = spawn(
    process.execPath,
    ['scripts/apps/wasmdroid/start.js', '--compose', '--port', '0', resolve(input)],
    {
      stdio: ['ignore', 'pipe', 'inherit'],
      env: { ...process.env, GRADLE: wrapper, APPPATH_SITE_OUT: join(project, 'unbuilt') },
    },
  );
  return new Promise((done, fail) => {
    let output = '';
    server.once('error', fail);
    server.once('exit', () => fail(Error('Compose server stopped')));
    server.stdout.on('data', (chunk) => {
      output += chunk;
      const url = output.match(/http:\/\/127\.0\.0\.1:\d+\/lab\/compose\//);
      if (url) done(url[0]);
    });
  });
}

async function stopSourceServer() {
  if (server && server.exitCode === null && server.signalCode === null) {
    const exit = once(server, 'exit');
    server.kill();
    await exit;
  }
}

async function review(page, site) {
  await page.goto(site + '?watch=1');
  await page.locator('html[data-compose]').waitFor();
  for (const [width, height, colorScheme, scale] of [
    [390, 844, 'light', '1'],
    [320, 740, 'dark', '2'],
  ]) {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await page.locator('#size').selectOption(scale);
    const results = await page.evaluate(() => {
      const picker = document.getElementById('screen');
      const options = picker.querySelectorAll('optgroup[label="Project"] option');
      return [...options].map((option) => {
        picker.value = option.value;
        picker.dispatchEvent(new Event('change'));
        const root = document.getElementById('content');
        const drawn = document.documentElement.dataset.compose === 'ready';
        return {
          name: option.text,
          drawn,
          text: drawn && /\p{L}/u.test(root.innerText),
          clean: drawn && document.getElementById('problem').hidden,
          overflow: root.scrollWidth > root.clientWidth + 1,
        };
      });
    });
    assert(results.length, (await page.locator('#problem').textContent()) || 'No Compose screens found.');
    const count = (key) => results.filter((result) => result[key]).length;
    console.log(
      width,
      colorScheme,
      scale + 'x text,',
      results.length,
      'screens,',
      count('text'),
      'with text,',
      count('clean'),
      'without warnings,',
      count('overflow'),
      'with overflow',
    );
    for (const row of results.filter((result) => !result.text || result.overflow))
      console.log(row.name, !row.drawn ? 'could not draw' : row.overflow ? 'overflow' : 'no text');
  }
}
