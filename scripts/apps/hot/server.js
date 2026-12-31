// Serves the built site with TCGer's and PGMaps' React Native apps live from
// their checkouts. Saving a file swaps it into the running phone.
//   npm run hot
//   npm run hot -- --app pgmaps --port 4690 --editor cursor
//   npm run hot -- --swift
// TCGer's Swift source is drawn at once by the instant preview. With --swift the
// app is also compiled after each change, which takes longer and is exact.
// MOBILE_SOURCES chooses the folder which holds the two checkouts. `apppath open`
// starts this for one checkout, with a workspace that keeps what is made.
import { build } from 'esbuild';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  statSync,
  watch,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { checkout } from '../checkout.js';
import { deviceBundle, deviceStyles, glassStyles, hostBundle } from '../host-bundle.js';
import { localSource, pageName, swiftFiles } from '../instant/pack.js';
import { runFiles } from '../run/files.js';
import { workspaceAt } from '../workspace/workspace.js';
import { serveWorkspace } from '../workspace/serve.js';
import { asScript, createModules } from './modules.js';

const { values } = parseArgs({
  options: {
    app: { type: 'string', multiple: true, default: ['tcger', 'pgmaps'] },
    port: { type: 'string', default: '4690' },
    editor: { type: 'string', default: 'vscode' },
    swift: { type: 'boolean', default: false },
  },
});
const site = resolve(process.env.APPPATH_SITE_OUT || 'dist/pages');
// What is made here goes to the workspace, or to folders that Git ignores.
const workspace = process.env.APPPATH_WORKSPACE && workspaceAt(process.env.APPPATH_WORKSPACE);
const place = (name) => (workspace ? workspace.place(name) : resolve('.' + name));
const editors = ['vscode', 'vscode-insiders', 'cursor', 'windsurf', 'zed'];
if (!editors.includes(values.editor)) throw Error('Choose an editor from ' + editors.join(', '));
if (!values.app.every((app) => ['tcger', 'pgmaps'].includes(app))) throw Error('Choose tcger or pgmaps');
if (!existsSync(site + '/lab/pgmaps-uikit/index.html'))
  throw Error('Build the lab first. See scripts/apps/README.md');

// What replaces a file of the built site.
const memory = new Map();
const clients = new Set();
const updates = new Map();
let version = 0;
// For an agent that waits until its edit is on the phone.
let building = 0;
const changes = [];
const failed = new Map();
const tell = (event) => {
  if (['update', 'reload', 'source'].includes(event.type)) {
    changes.push({ version: event.version, app: event.app, names: event.names, time: Date.now() });
    if (changes.length > 60) changes.shift();
    failed.delete(event.app || 'AppPath');
  } else if (event.type === 'error') failed.set(event.app || 'AppPath', event.message);
  for (const { response, app } of clients)
    if (!event.app || event.app === app) response.write('data: ' + JSON.stringify(event) + '\n\n');
};
const say = (...text) => console.log(new Date().toTimeString().slice(0, 8), ...text);
const explain = (error) =>
  (error.errors || [error])
    .map(({ text, message, location }) =>
      [
        location && relative('.', location.file) + ':' + location.line,
        text || message,
        location?.lineText?.trim(),
      ]
        .filter(Boolean)
        .join('\n'),
    )
    .join('\n\n')
    .slice(0, 3000);

// One watch per folder. Editors often replace a file instead of writing it.
// A file calls only what asked for it. Two apps can share one.
const folders = new Set();
const watching = new Map();
const digests = new Map();
const digest = (path) => {
  try {
    return createHash('sha256').update(readFileSync(path)).digest('hex');
  } catch {
    return undefined;
  }
};
function observe(paths, changed) {
  for (const path of paths) {
    if (!watching.has(path)) {
      watching.set(path, new Set());
      digests.set(path, digest(path));
    }
    watching.get(path).add(changed);
    const folder = dirname(path);
    if (folders.has(folder)) continue;
    folders.add(folder);
    const waiting = new Map();
    watch(folder, (_, name) => {
      if (!name) return;
      const file = join(folder, name);
      clearTimeout(waiting.get(file));
      waiting.set(
        file,
        setTimeout(() => {
          const next = digest(file);
          if (next === undefined || next === digests.get(file)) return;
          digests.set(file, next);
          for (const call of watching.get(file) || []) call(file);
          if (!watching.has(file)) instantChanged(file);
          // A new file can be the one that a broken import was waiting for.
          if (!watching.has(file)) for (const app of apps.values()) if (app.error) app.retry();
        }, 40),
      );
    });
  }
}

