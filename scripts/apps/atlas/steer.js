// The crawler's side of the map page: what it did with each control, and the
// plan that says where it may go. While `npm run atlas -- --watch` serves the
// page, a change counts at once. On the site it stays in the browser to copy.
import { changePlan, cutOff, isNamed, ruleOf, wish, wishes } from './plan.js';

const make = (tag, text, name) => {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  if (name) el.className = name;
  return el;
};
// Every state in the page's words, and the colour group it has.
const said = {
  done: ['Followed', 'went'],
  full: ['Followed, but the map was full', 'left'],
  failed: ['Did not answer', 'left'],
  same: ['More of the same', 'left'],
  familiar: ['Did the same on other screens', 'left'],
  left: ['Others were chosen', 'left'],
  waiting: ['Not tried yet', 'open'],
  deep: ['Too many taps away', 'open'],
  blocked: ['Blocked', 'stop'],
  never: ['Never pressed', 'stop'],
};
const goesBack = /(?:^|[‹<←,]\s*)(?:back|close|cancel|done|dismiss|not now)$/i;
const isBack = ({ name }) => goesBack.test((name || '').trim());
const pressed = ['button', 'tab', 'switch', 'link', 'menuitem', 'radio'];

export function createSteer({ app, live, onChange }) {
  const key = 'apppath-crawl-plan:' + app;
  let map,
    base = {},
    plan = {},
    cut = new Set();
  const kept = () => {
    try {
      return JSON.parse(localStorage.getItem(key)) || undefined;
    } catch {
      return undefined;
    }
  };
  const nameOf = (screen) => screen.key || screen.title;
  const rules = (screen) => {
    const of = screen.state && map.screens.find(({ id }) => id === screen.of);
    return ruleOf(plan, [...(of ? [nameOf(of)] : []), nameOf(screen)]);
  };
  const plans = (screen) => wishes(screen.items, rules(screen), isBack);
  const linkOf = (screen, item) =>
    map.links.find(
      ({ from, kind, name, box }) =>
        from === screen.id && kind === item.kind && name === item.name && String(box) === String(item.box),
    ) || map.links.find(({ from, name }) => from === screen.id && name === item.name);
  // What happened to a control: [words, group].
  function stateOf(screen, item) {
    if (!item.name || !pressed.includes(item.kind)) return undefined;
    const link = linkOf(screen, item);
    const reason = screen.never?.find(([name]) => name === item.name)?.[1];
    const tap = item.tap || (reason ? 'never' : link ? 'done' : undefined);
    if (!tap) return undefined;
    const [words, group] = said[tap];
    if (tap === 'never') return [`${words}: “${reason}”`, group];
    if (tap === 'done') {
      const to = link && map.screens.find(({ id }) => id === link.to);
      return [to ? 'Went to ' + to.title : 'Stayed on this screen', group];
    }
    return [words, group];
  }
  // The colour group of every control, with what is planned since.
  function groups(screen) {
    const wanted = plans(screen);
    return screen.items.map((item, i) => {
      const group = stateOf(screen, item)?.[1];
      if (!group || group === 'stop') return group;
      return wanted[i] === 'block' ? 'stop' : wanted[i] === 'left' ? 'left' : group;
    });
  }
  function count(screen) {
    const all = { went: 0, left: 0, open: 0, stop: 0 };
    for (const group of groups(screen)) if (group) all[group]++;
    return all;
  }
  function weigh() {
    if (!map?.screens.length) return (cut = new Set());
    const blocked = new Map(map.screens.map((screen) => [screen.id, plans(screen)]));
    const at = new Map(map.screens.map((screen) => [screen.id, screen]));
    const isCut = ({ from, name, kind }) => {
      const i = at.get(from).items.findIndex((item) => item.name === name && item.kind === kind);
      return ['block', 'left'].includes(blocked.get(from)[i]);
    };
    const window = map.windows.find(({ id }) => id === map.screens[0].window);
    cut = cutOff(map.screens, map.links, window?.first || map.screens[0].id, isCut);
  }
  function set(next) {
    plan = next;
    if (!live)
      try {
        if (JSON.stringify(plan) === JSON.stringify(base)) localStorage.removeItem(key);
        else localStorage.setItem(key, JSON.stringify(plan));
      } catch {
        // It lasts until the page is closed.
      }
    weigh();
    onChange(plan);
  }

  const setting = (tag, title, note, input) => {
    const el = make(tag, undefined, 'setting');
    const text = make('span', title);
    if (note) text.append(make('small', note));
    el.append(text, ...(input ? [input] : []));
    return el;
  };
  const pick = (name, label, options, value, act) => {
    const el = make('select');
    el.dataset.name = name;
    el.setAttribute('aria-label', label);
    for (const [value, words] of options) el.append(new Option(words, value));
    el.value = value;
    el.onchange = () => act(el.value);
    return el;
  };
  const choices = [
    ['', 'Auto'],
    ['follow', 'Follow'],
    ['block', 'Block'],
  ];
  function control(screen, item, wanted) {
    const state = stateOf(screen, item);
    const title = item.label || item.name;
    const own = ruleOf(plan, [nameOf(screen)]);
    const value = isNamed(own.block, item) ? 'block' : isNamed(own.follow, item) ? 'follow' : '';
    const later = newer(wanted, item.tap || (state?.[1] === 'went' && 'done'));
    const row = setting(
      'div',
      title,
      later || state?.[0] || 'Not recorded',
      item.tap === 'never'
        ? undefined
        : pick(item.name, `What the crawler does with ${title}`, choices, value, (next) =>
            set(wish(plan, nameOf(screen), item, next)),
          ),
    );
    row.dataset.group = wanted === 'block' ? 'stop' : wanted === 'left' ? 'left' : state?.[1] || 'open';
    row.prepend(make('i', undefined, 'dot'));
    return row;
  }
  // Said when the plan is newer than the crawl.
  const newer = (wanted, tap) => {
    if (wanted === 'block' && tap !== 'blocked') return live ? 'Blocked' : 'Will be blocked';
    if (wanted === 'left' && tap !== 'left') return 'Will be left, others are chosen';
    return wanted === 'follow' && tap !== 'done' ? 'Will be followed' : '';
  };

  function draw(node, screen, hover) {
    if (screen.outside) return node.replaceChildren(make('p', 'The crawler does not leave the app.'));
    const rule = ruleOf(plan, [nameOf(screen)]);
    const wanted = plans(screen);
    const rows = screen.items.some(({ row }) => row !== undefined);
    const stop = Object.assign(make('input'), { type: 'checkbox', role: 'switch', checked: !!rule.stop });
    stop.dataset.name = 'stop';
    stop.onchange = () => set(changePlan(plan, nameOf(screen), { stop: stop.checked }));
    const card = make('section', undefined, 'card');
    const whole = setting('label', 'Stop at this screen', 'Press nothing on it', stop);
    whole.classList.add('switch');
    card.append(whole);
    if (rows) {
      const numbers = [0, 1, 2, 3, 5, 10, 20];
      if (rule.rows !== undefined && rule.rows !== 999 && !numbers.includes(rule.rows))
        numbers.push(rule.rows);
      const options = [
        ['', 'Auto'],
        ...numbers.map((n) => [String(n), n ? String(n) : 'None']),
        ['999', 'All'],
      ];
      const many = pick('rows', 'Rows to try in each list', options, String(rule.rows ?? ''), (value) =>
        set(changePlan(plan, nameOf(screen), { rows: value ? Number(value) : undefined })),
      );
      card.append(setting('div', 'Rows to try in each list', '', many));
    }
    const list = make('section', undefined, 'card');
    screen.items.forEach((item, i) => {
      if (!item.name || !pressed.includes(item.kind)) return;
      const row = control(screen, item, wanted[i]);
      row.onpointerenter = () => hover(i, true);
      row.onpointerleave = () => hover(i, false);
      list.append(row);
    });
    const focused = node.contains(document.activeElement) && document.activeElement.dataset.name;
    node.replaceChildren(
      card,
      make('h3', 'What it does with each button'),
      // Every "Follow" in a list leaves out the rows that are not chosen.
      ...(rows ? [make('p', 'Follow some rows of a list, and the others are left.')] : []),
      list,
    );
    if (focused) [...node.querySelectorAll('[data-name]')].find((el) => el.dataset.name === focused)?.focus();
  }

  return {
    setMap(next) {
      map = next;
      if (!live) {
        base = map.plan || {};
        plan = kept() || base;
      }
      weigh();
    },
    setPlan(next) {
      if (JSON.stringify(next) === JSON.stringify(plan)) return false;
      plan = next;
      weigh();
      return true;
    },
    get changed() {
      return !live && JSON.stringify(plan) !== JSON.stringify(base);
    },
    undo: () => set(base),
    text: () => '"plan": ' + JSON.stringify(plan, null, 2),
    isCut: (id) => cut.has(id),
    groups,
    count,
    draw,
  };
}
