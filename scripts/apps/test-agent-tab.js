// The Agent tab: a person has the viewer open while an agent works, sees what
// it does and answers what it asks.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { chromium } from 'playwright-core';
import { chromePath } from '../../src/runtimes/web.js';

const port = Number(process.env.AGENT_TAB_PORT || 4695);
const base = `http://127.0.0.1:${port}/`;
const runs = mkdtempSync(join(tmpdir(), 'runs-'));
const server = spawn('node', ['scripts/apps/hot/server.js', '--port', String(port), '--app', 'tcger'], {
  stdio: ['ignore', 'pipe', 'inherit'],
});
let log = '';
await new Promise((ready, fail) => {
  server.stdout.on('data', (text) => (log += text).includes('Control-C') && ready());
  server.on('exit', () => fail(Error('The hot reload server stopped')));
});
const agent = spawn(process.execPath, ['scripts/apps/agent/server.js'], {
  stdio: ['pipe', 'pipe', 'inherit'],
  env: { ...process.env, APPPATH_URL: base, APPPATH_RUNS: runs },
});
const waiting = new Map();
createInterface({ input: agent.stdout }).on('line', (line) => {
  const message = JSON.parse(line);
  waiting.get(message.id)?.(message);
});
let last = 0;
const use = async (name, args = {}) => {
  const { result } = await new Promise((done) => {
    waiting.set(++last, done);
    agent.stdin.write(
      JSON.stringify({
        jsonrpc: '2.0',
        id: last,
        method: 'tools/call',
        params: { name, arguments: args },
      }) + '\n',
    );
  });
  return {
    failed: !!result.isError,
    text: result.content.map((part) => part.text || '').join('\n'),
    kinds: result.content.map((part) => part.type),
  };
};
// Another site's page, whose address the browser gives.
const put = (headers, body) =>
  new Promise((done, fail) => {
    const asked = request(base + 'lab/hot/answer', { method: 'PUT', headers }, (response) => {
      response.resume();
      done(response.statusCode);
    });
    asked.on('error', fail);
    asked.end(JSON.stringify(body));
  });

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ['--enable-unsafe-swiftshader', '--mute-audio'],
});
try {
  assert.match((await use('ask_person', { question: 'Is somebody there?' })).text, /Nobody has AppPath open/);
  const page = await browser.newPage({ viewport: { width: 1300, height: 850 } });
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(base + 'AppPath-Views.html#uikit-home');
  await page.locator('#state[data-phase=ready]').waitFor();
  await page.locator('#tab-agent').click();
  const calls = page.locator('#agent-calls li');

  await use('list_views', { search: 'dashboard' });
  await calls.filter({ hasText: 'List views search dashboard' }).waitFor();
  assert(await page.locator('#agent-watch').isHidden(), 'There is no phone to watch yet');
  await use('tap', { name: 'Nothing' });
  await calls.filter({ hasText: 'Tap “Nothing”' }).locator('p', { hasText: 'Open a view first' }).waitFor();
  // What is typed is not shown.
  await use('type_text', { text: 'my password', field: 'Name' });
  await calls.filter({ hasText: 'Type in “Name”' }).waitFor();
  assert(!(await page.locator('#panel-agent').innerText()).includes('my password'));

  // A choice.
  await page.locator('#tab-details').click();
  const asked = use('ask_person', { question: 'Which one?', choices: ['The blue one', 'The red one'] });
  await page.locator('#tab-agent[data-asks]').waitFor();
  await page.getByRole('button', { name: 'Answer', exact: true }).click();
  if (process.env.SCREENSHOTS) await page.screenshot({ path: process.env.SCREENSHOTS + '/agent-tab.png' });
  await page.getByRole('button', { name: 'The red one' }).click();
  assert.equal((await asked).text, 'The person answered: The red one');
  await page.locator('#tab-agent:not([data-asks])').waitFor();
  assert(await page.locator('#agent-question').isHidden());

  // An answer in words, after the agent went on. It gets it with its next step.
  assert.match((await use('ask_person', { question: 'Why?', seconds: 5 })).text, /No answer yet/);
  const field = page.getByLabel('Your answer');
  await field.fill('Because it is larger');
  await use('list_views', { search: 'x' });
  assert.equal(await field.inputValue(), 'Because it is larger', 'What you write stays');
  await page.getByRole('button', { name: 'Send' }).click();
  await page.waitForFunction(() => document.querySelector('#agent-question').hidden);
  assert.match(
    (await use('list_views', { search: 'x' })).text,
    /The person answered “Why\?”: Because it is larger/,
  );

  // What the person draws on the screen.
  await page.locator('#phone-bar').getByRole('button', { name: 'Draw on the screen' }).click();
  await page.locator('#draw-picture').click();
  await page.keyboard.type('Move this up');
  await page.locator('#draw-send').click();
  await page.locator('#draw-note', { hasText: 'Sent' }).waitFor();
  assert.match((await use('list_views', { search: 'x' })).text, /drew on a screen for you/);
  assert(!(await use('list_views', { search: 'x' })).text.includes('drew on a screen'), 'Told once');
  const review = await use('read_review');
  assert.match(review.text, /^Review of “Dashboard” in TCGer/);
  assert.match(review.text, /1\. Point at 201, 437 pt.*: Move this up/);
  assert.deepEqual(review.kinds, ['text', 'image']);

  // Only a page of this server may answer, and only what is asked.
  const own = { Origin: base.slice(0, -1) };
  assert.equal(await put({ Origin: 'https://example.com' }, { id: 'x', text: 'y' }), 403);
  assert.equal(await put({}, { id: 'x', text: 'y' }), 403);
  assert.equal(await put(own, { id: 'x', text: 'y' }), 409);
  assert.deepEqual(errors, []);
  console.log('OK agent tab');
} finally {
  await browser.close();
  agent.stdin.end();
  await new Promise((done) => agent.on('exit', done));
  server.removeAllListeners('exit');
  server.kill();
  rmSync(runs, { recursive: true, force: true });
}