const apps = new Map();
const warnings = ({ modules }) =>
  [...modules.unfitted].map(
    ([path, what]) =>
      `AppPath's own change for “${what}” no longer fits ${relative(modules.repo, path)}. The app runs without it.`,
  );
async function start(name) {
  const began = Date.now();
  const modules = createModules(name + '-web');
  const made = await modules.make([modules.entry]);
  const app = { modules, made, pending: new Set(), busy: Promise.resolve(), error: null };
  apps.set(name, app);
  // Once for each, and again when it comes back.
  let told = new Set();
  app.warn = () => {
    const now = new Set(warnings(app));
    for (const text of now) if (!told.has(text)) say(name, text);
    told = now;
  };
  const publish = () =>
    memory.set(
      `lab/${name}-web/bundle.js`,
      asScript(app.made) + `\nwindow.appPathHot.start(${JSON.stringify(modules.entry)});`,
    );
  publish();
  for (const [file, bytes] of modules.files) memory.set(`lab/${name}-web/${file}`, bytes);
  const changed = (path) => {
    app.pending.add(path);
    app.busy = app.busy.then(rebuilt);
  };
  app.retry = () => (app.busy = app.busy.then(rebuilt));
  async function rebuilt() {
    building++;
    try {
      await rebuild();
    } finally {
      building--;
    }
  }
  async function rebuild() {
    // A file that did not compile stays here until it does.
    const paths = [...app.pending];
    const ids = paths.flatMap(modules.from);
    if (!ids.length) return app.error ? undefined : app.pending.clear();
    const began = Date.now();
    try {
      const next = await modules.make(ids);
      app.pending.clear();
      app.error = null;
      for (const [id, code] of next) app.made.set(id, code);
      for (const [file, bytes] of modules.files) memory.set(`lab/${name}-web/${file}`, bytes);
      publish();
      version++;
      updates.set(version, asScript(next));
      updates.delete(version - 50);
      const names = ids.map(modules.describe);
      say(name, names.join(', '), Date.now() - began + ' ms');
      app.warn();
      tell({ type: 'update', app: name, version, ids, names });
      observe(
        modules.paths().filter((path) => !path.includes('/node_modules/')),
        changed,
      );
    } catch (error) {
      app.error = explain(error);
      say(name, 'did not compile\n' + app.error);
      tell({ type: 'error', app: name, message: app.error });
    }
  }
  observe(
    modules.paths().filter((path) => !path.includes('/node_modules/')),
    changed,
  );
  say(name, made.size, 'modules', Date.now() - began + ' ms', modules.repo);
  app.warn();
}

// AppPath's own side of the phone. A change here starts the apps again.
async function host() {
  const { entryPoints, ...options } = hostBundle('uikit', { development: true });
  const [phone, device] = await Promise.all([
    build({
      ...options,
      // React has to find React Refresh as it loads.
      stdin: {
        contents: `import './hot/runtime.js';\nimport './${entryPoints[0].split('/').at(-1)}';`,
        resolveDir: resolve('scripts/apps'),
        loader: 'js',
      },
      write: false,
      metafile: true,
      logLevel: 'silent',
    }),
    build({ ...deviceBundle, write: false, metafile: true, logLevel: 'silent' }),
  ]);
  memory.set('lab/mobile/uikit.js', phone.outputFiles[0].text);
  memory.set('lab/mobile/device.js', device.outputFiles[0].text);
  memory.set('lab/mobile/device.css', deviceStyles());
  memory.set('lab/mobile/glass.css', glassStyles());
  return [...Object.keys(phone.metafile.inputs), ...Object.keys(device.metafile.inputs)]
    .filter((path) => path.startsWith('scripts/') && !path.includes('node_modules'))
    .concat(
      readdirSync('scripts/apps/controls').map((name) => 'scripts/apps/controls/' + name),
      ['scripts/apps/glass.css'],
    )
    .map((path) => resolve(path));
}
const hostChanged = (path) => {
  building++;
  return host()
    .then(
      () => {
        version++;
        say('AppPath', relative('.', path));
        tell({ type: 'reload', version, names: [relative('.', path)] });
      },
      (error) => tell({ type: 'error', message: explain(error) }),
    )
    .finally(() => building--);
};

