// Workflows: named screens of an app and the steps between them. A coding agent
// writes one as text, or records it with the agent server. The app itself then
// goes through the steps, so a wrong one shows. The browser and Node use this.
import { cleanSteps } from '../views/recorder.js';
import { find } from '../atlas/screen.js';

const store = 'apppath-flows';
const most = 20;
const mostScreens = 80;

export const format = (start) => `=== Flow: a short name
=== Start: ${start}
First screen -> Second screen: tap "Name of the control"
Second screen -> Typed: type "Name of the field" = "text", then press Enter
Second screen -> First screen: tap "Back"`;

export const slug = (text) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48) || 'x';
const hash = (text) => {
  let n = 5381;
  for (let i = 0; i < text.length; i++) n = (n * 33) ^ text.charCodeAt(i);
  return (n >>> 0).toString(36);
};

// Steps as text. What has no words of its own is written as the step itself.
const quote = (text) => JSON.stringify(text);
export function writeStep(step) {
  const { kind, nth, name, wait, at, ...rest } = step;
  const which = name ? quote(name) + (nth ? ' #' + (nth + 1) : '') : '';
  if (name && (step.do === 'tap' || step.do === 'hold')) return step.do + ' ' + which;
  if (step.do === 'type' && !step.secret) return `type ${name ? which + ' ' : ''}= ${quote(step.text)}`;
  if (step.do === 'key') return 'press ' + step.key;
  if (step.do === 'see') return 'see ' + quote(step.text);
  if (step.do === 'tap' && at) return `tap at ${at.map((n) => Math.round(n * 10) / 10 + '%').join(' ')}`;
  return 'do ' + JSON.stringify({ ...rest, ...(name && { name, kind, nth }), ...(at && { at }) });
}
const quoted = '"(?:[^"\\\\]|\\\\.)*"';
const forms = [
  [
    new RegExp(`^(tap|hold|press) (${quoted})(?: #(\\d+))?$`, 'i'),
    ([, how, name, nth]) => ({
      do: how.toLowerCase() === 'hold' ? 'hold' : 'tap',
      ...(how.toLowerCase() === 'hold' && { ms: 700 }),
      name: JSON.parse(name),
      ...(nth > 1 && { nth: nth - 1 }),
    }),
  ],
  [
    new RegExp(`^type(?: (${quoted})(?: #(\\d+))?)? ?= ?(${quoted})$`, 'i'),
    ([, name, nth, text]) => ({
      do: 'type',
      ...(name && { name: JSON.parse(name) }),
      ...(nth > 1 && { nth: nth - 1 }),
      text: JSON.parse(text),
    }),
  ],
  [new RegExp(`^(?:see|check) (${quoted})$`, 'i'), ([, text]) => ({ do: 'see', text: JSON.parse(text) })],
  [
    /^press (enter|return|escape)$/i,
    ([, key]) => ({ do: 'key', key: /esc/i.test(key) ? 'Escape' : 'Enter' }),
  ],
  [/^tap at ([\d.]+)% ([\d.]+)%$/i, ([, x, y]) => ({ do: 'tap', at: [Number(x), Number(y)] })],
  [
    /^scroll (up|down|left|right)(?: (\d+))?$/i,
    ([, way, far = 400]) => {
      const by = /up|left/i.test(way) ? -far : Number(far);
      return { do: 'scroll', at: [50, 55], by: /up|down/i.test(way) ? [0, by] : [by, 0] };
    },
  ],
  [/^do (\{.*\})$/, ([, json]) => JSON.parse(json)],
];
// “, then ” inside quotes is part of a name.
const parts = (text) =>
  text.split(new RegExp(`(${quoted}|\\{.*\\})`)).reduce(
    (list, part, i) => {
      if (i % 2) list[list.length - 1] += part;
      else
        part.split(/\s*,\s*then\s+/i).forEach((piece, j) => {
          if (j) list.push('');
          list[list.length - 1] += piece;
        });
      return list;
    },
    [''],
  );
export function readSteps(text) {
  return parts(text.trim()).map((part) => {
    for (const [form, make] of forms) {
      const match = part.trim().match(form);
      if (!match) continue;
      let step;
      try {
        // A step can come from anywhere, so only what a recording can hold is kept.
        [step] = cleanSteps([{ at: [50, 50], ...make(match) }]);
      } catch {
        // It is not JSON.
      }
      if (!step || step.secret) break;
      if (step.name || ['key', 'type', 'see'].includes(step.do)) delete step.at;
      if (!step.kind) delete step.kind;
      delete step.wait;
      return step;
    }
    throw Error(`The step “${part.trim().slice(0, 80)}” is not in a form that AppPath knows`);
  });
}

