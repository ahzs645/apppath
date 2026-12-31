// In the viewer while a workspace is open. What the viewer keeps in the browser
// comes from the workspace and goes back to it. This runs before the viewer.
(() => {
  const space = globalThis.appPathWorkspace;
  const { token, lists } = space;
  delete space.token;
  delete space.lists;
  const key = (name) => 'apppath-' + name;
  const names = Object.keys({ notes: 1, links: 1, flows: 1, versions: 1 });
  const put = Storage.prototype.setItem;
  const problems = new Set();
  let redraw = () => {};

  const waiting = new Map();
  async function send(name) {
    const text = waiting.get(name);
    waiting.delete(name);
    try {
      const response = await fetch('/lab/workspace/' + name + '.json', {
        method: 'PUT',
        headers: { 'X-AppPath-Token': token },
        body: text,
        // Also when the page closes. A browser allows only a small one then.
        keepalive: text.length < 60000,
      });
      const answer = await response.json();
      if (!response.ok) throw Error(answer.error);
      space.counts = answer.counts;
      problems.delete(name);
    } catch {
      problems.add(name);
    }
    redraw();
  }
  const keep = (name, text) => {
    const first = !waiting.has(name);
    waiting.set(name, text);
    if (first) queueMicrotask(() => send(name));
  };

  try {
    const before = localStorage.getItem('apppath-workspace');
    if (before !== space.id) {
      // What this browser had without a workspace is not lost: it moves into an
      // empty one, and otherwise stays beside it.
      for (const name of names) {
        const own = localStorage.getItem(key(name));
        if (before || own === null) continue;
        if (lists[name] === undefined) {
          lists[name] = own;
          keep(name, own);
        } else if (lists[name] !== own) put.call(localStorage, key(name) + '-before', own);
      }
      put.call(localStorage, 'apppath-workspace', space.id);
    }
    for (const name of names)
      if (lists[name] === undefined) localStorage.removeItem(key(name));
      else put.call(localStorage, key(name), lists[name]);
  } catch {
    // Without storage the viewer keeps nothing, with or without a workspace.
  }
  // The agent's own viewer reads the workspace and changes nothing in it.
  if (!globalThis.appPathAgent)
    Storage.prototype.setItem = function (item, value) {
      put.call(this, item, value);
      const name = names.find((name) => key(name) === item);
      if (name && this === localStorage) keep(name, String(value));
    };

  // Adds a file to the workspace. The server answers with the lists as they are now.
  space.add = async (bytes) => {
    const response = await fetch('/lab/workspace/package', {
      method: 'PUT',
      headers: { 'X-AppPath-Token': token },
      body: bytes,
    }).catch(() => {
      throw Error('Not added. Is the server still running?');
    });
    const answer = await response.json();
    if (!response.ok) throw Error(answer.error);
    space.counts = answer.counts;
    return answer.results;
  };

  // Which code a screen runs from.
  space.codeOf = ({ url = '' }) =>
    space.live.some((folder) => url.startsWith(folder)) ? 'Your files' : 'An older build';

  const make = (tag, set = {}, ...children) => {
    const el = Object.assign(document.createElement(tag), set);
    el.append(...children);
    return el;
  };
  const short = ({ branch, commit }) => [branch, commit?.slice(0, 7)].filter(Boolean).join(' · ');
  const many = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;

  function facts() {
    const { source, counts } = space;
    const github = source.repo && source.repo.split('/').length === 2 && 'https://github.com/' + source.repo;
    const link = (text, href) => (href ? make('a', { href, target: '_blank', rel: 'noopener' }, text) : text);
    const row = (name, ...value) => make('div', {}, make('dt', {}, name), make('dd', {}, ...value));
    return make(
      'dl',
      {},
      ...(source.repo ? [row('Repository', link(source.repo, github))] : []),
      ...(source.branch
        ? [
            row(
              'Branch',
              link(
                source.branch,
                github && source.pushed !== false && `${github}/tree/${encodeURI(source.branch)}`,
              ),
            ),
          ]
        : []),
      ...(source.commit
        ? [
            row(
              'Commit',
              link(
                source.commit.slice(0, 12),
                github && source.pushed !== false && `${github}/commit/${source.commit}`,
              ),
              source.pushed === false ? ' · not pushed yet' : '',
            ),
          ]
        : []),
      ...(source.changes ? [row('Changes', many(source.changes, 'file') + ' not committed')] : []),
      ...(space.app === 'tcger' && source.commit && source.pushed !== false
        ? [
            row(
              'Compare',
              link(
                'This commit with the main branch',
                '/lab/compare/?' + new URLSearchParams({ from: 'main', to: source.commit }),
              ),
            ),
          ]
        : []),
      ...(space.tied ? [] : [row('Code', 'Not tied to a repository')]),
      row(
        'In it',
        Object.entries(counts)
          .filter(([, n]) => n)
          .map(([name, n]) => many(n, name.replace(/s$/, '')))
          .join(', ') || 'Nothing yet',
      ),
      row('Place', space.folder),
    );
  }

  addEventListener('DOMContentLoaded', () => {
    document.head.append(
      make('style', {
        textContent: `
#workspace{display:block;width:auto;margin:0 0 8px;align-self:stretch;padding:7px 9px;border:0;border-radius:8px;background:var(--fill);color:var(--ink);font:inherit;text-align:left;cursor:pointer}
#workspace:hover{background:var(--fill-2)}
#workspace b,#workspace small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#workspace b{font-weight:600}
#workspace small{font-size:11px;color:var(--muted)}
#workspace[data-problem] small{color:var(--red)}
#workspace-facts{width:min(440px,calc(100vw - 32px));padding:20px;border:0;border-radius:14px;background:var(--surface);color:var(--ink);box-shadow:var(--pop)}
#workspace-facts::backdrop{background:#0005}
#workspace-facts h2{margin:0 0 12px;font-size:17px}
#workspace-facts dl{margin:0}
#workspace-facts dl div{display:flex;gap:12px;padding:7px 0;border-top:1px solid var(--line)}
#workspace-facts dt{flex:0 0 84px;color:var(--muted)}
#workspace-facts dd{margin:0;min-width:0;overflow-wrap:anywhere}
#workspace-facts a{color:var(--tint)}
#workspace-facts p{margin:12px 0 0;color:var(--muted)}
#workspace-facts footer{display:flex;justify-content:flex-end;gap:8px;margin:16px 0 0;padding:0;border:0}
#workspace-facts footer>*{display:flex;align-items:center;margin:0;min-height:32px;padding:6px 14px;border:0;border-radius:8px;background:var(--fill);color:var(--tint);font:inherit;text-decoration:none;cursor:pointer}
@media (pointer:coarse){#workspace,#workspace-facts footer>*{min-height:44px}}`,
      }),
    );
    const button = make('button', { id: 'workspace', type: 'button' });
    const panel = make('dialog', { id: 'workspace-facts' });
    panel.setAttribute('aria-labelledby', 'workspace-name');
    document.getElementById('lens').before(button);
    document.body.append(panel);
    redraw = () => {
      button.toggleAttribute('data-problem', problems.size > 0);
      button.replaceChildren(
        make('b', {}, space.name),
        make(
          'small',
          {},
          problems.size
            ? 'Not saved. Is the server still running?'
            : (short(space.source) || 'Workspace') +
                (space.source.changes ? ' · ' + many(space.source.changes, 'change') : ''),
        ),
      );
      button.setAttribute('aria-label', 'Workspace ' + button.innerText.replace('\n', ', '));
    };
    const refresh = async () => {
      try {
        Object.assign(space, await (await fetch('/lab/workspace/about.json')).json());
      } catch {
        return;
      }
      redraw();
      if (panel.open) panel.querySelector('dl')?.replaceWith(facts());
    };
    button.onclick = () => {
      panel.replaceChildren(
        make('h2', { id: 'workspace-name' }, space.name),
        facts(),
        make(
          'p',
          {},
          'An exported file leaves out runs, because their pictures and requests can be private.',
        ),
        make(
          'footer',
          {},
          make(
            'button',
            {
              type: 'button',
              onclick() {
                panel.close();
                dispatchEvent(new Event('apppath-import'));
              },
            },
            'Import…',
          ),
          make('a', { href: '/lab/workspace/package', download: '' }, 'Export'),
          make('button', { type: 'button', onclick: () => panel.close() }, 'Done'),
        ),
      );
      panel.showModal();
      refresh();
    };
    // Without an answer, because false would stop the link in it.
    panel.onclick = (event) => {
      if (event.target === panel) panel.close();
    };
    redraw();
    addEventListener('focus', refresh);
  });
})();
