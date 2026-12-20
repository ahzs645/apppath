import { AndroidJvmWorker } from '../.runtimes/openpeach/packages/android/src/jvm-worker.ts';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { checkout } from './sources.js';
await mkdir('dist', { recursive: true });
for (const [id, dir] of [
  ['pgmaps', 'apps/mobile/modules'],
  ['tcger', 'mobile-apps/android'],
]) {
  const { cwd, source, git } = checkout(id);
  if (git('rev-parse', 'HEAD') !== source.revision) throw Error('Review source pin for ' + source.name);
  const worker = new AndroidJvmWorker({
    projectDir: resolve(cwd, dir),
    compileTimeoutMs: 750000,
    rpcTimeoutMs: 60000,
  });
  try {
    const result = await worker.compileAndReload();
    await writeFile('dist/' + id + '-compose.json', JSON.stringify(result, null, 2));
    console.log(id, result.ok ? 'Rendered' : result.error.slice(0, 450));
    if (!result.ok) process.exitCode = 1;
  } finally {
    await worker.stop();
  }
}
