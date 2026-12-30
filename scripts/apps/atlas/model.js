// What the crawler knows of an app: which readings are the same screen, what
// each screen is called, the ways between screens and what is still to press.
// Nothing here needs a browser.
//
// The same-screen test with a stricter look at what stays in place, the
// shortest way over known links, the rule for lists and the one-to-one match
// of two crawls are adapted from AppScreenMap (explorer.py, model.py and
// match.py), MIT, Copyright (c) 2026 MKS and AppScreenMap contributors.
// See ../licenses/appscreenmap.txt.
import { wishes } from './plan.js';

const steady = (text) => text.replace(/\d[\d.,]*/g, '#');
const plain = (text) => steady(text || '').toLowerCase();

// A screen is compared by its controls. The rows of a list also count once
// together, because their names come from data.
export const keysOf = (items) => new Set(items.map(({ kind, name }) => kind + ' ' + steady(name)));
const looseKeys = (items) =>
  new Set(
    items.map(({ kind, name, row }) => (row === undefined ? kind + ' ' + steady(name) : 'row ' + kind)),
  );
export function alike(a, b) {
  if (!a.size && !b.size) return 1;
  let shared = 0;
  for (const key of a) if (b.has(key)) shared++;
  return shared / (a.size + b.size - shared);
}

// How much two readings are the same screen, or 0 if they cannot be.
// `address` is only there for web apps, `heading` only if the screen has one.
export function sameness(a, b) {
  if (a.address !== b.address) return 0;
  const controls = alike(keysOf(a.items), keysOf(b.items));
  const headings = a.heading && b.heading;
  const titled = headings && plain(a.heading) === plain(b.heading);
  // The heading of /users/:id is the name of one of them.
  const record = a.address?.includes(':id');
  if (headings && !titled && !record) return 0;
  // A sheet can leave all that is behind it in reach, and only add its title.
  if (!headings && (a.heading || b.heading) && controls < 0.95) return 0;
  const loose = alike(looseKeys(a.items), looseKeys(b.items));
  if (controls >= 0.8) return controls;
  if ((titled || record) && loose >= 0.8) return loose;
  return titled && controls >= 0.7 ? controls : 0;
}
// Two rows of one list, such as two parks, open the same kind of screen.
export const sameKind = (a, b) =>
  a.address === b.address &&
  (alike(keysOf(a.items), keysOf(b.items)) >= 0.8 || alike(looseKeys(a.items), looseKeys(b.items)) >= 0.8);
export function place(screens, look) {
  let best,
    score = 0;
  for (const screen of screens) {
    const value = sameness(screen, look);
    if (value > score) [best, score] = [screen, value];
  }
  return best;
}

// A sheet pulled higher, or a legend folded away, is the parent once more. It
// has the parent's controls or fewer, and almost nothing of its own.
export function isState(look, parent, step) {
  if (look.address !== parent.address) return false;
  if (look.heading && plain(look.heading) !== plain(parent.heading || parent.name)) return false;
  // A list that got taller shows more rows, and is still the same list.
  if (step && /\bheight\b/i.test(step.name) && look.panel && parent.panel && look.heading) return true;
  // Every screen has the tabs, so they say nothing.
  const inside = ({ items }) => keysOf(items.filter(({ kind }) => kind !== 'tab'));
  const [own, before] = [inside(look), inside(parent)];
  if (!own.size) return false;
  const added = [...own].filter((key) => !before.has(key)).length;
  return (own.size - added) / own.size >= 0.7 && added <= Math.max(3, own.size * 0.15);
}

// The controls that a screen has of its own. A sheet leaves those of the screen
// below in the page, where they were tried already.
export function ownItems(look, below) {
  const key = ({ kind, name, box }) => [kind, name, box].join();
  const before = new Set(below.items.map(key));
  const rest = below.items.filter(({ kind }) => kind !== 'tab');
  const here = new Set(look.items.map(key));
  const left = rest.filter((item) => here.has(key(item))).length;
  const over = look.panel || (rest.length > 2 && left / rest.length >= 0.7);
  return over ? look.items.filter((item) => !before.has(key(item))) : look.items;
}

// The same sheet over another screen: "Add a card" from two binders.
export function sameSheet(screens, look, below) {
  const own = ownItems(look, below);
  if (!look.heading || own.length === look.items.length || !own.length) return undefined;
  return screens.find(
    (screen) =>
      screen.own &&
      screen.address === look.address &&
      plain(screen.heading) === plain(look.heading) &&
      alike(keysOf(screen.own), keysOf(own)) >= 0.8,
  );
}

