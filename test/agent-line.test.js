import assert from 'node:assert/strict';
import test from 'node:test';
import { createLine, titleOf, unknown } from '../scripts/apps/agent/line.js';

const pause = (ms) => new Promise((next) => setTimeout(next, ms));
const call = (id, name) => JSON.stringify({ id, method: 'tools/call', params: { name } });

test('tools take turns, everything else is answered at once', async () => {
  const sent = [];
  const line = createLine({
    send: ({ id }) => sent.push(id),
    answer: ({ method }) => (method === 'ping' ? {} : pause(30)),
  });
  line.take(call(1, 'tap'));
  line.take(call(2, 'tap'));
  line.take(JSON.stringify({ id: 3, method: 'ping' }));
  await line.end();
  assert.deepEqual(sent, [3, 1, 2]);
});

test('a cancelled request gets no answer, and one that waits lets the next go', async () => {
  const sent = [];
  const ran = [];
  const line = createLine({
    send: ({ id }) => sent.push(id),
    waits: (name) => name === 'wait',
    answer: async ({ params }) => {
      ran.push(params.name);
      if (params.name === 'wait') await pause(400);
    },
  });
  const cancel = (requestId) =>
    line.take(JSON.stringify({ method: 'notifications/cancelled', params: { requestId } }));
  const began = Date.now();
  line.take(call(1, 'wait'));
  line.take(call(2, 'never'));
  line.take(call(3, 'tap'));
  await pause(5);
  cancel(1);
  cancel(2);
  cancel(9);
  await line.end();
  assert.deepEqual([sent, ran], [[3], ['wait', 'tap']]);
  assert(Date.now() - began < 300);
});

test('the right name for a misspelled one', () => {
  assert.match(unknown('option', 'nmae', { name: 1, text: 1 }), /Did you mean name\?/);
  assert.match(unknown('option', 'viewId', { id: 1, scheme: 1 }), /Did you mean id\?/);
  assert.match(unknown('option', 'zzzz', { id: 1, scheme: 1 }), /There is id, scheme\./);
  assert.equal(titleOf('open_view'), 'Open view');
});