export function readFlows(text) {
  const flows = [],
    problems = [];
  let flow;
  for (const raw of text.replaceAll('\r', '').split('\n')) {
    const line = raw.trim().replace(/^(?:[-*]|\d+[.)]) +/, '');
    let match;
    // Links between views follow, which links.js reads.
    if (/^\W*=== *Links\b/i.test(line)) flow = undefined;
    else if ((match = line.match(/^\W*=== *Flow: *(.+?)[\s*=]*$/i))) {
      flow = { name: match[1].replace(/^[\s*]+/, '').slice(0, 60), start: undefined, links: [] };
      flows.push(flow);
    } else if (flow && (match = line.match(/^\W*=== *Start: *([\w-]+)/i))) flow.start = match[1];
    else if (flow && (match = line.match(/^(.+?) *(?:->|→) *([^:]+?): *(.+)$/))) {
      const [, from, to, steps] = match;
      try {
        flow.links.push({ from: from.slice(0, 60), to: to.slice(0, 60), steps: readSteps(steps) });
      } catch (error) {
        problems.push(`“${flow.name}”: ${error.message}.`);
      }
    }
  }
  if (!flows.length)
    problems.push('No workflow was found. Paste the whole answer, with its “=== Flow:” lines.');
  for (const item of flows) {
    if (!item.start) problems.push(`“${item.name}” does not say which view it starts from.`);
    item.screens = reach(item);
    const lost = item.links.filter(({ from }) => !item.screens.some(({ name }) => name === from));
    if (lost.length) problems.push(`“${item.name}”: nothing leads to “${lost[0].from}”.`);
    if (item.links.length && item.screens.length === mostScreens)
      problems.push(`“${item.name}” stops after ${mostScreens} screens.`);
    item.links = item.links.filter((link) =>
      [link.from, link.to].every((end) => item.screens.some(({ name }) => name === end)),
    );
  }
  return { flows: flows.filter(({ start, links }) => start && links.length), problems };
}
// Each screen with the shortest way to it from the first one.
function reach({ links }) {
  if (!links.length) return [];
  const screens = [{ name: links[0].from, steps: [], depth: 0 }];
  for (const screen of screens)
    for (const { from, to, steps } of links)
      if (from === screen.name && screens.length < mostScreens && !screens.some(({ name }) => name === to))
        screens.push({
          name: to,
          steps: [...screen.steps, ...steps],
          depth: screen.depth + 1,
          parent: screen.name,
        });
  return screens;
}
export const writeFlow = ({ name, start, links }) =>
  `=== Flow: ${name}\n=== Start: ${start}\n` +
  links.map(({ from, to, steps }) => `${from} -> ${to}: ${steps.map(writeStep).join(', then ')}\n`).join('');

export const sayLink = ({ steps: all }) => {
  const does = all.filter((step) => step.do !== 'see');
  if (!does.length) return 'Check';
  const steps = does;
  const step = steps.at(-1);
  const more = steps.length > 1 ? ` + ${steps.length - 1}` : '';
  if (step.name && step.do !== 'type') return `${step.do === 'hold' ? 'Hold' : 'Tap'} “${step.name}”` + more;
  if (step.do === 'type') return `Type “${step.text}”` + more;
  return { key: 'Press ' + step.key, scroll: 'Scroll', drag: 'Drag' }[step.do] || 'Tap' + more;
};

// Those that `others` does not have, word for word.
export function without(flows, others) {
  const known = new Set(others.map(writeFlow));
  return flows.filter((flow) => !known.has(writeFlow(flow)));
}

// The screens of a flow as views of the list. `own` flows are in this browser.
export function flowRows(flows, catalogue, own = false) {
  return flows.flatMap((flow) => {
    const from = catalogue.find(({ id }) => id === flow.start);
    if (!from) return [];
    const base = `flow-${own ? 'my-' : ''}${slug(from.app)}-${slug(flow.name)}-`;
    const ids = new Map();
    for (const { name } of flow.screens) {
      let id = base + slug(name);
      while ([...ids.values()].includes(id)) id += '-2';
      ids.set(name, id);
    }
    const links = flow.links.map((link) => ({
      ...link,
      from: ids.get(link.from),
      to: ids.get(link.to),
      label: sayLink(link),
    }));
    return flow.screens.map(({ name, steps, parent }) => ({
      id: ids.get(name),
      title: name,
      group: 'Workflow: ' + flow.name,
      app: from.app,
      url: from.url,
      view: from,
      steps,
      parentId: ids.get(parent),
      links: links.filter((link) => link.from === ids.get(name)),
      ...(own && { own: true, stamp: hash(JSON.stringify([from.id, steps])) }),
    }));
  });
}

// Where on the screen each arrow starts, in hundredths: the middle of the
// control, and its size.
export function startsOf(view, links) {
  return Object.fromEntries(
    links.flatMap(({ to, steps: [step] }) => {
      const item = step.name && find(view.document, { nth: 0, ...step });
      const at = item
        ? [
            (100 * (item.box[0] + item.box[2] / 2)) / view.innerWidth,
            (100 * (item.box[1] + item.box[3] / 2)) / view.innerHeight,
            (100 * item.box[2]) / view.innerWidth,
            (100 * item.box[3]) / view.innerHeight,
          ]
        : step.do !== 'type' && step.at;
      return at?.slice(0, 2).every((n) => n >= 0 && n <= 100)
        ? [[to, at.map((n) => Math.round(10 * n) / 10)]]
        : [];
    }),
  );
}

