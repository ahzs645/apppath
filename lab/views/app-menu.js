// Which app the list shows, and on which system. One button with the app's icon and name, a
// menu with all apps, and a switch for an app that runs on both systems. The catalogue calls
// TCGer on Android "Android", so that is only a name of rows here.
const $ = (id) => document.getElementById(id);

// What the menu says about each app. One that is not here still has its name.
const known = {
  PGMaps: {
    words: 'Maps of Prince George',
    colour: '#1f8a5b',
    shape:
      'M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Zm0-8.500a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
  },
  TCGer: {
    words: 'Card collection',
    colour: '#5b45c9',
    shape:
      'M9.5 4h8A1.5 1.5 0 0 1 19 5.500v11a1.5 1.5 0 0 1-1.5 1.500h-8A1.5 1.5 0 0 1 8 16.500v-11A1.5 1.5 0 0 1 9.5 4ZM8 7.5 5.6 8.300a1.5 1.5 0 0 0-1 1.900L7.4 19a1.5 1.5 0 0 0 1.9 1l5.7-2',
  },
  iPhone: {
    words: 'Home screen with both apps',
    colour: '#3a3a42',
    shape:
      'M8.5 3h7A2.5 2.5 0 0 1 18 5.500v13a2.5 2.5 0 0 1-2.5 2.500h-7A2.5 2.5 0 0 1 6 18.500v-13A2.5 2.5 0 0 1 8.5 3Zm2 3h3',
  },
};
// The rows of one app on each system, and what is a phone rather than an app.
const systems = { TCGer: { iOS: 'TCGer', Android: 'Android' } };
const phones = ['iPhone'];
const appOf = (rows) =>
  Object.keys(systems).find((app) => Object.values(systems[app]).includes(rows)) || rows;
/** The tree of an app is a workflow, and its button says App tree. So does all that you read. */
export const sayGroup = (name) => (name === 'Workflow: App map' ? 'App tree' : name);
// The same screen on the other system. Screens with one title need no row.
const twins = [
  ['uikit-home', 'android-home'],
  ['uikit-collections', 'android-binders'],
  ['uikit-first', 'android-binder'],
  ['uikit-search', 'android-search'],
  ['uikit-settings', 'android-settings'],
];
/** Where to go in the rows of `app` from the screen `from`. */
export function twinOf(catalogue, from, app) {
  const rows = catalogue.filter((row) => row.app === app);
  const pair = twins.find((ids) => ids.includes(from?.id));
  return (
    (from &&
      appOf(from.app) === appOf(app) &&
      rows.find(({ id, title }) => pair?.includes(id) || title === from.title)) ||
    rows[0]
  );
}
const make = (tag, props, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const drawn = (href) => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.innerHTML = href;
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  return svg;
};
function face(app) {
  const icon = make('i', { className: 'app-icon' });
  icon.style.background = known[app]?.colour || 'var(--muted)';
  icon.append(known[app] ? drawn(`<path d="${known[app].shape}"/>`) : app[0]);
  return icon;
}
export const nameOf = (rows) => (appOf(rows) === rows ? rows : appOf(rows) + ' for ' + rows);

export function createAppMenu(choose) {
  const menu = $('apps');
  const button = $('app-button');
  const system = $('system');
  let here;
  const items = () => [...menu.querySelectorAll('button')];
  const close = () => menu.matches(':popover-open') && menu.hidePopover();
  // Below its button, and never outside the window.
  menu.addEventListener('beforetoggle', ({ newState }) => {
    if (newState !== 'open') return;
    const { left, bottom } = button.getBoundingClientRect();
    menu.style.left = Math.max(8, left) + 'px';
    menu.style.top = bottom + 6 + 'px';
    menu.style.maxHeight = innerHeight - bottom - 14 + 'px';
  });
  menu.addEventListener('toggle', ({ newState }) => {
    button.setAttribute('aria-expanded', String(newState === 'open'));
    if (newState === 'open') (menu.querySelector('[aria-pressed=true]') || items()[0])?.focus();
  });
  menu.onclick = ({ target }) => {
    const app = target.closest('button')?.dataset.app;
    if (!app) return;
    close();
    // The app that you are in stays on its system.
    if (app !== appOf(here)) choose(Object.values(systems[app] || { app }).find((rows) => has.has(rows)));
  };
  system.onclick = ({ target }) => {
    if (target.value && target.value !== here) choose(target.value);
  };
  menu.onkeydown = (event) => {
    const all = [...menu.querySelectorAll('button, a')];
    const at = all.indexOf(document.activeElement);
    const next = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: all.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    all[(next + all.length) % all.length].focus();
  };
  button.onkeydown = (event) => {
    if (event.key !== 'ArrowDown') return;
    event.preventDefault();
    menu.showPopover();
  };
  addEventListener('resize', close);
  let has = new Map();
  return {
    /** The apps that this site has, with how many views each has. */
    show(rows) {
      has = new Map();
      for (const { app } of rows) has.set(app, (has.get(app) || 0) + 1);
      const found = new Set([...has.keys()].map(appOf));
      const order = [...new Set([...Object.keys(known), ...found])].filter((app) => found.has(app));
      const item = (app) => {
        const count = Object.values(systems[app] || { app }).reduce(
          (sum, name) => sum + (has.get(name) || 0),
          0,
        );
        const node = make(
          'button',
          { type: 'button' },
          face(app),
          make('span', {}, app, make('small', { textContent: known[app]?.words || '' })),
          make('output', { textContent: count }),
          drawn('<use href="#done-icon"/>'),
        );
        node.dataset.app = app;
        return node;
      };
      const part = (title, apps) =>
        apps.length ? [make('h2', { textContent: title }), ...apps.map(item)] : [];
      menu.replaceChildren(
        ...part(
          'Apps',
          order.filter((app) => !phones.includes(app)),
        ),
        ...part(
          'Whole phone',
          order.filter((app) => phones.includes(app)),
        ),
        // The engine that draws it is there with the instant preview.
        ...(rows.some(({ id }) => id.startsWith('instant-'))
          ? [make('a', { href: './lab/github/', textContent: 'Open a GitHub link…' })]
          : []),
      );
      // With one app there is nothing to choose.
      button.disabled = order.length < 2;
    },
    pick(rows) {
      here = rows;
      const app = appOf(rows);
      for (const item of items()) item.setAttribute('aria-pressed', String(item.dataset.app === app));
      $('app-name').textContent = app;
      $('app-icon').replaceChildren(face(app));
      const on = Object.entries(systems[app] || {}).filter(([, name]) => has.has(name));
      system.hidden = on.length < 2;
      system.replaceChildren(
        ...on.map(([textContent, value]) => {
          const choice = make('button', { type: 'button', textContent, value });
          choice.setAttribute('aria-pressed', String(value === rows));
          return choice;
        }),
      );
    },
  };
}