const tidy = (text) =>
  (text || '')
    .replace(/\s+/g, ' ')
    .replace(/\s*\(\d[\d.,]*\)$|[\s,.:;·|–-]+$/g, '')
    .trim();
const short = (text) => {
  const all =
    symbols[text] ||
    tidy(text).replace(/^\d[\d.,]*\s+(\p{L})(?=\p{L}{2})/u, (_, letter) => letter.toUpperCase());
  const [first] = all.split(/\s*(?:[·|:;]|, |\. | – | - )\s*/);
  const name = first.length > 2 ? first : all;
  return name.length > 40 ? name.slice(0, 40).replace(/\s+\S*$/, '') + '…' : name;
};
// What such a control is called says nothing about the screen it leads to.
const chrome =
  /^(?:change panel height|panel height|resize|drag handle|grabber|expand|collapse|show more|show less|more|menu|open|close|back|cancel|done|ok|next|previous|continue|skip|toggle)$/i;
const verb = /^(?:expand|show|open|view|see|go to|toggle|browse) (?:the |all )?(?=\S{3})/i;
// Apple's names of symbols, for buttons that have no other.
const symbols = { plus: 'add', magnifyingglass: 'search', trash: 'bin', gearshape: 'settings' };
const upper = (text) => text.slice(0, 1).toUpperCase() + text.slice(1);

// The screen's own heading or title comes first, then what the control that
// led there is called.
export function nameOf(look, step, parent) {
  if (look.heading && !(look.weak && step?.kind === 'tab')) {
    const own = short(look.heading);
    if (!step || !parent || ![parent.name, short(parent.heading)].includes(own)) return own;
    // The parent's name is still at the top, so say what is new: "Explorer, legend".
    const rest = tidy(step.name)
      .replace(own, '')
      .replace(/\d[\d.,]*/g, '')
      .replace(/^[\s.,:·]+/, '');
    const said = short(rest).replace(verb, '').toLowerCase();
    return said.length > 2 && !chrome.test(said) ? parent.name + ', ' + said : own;
  }
  const called = short(step?.label || step?.name || '').replace(/\s*[‹›<>→]\s*/g, '');
  if (called && !chrome.test(called) && !chrome.test(tidy(step.name))) return upper(called.replace(verb, ''));
  if (look.heading) return short(look.heading);
  return parent?.name || short(look.title) || 'Screen';
}
export function stateName(parent, look, step) {
  const height = (one) => one.panel?.[3] || 0;
  if (chrome.test(tidy(step.name)) && height(look) && height(parent) && height(look) !== height(parent))
    return parent.name + (height(look) > height(parent) ? ', taller' : ', lower');
  const called = short(step.label || step.name);
  return parent.name + ', ' + (chrome.test(called) ? 'after ' : '') + called.toLowerCase();
}

// Two screens with the same name say where they are.
export function uniqueNames(screens) {
  const of = (id) => screens.find((screen) => screen.id === id);
  const count = (key) => {
    const all = new Map();
    for (const screen of screens) all.set(screen[key], (all.get(screen[key]) || 0) + 1);
    return all;
  };
  const names = count('name');
  for (const screen of screens.filter(({ state }) => !state)) {
    screen.title = screen.name;
    if (names.get(screen.name) < 2) continue;
    // The shortest way there keeps the plain name.
    const first = screens
      .filter(({ name }) => name === screen.name)
      .sort((a, b) => a.path.length - b.path.length)[0];
    if (first === screen) continue;
    let above = of(screen.parent);
    while (above && above.name === screen.name) above = of(above.parent);
    if (above) screen.title = screen.name + ' in ' + above.name;
  }
  // "Map legend in Transit, taller"
  for (const screen of screens.filter(({ state }) => state)) {
    const { name, title } = of(screen.of) || screen;
    screen.title = screen.name.startsWith(name) ? title + screen.name.slice(name.length) : screen.name;
  }
  const seen = new Set();
  for (const screen of screens) {
    const base = screen.title;
    for (let n = 2; seen.has(screen.title); n++) screen.title = base + ' ' + n;
    seen.add(screen.title);
  }
}

const goesBack = /(?:^|[‹<←,]\s*)(?:back|close|cancel|done|dismiss|not now)$/i;
export const isBack = ({ name }) => goesBack.test(name.trim());

