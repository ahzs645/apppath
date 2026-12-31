// The workspace in the viewer, through the hot reload server.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { readFlows } from '../board/flows.js';
import { fileName, lists } from './workspace.js';
import { sourceOf } from './source.js';

const mostBytes = 10e6;
// An imported file can have runs in it, which are left out.
const mostFile = 100e6;

export function serveWorkspace(
  workspace,
  { live, commits = [], editor, code = () => undefined, flows = () => '' },
) {
  // Only the viewer's own page has it, so another program or page cannot write.
  const token = randomBytes(24).toString('hex');
  const client = readFileSync(new URL('client.js', import.meta.url));
  let looked = 0;
  // Another branch or a new commit while the viewer is open.
  function look() {
    // Such as a worktree that was removed while this runs.
    if (!existsSync(workspace.local.folder)) return;
    if (!workspace.local.folder) return;
    // The code is followed as it changes. The rest, such as the remote, is asked
    // for now and then.
    const seen = code();
    const known = workspace.source;
    const same =
      !seen?.git || ['commit', 'branch', 'state'].every((key) => (seen[key] || '') === (known[key] || ''));
    if (same && Date.now() - looked < 1500) return;
    looked = Date.now();
    // An edit in a submodule counts too, and has its own place in the list.
    const now = {
      ...sourceOf(workspace.local.folder),
      ...(seen?.git && { changes: seen.count, state: seen.state }),
    };
    const place = ({ repo, branch, commit, pushed }) => JSON.stringify([repo, branch, commit, pushed]);
    if (workspace.about.tied === false) return;
    if (place(now) === place(workspace.source)) workspace.saw(now);
    else workspace.opened(now);
  }
  const about = () => {
    look();
    const { name, id, app, tied, used } = workspace.about;
    return {
      id,
      name,
      app,
      tied: tied !== false,
      folder: workspace.folder,
      source: workspace.source,
      used: used?.length || 0,
      counts: workspace.counts(),
      live,
      commits,
      editor,
      code: code(),
    };
  };
  const json = (response, value, status = 200) =>
    response
      .writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      .end(JSON.stringify(value));

  return {
    look,
    about,
    // Before the viewer's own code, which reads its lists as it starts.
    page(html) {
      const has = Object.fromEntries(lists.map((name) => [name, workspace.list(name)]));
      const data = JSON.stringify({ ...about(), token, lists: has })
        .replaceAll('<', '\\u003c')
        .replaceAll('\u2028', '\\u2028')
        .replaceAll('\u2029', '\\u2029');
      return html.replace(
        '<head>',
        () =>
          `<head>\n<script>globalThis.appPathWorkspace=${data}</script>\n<script src="/lab/workspace/client.js"></script>`,
      );
    },
    // Whether the request was one for the workspace.
    answer(request, response, path) {
      if (!path.startsWith('lab/workspace/')) return false;
      const name = path.slice('lab/workspace/'.length);
      if (request.method === 'PUT') {
        const list = name.replace(/\.json$/, '');
        const origin = request.headers.origin;
        if (
          request.headers['x-apppath-token'] !== token ||
          (origin && origin !== 'http://' + request.headers.host)
        )
          return (response.writeHead(403).end(), true);
        const whole = name === 'package';
        if (!whole && !lists.includes(list)) return (response.writeHead(404).end(), true);
        const parts = [];
        let size = 0;
        request.on('data', (part) => {
          size += part.length;
          if (size > (whole ? mostFile : mostBytes)) return request.destroy();
          parts.push(part);
        });
        request.on('end', () => {
          try {
            look();
            const bytes = Buffer.concat(parts);
            if (whole) {
              const { results } = workspace.add(bytes, readFlows(flows()).flows);
              return json(response, { results, counts: workspace.counts() });
            }
            const committed = request.headers['x-apppath-code'] === 'commit';
            workspace.keep(list, bytes.toString('utf8'), { committed });
            json(response, { counts: workspace.counts() });
          } catch (error) {
            json(response, { error: error.message }, 400);
          }
        });
        return true;
      }
      if (request.method !== 'GET' && request.method !== 'HEAD') return (response.writeHead(405).end(), true);
      if (name === 'client.js')
        response
          .writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' })
          .end(client);
      else if (name === 'about.json') json(response, about());
      else if (name === 'package')
        response
          .writeHead(200, {
            'Content-Type': 'application/zip',
            'Cache-Control': 'no-store',
            'Content-Disposition': `attachment; filename="${fileName(workspace.about.name)}.apppath.zip"`,
          })
          .end(workspace.pack());
      else response.writeHead(404).end();
      return true;
    },
  };
}
