// Records a run while steps are done. It does not know who does them: the
// agent server and a replay in the view browser each say how to look at their
// phone and where to keep what was found.
import { sayStep, packSteps } from '../views/recorder.js';
import { usual, writeSettings } from '../views/settings.js';
import { writeStep } from '../board/flows.js';
import { cleanMessage, cleanRequest, cleanStored, format, limits, newId, pictureName } from './format.js';
import { maskText, maskWords } from './mask.js';

const iso = (time) => new Date(time).toISOString();
const done = (step) => !['open', 'set'].includes(step.do);
// A step for a person, and as text that a workflow can hold.
export const say = (step, words = '') =>
  step.do === 'open'
    ? 'Open ' + (words || `“${step.view}”`)
    : step.do === 'set'
      ? 'Change the phone: ' + words
      : sayStep(step);
const how = (step) =>
  step.do === 'open' ? 'open ' + step.view : done(step) && !step.secret ? writeStep(step) : '';

// What changed in the stored data between two looks.
export function storedChanges(before, after) {
  const key = ({ area, name }) => area + '\n' + name;
  const old = new Map(before.map((item) => [key(item), item]));
  const now = new Map(after.map((item) => [key(item), item]));
  const changes = [];
  for (const [id, item] of now) {
    const was = old.get(id);
    const { area, name, value } = item;
    if (!was) changes.push({ kind: 'added', area, name, after: value });
    else if (was.mark !== item.mark)
      changes.push({ kind: 'changed', area, name, before: was.value, after: value });
  }
  for (const [id, { area, name, value }] of old)
    if (!now.has(id)) changes.push({ kind: 'removed', area, name, before: value });
  // What came or went says more than what changed.
  const order = { added: 0, removed: 1, changed: 2 };
  return changes.sort((a, b) => order[a.kind] - order[b.kind]);
}

// A request belongs to the step that had begun last when it was asked, however
// long the answer took.
export function stepAt(steps, time, first = 0) {
  let at = first;
  for (let i = first; i < steps.length; i++) if (Date.parse(steps[i].startedAt) <= time) at = i;
  return at;
}

