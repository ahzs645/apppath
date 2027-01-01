import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { readSample, samples } from '../scripts/apps/tv/samples.js';

const lists = JSON.parse(readFileSync(new URL('../scripts/apps/tv/samples.json', import.meta.url), 'utf8'));
const credits = readFileSync(new URL('../CREDITS.md', import.meta.url), 'utf8');

test('each sample app is one version with a licence, a list of files and a credit', () => {
  const names = Object.values(samples).flatMap((one) => [one, ...(one.packages ?? [])]);
  for (const { repo, commit } of names) {
    assert.match(commit, /^[0-9a-f]{40}$/);
    assert.ok(lists[`${repo}@${commit}`]?.length, repo);
    assert.ok(credits.includes('github.com/' + repo), repo + ' is in the credits');
  }
  assert.equal(Object.keys(lists).length, names.length);
  for (const { licence, tv, watch } of Object.values(samples)) assert.ok(licence && (tv || watch));
});

test('reads the files of one screen, with packages, and says what went wrong', async (t) => {
  const asked = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    asked.push(url);
    return new Response('text');
  });
  const seen = [];
  const { files, open } = await readSample('wodrounds', 'watch', (done, all) => seen.push([done, all]));
  assert.match(files[open], /WatchContentView\(\)/);
  assert.ok(files['Sources/IAMJARLDesignTokens/DesignTokens.swift']);
  assert.ok(!Object.keys(files).some((name) => name.startsWith('WODrounds/')), 'Not the TV');
  assert.ok(asked.every((url) => url.startsWith('https://raw.githubusercontent.com/JarlLyng/')));
  assert.deepEqual(seen.at(-1), [asked.length, asked.length]);
  const kit = await readSample('watchkit', 'watch');
  assert.ok(asked.some((url) => url.includes('WatchKit-UI-Sample%20Watch%20App/')));
  assert.ok(Object.entries(kit.files).some(([name, file]) => /\.jpg$|\.png$/.test(name) && file.buffer));

  t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 404 }));
  await assert.rejects(readSample('hikes', 'watch'), /OpenHikes could not be read from GitHub.*404/);
});
