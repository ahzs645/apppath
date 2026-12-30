// Where the crawler may go. A person writes this for a screen, in the app's
// settings or on the map page, and both use this file. By screen name:
//   "Projects": { "follow": ["UNBC campus"], "block": ["Project folder"] }
//   "Map legend": { "stop": true }
//   "Search": { "rows": 3 }
// "*" is every screen.
const parts = { stop: 'boolean', block: 'list', follow: 'list', rows: 'number' };

const plain = (text) =>
  String(text || '')
    .toLowerCase()
    .replace(/\d[\d.,]*/g, '#')
    .replace(/\s+/g, ' ')
    .trim();
// The whole name of a control, or its first line. "Flight*" is all that starts so.
const says = (phrase, text) =>
  !!text &&
  (phrase.endsWith('*') ? plain(text).startsWith(plain(phrase.slice(0, -1))) : plain(text) === plain(phrase));
export const isNamed = (list, { name, label }) =>
  !!list?.some((phrase) => says(phrase, name) || says(phrase, label));

export function checkPlan(plan, where = 'plan') {
  if (!plan || typeof plan !== 'object' || Array.isArray(plan))
    throw Error(`${where} is not a list by screen`);
  for (const [screen, rule] of Object.entries(plan)) {
    if (!rule || typeof rule !== 'object') throw Error(`${where}, “${screen}” has no rule`);
    for (const [key, value] of Object.entries(rule)) {
      const kind =
        Array.isArray(value) && value.every((one) => typeof one === 'string') ? 'list' : typeof value;
      if (parts[key] !== kind || (kind === 'number' && !(value >= 0)))
        throw Error(`${where}, “${screen}”: “${key}” is ${parts[key] ? 'a ' + parts[key] : 'not known'}`);
    }
  }
  return plan;
}

// The rule for a screen. A state such as "Projects, taller" has two names.
export function ruleOf(plan = {}, names = []) {
  const rule = { block: [], follow: [] };
  for (const name of new Set(['*', ...names])) {
    if (!Object.hasOwn(plan, name)) continue;
    const { stop, block = [], follow = [], rows } = plan[name];
    rule.block.push(...block);
    rule.follow.push(...follow);
    if (stop !== undefined) rule.stop = stop;
    if (rows !== undefined) rule.rows = rows;
  }
  return rule;
}

// What the rule says about each control: block, follow, left (its list has
// chosen rows and this is not one of them) or nothing.
export function wishes(items, rule, isBack = () => false) {
  const followed = items.map(
    (item) => item.tap !== 'never' && !isNamed(rule.block, item) && isNamed(rule.follow, item),
  );
  const chosen = new Set(items.filter((_, i) => followed[i]).map(({ list }) => list));
  chosen.delete(undefined);
  return items.map((item, i) => {
    if (isNamed(rule.block, item) || (rule.stop && !isBack(item))) return 'block';
    if (followed[i]) return 'follow';
    return chosen.has(item.list) ? 'left' : undefined;
  });
}

// Changes one thing in a plan and leaves out rules that say nothing.
export function changePlan(plan, screen, change) {
  const rule = { ...plan[screen], ...change };
  for (const [key, value] of Object.entries(rule))
    if (value === undefined || value === false || (Array.isArray(value) && !value.length)) delete rule[key];
  const next = { ...plan, [screen]: rule };
  if (!Object.keys(rule).length) delete next[screen];
  return next;
}
export function wish(plan, screen, item, value) {
  const { block = [], follow = [] } = plan[screen] || {};
  const phrase = item.label || item.name;
  const without = (list) => list.filter((one) => !isNamed([one], item));
  return changePlan(plan, screen, {
    block: [...without(block), ...(value === 'block' ? [phrase] : [])],
    follow: [...without(follow), ...(value === 'follow' ? [phrase] : [])],
  });
}

// The screens that no way leads to when some links are cut.
export function cutOff(screens, links, first, isCut) {
  const reach = (list) => {
    const found = new Set([first]);
    for (const at of found) for (const { from, to } of list) if (from === at) found.add(to);
    return found;
  };
  const [all, left] = [reach(links), reach(links.filter((link) => !isCut(link)))];
  return new Set(screens.map(({ id }) => id).filter((id) => all.has(id) && !left.has(id)));
}

// What a plan names that the crawl did not find, so that a name which is a
// little different does not go unnoticed.
export function unmatched(plan, screens) {
  const words = [];
  for (const [name, { block = [], follow = [] }] of Object.entries(plan)) {
    const on = screens.filter(({ title }) => name === '*' || title === name);
    if (!on.length) words.push(`no screen “${name}”`);
    else
      for (const phrase of [...follow, ...block])
        if (!on.some(({ items }) => items.some((item) => isNamed([phrase], item))))
          words.push(`no “${phrase}” on ${name === '*' ? 'any screen' : `“${name}”`}`);
  }
  return words;
}
