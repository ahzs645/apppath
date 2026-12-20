// Optional runtime, kept outside the viewer bundle and the app's dependency tree.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { sync, checkout } from './sources.js';
import { mkdir, writeFile } from 'node:fs/promises';
import { unzipSync } from 'fflate';

sync('web-sim');
const { cwd, url } = checkout('web-sim');
const repo = url.slice(0, -4);
const run = (cmd, ...args) => execFileSync(cmd, args, { cwd, stdio: 'inherit' });
for (const args of [
  ['ci', '--no-audit', '--no-fund'],
  ['run', 'build'],
]) {
  run(process.execPath, process.env.npm_execpath, ...args);
}
const archive = repo + '/releases/download/v0.1.0/web-sim-examples.zip';
const zip = execFileSync('curl', ['-fsSL', archive], { maxBuffer: 8 * 1024 * 1024 });
if (
  createHash('sha256').update(zip).digest('hex') !==
  '133ece64e64d9c50faf71780c05fd48bc81c036fc09e2c95fa9a4028e99652bf'
) {
  throw Error('Unexpected example archive checksum.');
}
const files = unzipSync(zip);
await mkdir('.runtimes/examples', { recursive: true });
for (const name of ['Daylight.ipa', 'FocusDial.apk', 'LICENSE']) {
  await writeFile('.runtimes/examples/' + name, files[name]);
}
console.log('Ready. Run npm run web-sim in a separate terminal.');