// The ways from one screen to every other. Each link has the control to press.
// `bad` links did not lead where they did before.
export function waysFrom(links, from) {
  const cost = new Map([[from, 0]]),
    by = new Map(),
    open = new Set([from]);
  while (open.size) {
    const at = [...open].reduce((a, b) => (cost.get(b) < cost.get(a) ? b : a));
    open.delete(at);
    for (const link of links) {
      if (link.from !== at || link.to === at || link.bad > 1) continue;
      const next = cost.get(at) + 1 + (link.guess ? 0.5 : 0) + (link.bad || 0) * 2;
      if (next < (cost.get(link.to) ?? Infinity)) {
        cost.set(link.to, next);
        by.set(link.to, link);
        open.add(link.to);
      }
    }
  }
  return {
    cost,
    way(to) {
      if (!cost.has(to)) return undefined;
      const way = [];
      for (let at = to; at !== from; at = by.get(at).from) way.unshift(by.get(at));
      return way;
    },
  };
}

// A tab brings back the screen that was last open in it. The first one that it
// showed is where it leads from a fresh start.
export const remembers = (links, { kind, name }, to) =>
  kind === 'tab' &&
  links.some((one) => one.step.kind === 'tab' && one.step.name === name && !one.doubt && one.to !== to);

// The controls of a screen that are worth a press, each with its state:
// waiting, never (dangerous), outside, done, blocked (by a person), deep (too
// many presses away) or skipped, with the reason: same (one more of a list),
// familiar (did the same on two screens) or left (others of its list are chosen).
const pressed = ['button', 'tab', 'switch', 'link', 'menuitem', 'radio'];
export function tasksOf(items, why = () => undefined) {
  return items
    .filter((item) => !item.off && item.name && pressed.includes(item.kind))
    .map((item) => {
      const reason = why(item);
      return {
        item,
        // Tabs are few, and each one is a place of its own.
        group: item.kind === 'tab' ? item.name : item.group || item.kind + item.box[2] + 'x' + item.box[3],
        state: reason ? 'never' : 'waiting',
        ...(reason && { reason }),
      };
    });
}
// What a person planned comes first, except that a dangerous control stays
// alone. It can change while the crawler runs.
export function planTasks(tasks, rule) {
  const wanted = wishes(
    tasks.map(({ item, state }) => ({
      ...item,
      tap: state,
      list: item.row === undefined ? undefined : item.group,
    })),
    rule,
    isBack,
  );
  tasks.forEach((task, i) => {
    task.plan = wanted[i];
    if (['done', 'busy', 'never'].includes(task.state)) return;
    delete task.reason;
    task.state = { block: 'blocked', follow: 'waiting', left: 'skipped' }[task.plan];
    if (task.plan === 'left') task.reason = 'left';
    task.state ||= task.deep ? 'deep' : 'waiting';
  });
}
// Rows of one list lead to the same kind of screen. After the first few did,
// the rest are left. A menu, whose rows lead to different screens, goes on.
export function settleLists(tasks, { rows = 2, most = 8 } = {}) {
  const groups = Map.groupBy(tasks, ({ group }) => group);
  for (const list of groups.values()) {
    const done = list.filter(({ state }) => state === 'done');
    const kinds = new Set(done.map(({ to }) => to));
    if (done.length < rows || (kinds.size > 1 && done.length < most)) continue;
    for (const task of list)
      if (task.state === 'waiting' && task.plan !== 'follow')
        Object.assign(task, { state: 'skipped', reason: 'same' });
  }
}
// At most `rows` of a list are tried at once, so two workers do not both go on.
export function nextTask(tasks, { rows = 2, most = 8 } = {}) {
  settleLists(tasks, { rows, most });
  const waiting = tasks.filter(({ state }) => state === 'waiting');
  const free = waiting.filter(
    ({ group, plan }) =>
      plan === 'follow' ||
      tasks.filter((task) => task.group === group && task.state === 'busy').length === 0 ||
      tasks.filter((task) => task.group === group && ['busy', 'done'].includes(task.state)).length < rows,
  );
  // Tabs are the main places of an app. A way back is pressed last.
  return free.find(({ item }) => item.kind === 'tab') || free.find(({ item }) => !isBack(item)) || free[0];
}

