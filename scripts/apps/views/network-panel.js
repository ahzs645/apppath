// What the app asks of other servers, as a list that can be filtered. An opened
// request has its times, headers and the start of what was sent and answered.
// The phone hides keys and passwords before any of it gets here.
import { maskUrl } from '../run/mask.js';

const names = {
  asked: 'Request headers',
  answered: 'Response headers',
};
export const didFail = ({ failed, status }) => !!failed || status >= 400;
/** Do these words stand anywhere in the request? A minus leaves a word out. */
export function matches(request, words, errors = false) {
  if (errors && !didFail(request)) return false;
  const { method, url, status = '', failed = '', type, source } = request;
  const text = [method, url, status, failed, type, source].join(' ').toLowerCase();
  return words
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((word) =>
      word.length > 1 && word[0] === '-' ? !text.includes(word.slice(1)) : text.includes(word),
    );
}

const quoted = (text) => "'" + String(text).replaceAll("'", "'\\''") + "'";
/** The request for a terminal. What was hidden stays hidden there. */
export const curlOf = ({ method, url, asked = {}, sent }) =>
  [
    'curl ' + (method === 'GET' ? '' : `-X ${method} `) + quoted(maskUrl(url)),
    ...Object.entries(asked).map(([name, value]) => '-H ' + quoted(name + ': ' + value)),
    ...(sent === undefined ? [] : ['--data-raw ' + quoted(sent)]),
  ].join(' \\\n  ');

/** JSON on lines of its own. Anything else as it came. */
export function readable(text) {
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}
const bytes = (size) =>
  size >= 1e6 ? (size / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(size / 1024)) + ' KB';

export function createNetworkPanel({ list, filter, errors, count, empty, copy, make }) {
  const open = new Set();
  let rows = [];
  const part = (title, ...content) => make('section', {}, make('h4', { textContent: title }), ...content);
  const pairs = (values) =>
    make(
      'dl',
      {},
      ...Object.entries(values).map(([name, value]) =>
        make('div', {}, make('dt', { textContent: name }), make('dd', { textContent: value })),
      ),
    );
  const text = (value, cut) =>
    make('pre', { tabIndex: 0, textContent: readable(value) + (cut ? '\n… (only the start)' : '') });
  function details(request) {
    const { url, method, type, source, started, ms, whole, size, sent, sentLength, sentOther, body, cut } =
      request;
    const button = make('button', { type: 'button', textContent: 'Copy as cURL' });
    button.onclick = () => copy(curlOf(request), 'cURL copied');
    const times = {
      Asked: new Date(started).toLocaleTimeString() + `, with ${type} by the ${source}`,
      ...(ms !== undefined && {
        [didFail(request) && request.failed ? 'Ended' : 'Answered']: `after ${ms} ms`,
      }),
      ...(whole !== undefined && { 'All here': `after ${whole} ms` }),
      ...(size && { Size: bytes(size) }),
    };
    return [
      make('p', { className: 'address', textContent: method + ' ' + url }),
      pairs(times),
      ...Object.entries(names)
        .filter(([key]) => Object.keys(request[key] || {}).length)
        .map(([key, title]) => part(title, pairs(request[key]))),
      ...(sent ? [part('Sent', text(sent, sentLength > sent.length))] : []),
      ...(sentOther ? [part('Sent', make('p', { textContent: 'A file or other data' }))] : []),
      ...(body ? [part('Answer', text(body, cut))] : []),
      button,
    ];
  }
  // Rows are kept, so that a new request does not move what you read or select.
  const drawn = new Map();
  function rowOf(request) {
    const { id, url, status, failed, ms, size, method } = request;
    const mark = [status, failed, ms, request.whole].join();
    const old = drawn.get(id);
    if (old?.mark === mark) return old.el;
    const { hostname, pathname } = new URL(url);
    const facts = [failed || status || 'waiting', ms !== undefined && ms + ' ms', size && bytes(size)];
    const el = old?.el || make('details');
    const head = make(
      'summary',
      {},
      make('b', { textContent: pathname.split('/').filter(Boolean).at(-1) || '/' }),
      make('small', { textContent: (method === 'GET' ? '' : method + ' ') + hostname }),
      make('i', { textContent: facts.filter(Boolean).join(' · ') }),
    );
    el.toggleAttribute('data-failed', didFail(request));
    el.replaceChildren(head, ...(open.has(id) ? details(request) : []));
    el.open = open.has(id);
    el.ontoggle = () => {
      if (el.open === open.has(id)) return;
      if (el.open) {
        open.add(id);
        el.append(...details(request));
      } else {
        open.delete(id);
        el.replaceChildren(el.firstChild);
      }
    };
    drawn.set(id, { mark, el });
    return el;
  }
  function draw(next = rows) {
    rows = next;
    const failed = rows.filter(didFail).length;
    const some = rows.filter((request) => matches(request, filter.value, errors.checked));
    count.textContent =
      (some.length < rows.length ? some.length + ' of ' : '') +
      rows.length +
      (rows.length === 1 ? ' request' : ' requests') +
      (failed ? ', ' + failed + ' failed' : '');
    empty.hidden = !!some.length;
    empty.textContent = rows.length
      ? 'No request fits this.'
      : 'The app has not asked other servers for anything.';
    const ids = new Set(rows.map(({ id }) => id));
    for (const id of drawn.keys()) if (!ids.has(id)) drawn.delete(id);
    const shown = some.slice(-150).reverse().map(rowOf);
    if (shown.length !== list.childElementCount || shown.some((el, i) => el !== list.children[i]))
      list.replaceChildren(...shown);
  }
  filter.oninput = errors.onchange = () => draw();
  draw([]);
  return {
    draw,
    /** Another phone: nothing of the last one stays open. */
    clear() {
      open.clear();
      drawn.clear();
      draw([]);
    },
  };
}
