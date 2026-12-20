import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { validateJourney } from 'ui-journey-review';
import { validateSpec } from '../src/capture.js';
import { listReviews, makeReview, portable } from '../src/reviews.js';
import { getRuntime, validateAction } from '../src/runtimes/index.js';

const flow = JSON.parse(await readFile('examples/daylight.json'));
test('example captures have verified assets, platform and branch connections', async () => {
  const entries = (await listReviews()).filter((r) => r.dir.startsWith('examples'));
  assert.deepEqual(entries.map((r) => r.meta.platform).sort(), ['android', 'ios']);
  for (const review of entries) {
    const { doc, images } = portable(review);
    assert.equal(doc.graph.nodes.length, 3);
    assert.equal(doc.branches[0].from, doc.graph.nodes[0].id);
    for (const screen of Object.values(doc.screens)) {
      const { light, dark } = screen.variants;
      assert.ok(light.height > light.width);
      assert.equal(light.provenance.runtime, 'Web Sim');
      assert.equal(light.src, dark.src);
      assert.ok(images[light.src].startsWith('data:image/png;base64,'));
    }
  }
});

test('invalid routes and actions fail validation', () => {
  validateSpec(flow);
  assert.throws(() => validateSpec({ ...flow, platform: 'desktop' }));
  assert.throws(() => validateSpec({ ...flow, steps: [flow.steps[1]] }), /Branches/);
  assert.throws(() => validateSpec({ ...flow, steps: [...flow.steps, flow.steps[0]] }), /duplicate/);
  assert.throws(() => validateAction({ type: 'tap', x: -1, y: 0.5 }));
  assert.throws(() => validateAction({ type: 'swipe', x: 0, y: 0, toX: 2, toY: 0 }));
  assert.throws(() => getRuntime('constructor'));
  assert.deepEqual(validateAction({ type: 'tap', x: 0, y: 1, session: 'other' }), {
    type: 'tap',
    x: 0,
    y: 1,
  });
});

test('the saved graph contains no scripted input or machine paths', async () => {
  const spec = {
    ...flow,
    runtime: 'Example',
    device: 'Test',
    branches: [],
    steps: [{ id: 'message', title: 'Account', action: { type: 'text', text: 'sensitive' } }],
  };
  const bytes = await readFile('examples/focus/assets/timer.png');
  const review = await makeReview({ spec, frames: new Map([['message', { bytes, date: '2026-01-01' }]]) });
  assert.deepEqual(portable(review).doc.branches, []);
  const serialized = JSON.stringify(portable(review));
  assert.ok(!serialized.includes('sensitive') && !serialized.includes('.runtimes'));
  await validateJourney(review.doc, { checkFiles: false });
});

test('Zoes uses its token prefix and the intended booted platform', async (t) => {
  const actions = [];
  const server = createServer(async (req, res) => {
    if (req.url === '/token/api/devices')
      return res.end(
        JSON.stringify({
          devices: [
            { id: 'a', name: 'Android', platform: 'android', booted: true },
            { id: 'b', name: 'iPhone', platform: 'ios', booted: true },
          ],
        }),
      );
    if (req.url === '/token/api/devices/b/screenshot') return res.end('frame');
    if (req.url === '/token/api/devices/b/input') {
      let raw = '';
      for await (const chunk of req) raw += chunk;
      actions.push(JSON.parse(raw));
      return res.end('{}');
    }
    res.writeHead(404).end();
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const original = process.env.ZOES_URL;
  t.after(() => {
    server.close();
    if (original) process.env.ZOES_URL = original;
    else delete process.env.ZOES_URL;
  });
  process.env.ZOES_URL = 'http://127.0.0.1:' + server.address().port + '/token/';
  const engine = getRuntime('zoes');
  await assert.rejects(engine.open({ platform: 'android', device: 'b' }), /Select one/);
  const session = await engine.open({ platform: 'ios', device: 'b' });
  assert.equal(session.device, 'iPhone');
  await session.perform({ type: 'tap', x: 0.3, y: 0.4 });
  assert.deepEqual(
    actions.map((a) => a.phase),
    ['down', 'up'],
  );
  assert.equal((await session.frame()).toString(), 'frame');
  await session.close();
});