// The instant preview reads the source itself, so it only needs the new text.
const instant = existsSync(site + '/lab/instant/engine.wasm.gz') && values.app.includes('tcger');
function instantChanged(path) {
  const name = instant && pageName(path);
  if (!name) return;
  version++;
  say('Swift', name.replace('TCGer/', ''), 'drawn from its source');
  tell({
    type: 'source',
    app: 'instant',
    version,
    files: { [name]: readFileSync(path, 'utf8') },
    names: [name],
  });
}

// A coding agent can leave versions of a screen here for the viewer to show.
// The same for workflows.
// What the agent does in the app right now is in .agent.
const agentFolders = ['versions', 'flows', 'agent'];
const agentFiles = () =>
  agentFolders.flatMap((name) =>
    readdirSync(place(name))
      .filter((file) => (name === 'agent' ? file === 'now.json' : file.endsWith('.txt')))
      .map((file) => ({ folder: '.' + name, file, text: readFileSync(join(place(name), file), 'utf8') })),
  );
// The person's answer to what the agent asked, for the agent to read. A page of
// another site cannot send it: a browser asks first for a PUT, and gets a no.
function take(request, response, most, act) {
  const say = (status, text = '') => response.writeHead(status, { 'Content-Type': 'text/plain' }).end(text);
  const { origin, host } = request.headers;
  if (origin !== 'http://' + host) return say(403);
  let text = '';
  request.setEncoding('utf8');
  request.on('data', (part) => {
    text += part;
    if (text.length > most) request.destroy();
  });
  request.on('end', () => {
    try {
      say(...act(JSON.parse(text)));
    } catch {
      say(400, 'That is not what belongs here.');
    }
  });
}
function forAgent(name, value) {
  const file = join(place('agent'), name);
  writeFileSync(file + '.new', JSON.stringify(value));
  renameSync(file + '.new', file);
  return [204];
}
const takeAnswer = (request, response) =>
  take(request, response, 10000, ({ id, text }) => {
    const { question } = JSON.parse(readFileSync(join(place('agent'), 'now.json'), 'utf8'));
    if (!question || id !== question.id) return [409, 'It is no longer asked.'];
    if (typeof text !== 'string' || !text.trim()) return [400, 'It is empty.'];
    return forAgent('answer.json', { id, text: text.trim().slice(0, 4000) });
  });
// What a person drew on a screen, with its picture.
const takeReview = (request, response) =>
  take(request, response, 2e7, ({ text, picture }) => {
    if (typeof text !== 'string' || !text.trim()) return [400, 'It is empty.'];
    if (typeof picture !== 'string' || !/^iVBOR[\w+/=]+$/.test(picture)) return [400, 'It has no picture.'];
    return forAgent('review.json', { time: Date.now(), text: text.slice(0, 40000), picture });
  });
let agentWaiting;
for (const name of agentFolders) {
  mkdirSync(place(name), { recursive: true });
  watch(place(name), () => {
    clearTimeout(agentWaiting);
    agentWaiting = setTimeout(() => {
      space?.look();
      workspace?.stampFiles();
      tell({ type: 'versions', app: 'versions', version });
    }, 120);
  });
}

