import { profiles } from './profiles.js';
import { dirname, resolve } from 'node:path';
import { readFile } from 'node:fs/promises';
import { getRuntime, takeFrame, validateAction } from './runtimes/index.js';

export function validateSpec({ app, title, platform, steps, branches = [] }) {
  const ids = new Set();
  function check(list) {
    if (!Array.isArray(list) || !list.length) throw Error('Each route needs at least one screen.');
    for (const step of list) {
      if (
        !/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(step.id || '') ||
        ids.has(step.id) ||
        Object.hasOwn(Object.prototype, step.id)
      ) {
        throw Error('Invalid or duplicate screen ID: ' + step.id);
      }
      ids.add(step.id);
      if (!step.title?.trim()) throw Error('Missing title for ' + step.id);
      if (step.actions && (step.action || !Array.isArray(step.actions)))
        throw Error('Use action or an actions array.');
      for (const action of step.actions || (step.action ? [step.action] : [])) validateAction(action);
      if (step.wait !== undefined && (!Number.isInteger(step.wait) || step.wait < 0 || step.wait > 60000))
        throw Error('Invalid wait in milliseconds.');
    }
  }
  if (!title?.trim() || !app?.trim() || !Object.hasOwn(profiles, platform))
    throw Error('Supply app, title and a supported platform.');
  check(steps);
  for (const branch of branches) {
    if (!branch.title?.trim() || !steps.some((s) => s.id === branch.from))
      throw Error('Branches need a title and a main screen as their origin.');
    check(branch.steps);
  }
}

export async function capture(file, overrides = {}) {
  const spec = { ...JSON.parse(await readFile(file, 'utf8')), ...overrides };
  validateSpec(spec);
  const engine = getRuntime(spec.runtime);
  if (!(engine.platforms || ['ios', 'android']).includes(spec.platform))
    throw Error('Unsupported platform for ' + engine.title);
  if (
    !engine.supportsExpect &&
    [...spec.steps, ...(spec.branches || []).flatMap((b) => b.steps)].some((step) => step.expect)
  ) {
    throw Error('This runtime cannot check expected text. Replace expect with a wait in milliseconds.');
  }
  if (spec.build) spec.build = resolve(dirname(file), spec.build);
  if (spec.branches?.length && !engine.canReplay) {
    throw Error('A running device cannot be reset automatically. Record each branch as a separate route.');
  }
  const frames = new Map();
  async function route(steps, prefix = []) {
    const session = await engine.open(spec);
    Object.assign(spec, session.replayOptions);
    if (session.native) spec.sourceRevision = session.sourceRevision;
    if (session.web) spec.sourceRevision ||= session.sourceRevision;
    try {
      for (const step of [...prefix, ...steps]) {
        const bytes = await takeFrame(session, step);
        if (!prefix.includes(step)) {
          frames.set(step.id, { bytes, date: new Date().toISOString() });
          console.log(session.device + ' → ' + step.title);
        }
      }
      return session.device;
    } finally {
      await session.close();
    }
  }
  const device = await route(spec.steps);
  for (const branch of spec.branches || []) {
    const start = spec.steps.findIndex((s) => s.id === branch.from);
    await route(branch.steps, spec.steps.slice(0, start + 1));
  }
  return { spec: { ...spec, device, runtime: engine.title }, frames };
}
