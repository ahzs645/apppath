// A save must arrive every time, however the editor writes the file.
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { watchTree } from '../scripts/apps/hot/tree.js';

test('every save arrives after a file or folder was replaced', { timeout: 15000 }, async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'apppath-tree-'));
  t.after(() => rm(root, { recursive: true }));
  await mkdir(join(root, 'main/java'), { recursive: true });
  const file = join(root, 'main/java/Title.kt');
  await writeFile(file, '0');
  const seen = new Set();
  const close = watchTree(root, (path) => seen.add(path));
  t.after(close);
  await delay(100);
  const saves = async (path, save) => {
    // Wait for late events of the save before this one.
    await delay(60);
    seen.clear();
    await save();
    while (!seen.has(path)) await delay(10, undefined, { signal: t.signal });
  };
  const replace = async (text) => {
    await writeFile(file + '.tmp', text);
    await rename(file + '.tmp', file);
  };
  const name = 'main/java/Title.kt';
  await saves(name, () => replace('1'));
  await saves(name, () => replace('2'));
  await saves(name, () => writeFile(file, '3'));
  await saves(name, () => replace('4'));

  // A folder that arrives with a file in it, as from a branch in Git.
  const ready = await mkdtemp(join(tmpdir(), 'apppath-tree-'));
  t.after(() => rm(ready, { recursive: true, force: true }));
  await writeFile(join(ready, 'Card.kt'), '0');
  await saves('main/cards/Card.kt', () => rename(ready, join(root, 'main/cards')));
  await saves('main/cards/Card.kt', () => writeFile(join(root, 'main/cards/Card.kt'), '1'));

  // The same folder, taken away and made again.
  await rm(join(root, 'main/java'), { recursive: true });
  await saves(name, async () => {
    await mkdir(join(root, 'main/java'));
    await writeFile(file, '5');
  });
  await saves(name, () => replace('6'));

  close();
  await delay(60);
  seen.clear();
  await writeFile(file, '7');
  await delay(150);
  assert.deepEqual([...seen], []);
});
