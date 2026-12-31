// Only the files for WasmDroid's local Android 17 release, 1080p and 4 CPUs.
// Names, sizes, hashes and snapshot keys from upstream local/release.json.
// Never put the distribution, phone data or an APK under the public site.
import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, rename, stat, unlink } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { unzipSync } from 'fflate';

const from = 'https://github.com/Aditya1404Sal/wasmdroid/releases/download/v0.0.1/';
export const release = [
  {
    name: 'wasmdroid-page.zip',
    size: 15053275,
    hash: '6daa8e78ab22555c44db313e0c12d55e1583e4ff0b9abcc0e6a0c3dc9d743460',
  },
  {
    name: 'android-25b3694716302df8.erofs',
    path: 'files/distros/android-25b3694716302df8.erofs',
    size: 983195648,
    hash: '25b3694716302df89192b2b07dece3faf82a100e4ef8aae6566af6a4d2309847',
  },
  {
    name: 'set-1080-4cpus-home.kwsnap.gz',
    path: 'lineage/v6/1080/light/home.kwsnap.gz',
    size: 289305143,
    hash: 'eb1409b302f4ab9e2d26272f77e966f9b54f9d68add52155355760f7b57efd75',
  },
  {
    name: 'set-1080-4cpus-data.kwsparse.gz',
    path: 'lineage/v6/1080/light/data.kwsparse.gz',
    size: 6567882,
    hash: 'e69b43ec7cd46cc08014bd95b0d4f56591ec884717bd6e17eaaccc54fcea2578',
  },
];

export async function verify(file, { size, hash, name }) {
  const info = await stat(file);
  if (!info.isFile() || info.size !== size) throw Error('Wrong size for ' + name);
  const sha = createHash('sha256');
  for await (const chunk of createReadStream(file, { highWaterMark: 1024 * 1024 })) sha.update(chunk);
  if (sha.digest('hex') !== hash) throw Error('Wrong SHA-256 for ' + name);
}

async function localFile(dir, part) {
  const file = join(dir, part.name);
  try {
    console.log('Checking', part.name);
    await verify(file, part);
  } catch (error) {
    if (error.code !== 'ENOENT')
      throw Error(error.message + '. Move the file out of ' + dir + ' and try again.');
    // Check a separate file before making it available to this or any other server.
    const pending = file + '.' + randomUUID() + '.part';
    console.log('Fetching', part.name, '(' + Math.ceil(part.size / 1e6) + ' MB)');
    try {
      await new Promise((done, fail) => {
        const child = spawn(
          'curl',
          [
            '--fail',
            '--location',
            '--retry',
            '3',
            '--proto',
            '=https',
            '--output',
            pending,
            from + part.name,
          ],
          { stdio: 'inherit' },
        );
        child.on('error', (error) =>
          fail(error.code === 'ENOENT' ? Error('Install curl to download WasmDroid.') : error),
        );
        child.on('exit', (code) => (code === 0 ? done() : fail(Error('Could not download ' + part.name))));
      });
      await verify(pending, part);
      await rename(pending, file);
    } finally {
      await unlink(pending).catch(() => {});
    }
  }
  return file;
}

export async function preparePhone() {
  const dir = resolve(process.env.WASMDROID_DATA || '.runtimes/wasmdroid/local-data');
  await mkdir(dir, { recursive: true });
  const [archive, ...images] = release;
  // Read the small, verified page in memory. No extracted directory or arbitrary file server.
  const page = unzipSync(await readFile(await localFile(dir, archive)));
  const files = new Map();
  for (const part of images) files.set(part.path, { ...part, file: await localFile(dir, part) });
  const notice = await readFile(new URL('../licenses/wasmdroid.txt', import.meta.url));
  page['licenses.md'] = Buffer.concat([notice, Buffer.from('\n'), page['licenses.md']]);
  return { files, page };
}
