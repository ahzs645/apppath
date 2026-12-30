// Serves the map page for one app while it is crawled: where the crawler is,
// what it found, and the plan, which can change on the way. Only this computer
// can open it, and only the page itself can change something.
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkPlan } from './plan.js';

const here = fileURLToPath(new URL('.', import.meta.url));
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};
const pages = ['atlas.js', 'atlas.css', 'plan.js', 'screen.js', 'steer.js'];
// The viewer's own parts, and its font from the built site.
const parts = /^lab\/((?:views|board)\/[\w-]+\.(?:js|css))$/;
const font = 'lab/mobile/Inter.woff2';

// Whether a request comes from the page itself, under a name of this computer.
export function isOwn({ method, headers }, port) {
  const names = ['127.0.0.1', 'localhost'].map((name) => `${name}:${port}`);
  if (!names.includes(headers.host)) return false;
  if (method === 'GET' || method === 'HEAD') return true;
  return headers.origin === 'http://' + headers.host;
}

export async function watch({ app, base, port, saved, mapApp, savePlan, folder, out }) {
  let state = 'ready',
    version = 0,
    info,
    begin;
  const seen = new WeakMap();
  const live = {
    held: false,
    ending: 0,
    replan: false,
    follow: (next) => (info = next),
  };
  // A picture that was taken again has a new address.
  function pictureOf(id) {
    const picture = info.pictures.get(id);
    // It is taken a moment after the screen was found.
    if (!picture) return undefined;
    if (!seen.has(picture)) seen.set(picture, ++version);
    return `live/${info.window.id}/${id}.webp?${seen.get(picture)}`;
  }
  function look() {
    const about = { state, held: live.held, ending: live.ending, plan: app.plan };
    if (state !== 'running' || !info) return about;
    const { screens, links, window } = info.report();
    for (const screen of screens) if (!screen.outside) screen.picture = pictureOf(screen.id);
    return {
      ...about,
      phase: info.phase(),
      left: Math.max(0, Math.round(info.left() / 1000)),
      presses: info.count.presses,
      now: info.tabs.map(({ now }) => now).filter(Boolean),
      map: { app: app.id, title: app.title, kind: app.kind, url: app.url, windows: [window], screens, links },
    };
  }
  async function change({ plan, state: wanted }) {
    if (plan) {
      app.plan = checkPlan(plan);
      // A screen that the last map did not have keeps the name it was planned by.
      if (info)
        for (const { id, title, key } of info.report().screens)
          if (key === title && Object.hasOwn(plan, title) && info.of(id)) info.of(id).key = title;
      live.replan = true;
      await savePlan(app.id, plan, folder);
    }
    if (wanted === 'start' && state !== 'running') begin();
    if (wanted === 'hold') live.held = true;
    if (wanted === 'go') live.held = false;
    if (wanted === 'end') live.ending++;
    if (wanted === 'close') begin('close');
  }
  const answer = async (request, response) => {
    const say = (code, type = 'text/plain', body = '') =>
      response.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' }).end(body);
    const { port } = server.address();
    if (!isOwn(request, port)) return say(403);
    const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname).slice(1);
    if (request.method === 'PUT' && path === 'lab/atlas/watch.json') {
      let text = '';
      for await (const part of request) if ((text += part).length > 1e6) return request.destroy();
      try {
        await change(JSON.parse(text));
        return say(200, 'application/json', '{}');
      } catch (error) {
        return say(400, 'text/plain', error.message);
      }
    }
    if (request.method !== 'GET') return say(405);
    if (!path || path === 'lab/atlas') return response.writeHead(302, { location: '/lab/atlas/' }).end();
    const part = path.match(parts);
    if (part) return existsSync(here + '../' + part[1]) ? send(here + '../' + part[1]) : say(404);
    if (path === font) {
      const found = base && (await fetch(new URL(path, base)).catch(() => undefined));
      if (!found?.ok) return say(404);
      return say(200, types[extname(path)], Buffer.from(await found.arrayBuffer()));
    }
    if (!path.startsWith('lab/atlas/')) return say(404);
    const name = path.slice('lab/atlas/'.length) || 'index.html';
    if (name === 'watch.json') return say(200, 'application/json', JSON.stringify(look()));
    if (name === 'apps.json')
      return say(200, 'application/json', JSON.stringify([{ id: app.id, title: app.title }]));
    const [, window, id] = name.match(/^live\/([\w-]+)\/(\w+)\.webp$/) || [];
    if (id) {
      const picture = info?.window.id === window && info.pictures.get(id);
      return picture ? say(200, 'image/webp', picture) : say(404);
    }
    if (name === 'index.html') {
      const page = readFileSync(here + name, 'utf8').replace('<html', '<html data-watch="true"');
      return say(200, types['.html'], page);
    }
    if (pages.includes(name)) return send(here + name);
    const file = resolve(out, name);
    if (name === app.id + '.json')
      return existsSync(file) ? send(file) : say(200, 'application/json', JSON.stringify(empty));
    return file.startsWith(resolve(out, app.id) + sep) && existsSync(file) ? send(file) : say(404);

    function send(file) {
      say(200, types[extname(file)] || 'application/json', readFileSync(file));
    }
  };
  const server = createServer((request, response) =>
    answer(request, response).catch((error) => {
      if (!response.headersSent) response.writeHead(500);
      response.end(error.message);
    }),
  );
  const empty = {
    version: 2,
    app: app.id,
    title: app.title,
    url: app.url,
    windows: app.windows,
    screens: [],
    links: [],
  };
  await new Promise((done, failed) => server.once('error', failed).listen(port, '127.0.0.1', done));
  console.log(`${app.title}: open http://127.0.0.1:${server.address().port}/ to plan the crawl and start it`);
  // One crawl after the other, until the person is done.
  for (;;) {
    const wanted = await new Promise((resolve) => (begin = resolve));
    if (wanted === 'close') break;
    Object.assign(live, { held: false, ending: 0, replan: false });
    info = undefined;
    state = 'running';
    try {
      await mapApp(app, live);
      state = saved(app.id) ? 'saved' : 'ready';
    } catch (error) {
      console.error(error.message);
      state = 'failed';
    }
  }
  server.close();
  server.closeAllConnections();
}
