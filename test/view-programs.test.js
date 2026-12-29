import assert from 'node:assert/strict';
import test from 'node:test';
import { gzipSync } from 'node:zlib';
import { galleryPrograms } from '../scripts/apps/views/programs.js';

// (module (memory (export "memory") 1))
const bytes = Uint8Array.of(
  0, 97, 115, 109, 1, 0, 0, 0, 5, 3, 1, 0, 1, 7, 10, 1, 6, 109, 101, 109, 111, 114, 121, 2, 0,
);

test('The gallery compiles each Swift app once and gives each phone its own memory', async (t) => {
  const seen = [];
  t.mock.method(globalThis, 'fetch', async ({ pathname }) => {
    seen.push(pathname);
    if (pathname.endsWith('/mobile/uikit/AppPathUIKit.wasm.gz')) return new Response(gzipSync(bytes));
    assert(pathname.endsWith('/tcger-ios/TCGerIOS.wasm.gz'));
    return new Response(bytes, { headers: { 'Content-Encoding': 'gzip' } });
  });
  const prepare = galleryPrograms();
  const first = {}, second = {}, tcger = {}, after = {};
  prepare(first, 'PGMaps');
  prepare(second, 'PGMaps');
  prepare(tcger, 'TCGer');
  assert.equal(first.appPathSwift.program, second.appPathSwift.program);
  const program = await first.appPathSwift.program;
  const other = await tcger.appPathSwift.program;
  assert(program instanceof WebAssembly.Module);
  assert(other instanceof WebAssembly.Module);
  assert.notEqual(program, other);
  const phone = await WebAssembly.instantiate(structuredClone(program));
  new Uint8Array(phone.exports.memory.buffer)[0] = 42;
  prepare(after, 'PGMaps');
  const next = await WebAssembly.instantiate(structuredClone(await after.appPathSwift.program));
  assert.equal(new Uint8Array(next.exports.memory.buffer)[0], 0);
  assert.equal(seen.length, 2);
});

test('A failed precompile leaves the normal loader available and the next view retries', async (t) => {
  const prepare = galleryPrograms();
  let attempts = 0;
  t.mock.method(globalThis, 'fetch', async () =>
    ++attempts === 1 ? new Response(null, { status: 503 }) : new Response(gzipSync(bytes)),
  );
  const first = {}, next = {}, unknown = {};
  prepare(unknown, '../unknown');
  assert.equal(unknown.appPathSwift, undefined);
  assert.equal(attempts, 0);
  prepare(first, 'TCGer');
  assert.equal(await first.appPathSwift.program, undefined);
  prepare(next, 'TCGer');
  assert((await next.appPathSwift.program) instanceof WebAssembly.Module);
  assert.equal(attempts, 2);
});
