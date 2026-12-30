// A run: what was done on the phone, step by step, and what the app showed,
// asked for, said and stored at each. RUNS.md describes the form. The agent
// server, the view browser and the page for runs all use this file.
import { maskHeaders, maskText, maskUrl, maskValue } from './mask.js';

export const format = 'apppath-run-1';
export const limits = {
  steps: 300,
  words: 200,
  requests: 150,
  messages: 80,
  stored: 80,
  checks: 60,
  notes: 20,
};
export const isId = (id) => typeof id === 'string' && /^[a-z0-9][a-z0-9-]{7,47}$/.test(id);
export const isPicture = (name) => typeof name === 'string' && /^[a-z0-9]{8,24}\.webp$/.test(name);
export const newId = (time = Date.now()) =>
  new Date(time).toISOString().slice(0, 19).replace('T', '-').replaceAll(':', '') +
  '-' +
  Array.from(crypto.getRandomValues(new Uint8Array(3)), (n) => n.toString(16).padStart(2, '0')).join('');

// The same picture has the same name, so that it is kept once.
export function pictureName(bytes) {
  let a = 0xdeadbeef,
    b = 0x41c6ce57;
  for (const byte of bytes) {
    a = Math.imul(a ^ byte, 2654435761);
    b = Math.imul(b ^ byte, 1597334677);
  }
  const part = (n) => (n >>> 0).toString(16).padStart(8, '0');
  return part(a) + part(b) + bytes.length.toString(16) + '.webp';
}

export const failures = (run) => run.steps.flatMap(({ ok }, i) => (ok ? [] : [i]));

// A run can come from a file that someone else made. Only what a run can hold
// is kept, and secrets are taken out once more.
const string = (value, most) => (typeof value === 'string' ? value.slice(0, most) : '');
const number = (value, low = 0, high = 1e13) =>
  Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : undefined;
const time = (value) => {
  const at = typeof value === 'string' ? Date.parse(value) : Number.NaN;
  return Number.isFinite(at) ? new Date(at).toISOString() : undefined;
};
const list = (value, most) =>
  (Array.isArray(value) ? value : []).filter((item) => item && typeof item === 'object').slice(0, most);
const object = (value) => (value && typeof value === 'object' && !Array.isArray(value) ? value : undefined);
// Without the parts that have no value.
const slim = (value) =>
  Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined && item !== ''));
const row = (value, size) => {
  if (!Array.isArray(value)) return undefined;
  const all = value.slice(0, size).map((n) => number(n, -1e5, 1e5));
  return all.length === size && !all.includes(undefined) ? all : undefined;
};
// The app's code in words: the repository, the branch and the commit.
export const sayCode = ({ repo, branch, commit, changed } = {}, short) =>
  commit
    ? [
        [repo, branch && 'branch ' + branch].filter(Boolean).join(', '),
        'at ' + (short ? commit.slice(0, 7) : commit),
        changed && 'with changes that are not committed',
      ]
        .filter(Boolean)
        .join(' ')
    : '';
const facts = (value) => {
  const all = object(value);
  return (
    all &&
    Object.fromEntries(
      Object.entries(all)
        .filter(([, item]) => ['string', 'number', 'boolean'].includes(typeof item))
        .slice(0, 40)
        .map(([key, item]) => [key.slice(0, 40), typeof item === 'string' ? item.slice(0, 300) : item]),
    )
  );
};

export const cleanRequest = (item) =>
  slim({
    method: string(item.method, 12) || 'GET',
    url: maskUrl(string(item.url, 2000)),
    type: string(item.type, 20),
    from: string(item.from, 40),
    at: time(item.at),
    ms: number(item.ms),
    status: number(item.status, 0, 999),
    failed: string(item.failed, 60),
    size: number(item.size),
    asked: object(item.asked) && maskHeaders(facts(item.asked)),
    answered: object(item.answered) && maskHeaders(facts(item.answered)),
  });
export const cleanMessage = (item) => ({
  kind: ['error', 'warning', 'info'].includes(item.kind) ? item.kind : 'info',
  text: maskText(string(item.text, 1500)),
  at: time(item.at) || '',
});
export const cleanStored = (item) =>
  slim({
    kind: ['added', 'changed', 'removed'].includes(item.kind) ? item.kind : 'changed',
    area: string(item.area, 40),
    name: maskText(string(item.name, 200)),
    before: typeof item.before === 'string' ? maskValue(item.name, item.before).slice(0, 300) : undefined,
    after: typeof item.after === 'string' ? maskValue(item.name, item.after).slice(0, 300) : undefined,
  });
const cleanScreen = (item) =>
  slim({
    at: time(item.at),
    size: row(item.size, 2),
    corner: number(item.corner, 0, 50),
    picture: isPicture(item.picture) ? item.picture : undefined,
    words: list(item.words, limits.words)
      .map((line) => [...(row(line, 4) || [0, 0, 0, 0]), maskText(string(line[4], 240))])
      .filter((line) => line[4]),
  });

export function cleanRun(value) {
  if (object(value)?.format !== format) throw Error('This is not a run from AppPath.');
  if (!isId(value.id)) throw Error('This run has no usable name.');
  const screens = list(value.screens, 2 * limits.steps).map(cleanScreen);
  const which = (n) => (Number.isInteger(n) && screens[n] ? n : undefined);
  const pictures = object(value.pictures);
  return slim({
    format,
    id: value.id,
    by: value.by === 'agent' ? 'agent' : 'replay',
    app: string(value.app, 40),
    view: string(value.view, 120),
    title: string(value.title, 200),
    settings: facts(value.settings) || {},
    phone: string(value.phone, 300),
    site: facts(value.site),
    source: facts(value.source),
    address: string(value.address, 9000),
    startedAt: time(value.startedAt) || new Date(0).toISOString(),
    endedAt: time(value.endedAt),
    notes: (Array.isArray(value.notes) ? value.notes : [])
      .slice(0, limits.notes)
      .map((note) => string(note, 300)),
    steps: list(value.steps, limits.steps).map((item) =>
      slim({
        step: object(item.step) || {},
        say: maskText(string(item.say, 400)) || 'A step',
        how: maskText(string(item.how, 1200)),
        ok: item.ok === true,
        problem: maskText(string(item.problem, 1500)),
        startedAt: time(item.startedAt) || new Date(0).toISOString(),
        endedAt: time(item.endedAt),
        before: which(item.before),
        after: which(item.after),
        press:
          object(item.press) &&
          slim({ at: row(item.press.at, 2), box: row(item.press.box, 4), to: row(item.press.to, 2) }),
        requests: list(item.requests, limits.requests).map(cleanRequest),
        messages: list(item.messages, limits.messages).map(cleanMessage),
        stored: list(item.stored, limits.stored).map(cleanStored),
      }),
    ),
    checks: list(value.checks, limits.checks).map((item) => ({
      kind: string(item.kind, 40),
      after: number(item.after, 0, limits.steps) || 0,
      found: number(item.found, 0, 1e4) || 0,
      lines: (Array.isArray(item.lines) ? item.lines : [])
        .slice(0, 12)
        .map((line) => maskText(string(line, 300))),
    })),
    screens,
    pictures:
      pictures &&
      Object.fromEntries(
        Object.entries(pictures).filter(
          ([name, data]) =>
            isPicture(name) &&
            typeof data === 'string' &&
            /^data:image\/webp;base64,[\w+/=]*$/.test(data) &&
            data.length < 4e6,
        ),
      ),
  });
}
