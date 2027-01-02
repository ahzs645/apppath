// The built site on this computer. Python's own server lets five connections
// wait, so it drops some when phones ask for many files at once. It also cannot
// send a part of a map archive.
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { listPacks } from './apps/packs/format.js';

const types = {
  '.css': 'text/css; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.gz': 'application/gzip',
  '.html': 'text/html; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.mp4': 'video/mp4',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.wasm': 'application/wasm',
  '.webm': 'video/webm',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

const made = fileURLToPath(new URL('../.runtimes/packs', import.meta.url));

// One range, as a browser asks for it: from, from-to, or the last bytes.
function part(header, size) {
  const [, from, to] = /^bytes=(\d*)-(\d*)$/.exec(header || '') || [];
  if (!from && !to) return;
  const start = from ? Number(from) : Math.max(0, size - Number(to));
  const end = from && to ? Math.min(Number(to), size - 1) : size - 1;
  return { start, end, wrong: start > end };
}

export function serveSite(folder) {
  const root = resolve(folder);
  return createServer((request, response) => {
    if (!['GET', 'HEAD'].includes(request.method)) return response.writeHead(405).end();
    let path, query;
    try {
      const url = new URL(request.url, 'http://localhost');
      path = decodeURIComponent(url.pathname);
      query = url.search;
    } catch {
      return response.writeHead(400).end();
    }
    if (path.includes('\0')) return response.writeHead(400).end();
    let file = join(root, path);
    if (file !== root && !file.startsWith(root + sep)) return response.writeHead(403).end();
    if (existsSync(file) && statSync(file).isDirectory()) {
      // A page's own links start at its folder.
      if (!path.endsWith('/'))
        return response
          .writeHead(301, { Location: encodeURI(path).replace(/^\/+/, '/') + '/' + query })
          .end();
      file = join(file, 'index.html');
    }
    // Packs of symbols and fonts that were made here. They are never part of the site.
    const [, name] = /^\/lab\/packs\/([a-z0-9-]+\.apppack|packs\.json)$/.exec(path) ?? [];
    if (name === 'packs.json')
      return response
        .writeHead(200, { 'Content-Type': types['.json'], 'Cache-Control': 'no-store' })
        .end(JSON.stringify({ ...(existsSync(file) && JSON.parse(readFileSync(file))), ...listPacks(made) }));
    if (name && !existsSync(file)) file = join(made, name);
    if (!existsSync(file) || !statSync(file).isFile()) return response.writeHead(404).end('Not found');
    const { size, mtime } = statSync(file);
    const headers = {
      'Accept-Ranges': 'bytes',
      // Ask each time, so that a new build shows at once.
      'Cache-Control': 'no-cache',
      'Content-Type': types[extname(file)] || 'application/octet-stream',
      'Last-Modified': mtime.toUTCString(),
    };
    if (Date.parse(request.headers['if-modified-since']) >= Math.floor(mtime / 1000) * 1000)
      return response.writeHead(304, headers).end();
    const range = part(request.headers.range, size);
    if (range?.wrong) return response.writeHead(416, { 'Content-Range': 'bytes */' + size }).end();
    if (range) headers['Content-Range'] = `bytes ${range.start}-${range.end}/${size}`;
    headers['Content-Length'] = range ? range.end - range.start + 1 : size;
    response.writeHead(range ? 206 : 200, headers);
    if (request.method === 'HEAD' || !size) return response.end();
    createReadStream(file, range && { start: range.start, end: range.end })
      .on('error', () => response.destroy())
      .pipe(response);
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const port = Number(process.argv[2]) || 4677;
  const folder = process.argv[3] || 'dist/pages';
  if (!existsSync(folder)) {
    console.error(`There is no ${folder} yet. Build the site first: npm run build:mobile-lab`);
    process.exit(1);
  }
  serveSite(folder)
    .on('error', (error) => {
      console.error(
        error.code === 'EADDRINUSE'
          ? `Port ${port} is in use. Give another one: npm run serve -- 4680`
          : error.message,
      );
      process.exit(1);
    })
    .listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}/`));
}
