import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolveObjectURL } from 'node:buffer';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { build } from 'esbuild';
import { installMiniWorker } from '../scripts/apps/pgmaps/mini-worker-loader.js';

const repo = resolve(process.env.MOBILE_SOURCES || '.sources/mobile', 'pgmaps');
const sample = join(repo, 'public/field/sample.pgmaps.zip');
const pinned = {
  skip:
    (!existsSync(sample) || !existsSync('scripts/apps/node_modules/fflate')) &&
    'Run scripts/apps/setup.sh to install PGMaps and the host renderer',
  timeout: 30000,
};

test('only the dedicated worker source is handled by the mini map plugin', () => {
  installMiniWorker(
    {
      onResolve({ filter }, resolve) {
        assert(!filter.test('other-apppath-mini-worker-source'));
        assert(filter.test('apppath-mini-worker-source'));
        assert.equal(resolve().namespace, 'apppath-reader');
      },
      onLoad({ filter, namespace }) {
        assert.equal(namespace, 'apppath-reader');
        assert(filter.test('mini-worker'));
        assert(!filter.test('not-a-mini-worker'));
      },
    },
    repo,
  );
});

let bundle;
async function loadReader(refuse = false) {
  bundle ??= build({
    entryPoints: ['scripts/apps/pgmaps/mini-worker.js'],
    write: false,
    bundle: true,
    format: 'cjs',
    platform: 'browser',
    plugins: [
      {
        name: 'mini',
        setup(b) {
          installMiniWorker(b, repo);
        },
      },
    ],
  });
  const { outputFiles } = await bundle;
  const scripts = [],
    messages = [];
  let starts = 0,
    stops = 0;
  class Reader {
    constructor(url) {
      scripts.push(url);
      this.script = resolveObjectURL(url);
      assert(this.script);
      if (refuse) throw Error('Worker blocked');
    }
    postMessage(file) {
      starts++;
      assert(file instanceof Blob);
      assert.equal(file.name, undefined);
      const self = {
        postMessage: (data) => {
          if (!this.closed) {
            messages.push(data);
            this.onmessage({ data: structuredClone(data) });
          }
        },
      };
      this.script
        .text()
        .then((code) => {
          runInNewContext(code, { self, Blob, TextDecoder, TextEncoder });
          return self.onmessage({ data: file });
        })
        .catch(() => this.onmessageerror());
    }
    terminate() {
      stops++;
      this.closed = true;
    }
  }
  const context = { module: { exports: {} }, Worker: Reader, Blob, URL };
  runInNewContext(outputFiles[0].text, context);
  return {
    read: context.module.exports.validateMiniFile,
    messages,
    closed(total = 1) {
      assert.equal(starts, total);
      assert.equal(stops, total);
      for (const url of scripts) assert.equal(resolveObjectURL(url), undefined);
    },
  };
}

test('PGMaps validates the sample offline without returning archive bytes', pinned, async () => {
  const reader = await loadReader();
  const source = readFileSync(sample);
  const progress = [];
  const result = await reader.read(
    new File([source], 'private-file.zip'),
    new AbortController().signal,
    (label) => progress.push(label),
  );
  assert.equal(result.manifest.title, 'Sample loops');
  assert.equal(result.manifest.layers[0].count, 8);
  assert.equal(source.toString('ascii', result.offset, result.offset + 7), 'PMTiles');
  assert.equal(source.toString('utf8', result.index.offset, result.index.offset + 1), '[');
  assert(result.length > 0 && result.index.length > 0);
  assert.deepEqual(Object.keys(result).sort(), ['hiking', 'index', 'length', 'manifest', 'offset']);
  assert.deepEqual(
    progress.map((label) => label.split('…')[0]),
    ['Checking map tiles', 'Checking search index'],
  );
  assert(!JSON.stringify(reader.messages).includes('private-file'));
  reader.closed();
});

test(
  'invalid archive, damaged map, index or manifest are rejected without echoing private text',
  pinned,
  async () => {
    const reader = await loadReader();
    const bytes = readFileSync(sample);
    const { offset, length, index } = await reader.read(new Blob([bytes]));
    await assert.rejects(reader.read(new Blob(['private text'])), /up to 200 MiB/);
    await assert.rejects(reader.read(new Blob(['private text'.repeat(60)])), /Invalid mini map/);
    for (const [at, error] of [
      [bytes.indexOf('Sample loops'), /Damaged mini map manifest/],
      [offset + length - 10, /Damaged mini map\. Download/],
      [bytes.indexOf('Pine Bend', index.offset), /Damaged mini map search index/],
    ]) {
      assert(at > 0);
      const bad = Buffer.from(bytes);
      bad[at] ^= 1;
      await assert.rejects(reader.read(new File([bad], 'private-file.zip')), error);
    }
    assert(!JSON.stringify(reader.messages).includes('private'));
    reader.closed(6);
  },
);

test('aborted checks release the worker and script URL', pinned, async () => {
  const reader = await loadReader();
  const controller = new AbortController();
  const file = new Blob([readFileSync(sample)]);
  await assert.rejects(
    reader.read(file, controller.signal, () => controller.abort()),
    { name: 'AbortError' },
  );
  await assert.rejects(reader.read(file, controller.signal), { name: 'AbortError' });
  reader.closed();
  const blocked = await loadReader(true);
  await assert.rejects(blocked.read(file), /browser could not read/);
  blocked.closed(0);
});
