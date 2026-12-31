// Read only the selected Kotlin UI sources. The browser never supplies a
// filesystem path. No wrapper, compiler, editor hook or application code runs.
import { randomUUID } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, realpathSync, statSync, watch } from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { watchTree } from '../hot/tree.js';

const mainFolders = ['mobile-apps/android/app/src/main', 'app/src/main', 'src/main'];
const ignored = new Set(['build', 'out', 'node_modules', 'generated', 'dist', 'assets', 'vendor']);
const maxBytes = 8 * 1024 * 1024;
const inside = (path) => path.endsWith('.kt') || path === 'res/values/strings.xml';

export function composeProject(input) {
  const dir = realpathSync(resolve(input));
  const single = statSync(dir).isFile();
  if (single && !dir.endsWith('.kt')) throw Error('Choose a folder or a Kotlin .kt file.');
  const main = !single && mainFolders.find((name) => existsSync(join(dir, name)));
  const root = single ? dirname(dir) : join(dir, main || '');
  if (realpathSync(root) !== root) throw Error('Choose the source folder directly.');
  const waiting = new Set();
  let current,
    timer,
    stamp = randomUUID();
  function changed() {
    stamp = randomUUID();
    current = undefined;
    clearTimeout(timer);
    timer = setTimeout(() => {
      for (const answer of waiting) answer();
    }, 45);
  }
  // Accumulate rapid or atomic writes between reads. A file can disappear
  // while the editor replaces it, in which case the viewer keeps its screen.
  const saved = (path) => {
    if (!path || (single ? path === basename(dir) : inside(path))) changed();
  };
  let unwatch;
  if (single) {
    const watcher = watch(root, { persistent: false }, (_, path) => saved(path));
    watcher.on('error', changed);
    unwatch = () => watcher.close();
  } else unwatch = watchTree(root, saved, { persistent: false, ignored });
  function read() {
    const files = Object.create(null);
    let bytes = 0;
    function add(file) {
      const name = relative(root, file).split(sep).join('/');
      if (!inside(name) || realpathSync(file) !== file) return;
      const info = statSync(file);
      if (!info.isFile()) return;
      if (info.size > maxBytes) throw Error('Choose a smaller folder of Kotlin screens.');
      const text = readFileSync(file, 'utf8');
      if (
        !single &&
        name.endsWith('.kt') &&
        !/@(?:[\w.]+\.)?(Composable|Preview)\b|\bsetContent\s*\{/.test(text)
      )
        return;
      bytes += info.size;
      if (bytes > maxBytes) throw Error('Choose a smaller folder of Kotlin screens.');
      files[name] = text;
    }
    function visit(folder) {
      for (const entry of readdirSync(folder, { withFileTypes: true })) {
        if (entry.name.startsWith('.') || ignored.has(entry.name)) continue;
        const file = join(folder, entry.name);
        if (entry.isDirectory()) visit(file);
        else if (entry.isFile()) add(file);
      }
    }
    if (single) add(dir);
    else visit(root);
    return JSON.stringify({ files });
  }
  console.log('Compose reading', single ? dir : root);
  return {
    close() {
      unwatch();
      clearTimeout(timer);
      for (const answer of waiting) answer();
    },
    serve(request, response, path) {
      if (path !== 'lab/compose/files') return false;
      const headers = request.headers;
      response.setHeader('Cache-Control', 'no-store');
      response.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
      response.setHeader('X-Content-Type-Options', 'nosniff');
      const send = (code, body) => {
        response.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' }).end(body);
        return true;
      };
      if (request.method !== 'GET') return send(405);
      if (
        headers['x-apppath'] !== 'compose' ||
        (headers.origin && headers.origin !== 'http://' + headers.host) ||
        (headers['sec-fetch-site'] && headers['sec-fetch-site'] !== 'same-origin')
      )
        return send(403);
      // A waiting viewer uses one connection. Respond as soon as the
      // editor finishes a save, without re-reading the checkout on a timer.
      const same = () => current && headers['x-apppath-revision'] === stamp;
      let timeout;
      function forget() {
        waiting.delete(answer);
        clearTimeout(timeout);
      }
      function answer() {
        forget();
        if (same()) return send(204);
        response.setHeader('X-AppPath-Revision', stamp);
        try {
          current ||= read();
          return send(200, current);
        } catch (error) {
          return send(
            503,
            JSON.stringify({ error: error.code ? 'Waiting for the Kotlin files…' : error.message }),
          );
        }
      }
      if (!same()) return answer();
      waiting.add(answer);
      timeout = setTimeout(answer, 20000);
      response.once('close', forget);
      return true;
    },
  };
}
