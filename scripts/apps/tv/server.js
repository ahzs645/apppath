// Shows a React Native TV project or a Swift file on a TV with a remote, or on a watch. A saved file shows at once.
//   npm run tv -- ../campus-hub/tv-app
//   npm run tv -- ../my-tv-app --port 4698
//   npm run tv -- ../MyApp/ContentView.swift             Swift on a TV
//   npm run tv -- ../MyApp/ContentView.swift --watch     Swift on a watch
import { formatMessages } from 'esbuild';
import { createServer } from 'node:http';
import { existsSync, watch } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { serveSite } from '../../serve.js';
import { followProject, pageOf, projectAt } from './project.js';
import { swiftAt } from './swift-files.js';

const reload = `new EventSource('./changes').onmessage = () => location.reload();\n`;
const wrong = (text) =>
  `document.body.innerHTML = '<pre style="position:fixed;inset:80px;overflow:auto;color:#ff9a92;font:26px monospace;white-space:pre-wrap"></pre>';\ndocument.querySelector('pre').textContent = ${JSON.stringify(text)};\n`;

export async function serveTv({ folder, site }) {
  const project = projectAt(folder);
  const files = serveSite(site);
  const open = new Set();
  let script;
  let first;
  const built = new Promise((done) => (first = done));
  const stop = await followProject(project, async ({ errors, script: next }) => {
    const text = (await formatMessages(errors, { kind: 'error' })).join('\n');
    if (errors.length) console.error(text);
    script = reload + (errors.length ? wrong(text) : next);
    for (const page of open) page.write('data: 1\n\n');
    first();
  });
  const server = createServer(async (request, response) => {
    const { pathname } = new URL(request.url, 'http://tv');
    const send = (type, body) =>
      response
        .writeHead(200, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store' })
        .end(body);
    if (pathname === '/') return response.writeHead(302, { Location: '/lab/tv/?app=/app/' }).end();
    if (pathname === '/app/') return send('text/html', pageOf(project));
    if (pathname === '/app/changes') {
      response
        .writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' })
        .flushHeaders();
      open.add(response);
      return request.on('close', () => open.delete(response));
    }
    if (pathname === '/app/app.js') {
      await built;
      return send('text/javascript', script);
    }
    files.emit('request', request, response);
  });
  const end = async () => {
    await stop();
    server.close();
    server.closeAllConnections();
  };
  return Object.assign(server, { project, end });
}

/** The Swift files around `file`. They are read again for each page. */
export function serveSwift({ file, site, on = 'tv' }) {
  const project = swiftAt(file);
  const files = serveSite(site);
  const open = new Set();
  let soon;
  const watcher = watch(project.root, { recursive: true }, (_, name) => {
    if (!name || !project.wanted(name)) return;
    clearTimeout(soon);
    soon = setTimeout(() => open.forEach((page) => page.write('data: 1\n\n')), 60);
  });
  const server = createServer((request, response) => {
    const { pathname } = new URL(request.url, 'http://tv');
    if (pathname === '/')
      return response.writeHead(302, { Location: `/lab/tv/?on=${on}&source=/swift/source.json` }).end();
    if (pathname === '/swift/source.json')
      return response
        .writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
        .end(swiftAt(file).read());
    if (pathname === '/swift/changes') {
      response
        .writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' })
        .flushHeaders();
      open.add(response);
      return request.on('close', () => open.delete(response));
    }
    files.emit('request', request, response);
  });
  const end = async () => {
    watcher.close();
    server.close();
    server.closeAllConnections();
  };
  return Object.assign(server, { project: { ...project, tv: true }, end });
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { port: { type: 'string', default: '4698' }, watch: { type: 'boolean', default: false } },
  });
  const site = resolve(process.env.APPPATH_SITE_OUT || 'dist/pages');
  try {
    if (!positionals[0]) throw Error('Give the folder of the project: npm run tv -- ../my-tv-app');
    if (!existsSync(join(site, 'lab/tv/index.html'))) throw Error('Build the page first: npm run build:tv');
    const swift = positionals[0].endsWith('.swift');
    if (values.watch && !swift) throw Error('A watch shows a Swift file. React Native has no watch.');
    const server = swift
      ? serveSwift({ file: positionals[0], site, on: values.watch ? 'watch' : 'tv' })
      : await serveTv({ folder: positionals[0], site });
    if (!server.project.tv) console.log('This project uses React Native without its TV parts.');
    server
      .on('error', (error) => {
        console.error(
          error.code === 'EADDRINUSE'
            ? `Port ${values.port} is in use. Give another one with --port.`
            : error.message,
        );
        process.exit(1);
      })
      .listen(Number(values.port), '127.0.0.1', () =>
        console.log(
          `${server.project.name} is on the ${values.watch ? 'watch' : 'TV'}:\n  http://127.0.0.1:${values.port}/`,
        ),
      );
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
