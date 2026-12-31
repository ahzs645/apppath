// Lists what the app asks other servers for, and can cut it off. The app's own
// files stand for an installed app, so they are neither listed nor blocked.
import { maskHeaders, maskText } from '../run/mask.js';

const limit = 500;

// Also runs inside the app's workers as text. Keep it free of outside names.
function watchRequests(scope, { site, offline, slow }, report) {
  const state = { offline, slow };
  // A weak signal, where each answer takes this much longer.
  const wait = 1500;
  // Enough of a text to see what it says.
  const most = 20000;
  // Taken now, because slow animations change the app's own clock.
  const { setTimeout, clearTimeout, Date } = scope;
  const now = Date.now;
  let last = 0;
  const listOf = (headers) => {
    try {
      return Object.fromEntries(new scope.Headers(headers || {}));
    } catch {
      return {};
    }
  };
  const isText = (type) => /^text\/|json|xml|javascript|x-www-form-urlencoded/i.test(type || '');
  // What the app sends, when that is text.
  const sent = (body) => {
    if (body === null || body === undefined) return {};
    const text =
      typeof body === 'string' ? body : body instanceof scope.URLSearchParams ? String(body) : undefined;
    return text === undefined ? { sentOther: true } : { sent: text.slice(0, most), sentLength: text.length };
  };
  const linesOf = (text) =>
    Object.fromEntries(
      String(text || '')
        .split(/\r?\n/)
        .filter((line) => line.includes(':'))
        .map((line) => [
          line.slice(0, line.indexOf(':')).toLowerCase(),
          line.slice(line.indexOf(':') + 1).trim(),
        ]),
    );
  // Reads the start of a copy, so that the app gets its answer as before.
  async function readStart(response) {
    const reader = response.clone().body.getReader();
    const decoder = new TextDecoder();
    let text = '',
      whole = false;
    try {
      while (text.length < most) {
        const { done, value } = await reader.read();
        if (done) {
          whole = true;
          break;
        }
        text += decoder.decode(value, { stream: true });
      }
    } finally {
      reader.cancel().catch(() => {});
    }
    return { body: text.slice(0, most), cut: !whole || text.length > most };
  }
  const outside = (value) => {
    try {
      const url = new URL(value, scope.document?.baseURI ?? scope.location.href);
      return /^https?:$/.test(url.protocol) && !url.href.startsWith(site) && url.href;
    } catch {
      return false;
    }
  };
  const begin = (url, method, type, more) => {
    const id = ++last,
      started = now.call(Date);
    report({ id, url, method, type, started, ...more });
    let done = false;
    const end = (result) => {
      if (done) return;
      done = true;
      report({ id, ms: now.call(Date) - started, ...result });
    };
    // What comes after the answer: its text, and when that was all here.
    end.later = (result) => report({ id, whole: now.call(Date) - started, ...result });
    return end;
  };
  const fetch = scope.fetch;
  if (fetch)
    scope.fetch = function (input, init) {
      const url = outside(typeof input === 'object' && 'url' in input ? input.url : input);
      if (!url) return fetch.call(scope, input, init);
      const end = begin(url, (init?.method || input.method || 'GET').toUpperCase(), 'fetch', {
        asked: listOf(init?.headers || input.headers),
        ...sent(init?.body),
      });
      if (state.offline) {
        end({ failed: 'offline' });
        return Promise.reject(new TypeError('Failed to fetch'));
      }
      const answer = state.slow
        ? new Promise((go) => setTimeout(go, wait)).then(() => fetch.call(scope, input, init))
        : fetch.call(scope, input, init);
      return answer.then(
        (response) => {
          const size = Number(response.headers.get('content-length'));
          end({ status: response.status, ...(size && { size }), answered: listOf(response.headers) });
          if (response.body && isText(response.headers.get('content-type')))
            readStart(response).then(end.later, () => {});
          return response;
        },
        (error) => {
          end({ failed: error?.name === 'AbortError' ? 'cancelled' : 'no answer' });
          throw error;
        },
      );
    };
  const Request = scope.XMLHttpRequest;
  if (Request) {
    const { open, send, abort, setRequestHeader } = Request.prototype;
    const asked = new WeakMap(),
      opened = new WeakMap(),
      waiting = new WeakMap();
    Request.prototype.abort = function () {
      clearTimeout(waiting.get(this));
      return abort.call(this);
    };
    Request.prototype.open = function (method, url, ...rest) {
      opened.set(this, [outside(url), String(method).toUpperCase()]);
      asked.set(this, {});
      return open.call(this, method, url, ...rest);
    };
    Request.prototype.setRequestHeader = function (name, value) {
      setRequestHeader.call(this, name, value);
      const all = asked.get(this);
      if (all) all[String(name).toLowerCase()] = String(value);
    };
    Request.prototype.send = function (body) {
      const [url, method] = opened.get(this) || [];
      if (!url) return send.call(this, body);
      const end = begin(url, method, 'xhr', { asked: { ...asked.get(this) }, ...sent(body) });
      if (state.offline) {
        end({ failed: 'offline' });
        setTimeout(() => {
          for (const type of ['error', 'loadend']) this.dispatchEvent(new scope.ProgressEvent(type));
        });
        return;
      }
      this.addEventListener('load', () => {
        const answered = linesOf(this.getAllResponseHeaders());
        const size = Number(answered['content-length']);
        end({ status: this.status, ...(size && { size }), answered });
        if (!isText(answered['content-type'])) return;
        let text;
        if (this.responseType === '' || this.responseType === 'text') text = this.responseText;
        else if (this.responseType === 'json') text = JSON.stringify(this.response);
        if (text !== undefined) end.later({ body: text.slice(0, most), cut: text.length > most });
      });
      this.addEventListener('error', () => end({ failed: 'no answer' }));
      this.addEventListener('abort', () => end({ failed: 'cancelled' }));
      this.addEventListener('timeout', () => end({ failed: 'timed out' }));
      if (!state.slow) return send.call(this, body);
      waiting.set(
        this,
        setTimeout(() => send.call(this, body), wait),
      );
    };
  }
  const Picture = scope.HTMLImageElement;
  if (Picture) {
    const source = Object.getOwnPropertyDescriptor(Picture.prototype, 'src');
    const { setAttribute } = scope.Element.prototype;
    const load = (image, value, assign) => {
      const url = value && outside(value);
      if (!url) return assign(value);
      const end = begin(url, 'GET', 'image');
      image.addEventListener('load', () => end({ status: 200 }), { once: true });
      image.addEventListener('error', () => end({ failed: state.offline ? 'offline' : 'no answer' }), {
        once: true,
      });
      const show = () => assign(state.offline ? 'data:image/png;base64,AA==' : value);
      if (state.slow && !state.offline) setTimeout(show, wait);
      else show();
    };
    Object.defineProperty(Picture.prototype, 'src', {
      ...source,
      set(value) {
        load(this, value, (next) => source.set.call(this, next));
      },
    });
    Picture.prototype.setAttribute = function (name, value) {
      if (String(name).toLowerCase() !== 'src') return setAttribute.call(this, name, value);
      load(this, value, (next) => setAttribute.call(this, name, next));
    };
  }
  const online = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(scope.navigator), 'onLine');
  if (online)
    Object.defineProperty(scope.navigator, 'onLine', {
      configurable: true,
      get: () => !state.offline && online.get.call(scope.navigator),
    });
  return ({ offline, slow }) => {
    state.slow = slow;
    if (state.offline === offline) return;
    state.offline = offline;
    scope.dispatchEvent(new Event(offline ? 'offline' : 'online'));
  };
}

