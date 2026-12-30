import assert from 'node:assert/strict';
import test from 'node:test';
import { createCallLog, sayCall } from '../scripts/apps/agent/say.js';
import { stateOf } from '../scripts/apps/views/agent-panel.js';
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

test('a person reads each call in a few words, without what was typed', () => {
  assert.equal(sayCall('tap', { name: 'Search' }), 'Tap “Search”');
  assert.equal(sayCall('tap', { x: 20.4, y: 300 }), 'Tap x 20, y 300');
  assert.equal(sayCall('drag', { from: [1, 2], to: [3, 4] }), 'Drag from 1, 2, to 3, 4');
  assert.equal(sayCall('type_text', { text: 'secret', field: 'Name' }), 'Type in “Name”');
  assert(!sayCall('add_link', { text: 'secret' }).includes('secret'));
  assert.equal(sayCall('status'), 'Status');
});

test('the list of calls keeps the last ones, and says how each ended', () => {
  let time = 1000,
    told = 0;
  const log = createCallLog(() => told++, { most: 2, now: () => time });
  log.begin('status')();
  const done = log.begin('tap', { name: 'A' });
  assert.equal(stateOf({ log: log.calls }, 1500).phase, 'works');
  time = 1400;
  done('Nothing is called A');
  assert.deepEqual(log.calls.at(-1), {
    n: 2,
    tool: 'tap',
    words: 'Tap “A”',
    time: 1000,
    ms: 400,
    problem: 'Nothing is called A',
  });
  log.begin('status')();
  assert.deepEqual(
    log.calls.map(({ n }) => n),
    [2, 3],
  );
  assert.equal(told, 6);
  assert.equal(stateOf({ log: log.calls }, 1500).phase, 'rests');
  assert.equal(stateOf({ log: log.calls, question: { id: 'a' } }, 1500).phase, 'asks');
  assert.equal(stateOf(undefined).phase, 'none');
});
