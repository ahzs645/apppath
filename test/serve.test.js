import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { serveSite } from '../scripts/serve.js';

test('the local server sends pages, parts of files and nothing outside its folder', async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'apppath-serve-'));
  const site = join(folder, 'site');
  mkdirSync(join(site, 'lab/a b'), { recursive: true });
  writeFileSync(join(folder, 'secret.txt'), 'secret');
  mkdirSync(join(folder, 'site-two'));
  writeFileSync(join(folder, 'site-two/secret.txt'), 'secret');
  writeFileSync(join(site, 'lab/index.html'), '<title>Lab</title>');
  writeFileSync(join(site, 'lab/a b/index.html'), 'space');
  writeFileSync(join(site, 'map.pmtiles'), '0123456789');
  writeFileSync(join(site, 'empty.js'), '');
  const server = serveSite(site);
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  t.after(() => {
    server.close();
    rmSync(folder, { recursive: true });
  });
  // fetch() tidies a path before it sends it, so ask with the path as it is.
  const get = (path, headers = {}, method = 'GET') =>
    new Promise((done, fail) =>
      request(
        { port: server.address().port, host: '127.0.0.1', path, headers, method, agent: false },
        (r) => {
          let body = '';
          r.setEncoding('utf8').on('data', (text) => (body += text));
          r.on('end', () => done({ status: r.statusCode, headers: r.headers, body }));
        },
      )
        .on('error', fail)
        .end(),
    );

  const page = await get('/lab/?page=saved');
  assert.equal(page.body, '<title>Lab</title>');
  assert.match(page.headers['content-type'], /text\/html/);
  assert.equal(page.headers['cache-control'], 'no-cache');
  const bare = await get('/lab?page=saved');
  assert.equal(bare.status, 301);
  assert.equal(bare.headers.location, '/lab/?page=saved');
  assert.equal((await get('/lab/a%20b')).headers.location, '/lab/a%20b/');
  // Two slashes would send the browser to another site.
  assert.equal((await get('//lab')).headers.location?.startsWith('//') ?? false, false);
  assert.equal((await get('/empty.js')).body, '');

  for (const [range, body, said] of [
    ['bytes=2-4', '234', 'bytes 2-4/10'],
    ['bytes=7-', '789', 'bytes 7-9/10'],
    ['bytes=-3', '789', 'bytes 7-9/10'],
    ['bytes=8-99', '89', 'bytes 8-9/10'],
  ]) {
    const answer = await get('/map.pmtiles', { Range: range });
    assert.deepEqual([answer.status, answer.body, answer.headers['content-range']], [206, body, said]);
  }
  assert.equal((await get('/map.pmtiles', { Range: 'bytes=20-' })).status, 416);
  assert.equal(
    (await get('/map.pmtiles', { 'If-Modified-Since': page.headers['last-modified'] })).status,
    304,
  );
  const head = await get('/map.pmtiles', {}, 'HEAD');
  assert.deepEqual([head.status, head.headers['content-length'], head.body], [200, '10', '']);

  for (const path of [
    '/../secret.txt',
    '/..%2fsecret.txt',
    '/../site-two/secret.txt',
    '/%2e%2e/secret.txt',
    '/none',
  ])
    assert.notEqual((await get(path)).status, 200, path);
  assert.equal((await get('/%')).status, 400);
  assert.equal((await get('/lab/', {}, 'POST')).status, 405);
  // Many at once, as phones ask for their files. macOS lets 128 wait.
  const many = await Promise.all(Array.from({ length: 100 }, () => get('/map.pmtiles')));
  assert.ok(many.every((answer) => answer.body === '0123456789'));
});