// look(step) answers {size, words, stored, requests, messages, press}, picture()
// the bytes of a webp file, keep(name, bytes) stores one, and save(run) the rest.
export function recordRun(facts, { look, picture, keep, save, bytes: room = 15e6, now = Date.now }) {
  const run = {
    format,
    id: newId(now()),
    ...facts,
    startedAt: iso(now()),
    notes: [],
    steps: [],
    checks: [],
    screens: [],
  };
  const kept = new Set();
  const typed = [];
  const asked = new Map();
  let stored,
    last,
    size = 0,
    // The first step on the phone that is open now.
    opened = 0;
  const note = (text) => run.notes.includes(text) || run.notes.push(text);

  async function screen(found, fresh) {
    const { words, size: pt, corner } = found;
    const text = JSON.stringify(words);
    // Nothing moved since the last look, so that picture is still right.
    if (!fresh && last && last.text === text && now() - last.time < 1500) return last.index;
    let name;
    if (size < room)
      try {
        const bytes = await picture();
        name = pictureName(bytes);
        if (!kept.has(name)) {
          await keep(run.id, name, bytes);
          kept.add(name);
          size += bytes.length;
        }
      } catch {
        name = undefined;
        note('A picture of a screen could not be taken.');
      }
    else note('Later pictures were left out, because the run is large.');
    if (last?.text === text && last.name === name) return (last.time = now()) && last.index;
    const index =
      run.screens.push({ at: iso(now()), size: pt, corner, ...(name && { picture: name }), words }) - 1;
    last = { text, name, index, time: now() };
    return index;
  }
  function collect(found) {
    for (const { id, time, ...item } of found.requests || []) {
      const key = opened + ' ' + id;
      const known = asked.get(key);
      const clean = cleanRequest({ ...item, at: iso(time) });
      // The answer can come some steps later.
      if (known) Object.assign(known, clean);
      else {
        const { requests } = run.steps[stepAt(run.steps, time, opened)];
        if (requests.length >= limits.requests) continue;
        requests.push(clean);
        asked.set(key, clean);
      }
    }
    for (const { time, ...item } of found.messages || []) {
      const { messages } = run.steps[stepAt(run.steps, time, opened)];
      if (messages.length < limits.messages) messages.push(cleanMessage({ ...item, at: iso(time) }));
    }
  }
  // Looking must never stop the step itself.
  async function see(step) {
    try {
      return await look(step);
    } catch {
      note('The phone could not be read at every step.');
      return undefined;
    }
  }
  async function write() {
    try {
      // The steps since the view opened, as a link that plays them.
      const from = run.steps.findLastIndex(({ step }) => step.do === 'open');
      if (from >= 0) {
        const query = new URLSearchParams();
        // A run can change the phone on its way.
        const changed = run.steps.map(({ step }) => step.settings || {});
        writeSettings(query, Object.assign({ ...usual, ...run.settings }, ...changed));
        const steps = run.steps.slice(from + 1).flatMap(({ step }) => (done(step) ? [step] : []));
        const address = `AppPath-Views.html${query.size ? '?' + query : ''}#${run.steps[from].step.view}`;
        const link = address + (steps.length ? '?replay=' + (await packSteps(steps)) : '');
        run.address = link.length < 8000 ? link : address;
      }
      await save(typed.length ? maskWords(run, typed) : run);
    } catch (error) {
      note('The run could not be saved: ' + error.message);
    }
  }

  return {
    run,
    get full() {
      return run.steps.length >= limits.steps;
    },
    note,
    // What the app had stored before the first step.
    begin: (found) => (stored = found),
    // Does the step with act(), which answers with what went wrong, if anything.
    async step(step, act, words) {
      if (run.steps.length >= limits.steps) {
        note(`Only the first ${limits.steps} steps are kept.`);
        return act();
      }
      const { wait, ...plain } = step;
      if (plain.secret) {
        if (plain.text?.length > 3 && !typed.includes(plain.text)) typed.push(plain.text);
        delete plain.text;
      }
      const opens = step.do === 'open';
      const found = opens ? undefined : await see(step);
      const before = found && (await screen(found));
      if (found && run.steps.length) collect(found);
      const entry = {
        step: plain,
        say: say(plain, words),
        ...(how(plain) && { how: how(plain) }),
        ok: true,
        startedAt: iso(now()),
        ...(before !== undefined && { before }),
        ...(found?.press && { press: found.press }),
        requests: [],
        messages: [],
        stored: [],
      };
      if (opens) {
        opened = run.steps.length;
        last = undefined;
      }
      run.steps.push(entry);
      let problem, thrown;
      try {
        problem = await act();
      } catch (error) {
        thrown = error;
        problem = error.message;
      }
      entry.endedAt = iso(now());
      if (problem) Object.assign(entry, { ok: false, problem: maskText(problem).slice(0, 1500) });
      const after = await see();
      if (after) {
        entry.after = await screen(after, true);
        collect(after);
        // What the app wrote between two steps belongs to the earlier one, and
        // was seen before the later one began.
        const base = found?.stored || stored;
        if (found?.stored && stored && run.steps.length > 1)
          run.steps.at(-2).stored.push(...storedChanges(stored, found.stored).map(cleanStored));
        if (base) entry.stored = storedChanges(base, after.stored).slice(0, limits.stored).map(cleanStored);
        stored = after.stored;
      }
      await write();
      if (thrown) throw thrown;
      return problem;
    },
    async check(kind, lines) {
      if (run.checks.length < limits.checks)
        run.checks.push({
          kind,
          after: Math.max(0, run.steps.length - 1),
          found: lines.length,
          lines: lines.slice(0, 12).map((line) => maskText(line).slice(0, 300)),
        });
      await write();
    },
    async finish() {
      const found = await see();
      if (found && run.steps.length) collect(found);
      run.endedAt = iso(now());
      await write();
      return typed.length ? maskWords(run, typed) : run;
    },
  };
}
