// Small fixtures only. A real boot and APK install are opt-in browser tests.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { buildError, watchAndroid } from '../scripts/apps/hot/android.js';
import { verify } from '../scripts/apps/wasmdroid/release.js';
import { byteRange, routes, selectedApk } from '../scripts/apps/wasmdroid/serve.js';

async function temp(t) {
  const folder = await mkdtemp(join(tmpdir(), 'apppath-android-'));
  t.after(() => rm(folder, { recursive: true }));
  return folder;
}

test('WasmDroid checks every byte of a cached file before using it', async (t) => {
  const file = join(await temp(t), 'image');
  const part = { name: 'image', size: 4, hash: createHash('sha256').update('good').digest('hex') };
  await assert.rejects(verify(file, part), { code: 'ENOENT' });
  await writeFile(file, 'goo');
  await assert.rejects(verify(file, part), /Wrong size/);
  await writeFile(file, 'goad');
  await assert.rejects(verify(file, part), /Wrong SHA-256/);
  await writeFile(file, 'good');
  await verify(file, part);
});

test('Android image range requests clamp the end and reject empty or multiple ranges', () => {
  assert.deepEqual(byteRange('bytes=0-0', 10), { start: 0, end: 0 });
  assert.deepEqual(byteRange('bytes=7-', 10), { start: 7, end: 9 });
  assert.deepEqual(byteRange('bytes=2-56', 10), { start: 2, end: 9 });
  assert.deepEqual(byteRange('bytes=-3', 10), { start: 7, end: 9 });
  assert.deepEqual(byteRange('bytes=-45', 10), { start: 0, end: 9 });
  for (const bad of ['bytes=10-', 'bytes=1-0', 'bytes=0-1,3-4', 'bytes=-', 'bytes=-0', 'pieces=1-2'])
    assert.equal(byteRange(bad, 10), undefined, bad);
});

const pick = { 'X-AppPath': 'apk' };
async function local(t, apk, live) {
  const file = join(await temp(t), 'image');
  await writeFile(file, '0123456789');
  const files = new Map([['files/image', { file, hash: 'test', size: 10 }]]);
  const page = {
    'index.html': '<p>Guest</p>',
    'assets/android.wasm': 'Wasm',
    'licenses.md': 'Notices',
  };
  const handle = routes({ files, page }, apk, live);
  const server = createServer((request, response) => {
    const path = new URL(request.url, 'http://localhost').pathname.slice(1);
    if (!handle(request, response, path)) response.end('viewer');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const origin = 'http://127.0.0.1:' + server.address().port;
  return (path, headers, method) => fetch(origin + '/' + path, { headers, method });
}

test('The isolated viewer and verified guest use the same local origin', async (t) => {
  const get = await local(t);
  for (const path of ['AppPath-Views.html', 'wasmdroid', 'assets/android.wasm', 'files/image']) {
    const response = await get(path);
    assert(response.ok);
    assert.equal(response.headers.get('cross-origin-opener-policy'), 'same-origin');
    assert.equal(response.headers.get('cross-origin-embedder-policy'), 'require-corp');
    assert.equal(response.headers.get('cross-origin-resource-policy'), 'same-origin');
  }
  assert.equal(await (await get('AppPath-Views.html')).text(), 'viewer');
  assert.match((await get('wasmdroid')).headers.get('content-security-policy'), /connect-src 'self'/);
  assert.equal((await get('assets/android.wasm')).headers.get('content-type'), 'application/wasm');
  assert.equal(await (await get('wasmdroid/licenses')).text(), 'Notices');
  assert.equal((await get('wasmdroid/other.apk')).status, 404);
  assert.equal((await get('wasmdroid/config')).status, 403);
  assert.deepEqual(await (await get('wasmdroid/config', pick)).json(), {});
  assert.equal((await get('wasmdroid/app.apk', pick)).status, 404);
  assert.equal((await get('session')).status, 405);
  assert.equal((await get('session', {}, 'POST')).status, 405);
  const origin = new URL((await get('wasmdroid')).url).origin;
  const session = await get('session', { origin }, 'POST');
  assert.equal(session.headers.get('x-wasmdroid'), '1');
  assert.deepEqual(await session.json(), { ok: true });
});

test('The local disk responds to HEAD and byte reads without sending a whole image on a bad range', async (t) => {
  const get = await local(t);
  const info = await get('files/image', {}, 'HEAD');
  assert.equal(info.headers.get('content-length'), '10');
  assert.equal(await info.text(), '');
  const part = await get('files/image', { range: 'bytes=2-4' });
  assert.equal(part.status, 206);
  assert.equal(part.headers.get('content-range'), 'bytes 2-4/10');
  assert.equal(part.headers.get('x-wasmdroid'), '1');
  assert.equal(await part.text(), '234');
  const invalid = await get('files/image', { range: 'bytes=11-' });
  assert.equal(invalid.status, 416);
  assert.equal(invalid.headers.get('content-range'), 'bytes */10');
  assert.equal(await invalid.text(), '');
});

test('Only the selected APK can be read, with the viewer header and no uploads', async (t) => {
  const dir = await temp(t);
  const name = 'My app.apk';
  const file = join(dir, name);
  const data = Buffer.from('PK\x03\x04fixture');
  await assert.rejects(selectedApk('wrong.txt'), /\.apk/);
  await writeFile(file, 'not an apk');
  await assert.rejects(selectedApk(file), /valid/);
  await writeFile(file, data);
  const get = await local(t, await selectedApk(file));
  assert.deepEqual(await (await get('wasmdroid/config', pick)).json(), { apk: { name, size: data.length } });
  for (const path of ['wasmdroid/config', 'wasmdroid/app.apk']) {
    assert.equal((await get(path)).status, 403);
    assert.equal((await get(path, { ...pick, origin: 'https://other.invalid' })).status, 403);
    assert.equal((await get(path, pick, 'PUT')).status, 405);
  }
  const response = await get('wasmdroid/app.apk?file=other.apk', pick);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), data);
  await rename(file, join(dir, 'previous.apk'));
  await writeFile(file, data);
  assert.equal((await get('wasmdroid/app.apk', pick)).status, 409);
});

