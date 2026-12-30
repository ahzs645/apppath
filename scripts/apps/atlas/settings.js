// The settings of each app are in apps/. A new app needs one such file.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkPlan } from './plan.js';

export const appFolder = fileURLToPath(new URL('apps', import.meta.url));
const known = [
  'title',
  'first',
  'kind',
  'url',
  'board',
  'workflow',
  'windows',
  'ready',
  'origins',
  'paths',
  'hash',
  'ignore',
  'skip',
  'allow',
  'languages',
  'names',
  'limits',
  'plan',
  'session',
  'source',
];
export const limits = {
  // Screens and states to save for each window.
  screens: 60,
  states: 30,
  // Presses from the first screen.
  depth: 4,
  seconds: 600,
  // Rows of a list to try, and at most this many if they lead to different screens.
  rows: 2,
  most: 8,
  // Seconds to wait for a screen that says it is loading.
  loading: 10,
};

export function readSettings(id, text) {
  let app;
  try {
    app = JSON.parse(text);
  } catch (error) {
    throw Error(`apps/${id}.json is not valid JSON: ${error.message}`);
  }
  for (const key of Object.keys(app))
    assert(known.includes(key), `apps/${id}.json: unknown setting “${key}”`);
  assert(app.url, `apps/${id}.json has no url`);
  assert(['phone', 'web', undefined].includes(app.kind), `apps/${id}.json: kind is “phone” or “web”`);
  for (const key of Object.keys(app.limits || {}))
    assert(key in limits, `apps/${id}.json: unknown limit “${key}”`);
  for (const key of ['origins', 'paths', 'skip', 'allow', 'languages', 'ignore'])
    assert(!app[key] || Array.isArray(app[key]), `apps/${id}.json: “${key}” is a list`);
  if (app.plan) checkPlan(app.plan, `apps/${id}.json: plan`);
  const windows = app.windows || [{ id: 'phone', width: 402, height: 874 }];
  assert(windows.length, `apps/${id}.json has no window`);
  for (const { id: name, width, height } of windows)
    assert(name && width > 0 && height > 0, `apps/${id}.json: a window has an id, a width and a height`);
  assert(
    new Set(windows.map(({ id }) => id)).size === windows.length,
    `apps/${id}.json: two windows share an id`,
  );
  return {
    id,
    title: id,
    kind: 'phone',
    first: '',
    plan: {},
    ...app,
    windows,
    limits: { ...limits, ...app.limits },
  };
}
export const appIds = (folder = appFolder) =>
  readdirSync(folder)
    .filter((name) => name.endsWith('.json'))
    .map((name) => name.slice(0, -5))
    .sort();
export function loadApp(id, folder = appFolder) {
  const file = resolve(folder, id + '.json');
  assert(
    /^[\w-]+$/.test(id) && existsSync(file),
    `There is no apps/${id}.json. The apps are ${appIds(folder).join(', ')}`,
  );
  return readSettings(id, readFileSync(file, 'utf8'));
}
// Keeps what a person chose on the map page. All else in the file stays.
export async function savePlan(id, plan, folder = appFolder) {
  const file = resolve(folder, id + '.json');
  const { plan: _, ...app } = JSON.parse(readFileSync(file, 'utf8'));
  let text =
    JSON.stringify(Object.keys(plan).length ? { ...app, plan: checkPlan(plan) } : app, null, 2) + '\n';
  try {
    const { format } = await import('prettier');
    text = await format(text, { parser: 'json', printWidth: 110 });
  } catch {
    // It is only less tidy.
  }
  writeFileSync(file, text);
  return file;
}

// A saved sign-in is as good as a password. It has to stay out of the source
// branch, and a map made with it shows what is in that account.
export function sessionFile(app, { keep = false } = {}) {
  if (!app.session) return undefined;
  const file = resolve(app.session);
  assert(existsSync(file), `The saved sign-in ${app.session} is not there. ATLAS.md says how to make one`);
  let ignored = true,
    repository = true;
  try {
    execFileSync('git', ['rev-parse', '--is-inside-work-tree'], { cwd: dirname(file), stdio: 'ignore' });
  } catch {
    repository = false;
  }
  if (repository)
    try {
      execFileSync('git', ['check-ignore', '-q', '--', file], { cwd: dirname(file), stdio: 'ignore' });
    } catch {
      ignored = false;
    }
  assert(ignored, `Git would keep ${app.session}. Put it in .sessions/, which is left out`);
  assert(
    keep,
    `${app.title} is mapped while signed in, so its map and pictures can show private data. Add --save-signed-in to save them`,
  );
  return file;
}
