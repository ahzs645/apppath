import { sourceLinks } from '../scripts/sources.js';
import { runProfile } from './run-profile.js';
import { createServer } from 'node:http';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { bundle } from './html.js';
import { listReviews, makeReview, saveReview, portable } from './reviews.js';
import { getRuntime, runtimes, takeFrame } from './runtimes/index.js';

async function readBody(req, maxMB) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxMB * 1024 * 1024) throw Error('Upload exceeds ' + maxMB + ' MiB.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

// Only accept build bytes. Paths, executable names and device server URLs stay on the host.
async function openSession(req, platform, runtime, project) {
  const engine = getRuntime(runtime);
  if (!(engine.platforms || ['ios', 'android']).includes(platform)) throw Error('Invalid platform.');
  if (runtime !== 'web-sim') return engine.open({ platform, project });
  const ios = platform === 'ios';
  const bytes = await readBody(req, ios ? 128 : 512);
  if (!bytes.length) {
    return engine.open({ platform, build: '.runtimes/examples/' + (ios ? 'Daylight.ipa' : 'FocusDial.apk') });
  }
  await mkdir('.runtimes', { recursive: true });
  const dir = await mkdtemp('.runtimes/import-');
  try {
    const build = join(dir, ios ? 'build.ipa' : 'build.apk');
    await writeFile(build, bytes);
    return await engine.open({ platform, build });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function save(
  root,
  { app, platform, title, device, runtime, steps, fixture, branch, project, sourceRevision },
) {
  const frames = new Map();
  const list = steps.map(({ title, via, image, date }, i) => {
    if (!/^data:image\/(?:png|jpeg|webp);base64,/.test(image))
      throw Error('Use PNG, JPEG or WebP screenshots.');
    const id = 'step-' + (i + 1);
    frames.set(id, { bytes: Buffer.from(image.split(',')[1], 'base64'), date: new Date(date).toISOString() });
    return { id, via: String(via || ''), title };
  });
  const branches = [];
  if (branch) {
    const { start, origin, title } = branch;
    if (
      !Number.isInteger(start) ||
      !Number.isInteger(origin) ||
      origin < 0 ||
      origin >= start ||
      start >= list.length
    ) {
      throw Error('Choose a main screen for the branch.');
    }
    const alternate = list.splice(start);
    alternate[0].via ||= title;
    branches.push({ from: list[origin].id, title, steps: alternate });
  }
  const review = await makeReview({
    spec: { app, platform, title, device, runtime, fixture, project, sourceRevision, steps: list, branches },
    frames,
  });
  await saveReview(root, review);
  return portable(review);
}

export async function serve(port, root = 'captures') {
  const render = await bundle();
  const links = sourceLinks();
  const sessions = new Map();
  async function close(id) {
    const session = sessions.get(id);
    if (session) {
      sessions.delete(id);
      clearTimeout(session.timer);
      await session.close();
    }
  }
  async function handle(req, path, params) {
    if (path === '/replay') {
      return portable(
        await runProfile(root, params.get('project'), params.get('platform'), params.get('run')),
      );
    }
    if (path === '/save') return save(root, JSON.parse(await readBody(req, 96)));
    let id = params.get('id');
    if (path === '/close') {
      await close(id);
      return {};
    }
    if (path === '/start') {
      id = crypto.randomUUID();
      sessions.set(
        id,
        await openSession(req, params.get('platform'), params.get('runtime'), params.get('project')),
      );
    } else if (path !== '/frame') throw Error('Unknown action.');
    const session = sessions.get(id);
    if (!session) throw Error('Session expired. Start a new recording.');
    clearTimeout(session.timer);
    try {
      const action = path === '/frame' ? JSON.parse(await readBody(req, 1)) : null;
      const bytes = await takeFrame(session, { action, wait: 650 });
      return {
        id,
        device: session.device,
        sourceRevision: session.sourceRevision,
        image: 'data:image/png;base64,' + bytes.toString('base64'),
        date: new Date().toISOString(),
      };
    } catch (error) {
      if (path === '/start') await close(id);
      throw error;
    } finally {
      if (sessions.has(id)) session.timer = setTimeout(() => close(id).catch(console.error), 600000).unref();
    }
  }
  const server = createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const origin = 'http://' + req.headers.host;
    if (!['127.0.0.1', 'localhost'].some((h) => req.headers.host === h + ':' + server.address().port)) {
      return res.writeHead(403).end();
    }
    try {
      if (req.url === '/' && req.method === 'GET') {
        const engines = Object.entries(runtimes).map(([id, r]) => ({
          id,
          name: r.title,
          installed: r.available(),
          platforms: r.platforms || ['ios', 'android'],
          custom: id === 'web' && !!process.env.APPPATH_WEB_URL,
        }));
        const html = render(await listReviews(root), { engines, links });
        return res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(html);
      }
      if (req.method !== 'POST' || req.headers.origin !== origin || req.headers['x-apppath'] !== '1') {
        return res.writeHead(403).end();
      }
      const url = new URL(req.url, origin);
      const value = await handle(req, url.pathname, url.searchParams);
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(value));
    } catch (error) {
      res
        .writeHead(400, { 'Content-Type': 'application/json' })
        .end(JSON.stringify({ error: error.message }));
    }
  });
  server.listen(port, '127.0.0.1', () => console.log('AppPath http://127.0.0.1:' + server.address().port));
  server.on('close', () => {
    for (const id of sessions.keys()) close(id).catch(console.error);
  });
  return server;
}
