// How messages come in: what touches the phone waits its turn, because there is
// one phone. Everything else is answered at once.

// The right name for a misspelled one.
function near(word, names) {
  const plain = (name) => name.toLowerCase().replaceAll(/[^a-z0-9]/g, '');
  const far = (a, b) => {
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const next = [i];
      for (let j = 1; j <= b.length; j++)
        next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1]));
      row = next;
    }
    return row[b.length];
  };
  const wanted = plain(word);
  const [best] = names
    .map((name) => [name, plain(name)])
    .map(([name, one]) => [name, one.includes(wanted) || wanted.includes(one) ? 1 : far(wanted, one)])
    .sort((a, b) => a[1] - b[1]);
  return best && best[1] <= Math.max(1, Math.round(wanted.length / 2)) ? best[0] : undefined;
}
export function unknown(kind, word, known) {
  const names = Object.keys(known);
  const right = near(String(word), names);
  return (
    `There is no ${kind} “${word}”.` +
    (right ? ` Did you mean ${right}?` : names.length ? ` There is ${names.join(', ')}.` : '')
  );
}
export const titleOf = (name) => name[0].toUpperCase() + name.slice(1).replaceAll('_', ' ');

export function createLine({ answer, send, waits = () => false }) {
  let queue = Promise.resolve();
  const cancelled = new Map();
  const reply = async (request, stopped) => {
    let message;
    try {
      message = { result: await answer(request, stopped) };
    } catch (error) {
      message = { error: { code: error.code || -32603, message: error.message } };
    }
    if (!stopped()) send({ id: request.id, ...message });
  };
  function take(text) {
    if (!text.trim()) return;
    let request;
    try {
      request = JSON.parse(text);
    } catch {
      return send({ id: null, error: { code: -32700, message: 'This is not JSON' } });
    }
    // A cancelled request gets no answer. Its action is not cut in the middle,
    // but what only waits stops.
    if (request?.method === 'notifications/cancelled') return cancelled.get(request.params?.requestId)?.();
    if (request?.id === undefined || request.id === null) return;
    let stop;
    let over = false;
    const stopping = new Promise((done) => (stop = done));
    cancelled.set(request.id, () => {
      over = true;
      stop();
    });
    const stopped = () => over;
    const done = () => cancelled.delete(request.id);
    if (request.method !== 'tools/call') return reply(request, stopped).then(done);
    queue = queue.then(async () => {
      if (over) return done();
      const work = reply(request, stopped);
      await (waits(request.params?.name) ? Promise.race([work, stopping]) : work);
      done();
    });
  }
  return { take, end: () => queue };
}
