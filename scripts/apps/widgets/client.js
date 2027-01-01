// The phone's side of the drawing worker. It starts with the first widget that needs it.
let worker;
let last = 0;
const waiting = new Map();
function fail(message) {
  worker?.terminate();
  worker = undefined;
  for (const { no } of waiting.values()) no(Error(message));
  waiting.clear();
}
function ask(request) {
  if (!worker) {
    worker = new Worker(new URL('../widgets/worker.js', location.href), { type: 'module' });
    worker.onmessage = ({ data: { id, answer, error } }) => {
      const { ok, no } = waiting.get(id) || {};
      waiting.delete(id);
      if (error) no?.(Error(error));
      else ok?.(answer);
    };
    worker.onerror = () => fail('Could not start drawing widgets.');
  }
  return new Promise((ok, no) => {
    waiting.set(++last, { ok, no });
    worker.postMessage({ id: last, ...request });
  });
}

// The same question has the same answer, and one that failed is asked again. A collection
// that changes brings new questions, so the oldest pictures go.
const answers = new Map();
const most = 150;
export function draws(request) {
  const key = JSON.stringify(request);
  if (!answers.has(key)) {
    const answer = ask(request).then(({ image, ...rest }) => ({ ...rest, src: URL.createObjectURL(image) }));
    answers.set(key, answer);
    answer.catch(() => answers.delete(key));
    if (answers.size > most) {
      const [[old, gone]] = answers;
      answers.delete(old);
      gone.then(
        ({ src }) => URL.revokeObjectURL(src),
        () => {},
      );
    }
  }
  return answers.get(key);
}
let list;
export const listWidgets = () =>
  (list ||= ask({ ask: 'list' }).catch((error) => {
    list = undefined;
    throw error;
  }));
export const choicesOf = (request) => ask({ ask: 'choices', ...request });
