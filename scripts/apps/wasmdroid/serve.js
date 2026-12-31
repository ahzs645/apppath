// An opt-in, loopback-only addition to the viewer. The guest reads its image
// in ranges. No uploads, internet relay, shared phones or debug port.
import { open } from 'node:fs/promises';
import { basename, extname, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.wasm': 'application/wasm',
  '.css': 'text/css',
  '.gz': 'application/gzip',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json',
  '.md': 'text/plain; charset=utf-8',
  '.kt': 'text/plain; charset=utf-8',
  '.ttf': 'font/ttf',
};
export const mime = (path) => types[extname(path)] || 'application/octet-stream';

// Single byte ranges, including open ends. A malformed or unsatisfiable range
// must not start a 983 MB transfer.
export function byteRange(header, size) {
  const parts = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!parts || !(parts[1] || parts[2])) return;
  const start = parts[1] ? Number(parts[1]) : Math.max(0, size - Number(parts[2]));
  const end = Math.min(size - 1, parts[1] && parts[2] ? Number(parts[2]) : size - 1);
  if (start <= end) return { start, end };
}

async function stream(request, response, { file, size, hash, modified, device, inode }) {
  const range = request.headers.range;
  const part = range && byteRange(range, size);
  if (range && !part) return response.writeHead(416, { 'Content-Range': 'bytes */' + size }).end();
  // A rebuild may replace the path. Serve only the build the developer selected.
  let handle;
  try {
    handle = await open(file, 'r');
    if (!hash) {
      const current = await handle.stat();
      if (
        current.size !== size ||
        current.mtimeMs !== modified ||
        current.dev !== device ||
        current.ino !== inode
      )
        return response.writeHead(409).end();
    }
    if (part) response.setHeader('Content-Range', 'bytes ' + part.start + '-' + part.end + '/' + size);
    if (hash) response.setHeader('ETag', '"' + hash + '"');
    response.writeHead(part ? 206 : 200, {
      'Accept-Ranges': 'bytes',
      'Content-Type': hash ? 'application/octet-stream' : 'application/vnd.android.package-archive',
      'Content-Length': part ? part.end - part.start + 1 : size,
    });
    if (request.method === 'HEAD') return response.end();
    await pipeline(handle.createReadStream({ highWaterMark: 1024 * 1024, ...part }), response);
  } catch {
    if (response.headersSent) response.destroy();
    else response.writeHead(404).end();
  } finally {
    await handle?.close();
  }
}

// A developer can nominate one local build. The usual picker in the viewer
// sends the File straight to the phone without exposing it on the server.
export async function selectedApk(path) {
  if (!path) return;
  if (!/\.apk$/i.test(path)) throw Error('Choose an .apk file.');
  const file = resolve(path);
  const handle = await open(file, 'r');
  try {
    const info = await handle.stat();
    const magic = Buffer.alloc(4);
    if (info.isFile()) await handle.read(magic, 0, 4, 0);
    if (magic.readUInt32LE() !== 0x04034b50) throw Error('Choose a valid .apk file.');
    return {
      file,
      size: info.size,
      name: basename(file),
      modified: info.mtimeMs,
      device: info.dev,
      inode: info.ino,
    };
  } finally {
    await handle.close();
  }
}

export function routes({ files, page }, selected, live) {
  return function serve(request, response, path) {
    response.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    response.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
    response.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    const mark =
      path === 'wasmdroid' ||
      path.startsWith('wasmdroid/') ||
      path === 'session' ||
      files.has(path) ||
      (Object.hasOwn(page, path) && /^(assets|lineage|_android)\//.test(path));
    if (!mark) return false;
    const { method, headers } = request;
    const send = (status, body, type = 'text/plain') => {
      response.writeHead(status, { 'Content-Type': type }).end(method === 'HEAD' ? undefined : body);
      return true;
    };
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    if (
      (headers.origin && headers.origin !== 'http://' + headers.host) ||
      (headers['sec-fetch-site'] && headers['sec-fetch-site'] !== 'same-origin')
    )
      return send(403);
    if (path === 'session') {
      // The local release asks for a session even with files already on disk.
      if (method !== 'POST' || !headers.origin) return send(405);
      request.resume();
      response.setHeader('x-wasmdroid', '1');
      return send(200, '{"ok":true}', types['.json']);
    }
    if (!['HEAD', 'GET'].includes(method)) return send(405);
    if (path === 'wasmdroid/config' || path === 'wasmdroid/app.apk') {
      if (headers['x-apppath'] !== 'apk') return send(403);
      const apk = live?.apk || selected;
      if (path.endsWith('config'))
        return send(
          200,
          JSON.stringify({
            apk: apk && { name: apk.name, size: apk.size, version: apk.version },
            watch: live && { state: live.state, id: live.id },
          }),
          types['.json'],
        );
      if (!apk) return send(404);
      // A save can finish between reading the config and requesting its APK.
      if (live && headers['x-apppath-version'] !== apk.version) return send(409);
      stream(request, response, apk);
    } else if (files.has(path)) {
      response.setHeader('x-wasmdroid', '1');
      stream(request, response, files.get(path));
    } else {
      const file = path === 'wasmdroid' ? 'index.html' : path === 'wasmdroid/licenses' ? 'licenses.md' : path;
      if (!Object.hasOwn(page, file)) return send(404);
      // The snapshot expects network hardware. Limit the browser side of it
      // to this server, which has no WebSocket or relay handler.
      response.setHeader(
        'Content-Security-Policy',
        "frame-ancestors 'self'; connect-src 'self' blob: data:; object-src 'none'",
      );
      return send(200, page[file], mime(file));
    }
    return true;
  };
}

export async function phoneServer(apkPath, live) {
  const { preparePhone } = await import('./release.js');
  const apk = await selectedApk(apkPath);
  console.log('WasmDroid for Android 17. The first download is 1.3 GB.');
  return routes(await preparePhone(), apk, live);
}
