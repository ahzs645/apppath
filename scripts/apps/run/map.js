// Where a run is on the map of an app: its screens and the links between them,
// from the workflows and links that AppPath knows.
import { wayTo } from '../board/path.js';
import { flowRows, readFlows } from '../board/flows.js';
import { joinLinks, readLinks } from '../board/links.js';

export function mapRows(views, texts) {
  const text = texts.join('\n');
  const flows = new Map(readFlows(text).flows.map((flow) => [flow.name + '\n' + flow.start, flow]));
  const rows = views.map((view) => ({ ...view }));
  rows.push(...flowRows([...flows.values()], rows));
  joinLinks(rows, readLinks(text).links);
  // A note says what happens, and nobody can do it.
  for (const row of rows) if (row.links) row.links = row.links.filter(({ steps }) => steps?.length);
  return rows;
}
// The screens with a way from or to them.
export function linked(rows) {
  const known = new Set(rows.flatMap(({ links = [] }) => links.flatMap(({ from, to }) => [from, to])));
  return rows.filter(({ id }) => known.has(id));
}

const plain = (name = '') =>
  name
    .toLowerCase()
    .replace(/\d+(?:[.,]\d+)*/g, '#')
    .replace(/\s+/g, ' ')
    .trim();
// Looking and scrolling leave the screen where it is.
const quiet = ({ do: what }) => ['see', 'scroll', 'set', 'drag'].includes(what);
function same(link, step) {
  if (link.do !== step.do) return false;
  if (link.do === 'key') return link.key === step.key;
  if (link.do === 'type')
    return link.text === step.text && (!link.name || plain(step.name).includes(plain(link.name)));
  if (link.name)
    return !!step.name && (link.nth || 0) === (step.nth || 0) && plain(step.name).includes(plain(link.name));
  return !!step.at && !!link.at && Math.hypot(link.at[0] - step.at[0], link.at[1] - step.at[1]) < 6;
}
const exact = (link, step) => !link.name || plain(link.name) === plain(step.name);
const wordsOf = (run, index) => new Set((run.screens[index]?.words || []).map((line) => plain(line[4])));
function alike(a, b) {
  if (!a.size || !b.size) return 0;
  let shared = 0;
  for (const word of a) if (b.has(word)) shared++;
  return shared / (a.size + b.size - shared);
}

// The screens whose own controls are all there now. A control that many screens
// have, such as a tab, says nothing about which one it is.
function fitting(app) {
  const names = new Map(
    linked(app).map((row) => [
      row.id,
      new Set(
        (row.links || []).flatMap(({ steps: [{ do: what, name }] }) =>
          what === 'tap' && name ? [plain(name)] : [],
        ),
      ),
    ]),
  );
  const count = new Map();
  for (const set of names.values()) for (const name of set) count.set(name, (count.get(name) || 0) + 1);
  const rare = Math.max(3, names.size / 8);
  return (words) => {
    const said = [...words];
    const there = (name) => said.some((line) => line === name || line.startsWith(name + ','));
    const fits = [...names].flatMap(([id, set]) => {
      const own = [...set].filter((name) => count.get(name) <= rare);
      return own.length > 1 && [...set].every(there) ? [[id, own.length]] : [];
    });
    const most = Math.max(...fits.map(([, n]) => n));
    return fits.filter(([, n]) => n === most).map(([id]) => id);
  };
}

export function follow(rows, run) {
  const known = new Map(rows.map((row) => [row.id, row]));
  const fit = fitting(rows.filter(({ app }) => app === run.app));
  const visited = new Set();
  const seen = [];
  let at = new Set(),
    going = [];
  const arrive = (ids) => {
    at = new Set(ids);
    for (const id of ids) visited.add(id);
  };
  for (const { step, ok, before, after } of run.steps) {
    if (!ok) continue;
    if (step.do === 'open') {
      going = [];
      arrive(
        rows
          .filter(({ id, view, steps }) => id === step.view || (view?.id === step.view && !steps?.length))
          .map(({ id }) => id),
      );
    } else if (!quiet(step)) {
      const tries = [
        ...[...at].flatMap((id) =>
          (known.get(id)?.links || []).map((link) => [link, link.steps.filter((s) => !quiet(s))]),
        ),
        ...going,
      ].filter(([, [next]]) => next && same(next, step));
      // “Home” before “Home screen settings”, if both could be meant.
      const best = tries.some(([, [next]]) => exact(next, step))
        ? tries.filter(([, [next]]) => exact(next, step))
        : tries;
      going = best.flatMap(([link, [, ...rest]]) => (rest.length ? [[link, rest]] : []));
      const there = best.flatMap(([link, rest]) => (rest.length === 1 ? [link.to] : []));
      const now = wordsOf(run, after);
      if (there.length) arrive(there);
      else if (alike(wordsOf(run, before), now) < 0.85) {
        // An unknown way. It can still lead back to a screen of before.
        arrive(seen.findLast(({ words }) => alike(words, now) > 0.9)?.at || []);
      }
    }
    // Nothing led here that is on the map. The screen itself can still say it.
    if (!quiet(step) && !going.length && ![...at].some((id) => known.get(id)?.links?.length)) {
      const found = fit(wordsOf(run, after));
      if (found.length) arrive([...at, ...found]);
    }
    if (at.size) seen.push({ words: wordsOf(run, after), at: [...at] });
  }
  return { visited, at: [...at] };
}

const length = (way) => way.reduce((sum, { steps }) => sum + steps.length, 0);
// The shortest way from any of the places where the phone can be.
export const shortest = (rows, from, to) =>
  from
    .flatMap((id) => {
      const way = wayTo(rows, id, to);
      return way ? [way] : [];
    })
    .sort((a, b) => length(a) - length(b))[0];

// By its id or its title. A title can be on several screens.
export function screenCalled(rows, text) {
  const exactly = rows.find(({ id }) => id === text);
  if (exactly) return exactly;
  const wanted = plain(text);
  const found = rows.filter(({ title }) => plain(title) === wanted);
  const ways = linked(found.length ? rows : []);
  const good = found.filter((row) => ways.includes(row));
  const [one, ...others] = good.length ? good : found;
  if (!one) throw Error(`There is no screen called “${text}”. read_map and list_views have their names.`);
  if (others.length)
    throw Error(
      `Several screens are called “${text}”: ${[one, ...others]
        .slice(0, 12)
        .map(({ id }) => id)
        .join(', ')}. Give one of these ids.`,
    );
  return one;
}