test('The phone shows the Kotlin file and location without the local folder or Gradle boilerplate', () => {
  const message = "DashboardScreen.kt:63:25 Unresolved reference 'missingTitle'.";
  assert.equal(
    buildError(
      [
        '> Task :app:compileDebugKotlin FAILED',
        'e: file:///home/me/My%20Project/app/src/main/screens/' + message,
        '> A failure occurred while executing the compiler.',
        '> Run with --stacktrace option to get the stack trace.',
      ].join('\n'),
    ),
    message,
  );
  assert.equal(buildError('> Task :app\n> Install the SDK.\n> Run with --scan'), 'Install the SDK.');
  assert.match(buildError(''), /terminal/);
});

test('The watcher serves the complete APK requested by the viewer, never a later build', async (t) => {
  const live = { state: 'building', id: 'project' };
  const get = await local(t, undefined, live);
  const config = async () => (await get('wasmdroid/config', pick)).json();
  assert.deepEqual(await config(), { watch: { state: 'building', id: 'project' } });
  live.state = 'preview';
  assert.deepEqual(await config(), { watch: { state: 'preview', id: 'project' } });
  const file = join(await temp(t), 'app-debug.apk');
  const data = Buffer.from('PK\x03\x04first');
  await writeFile(file, data);
  live.apk = { ...(await selectedApk(file)), version: 'first' };
  live.state = 'ready';
  const next = await config();
  assert.deepEqual(next.apk, { name: 'app-debug.apk', size: data.length, version: 'first' });
  const choose = { ...pick, 'X-AppPath-Version': next.apk.version };
  assert.equal((await get('wasmdroid/app.apk', pick)).status, 409);
  assert.deepEqual(Buffer.from(await (await get('wasmdroid/app.apk', choose)).arrayBuffer()), data);
  live.state = 'error';
  assert.equal((await config()).watch.state, 'error');
  assert.deepEqual((await config()).apk, next.apk);
  live.apk.version = 'second';
  live.state = 'ready';
  assert.equal((await get('wasmdroid/app.apk', choose)).status, 409);
});

test(
  'Kotlin saves during a build replace the pending result and a fix recovers after a failure',
  { timeout: 15000 },
  async (t) => {
    const root = await temp(t);
    assert.throws(() => watchAndroid(root, []), /app\/src\/main/);
    const src = join(root, 'app/src/main/java');
    await mkdir(src, { recursive: true });
    const file = join(src, 'Title.kt');
    await writeFile(file, 'initial');
    const entered = Promise.withResolvers();
    const release = Promise.withResolvers();
    const received = [];
    let active = 0,
      peak = 0;
    const job = {
      start() {
        peak = Math.max(peak, ++active);
      },
      async build() {
        const text = await readFile(file, 'utf8');
        if (text === 'initial') {
          entered.resolve();
          await release.promise;
        }
        if (text === 'invalid') throw Error('compile error');
        return text;
      },
      ready(result) {
        received.push(result);
      },
      failed(error) {
        received.push(error.message);
      },
      finish() {
        active--;
      },
    };
    const close = watchAndroid(root, [job], 25);
    t.after(close);
    const waitFor = async (value) => {
      while (!received.includes(value)) await delay(20, undefined, { signal: t.signal });
    };
    await entered.promise;
    await writeFile(join(src, 'title.tmp'), 'new title');
    await rename(join(src, 'title.tmp'), file);
    await delay(150);
    release.resolve();
    await waitFor('new title');
    await writeFile(file, 'invalid');
    await waitFor('compile error');
    await writeFile(file, 'fixed');
    await waitFor('fixed');
    assert.equal(peak, 1);
    assert.deepEqual(received, ['new title', 'compile error', 'fixed']);
  },
);