// "Add" and "Map layers" are on every map of an app. Once two screens showed
// what such a control does, it is not pressed on the others. `seen` has, for
// each control, the screens it was pressed on and what came: [on, to].
export const taskKey = ({ item: { kind, name } }) => kind + ' ' + plain(name);
export function isFamiliar(task, seen, screenOf, times = 2) {
  if (task.plan === 'follow' || task.item.kind === 'tab' || isBack(task.item)) return false;
  const found = (seen.get(taskKey(task)) || []).filter(([, to]) => to === 'outside' || screenOf(to));
  if (new Set(found.map(([on]) => on)).size < times) return false;
  const [[, first], ...rest] = found.map(([on, to]) => [on, on === to ? 'same' : to]);
  return rest.every(
    ([, to]) =>
      to === first ||
      (screenOf(to) &&
        screenOf(first) &&
        alike(keysOf(screenOf(to).items), keysOf(screenOf(first).items)) >= 0.6),
  );
}

// How alike two saved screens are, for keeping the ids of the last crawl.
const weights = { address: 0.25, path: 0.25, controls: 0.3, title: 0.2 };
export function likeness(a, b) {
  const steps = ({ path }) => (path || []).map(({ name }) => plain(name)).join('\n');
  const parts = {
    address: a.address && b.address ? Number(a.address === b.address) : undefined,
    path: a.path?.length || b.path?.length ? Number(steps(a) === steps(b)) : 1,
    controls: a.items?.length || b.items?.length ? alike(keysOf(a.items), keysOf(b.items)) : undefined,
    title: Number(plain(a.title) === plain(b.title)),
  };
  if (!parts.path && a.path?.length && b.path?.length)
    parts.path = alike(new Set(steps(a).split('\n')), new Set(steps(b).split('\n')));
  let sum = 0,
    all = 0;
  for (const [key, value] of Object.entries(parts))
    if (value !== undefined) [sum, all] = [sum + weights[key] * value, all + weights[key]];
  // The same controls, now with another name or another way there.
  const renamed = a.heading && b.heading && plain(a.heading) !== plain(b.heading);
  return parts.controls >= 0.9 && !renamed ? Math.max(sum / all, 0.55) : sum / all;
}
// One to one, the best pairs first: new id -> old screen.
export function matchScreens(fresh, saved, least = 0.5) {
  const pairs = fresh
    .flatMap((a) =>
      saved
        .filter((b) => (a.window || '') === (b.window || '') && !a.outside === !b.outside)
        .map((b) => [likeness(a, b), a, b]),
    )
    .filter(([score]) => score >= least)
    .sort((a, b) => b[0] - a[0]);
  const found = new Map(),
    taken = new Set();
  for (const [, a, b] of pairs)
    if (!found.has(a.id) && !taken.has(b.id)) {
      found.set(a.id, b);
      taken.add(b.id);
    }
  return found;
}
// Gives matched screens their saved id. An id that is free again is not given
// to another screen, because a note may still point to it.
export function keepIds(map, saved, { rename = false, names = [] } = {}) {
  const number = (id) => Number(id.match(/^s(\d+)$/)?.[1] || 0);
  const old = saved?.screens || [];
  const found = matchScreens(map.screens, old);
  let last = Math.max(0, saved?.last || 0, ...old.map(({ id }) => number(id)));
  const ids = new Map(
    map.screens.map(({ id }) => [id, found.get(id)?.id || (id.startsWith('outside') ? id : 's' + ++last)]),
  );
  // Board addresses come from the names, so a matched screen keeps its name,
  // unless its heading is another one or the settings name it.
  if (saved?.version === 2 && !rename) {
    const kept = map.screens.filter(({ id, title, heading }) => {
      const before = found.get(id);
      return before && !names.includes(title) && (!heading || !before.heading || heading === before.heading);
    });
    for (const screen of kept) screen.title = found.get(screen.id).title;
    const used = new Set(kept.map(({ title }) => title));
    for (const screen of map.screens.filter((one) => !kept.includes(one))) {
      const base = screen.title;
      for (let n = 2; used.has(screen.title); n++) screen.title = base + ' ' + n;
      used.add(screen.title);
    }
  }
  const change = (id) => ids.get(id) || id;
  for (const screen of map.screens) {
    screen.id = change(screen.id);
    if (screen.of) screen.of = change(screen.of);
    if (screen.pair) screen.pair = change(screen.pair);
  }
  for (const link of map.links) Object.assign(link, { from: change(link.from), to: change(link.to) });
  for (const window of map.windows || []) window.first = change(window.first);
  return { ...map, last, kept: found.size, ids };
}
