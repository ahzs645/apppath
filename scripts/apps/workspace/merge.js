// Adds what somebody else made to what is there. Nothing is changed or removed:
// what is the same is left out, and a name that is taken gets a number. The
// browser and Node use this. What comes in is checked, because it is from a file.
import { readFlows, writeFlow } from '../board/flows.js';
import { readLinks, writeLinks } from '../board/links.js';
import { readVersions, versionOf } from '../board/versions.js';

export const lists = ['notes', 'links', 'flows', 'versions'];
const most = { notes: 40, links: 200, flows: 20, versions: 12 };

const listOf = (text) => {
  try {
    const list = JSON.parse(text);
    return Array.isArray(list) ? list.filter((item) => item && typeof item === 'object') : [];
  } catch {
    return [];
  }
};
const words = (value, length) => (typeof value === 'string' ? value.slice(0, length) : '');
const same = (a) => (b) => JSON.stringify(a) === JSON.stringify(b);
function freeName(name, taken) {
  let next = name;
  for (let n = 2; taken.includes(next); n++) next = `${name} ${n}`;
  return next;
}

// An import can have put a number behind the name. It is still the same one.
const plainFlow = (flow) => writeFlow({ ...flow, name: flow.name.replace(/ \d+$/, '') });

// What an item was in the file, for the commit that it was made at.
const was = Symbol('was');
const from = (item, made) => ({ ...made, [was]: JSON.stringify(item) });

const noteOf = ({ view, title, label, said, text, spot }) =>
  /^[\w-]+$/.test(words(view, 200)) &&
  words(text, 1) &&
  Array.isArray(spot) &&
  spot.length === 2 &&
  spot.every(Number.isFinite) && {
    view,
    title: words(title, 200),
    label: words(label, 200),
    said: words(said, 4000),
    text: words(text, 20000),
    spot,
  };

const ways = {
  notes(now, add) {
    const all = listOf(now);
    const fresh = listOf(add).flatMap((item) => {
      const note = noteOf(item);
      return note ? [from(item, note)] : [];
    });
    const plain = ({ view, text, spot }) => [view, text, spot];
    const known = all.map(plain);
    return { all, fresh: fresh.filter((note) => !known.some(same(plain(note)))), known: fresh.length };
  },
  links(now, add) {
    const all = readLinks(now).links;
    const fresh = readLinks(add).links;
    const line = (link) => writeLinks([link]);
    const known = all.map(line);
    return { all, fresh: fresh.filter((link) => !known.includes(line(link))), known: fresh.length };
  },
  // `shipped` are workflows that the site has already.
  flows(now, add, shipped) {
    const all = listOf(now);
    const known = new Set([
      ...all.flatMap(({ text }) => readFlows(words(text, 1e6)).flows.map(plainFlow)),
      ...shipped.map(plainFlow),
    ]);
    const given = new Map(
      listOf(add)
        .flatMap((item) => readFlows(words(item.text, 1e6)).flows.map((flow) => from(item, flow)))
        .map((flow) => [plainFlow(flow), flow]),
    );
    const fresh = [];
    for (const [text, flow] of given) {
      if (known.has(text)) continue;
      const name = freeName(
        flow.name,
        [...all, ...fresh].map((item) => item.name),
      );
      fresh.push({ name, text: writeFlow({ ...flow, name }), [was]: flow[was] });
    }
    return { all, fresh, known: given.size };
  },
  versions(now, add) {
    const all = listOf(now);
    const given = listOf(add).filter(
      ({ name, screen, files }) =>
        words(name, 1) &&
        /^instant-[\w-]+$/.test(screen) &&
        Array.isArray(files) &&
        files.length &&
        files.every(
          (file) =>
            typeof file?.path === 'string' &&
            Array.isArray(file.edits) &&
            (file.edits.length
              ? file.edits.every((edit) => typeof edit?.find === 'string' && typeof edit.replace === 'string')
              : typeof file.text === 'string'),
        ),
    );
    const fresh = [];
    for (const item of given) {
      const { name, screen, files } = item;
      const here = [...all, ...fresh].filter((item) => item.screen === screen);
      const made = versionOf({ name: name.slice(0, 60), screen, files });
      if (here.some((item) => item.stamp === made.stamp)) continue;
      const free = freeName(
        made.name,
        here.map((item) => item.name),
      );
      fresh.push(from(item, versionOf({ ...made, name: free })));
    }
    return { all, fresh, known: given.length };
  },
};

/** Both texts are as the viewer keeps them. `left` did not fit. */
export function merge(name, now = '', add = '', shipped = []) {
  const { all, fresh, known } = ways[name](now || '', add || '', shipped);
  const room = Math.max(0, most[name] - all.length);
  const added = fresh.slice(0, room);
  const next = [...all, ...added];
  return {
    text: name === 'links' ? writeLinks(next) : JSON.stringify(next),
    added: added.length,
    known: known - fresh.length,
    left: fresh.length - added.length,
    // Each one as it is now, and as it was in the file.
    pairs: added.map((item) =>
      name === 'links' ? Array(2).fill(writeLinks([item]).split('\n')[1]) : [JSON.stringify(item), item[was]],
    ),
  };
}

/** What an agent wrote to a file, as the viewer keeps it. */
export const flowsIn = (text) =>
  readFlows(text).flows.map((flow) => ({ name: flow.name, text: writeFlow(flow) }));
export const versionsIn = (text) =>
  readVersions(text)
    .versions.filter(({ screen }) => screen)
    .map(versionOf);

const one = { notes: 'note', links: 'link', flows: 'workflow', versions: 'version' };
const sum = (results, key) => Object.values(results).reduce((n, result) => n + result[key], 0);
export function sayMerge(results, runs = 0, ahead = false) {
  const added = lists
    .filter((name) => results[name]?.added)
    .map((name) => `${results[name].added} ${one[name]}${results[name].added === 1 ? '' : 's'}`);
  const known = sum(results, 'known');
  const left = sum(results, 'left');
  return [
    added.length
      ? `${ahead ? 'It adds' : 'Added'} ${added.join(', ').replace(/, ([^,]*)$/, ' and $1')}.`
      : 'Nothing in it is new.',
    known && `${known} ${known === 1 ? 'is' : 'are'} here already.`,
    left && `There is no room for ${left}. Remove some first, and import again.`,
    runs && `${runs === 1 ? 'A run is' : runs + ' runs are'} left out.`,
  ]
    .filter(Boolean)
    .join(' ');
}
