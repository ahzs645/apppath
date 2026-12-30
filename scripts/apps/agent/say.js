// What the agent does, in a few words for the person who watches.
import { titleOf } from './line.js';

const short = (value, most = 60) => {
  const text = String(value).replace(/\s+/g, ' ').trim();
  return text.length > most ? text.slice(0, most - 1) + '…' : text;
};
// What is typed can be a password, and the other texts are long.
const unsaid = new Set(['text', 'code', 'choices', 'seconds', 'question']);

export function sayCall(name, args = {}) {
  if (name === 'type_text') return 'Type' + (args.field ? ` in “${short(args.field)}”` : ' in the field');
  if (name === 'ask_person') return 'Ask you';
  if (name === 'read_review') return 'Read what you drew';
  const said = Object.entries(args)
    .filter(([key]) => !unsaid.has(key))
    .slice(0, 4)
    .map(([key, value]) => {
      if (typeof value === 'string')
        return ['name', 'id', 'view', 'to'].includes(key) ? `“${short(value)}”` : `${key} ${short(value)}`;
      if (typeof value === 'boolean') return value ? key : 'no ' + key;
      if (typeof value === 'number') return `${key} ${Math.round(value)}`;
      return Array.isArray(value) && value.every((one) => typeof one === 'number')
        ? `${key} ${value.map(Math.round).join(', ')}`
        : '';
    })
    .filter(Boolean);
  return [titleOf(name), said.join(', ')].filter(Boolean).join(' ');
}

/** Keeps the last calls. `changed` is told of each one's start and end. */
export function createCallLog(changed, { most = 60, now = Date.now } = {}) {
  const calls = [];
  let last = 0;
  return {
    calls,
    begin(name, args) {
      const call = { n: ++last, tool: name, words: sayCall(name, args), time: now() };
      calls.push(call);
      if (calls.length > most) calls.shift();
      changed();
      return (problem) => {
        call.ms = now() - call.time;
        if (problem) call.problem = short(problem, 200);
        changed();
      };
    },
  };
}
