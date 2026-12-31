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

  // Which code is on the phones: your files, or the last commit.
  let showing =
    globalThis.appPathAgent && new URLSearchParams(location.search).get('code') === 'commit'
      ? 'commit'
      : 'files';

  const waiting = new Map();
  async function send(name) {
    const { text, made } = waiting.get(name);
    waiting.delete(name);
    try {
      const response = await fetch('/lab/workspace/' + name + '.json', {
        method: 'PUT',
        headers: { 'X-AppPath-Token': token, 'X-AppPath-Code': made },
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
    waiting.set(name, { text, made: showing });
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
  const among = (folders, { url = '' }) => folders.some((folder) => url.startsWith(folder));
  const hash = () => space.code?.commit?.slice(0, 7) || '';
  space.isLive = (row) => among(space.commits, row);
  space.shows = (row) => (space.isLive(row) ? showing : undefined);
  space.codeOf = (row) =>
    !among(space.live, row)
      ? 'An older build'
      : space.shows(row) === 'commit'
        ? `Last commit${hash() && ' · ' + hash()}`
        : 'Your files' + (space.code?.phone ? ` · ${space.code.phone} not committed` : '');
  const tell = (detail) => dispatchEvent(new CustomEvent('apppath-code', { detail }));
  const show = (next, say) => {
    if (next === showing) return;
    showing = next;
    redraw();
    tell({ switched: true, say });
  };
  space.turn = () => {
    if (showing === 'commit') show('files');
    else if (!space.code?.commit) tell({ say: 'There is no commit to show yet.' });
    else if (!space.code.phone) tell({ say: 'Nothing on the phone is different from the last commit.' });
    else show('commit');
  };

  const make = (tag, set = {}, ...children) => {
    const el = Object.assign(document.createElement(tag), set);
    el.append(...children);
    return el;
  };
  const short = ({ branch, commit }) => [branch, commit?.slice(0, 7)].filter(Boolean).join(' · ');
  const many = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;

  const ago = (time) => {
    const minutes = Math.round((Date.now() - time) / 60000);
    const words = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
    if (minutes < 60) return words.format(-Math.max(0, minutes), 'minute');
    if (minutes < 1440) return words.format(-Math.round(minutes / 60), 'hour');
    return words.format(-Math.round(minutes / 1440), 'day');
  };

  // What is not committed, and what of it the phone shows.
  const states = {
    new: 'New',
    changed: 'Changed',
    deleted: 'Deleted',
    renamed: 'Renamed',
    conflict: 'In conflict',
  };
  const phones = {
    yes: 'In this app',
    behind: 'Did not compile',
    start: 'Needs a new start',
    no: 'Not in this app',
  };
  function changesList() {
    const { code } = space;
    const box = make('section', { id: 'workspace-changes' });
    if (!code) return box;
    if (!code.git) {
      box.append(make('p', {}, 'This folder has no Git, so AppPath cannot say what is new.'));
      return box;
    }
    const { files, count } = code;
    box.append(make('h3', {}, count ? 'Not committed' : 'Everything is committed'));
    if (count)
      box.append(
        make(
          'ul',
          { tabIndex: 0 },
          ...files.map(({ path, state, staged, unstaged, phone }) => {
            const at = path.lastIndexOf('/') + 1;
            const name = [
              make('b', {}, path.slice(at)),
              make('small', {}, path.slice(0, Math.max(0, at - 1)) || 'Top folder'),
            ];
            const root = space.source.folder;
            const item = make(
              'li',
              {},
              state === 'deleted' || !root
                ? make('span', {}, ...name)
                : make('a', { href: `${space.editor}://file${encodeURI(root + '/' + path)}` }, ...name),
              make(
                'span',
                {},
                states[state] + (staged ? (unstaged ? ', partly staged' : ', staged') : ''),
                make('small', {}, phones[phone]),
              ),
            );
            item.dataset.phone = phone;
            return item;
          }),
          ...(count > files.length ? [make('li', {}, `and ${count - files.length} more`)] : []),
        ),
      );
    if (code.start)
      box.append(
        make(
          'p',
          {},
          'Packages and settings of the app are read once. Stop AppPath and run apppath open again to see those.',
        ),
      );
    for (const path of code.unknown || [])
      box.append(
        make('p', {}, `${path} is at a commit that was not fetched, so its changes are not listed.`),
      );
    const view = location.hash.match(/^#([\w-]+)/)?.[1];
    if (code.phone && view)
      box.append(
        make(
          'a',
          {
            className: 'beside',
            href: '/lab/variants/?' + new URLSearchParams({ view, set: 'files,commit' }),
            target: '_blank',
          },
          'See this screen before and after, side by side',
        ),
      );
    return box;
  }

  function facts() {
    const { source, counts, code } = space;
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
              'Last commit',
              link(
                source.commit.slice(0, 7),
                github && source.pushed !== false && `${github}/commit/${source.commit}`,
              ),
              code?.title ? ' · ' + code.title : '',
              make(
                'small',
                {},
                [
                  code?.time && ago(code.time),
                  source.pushed === false && 'not pushed yet',
                  code?.ahead && `${code.ahead} ahead`,
                  code?.behind && `${code.behind} behind`,
                ]
                  .filter(Boolean)
                  .join(' · '),
              ),
            ),
          ]
        : []),
      ...(code?.doing ? [row('Now', `Git is in the middle of ${code.doing}`)] : []),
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
#code-shown{margin:0 0 10px}
#code-shown[hidden],#code-bar[hidden]{display:none}
#code-bar{position:absolute;z-index:8;top:12px;left:calc((100% - var(--panel,0px))/2);transform:translateX(-50%);width:max-content;max-width:calc(100% - var(--panel,0px) - 24px);display:flex;align-items:center;gap:10px;padding:6px 6px 6px 14px;border-radius:12px;background:var(--surface);box-shadow:var(--pop);font-size:12.5px;cursor:auto}
#code-bar b{white-space:nowrap}
#code-bar span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--muted)}
#code-bar button{flex:none;min-height:30px;padding:0 11px;border-radius:7px;background:var(--fill);font-weight:550}
#workspace-changes h3{margin:16px 0 8px;font-size:13px;font-weight:650}
#workspace-changes ul{margin:0;padding:0;list-style:none;max-height:min(260px,34vh);overflow:auto;border-radius:12px;box-shadow:0 0 0 .5px var(--line)}
#workspace-changes li{display:flex;justify-content:space-between;gap:16px;padding:8px 12px}
#workspace-changes li+li{border-top:.5px solid var(--line)}
#workspace-changes li>:first-child{min-width:0;color:var(--ink);text-decoration:none}
#workspace-changes li>:last-child:not(:first-child){flex:none;text-align:right}
#workspace-changes b{font-weight:600}
#workspace-changes a:hover b{color:var(--tint)}
#workspace-facts small{display:block;font-size:11.5px;color:var(--muted);overflow-wrap:anywhere}
#workspace-changes [data-phone=behind] span:last-child,#workspace-changes [data-phone=behind] span:last-child small{color:var(--red)}
#workspace-changes .beside{display:inline-block;margin:12px 0 0;color:var(--tint);text-decoration:none}
#workspace-facts{max-height:calc(100dvh - 32px);overflow:auto;width:min(480px,calc(100vw - 32px));padding:20px;border:0;border-radius:14px;background:var(--surface);color:var(--ink);box-shadow:var(--pop)}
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
    // Below it, which code is on the phone. It is only there when the two differ.
    const shown = make('div', { id: 'code-shown', className: 'choice' });
    shown.setAttribute('role', 'group');
    shown.setAttribute('aria-label', 'Code on the phone');
    for (const [value, words] of [
      ['files', 'Your files'],
      ['commit', 'Last commit'],
    ])
      shown.append(
        make('button', { type: 'button', value, title: 'Switch (C)', onclick: () => show(value) }, words),
      );
    // And on the phone's own side, because an edit does not show there now.
    const bar = make('div', { id: 'code-bar' });
    bar.setAttribute('role', 'status');
    document.getElementById('lens').before(button, shown);
    document.getElementById('phone-bar').before(bar);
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
                (space.source.changes ? ' · ' + many(space.source.changes, 'change') : '') +
                (space.code?.behind ? ' · does not compile' : ''),
        ),
      );
      button.setAttribute('aria-label', 'Workspace ' + button.innerText.replace('\n', ', '));
      shown.hidden = showing === 'files' && !(space.code?.commit && space.code.phone);
      for (const choice of shown.children)
        choice.setAttribute('aria-pressed', String(choice.value === showing));
      bar.hidden = showing === 'files';
      if (!bar.hidden)
        bar.replaceChildren(
          make('b', {}, `Last commit ${hash()}`),
          make('span', {}, space.code?.title || ''),
          make('button', { type: 'button', onclick: () => show('files') }, 'Your files'),
        );
    };
    const refresh = async () => {
      const before = space.code || {};
      try {
        Object.assign(space, await (await fetch('/lab/workspace/about.json')).json());
      } catch {
        return;
      }
      redraw();
      if (panel.open) {
        panel.querySelector('dl')?.replaceWith(facts());
        const list = panel.querySelector('ul');
        const top = list?.scrollTop;
        panel.querySelector('#workspace-changes')?.replaceWith(changesList());
        if (top) panel.querySelector('ul')?.scrollTo(0, top);
      }
      const { state, commit, phone } = space.code || {};
      if (state === before.state && commit === before.commit) return tell({});
      if (showing === 'files') return tell({});
      if (!phone)
        return show('files', 'Everything on the phone is committed now. These are your files again.');
      if (commit === before.commit)
        tell({
          say: 'Your change is saved. The phone has the last commit.',
          label: 'Show your files',
          act: () => show('files'),
        });
      else tell({});
    };
    // One at a time, and once more for what came meanwhile.
    let reading, again;
    const follow = async () => {
      if (reading) return (again = true);
      reading = true;
      await refresh();
      reading = false;
      if (again) follow((again = false));
    };
    addEventListener('apppath-code-changed', follow);
    button.onclick = () => {
      panel.replaceChildren(
        make('h2', { id: 'workspace-name' }, space.name),
        facts(),
        changesList(),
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
      follow();
    };
    // Without an answer, because false would stop the link in it.
    panel.onclick = (event) => {
      if (event.target === panel) panel.close();
    };
    redraw();
    addEventListener('focus', follow);
    // The viewer may have measured before the bar was there.
    tell({});
  });
})();