// A recording as a flow. Every press ends a screen.
export function flowOfRecording(steps, { name, start, first }) {
  const links = [];
  let from = first,
    waiting = [];
  const used = new Set([first]);
  const go = (title) => {
    let to =
      title
        .replaceAll(/[:\n]|->|→/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 50) || 'Screen';
    for (let n = 2; used.has(to); n++) to = to.replace(/ \d+$/, '') + ' ' + n;
    used.add(to);
    links.push({ from, to, steps: waiting });
    from = to;
    waiting = [];
  };
  for (const { wait, ...step } of cleanSteps(steps)) {
    if (step.secret) continue;
    // A check belongs to the screen that is there by then.
    if (step.do === 'see' && !waiting.length && links.length) {
      links.at(-1).steps.push(step);
      continue;
    }
    waiting.push(step);
    if (['tap', 'hold', 'drag'].includes(step.do)) go(step.name || 'After a ' + step.do);
  }
  if (waiting.length) {
    const { do: did, text } = waiting.findLast((step) => step.do !== 'see') || {};
    go(did === 'type' ? 'Typed ' + text : did === 'scroll' ? 'Scrolled' : 'Next screen');
  }
  return writeFlow({ name, start, links });
}

export const requestFlows = ({ app, view, title, idea, link, folder }) =>
  [
    `Find the main workflows of ${app} and write each one down as screens with the steps between them, so that I can see them connected by arrows in AppPath.`,
    '',
    `What to cover: ${idea.trim() || 'The three to five things that people do most.'}`,
    `Start from the view ${view} (${title}): ${link}`,
    '',
    'If you have the AppPath tools (its agent server, npm run mcp): use open_view, then tap, type_text and scroll, and call mark_screen at the first screen and at each new one. That records everything, and you can stop reading here.',
    '',
    (folder
      ? `Otherwise read the code of the screens and write your answer to a new file in ${folder} that ends in .txt.`
      : 'Otherwise read the code of the screens and answer here. I will paste it into AppPath.') +
      ' Use exactly this form:',
    '',
    format(view),
    '',
    'Rules:',
    '- One line for each arrow. The first line starts at the view above. A screen keeps its name wherever it comes back, so lines can branch and return.',
    '- A state is a screen too, such as "No results" or "Saved".',
    '- Steps: tap "name", hold "name", type "field" = "text", press Enter, press Escape, scroll down 400, see "text". Join several with ", then ".',
    '- see "text" checks that this text is on the screen. End each line that matters with one, so that the workflow is also a test.',
    '- A name is what VoiceOver would read: the accessibility label, or else the text on the control. Add #2 for the second one with that name.',
    'AppPath goes through every step in the running app and shows the ones that fail.',
  ].join('\n');

// A recording knows what was pressed, but not what for. An agent can say that.
export const requestNames = ({ app, text, link, folder }) =>
  [
    `I recorded what I did in ${app} in AppPath. Turn it into a workflow that a person can read, which is also a test.`,
    `The recording: ${link}`,
    '',
    text,
    'What to change:',
    '- Name the workflow for what the person wants to get done, and each screen for what it is, such as "Search" or "Binder created".',
    '- Join steps that belong together in one line with ", then ".',
    '- After each step that matters, add see "text" with a short text that is on the screen only if it worked. If you have the AppPath tools, go through the steps and read it there. Otherwise read the code.',
    '- Keep the steps themselves and their order. The order of names is: first screen -> next screen: steps.',
    '',
    folder
      ? `Write the answer to a new file in ${folder} that ends in .txt, in the same form as above.`
      : 'Answer in the same form as above. I will paste it into AppPath.',
  ].join('\n');

// Kept in this browser. `file` names one that an agent saved on this computer.
export function savedFlows(storage = globalThis.localStorage) {
  try {
    const list = JSON.parse(storage.getItem(store));
    return Array.isArray(list) ? list.filter(({ text }) => typeof text === 'string') : [];
  } catch {
    return [];
  }
}
export function addFlows(text, file) {
  const { flows, problems } = readFlows(text);
  const made = flows.map((flow) => ({ name: flow.name, text: writeFlow(flow), ...(file && { file }) }));
  const names = new Set(made.map(({ name }) => name));
  const list = [
    ...savedFlows().filter((old) => !names.has(old.name) && !(file && old.file === file)),
    ...made,
  ].slice(-most);
  try {
    localStorage.setItem(store, JSON.stringify(list));
  } catch {
    return { added: [], problems: ['This browser has no room to keep the workflow.'] };
  }
  return { added: flows, problems };
}
export const removeFlow = (name) =>
  localStorage.setItem(store, JSON.stringify(savedFlows().filter((flow) => flow.name !== name)));
export const ownFlows = () => savedFlows().flatMap(({ text }) => readFlows(text).flows);