// Swift has no way to replace code in a running WebAssembly module, so a
// change is compiled and the app starts again.
function swift() {
  const sources = join(checkout('tcger'), 'mobile-apps/ios/TCGer/TCGer');
  const list = (folder) =>
    readdirSync(folder, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.swift'))
      .map((entry) => join(entry.parentPath, entry.name));
  let running = false,
    again = false;
  const compile = (path) => {
    if (running) return (again = true);
    running = true;
    const began = Date.now();
    say('Swift', relative('.', path), 'compiling…');
    tell({ type: 'working', app: 'swift', message: 'Compiling Swift…' });
    let output = '';
    const child = spawn('bash', ['scripts/apps/build-uikit.sh', 'ios'], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    for (const stream of [child.stdout, child.stderr])
      stream.on('data', (text) => (output = (output + text).slice(-20000)));
    child.on('close', (code) => {
      running = false;
      if (code) {
        const errors = output.split('\n').filter((line) => /error:/.test(line));
        const message = (errors.length ? errors : output.trim().split('\n').slice(-8)).join('\n');
        say('Swift did not compile\n' + message);
        tell({ type: 'error', app: 'swift', message });
      } else {
        version++;
        say('Swift', Math.round((Date.now() - began) / 1000) + ' s');
        tell({ type: 'reload', app: 'swift', version, names: [relative('.', path)] });
      }
      if (again) {
        again = false;
        compile(path);
      }
    });
  };
  observe([...list(sources), ...list(resolve('scripts/apps/ios'))], compile);
  say('Swift', 'watching', sources);
  // The built app can hold an edit from the last time, or be older than the source.
  compile(sources);
}

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
  '.gz': 'application/gzip',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};
const phones = {
  'lab/pgmaps-uikit/': 'pgmaps',
  'lab/tcger-uikit/': 'tcger',
  'lab/tcger-ios/': 'swift',
  'lab/instant/': 'instant',
};
// What the agent did, for the page that shows runs.
const runs = runFiles(process.env.APPPATH_RUNS || place('runs'));
// The phones that run from the checkout. The others are builds of an earlier commit.
const fromFiles = Object.entries(phones)
  .filter(([, app]) =>
    app === 'instant' ? instant : app === 'swift' ? values.swift : values.app.includes(app),
  )
  .map(([folder]) => folder);
const space =
  workspace &&
  serveWorkspace(workspace, {
    live: fromFiles,
    flows: () => readFileSync(resolve(site, 'lab/board/flows.txt'), 'utf8'),
  });
const client = readFileSync(new URL('client.js', import.meta.url));
const versionClient = readFileSync(new URL('versions.js', import.meta.url));

const server = createServer((request, response) => {
  // Only this computer's own pages. A web site that points its name at this
  // address would send its own name here.
  const allowed = ['127.0.0.1', 'localhost'].map((name) => name + ':' + server.address().port);
  if (!allowed.includes(request.headers.host)) return response.writeHead(403).end();
  let url, path;
  try {
    url = new URL(request.url, 'http://' + request.headers.host);
    path = decodeURIComponent(url.pathname).slice(1);
  } catch {
    return response.writeHead(400).end();
  }
  if (space?.answer(request, response, path)) return;
  if (path === 'lab/hot/answer' && request.method === 'PUT') return takeAnswer(request, response);
  if (path === 'lab/hot/review' && request.method === 'PUT') return takeReview(request, response);
  if (request.method !== 'GET' && request.method !== 'HEAD') return response.writeHead(405).end();
  const send = (body, type, status = 200) =>
    response
      .writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' })
      .end(request.method === 'HEAD' ? undefined : body);
  if (path === 'lab/hot/events') {
    response.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' });
    const item = { response, app: url.searchParams.get('app') };
    clients.add(item);
    request.on('close', () => clients.delete(item));
    response.write(
      'data: ' +
        JSON.stringify({ type: 'hello', version, error: apps.get(item.app)?.error || undefined }) +
        '\n\n',
    );
    return;
  }
  if (path === 'lab/hot/state')
    return send(
      JSON.stringify({
        version,
        busy: building > 0,
        changes,
        errors: Object.fromEntries(failed),
        warnings: [...apps.values()].flatMap(warnings),
        live: fromFiles,
        // Viewers that a person has open. An agent's own does not listen.
        people: [...clients].filter(({ app }) => app === 'versions').length,
      }),
      types['.json'],
    );
  if (path === 'lab/hot/versions.js') return send(versionClient, types['.js']);
  if (path === 'lab/hot/versions') return send(JSON.stringify(agentFiles()), types['.json']);
  if (path.startsWith('lab/run/agent/')) {
    const kept = runs.answer(path.slice('lab/run/agent/'.length));
    return kept ? send(kept.body, kept.type) : send('Not found', 'text/plain', 404);
  }
  if (path === 'lab/hot/client.js') return send(client, types['.js']);
  const update = path.match(/^lab\/hot\/update\/(\d+)\.js$/);
  if (update) {
    const code = updates.get(Number(update[1]));
    return code ? send(code, types['.js']) : send('Not found', 'text/plain', 404);
  }
  if (path === 'lab/hot/source') {
    const asked = url.searchParams.get('path');
    const swiftFile =
      instant && swiftFiles().find((name) => 'mobile-apps/ios/TCGer/' + pageName(name) === asked);
    if (swiftFile) return send(readFileSync(swiftFile), 'text/plain; charset=utf-8');
    // Only files that the running apps are made of.
    const app = apps.get(url.searchParams.get('app'));
    const file = app?.modules
      .paths()
      .find((name) => app.modules.locate(name, 1).replace(/:1$/, '') === asked);
    return file
      ? send(readFileSync(file), 'text/plain; charset=utf-8')
      : send('Not found', 'text/plain', 404);
  }
  if (path === '' || path.endsWith('/')) path += 'index.html';
  if (instant && path === 'lab/instant/source.json') return send(localSource(), types['.json']);
  let body = memory.get(path);
  if (body === undefined) {
    const file = resolve(site, path);
    if (relative(site, file).startsWith('..') || !existsSync(file) || !statSync(file).isFile())
      return send('Not found', 'text/plain', 404);
    body = readFileSync(file);
  }
  if (path === 'AppPath-Views.html')
    body = body
      .toString()
      .replace('</head>', '<script type="module" src="/lab/hot/versions.js"></script>\n</head>');
  if (path === 'AppPath-Views.html' && space) body = space.page(body);
  const app = path.endsWith('index.html') && phones[path.slice(0, -10)];
  if (app) {
    const tag = `<script src="/lab/hot/client.js" data-app="${app}" data-version="${version}"></script>`;
    // Ahead of the scripts which start the app.
    const html = body.toString();
    body = html.includes('<body>')
      ? html.replace('<body>', '<body>' + tag)
      : html.replace('<div id="mobile">', tag + '<div id="mobile">');
  }
  // The public catalogue has TCGer's Swift app. This one is its React Native app.
  if (path === 'lab/views/catalogue.json' && apps.has('tcger'))
    body = JSON.stringify([
      ...JSON.parse(body),
      {
        id: 'tcger-native',
        title: 'React Native app',
        group: 'Hot reload',
        app: 'TCGer',
        url: 'lab/tcger-uikit/?page=start',
      },
    ]);
  if (path === 'lab/views/sources.json') {
    const pins = JSON.parse(body);
    pins.local = {
      editor: values.editor,
      live: [...apps.keys()],
      roots: {
        apppath: process.cwd(),
        ...Object.fromEntries([...apps].map(([id, app]) => [id, app.modules.repo])),
      },
    };
    body = JSON.stringify(pins);
  }
  send(body, types[extname(path)] || 'application/octet-stream');
});

const [hostFiles] = await Promise.all([host(), ...values.app.map(start)]);
observe(hostFiles, hostChanged);
if (instant) observe(swiftFiles(), instantChanged);
if (values.swift) swift();
server.listen(Number(values.port), '127.0.0.1', () => {
  const base = 'http://127.0.0.1:' + server.address().port + '/';
  workspace?.runs({ url: base, pid: process.pid });
  console.log('\nPhones with hot reload');
  if (values.app.includes('pgmaps')) console.log('  PGMaps  ' + base + 'AppPath-Views.html#explore');
  if (values.app.includes('tcger')) console.log('  TCGer   ' + base + 'AppPath-Views.html#tcger-native');
  if (instant) console.log('  Swift, instant   ' + base + 'AppPath-Views.html#instant-tcger');
  if (values.swift) console.log('  Swift, compiled  ' + base + 'AppPath-Views.html#uikit-home');
  console.log('\nSave a file in a checkout to see it on the phone. Press Control-C to stop.');
});
for (const signal of ['SIGINT', 'SIGTERM'])
  process.once(signal, () => {
    for (const { response } of clients) response.end();
    workspace?.stops(process.pid);
    process.exit(0);
  });
