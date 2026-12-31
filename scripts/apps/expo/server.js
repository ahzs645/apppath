// Puts an Expo app that you are working on inside AppPath's phone.
//   npm run expo -- http://localhost:8081
//   npm run expo -- 8081 --port 4695
//   npm run expo -- --iphone ../my-app      starts it, with its iPhone files
// The app is its web version, from Expo's own server. This server gives the phone and
// the app one address, so that the app has the phone's camera, photos, place, Face ID,
// notifications, safe area and settings, and a saved file still changes it at once.
// It reads from Expo's server and from the built site, and writes nothing.
import { existsSync, readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { createServer, request as ask } from 'node:http';
import { request as askSafely } from 'node:https';
import { createRequire } from 'node:module';
import { connect } from 'node:net';
import { connect as connectSafely } from 'node:tls';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { serveSite } from '../../serve.js';

/** Where Expo's server is: a port, a host with a port, or an address. */
export function upstreamOf(text = '8081') {
  const words = /^\d+$/.test(text) ? 'http://localhost:' + text : text.replace(/^exps?:/, 'http:');
  const url = new URL(/^[a-z]+:\/\//i.test(words) ? words : 'http://' + words);
  if (!['http:', 'https:'].includes(url.protocol)) throw Error('Expo’s server has an http address.');
  return url;
}
// What belongs to AppPath. Everything else is the app's.
export const isOurs = (path) =>
  /^\/(?:lab\/|AppPath-Views\.html$|apppath(?:\/|$))/.test(path) || path === '/mobile/Inter.woff2';

const insets = /env\(\s*safe-area-inset-(top|right|bottom|left)/g;
/** The safe area of the phone in the place of the browser's, which is none. */
export const withInsets = (text) => text.replace(insets, 'var(--safe-area-inset-$1');
const start =
  // The look of the phone's keyboard, questions and photo list. The app's own styles come later and win.
  '<link rel="stylesheet" href="/lab/mobile/device.css">' +
  '<script src="/lab/mobile/device.js"></script><script src="/lab/expo/join.js"></script>';
/** The page of the app, with the phone's parts before the app's own code. */
export function joined(html) {
  const page = withInsets(html);
  const head = /<head[^>]*>/i.exec(page);
  if (head)
    return page.slice(0, head.index + head[0].length) + start + page.slice(head.index + head[0].length);
  // Not a page of its own: a part of one, or a message of the server.
  return /<html|<!doctype/i.test(page) ? page.replace(/(<!doctype[^>]*>)?/i, '$1' + start) : page;
}

export function serveExpo({ site, upstream }) {
  const files = serveSite(site);
  const send = upstream.protocol === 'https:' ? askSafely : ask;
  const clean = ({ headers }) => ({
    ...headers,
    host: upstream.host,
    // Expo's server takes changes only from pages of its own.
    ...(headers.origin && { origin: upstream.origin }),
    ...(headers.referer && { referer: upstream.href }),
    'accept-encoding': 'identity',
  });
  const server = createServer((request, response) => {
    const path = new URL(request.url, 'http://phone').pathname;
    if (path === '/apppath' || path === '/apppath/')
      return response.writeHead(302, { Location: '/AppPath-Views.html#phone-expo' }).end();
    if (path === '/lab/phone/' || path === '/lab/phone/index.html') {
      const html = readFileSync(join(site, 'lab/phone/index.html'), 'utf8');
      const about = JSON.stringify({ upstream: upstream.href }).replaceAll('<', '\\u003c');
      return response
        .writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' })
        .end(html.replace('<div id="phone">', `<script>window.appPathExpo = ${about};</script>$&`));
    }
    if (path === '/lab/expo/join.js')
      return response
        .writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-cache' })
        .end(readFileSync(new URL('join.js', import.meta.url)));
    if (isOurs(path)) {
      if (path === '/mobile/Inter.woff2') request.url = '/lab' + request.url;
      return files.emit('request', request, response);
    }
    const passed = send(
      new URL(request.url, upstream),
      { method: request.method, headers: clean(request) },
      (answer) => {
        const headers = { ...answer.headers };
        // The phone holds the app in a frame.
        delete headers['x-frame-options'];
        delete headers['content-security-policy'];
        const kind = headers['content-type'] || '';
        if (!/html|css/.test(kind) || request.method === 'HEAD') {
          response.writeHead(answer.statusCode, headers);
          return answer.pipe(response);
        }
        const parts = [];
        answer.on('data', (part) => parts.push(part));
        answer.on('end', () => {
          const text = Buffer.concat(parts).toString();
          delete headers['content-length'];
          delete headers.etag;
          response
            .writeHead(answer.statusCode, headers)
            .end(/html/.test(kind) ? joined(text) : withInsets(text));
        });
      },
    );
    passed.on('error', () => {
      if (response.headersSent) return response.destroy();
      response
        .writeHead(502, { 'Content-Type': 'text/html; charset=utf-8' })
        .end(
          `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>No server</title><body style="font:17px/1.4 system-ui;padding:80px 24px"><h1>No Expo server</h1><p>Nothing answers at ${upstream.host.replace(/[<&]/g, '')}. Start your project with <code>npx expo start --web</code>, then open this app again.</p>`,
        );
    });
    request.pipe(passed);
  });
  // Changes to the code come over a socket.
  server.on('upgrade', (request, socket, first) => {
    const port = Number(upstream.port) || (upstream.protocol === 'https:' ? 443 : 80);
    const open = upstream.protocol === 'https:' ? connectSafely : connect;
    const other = open({ host: upstream.hostname, port, servername: upstream.hostname }, () => {
      const headers = Object.entries(clean(request)).map(([name, value]) => `${name}: ${value}`);
      other.write(`GET ${request.url} HTTP/1.1\r\n${headers.join('\r\n')}\r\n\r\n`);
      if (first.length) other.write(first);
      socket.pipe(other).pipe(socket);
    });
    const stop = () => (socket.destroy(), other.destroy());
    other.on('error', stop);
    socket.on('error', stop);
  });
  return server;
}

/** Whether something answers there already. */
export const isTaken = (upstream) =>
  new Promise((done) => {
    const socket = connect({ host: upstream.hostname, port: Number(upstream.port) || 80 });
    socket.on('connect', () => (socket.destroy(), done(true))).on('error', () => done(false));
  });

/** Starts a project's own Expo with its iPhone files in the place of its web files. */
export function startIphone(project, upstream) {
  // The project's own Expo, without npx between, so that it stops when this does.
  const expo = createRequire(join(project, 'package.json')).resolve('expo/bin/cli');
  const child = spawn(process.execPath, [expo, 'start', '--web', '--port', upstream.port || '8081'], {
    cwd: project,
    stdio: 'inherit',
    // The phone opens the page. Another window of the browser would only be in the way.
    env: {
      ...process.env,
      BROWSER: 'none',
      EXPO_OVERRIDE_METRO_CONFIG: fileURLToPath(new URL('iphone/metro.cjs', import.meta.url)),
    },
  });
  child.on('exit', (code) => process.exit(code ?? 0));
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
  return child;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { port: { type: 'string', default: '4695' }, iphone: { type: 'string' } },
  });
  const site = resolve(
    process.env.APPPATH_SITE_OUT || fileURLToPath(new URL('../../../dist/pages', import.meta.url)),
  );
  const fail = (text) => {
    console.error(text);
    process.exit(1);
  };
  if (!existsSync(site + '/lab/phone/phone.js')) fail('Build the site first: npm run build:mobile-lab');
  const upstream = upstreamOf(positionals[0]);
  const project = values.iphone && resolve(values.iphone);
  if (project && !existsSync(join(project, 'package.json'))) fail('No project in ' + project);
  // That server would show the website.
  if (project && (await isTaken(upstream)))
    fail(
      `Something runs at ${upstream.host} already. Stop it, or give another port: npm run expo -- 8082 --iphone …`,
    );
  // Only this computer can open it, as with Expo's own web server.
  serveExpo({ site, upstream })
    .on('error', (error) =>
      fail(
        error.code === 'EADDRINUSE'
          ? `Port ${values.port} is in use. Choose another with --port.`
          : error.message,
      ),
    )
    .listen(Number(values.port), '127.0.0.1', () => {
      console.log(`${upstream.origin} is on the phone:\n  http://127.0.0.1:${values.port}/apppath`);
      if (project) startIphone(project, upstream);
      else console.log('Start your project with: npx expo start --web');
    });
}