export function installNetwork(view, { offline = false, slow = false } = {}) {
  // Two levels up from lab/pgmaps-uikit/, so every file of the site.
  const site = new URL('../../', view.location.href).href;
  const rows = [],
    index = new Map(),
    listeners = new Set(),
    switches = [];
  let queued = false;
  const changed = () => {
    if (queued) return;
    queued = true;
    setTimeout(() => {
      queued = false;
      for (const listener of [...listeners]) listener(rows);
    }, 100);
  };
  // Keys and passwords are taken out before anything is kept.
  const safe = (event) => {
    const next = { ...event };
    for (const name of ['asked', 'answered']) if (next[name]) next[name] = maskHeaders(next[name]);
    for (const name of ['sent', 'body']) if (next[name]) next[name] = maskText(next[name]);
    return next;
  };
  const { setTimeout } = view;
  const reporter = (source) => (event) => {
    event = safe(event);
    const key = source + ' ' + event.id;
    if (event.url) {
      const row = { ...event, id: key, source };
      rows.push(row);
      index.set(key, row);
      if (rows.length > limit) index.delete(rows.shift().id);
    } else if (index.has(key)) Object.assign(index.get(key), event, { id: key });
    changed();
  };
  const adopt = (target, name = 'widget') =>
    switches.push(watchRequests(target, { site, offline, slow }, reporter(name + (switches.length || ''))));
  adopt(view, 'app');

  // MapLibre and the app's own readers fetch from workers made of a blob. Put
  // the same watch in front of their code. It talks over a private channel.
  const { Worker: NativeWorker, URL: NativeURL, BroadcastChannel: Channel } = view;
  if (NativeWorker && Channel) {
    const name = 'apppath-network-' + crypto.randomUUID();
    const channel = new Channel(name);
    channel.onmessage = ({ data }) => data.report && reporter(data.source)(data.report);
    switches.push((next) => channel.postMessage(next));
    const blobs = new Map();
    const { createObjectURL, revokeObjectURL } = NativeURL;
    NativeURL.createObjectURL = (blob) => {
      const url = createObjectURL.call(NativeURL, blob);
      if (/javascript/.test(blob?.type)) blobs.set(url, blob);
      return url;
    };
    NativeURL.revokeObjectURL = (url) => {
      blobs.delete(String(url));
      revokeObjectURL.call(NativeURL, url);
    };
    let workers = 0;
    view.Worker = class Worker extends NativeWorker {
      constructor(url, options) {
        const blob = blobs.get(String(url));
        if (!blob) return new NativeWorker(url, options);
        const source = 'worker ' + ++workers;
        const start = `(()=>{const channel=new BroadcastChannel(${JSON.stringify(name)});
const set=(${watchRequests})(self,${JSON.stringify({ site, offline, slow })},report=>channel.postMessage({report,source:${JSON.stringify(source)}}));
channel.onmessage=({data})=>{if('offline' in data)set(data)}})();\n`;
        const wrapped = createObjectURL.call(NativeURL, new Blob([start, blob], { type: 'text/javascript' }));
        super(wrapped, options);
        // The browser has read the address by now, as it would the app's own.
        revokeObjectURL.call(NativeURL, wrapped);
      }
    };
  }
  let noted = 0;
  return {
    adopt,
    /** A request of an app that does not go through the browser. */
    note: (request) => reporter('app')({ id: 'n' + ++noted, started: Date.now(), ...request }),
    rows: () => rows,
    clear() {
      rows.length = 0;
      index.clear();
      changed();
    },
    set(next) {
      ({ offline, slow } = next);
      for (const change of switches) change({ offline, slow });
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
