// Run the built AppPath site without a checkout of either mobile app.
// npm run wasmdroid [-- --apk path/to/app-debug.apk]
// npm run compose [-- path/to/checkout] needs neither an APK nor Gradle.
import { createServer } from 'node:http';
import { createReadStream, existsSync } from 'node:fs';
import { readFile, realpath, stat } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { parseArgs } from 'node:util';
import { composeCheckout, liveApk, watchAndroid } from '../hot/android.js';
import { composeAsset, composeFiles } from '../compose/assets.js';
import { composeProject } from '../compose/project.js';
import { mime, phoneServer } from './serve.js';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    compose: { type: 'boolean' },
    wasmdroid: { type: 'boolean' },
    apk: { type: 'string' },
    project: { type: 'string' },
    port: { type: 'string' },
  },
});
const site = resolve(process.env.APPPATH_SITE_OUT || 'dist/pages');
const built =
  existsSync(join(site, 'lab/views/apk.js')) && existsSync(join(site, 'lab/tcger-android/app.wasm.gz'));
if (positionals.length > (values.compose ? 1 : 0)) throw Error('Use npm run compose -- path/to/project.');
if (values.compose && values.project)
  throw Error('For a preview without Gradle use npm run compose -- path/to/project.');
const full = !values.compose || values.wasmdroid || !!values.apk;
if (full && !built) throw Error('Build AppPath with the Android preview first. See scripts/apps/ANDROID.md.');
if (values.apk && values.project) throw Error('Choose either --project DIR or --apk FILE.');
const project = values.project && resolve(values.project);
const apk = project && liveApk(project);
const sources = values.compose
  ? composeProject(positionals[0] || composeCheckout())
  : project && composeProject(project);
const phone = full && (await phoneServer(values.apk, apk?.current));
if (apk) watchAndroid(project, [apk]);
const root = built && (await realpath(site));
const server = createServer(async (request, response) => {
  if (!['127.0.0.1', 'localhost'].some((name) => request.headers.host === name + ':' + server.address().port))
    return response.writeHead(403).end();
  let path;
  try {
    path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname).slice(1);
  } catch {
    return response.writeHead(400).end();
  }
  if (phone && phone(request, response, path)) return;
  if (sources && sources.serve(request, response, path)) return;
  if (!['HEAD', 'GET'].includes(request.method)) return response.writeHead(405).end();
  try {
    if (sources) {
      if ((!path && values.compose) || path === 'lab/compose')
        return response.writeHead(302, { Location: '/lab/compose/?watch=1' }).end();
      if (path === 'lab/compose/') path = 'lab/compose/index.html';
      let asset;
      if (path.startsWith('lab/compose/') && composeFiles.includes(path.slice(12)))
        asset = join('scripts/apps/compose', composeAsset(path.slice(12)));
      if (path === 'lab/tcger-android/fonts/roboto.ttf')
        asset = 'scripts/apps/android-ui/web/fonts/roboto.ttf';
      if (asset) {
        response.writeHead(200, { 'Content-Type': mime(asset), 'Cache-Control': 'no-cache' });
        if (request.method === 'HEAD') return response.end();
        return await pipeline(createReadStream(asset), response);
      }
    }
    if (!root) return response.writeHead(404).end();
    const file = await realpath(resolve(root, path + (!path || path.endsWith('/') ? 'index.html' : '')));
    const local = relative(root, file);
    if (local.startsWith('..') || isAbsolute(local) || !(await stat(file)).isFile())
      return response.writeHead(404).end();
    response.writeHead(200, { 'Content-Type': mime(file), 'Cache-Control': 'no-cache' });
    if (request.method === 'HEAD') return response.end();
    if (sources && local === 'AppPath-Views.html') {
      const html = await readFile(file, 'utf8');
      return response.end(html.replace('<html ', '<html data-compose-watch '));
    }
    await pipeline(createReadStream(file), response);
  } catch {
    if (response.headersSent) response.destroy();
    else response.writeHead(404).end();
  }
});
server.listen(Number(values.port || (values.compose ? '4687' : '4688')), '127.0.0.1', () => {
  const base = 'http://127.0.0.1:' + server.address().port + '/';
  if (values.compose) {
    console.log('Compose from source · No Gradle build');
    if (built) console.log('  ' + base + 'AppPath-Views.html?source=1#android-home');
    return console.log('  ' + base + 'lab/compose/?watch=1');
  }
  console.log('AppPath with WasmDroid\n  ' + base + 'AppPath-Views.html#android-home');
  if (project) console.log('  Kotlin source   ' + base + 'AppPath-Views.html?source=1#android-home');
});
