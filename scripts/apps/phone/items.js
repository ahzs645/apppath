// What can be on the home screen: an icon { id, app }, a folder { id, folder: [app], name },
// a widget { id, kind, size, chosen } and a stack of widgets of one size
// { id, size, stack: [{ id, kind, chosen }], at }. Each of these takes the list and gives a
// new one.
const fresh = (letter) => letter + crypto.randomUUID().slice(0, 8);
export const freshId = () => fresh('w');

/** The widgets of one thing on the home screen. An icon has none. */
export const widgetsIn = ({ id, kind, chosen, stack }) => stack || (kind ? [{ id, kind, chosen }] : []);
/** The widget that a stack shows now, or the widget itself. */
export const shownIn = (item) =>
  item.stack ? item.stack[Math.max(0, Math.min(item.at || 0, item.stack.length - 1))] : item;

export const changed = (items, id, next) =>
  items.map((item) => (item.id === id ? { ...item, ...next } : item));
export const without = (items, id) => items.filter((item) => item.id !== id);

/** A change of one widget, also of one in a stack. */
export const changedWidget = (items, id, next) =>
  items.map((item) =>
    item.stack
      ? { ...item, stack: changed(item.stack, id, next) }
      : item.id === id
        ? { ...item, ...next }
        : item,
  );

/** An icon becomes a widget of its app in the same place. */
export const iconToWidget = (items, app, { kind, size }) =>
  items.map((item) => (item.app === app ? { id: freshId(), kind, size, chosen: {}, as: app } : item));
/** And back. An app has one icon, so one that was elsewhere comes here. */
export const widgetToIcon = (items, id, app) =>
  items.filter((item) => item.app !== app).map((item) => (item.id === id ? { id: 'app-' + app, app } : item));

/** Two things can be one stack when both are widgets and have the same size. */
export const canStack = (one, other) => !!one.size && one.size === other.size && one.id !== other.id;
/** The one with `id` goes on top of the one with `onto`. */
export function stacked(items, id, onto) {
  const [one, under] = [id, onto].map((id) => items.find((item) => item.id === id));
  if (!one || !under || !canStack(one, under)) return items;
  const stack = [...widgetsIn(one), ...widgetsIn(under)];
  const whole = {
    id: fresh('s'),
    size: under.size,
    rotate: true,
    suggest: true,
    ...pick(under),
    stack,
    at: 0,
  };
  return without(items, id).map((item) => (item.id === onto ? whole : item));
}
const pick = ({ stack, id, rotate, suggest }) => (stack ? { id, rotate, suggest } : {});
/** A stack with other widgets in it. With one left it is a widget again, and with none it goes. */
export const restacked = (items, id, stack) =>
  items.flatMap((item) => {
    if (item.id !== id) return [item];
    if (!stack.length) return [];
    if (stack.length === 1) return [{ ...stack[0], size: item.size }];
    return [{ ...item, stack, at: Math.min(item.at || 0, stack.length - 1) }];
  });

// Icons and folders can also be in the dock. These take both lists, as { home, dock }.
/** How many things the dock holds. */
export const dockRoom = 4;
export const iconOfApp = (app) => ({ id: 'app-' + app, app });
/** The apps of an icon or a folder. A widget has none. */
export const appsIn = ({ app, folder }) => folder || (app ? [app] : []);
const bothOf = ({ home, dock }, act) => ({ home: act(home), dock: act(dock) });
export const thingOf = ({ home, dock }, id) => [...home, ...dock].find((item) => item.id === id);
/** The folder that has this app, where there is one. */
export const folderOf = ({ home, dock }, app) =>
  [...home, ...dock].find(({ folder }) => folder?.includes(app));

/** Without one thing, which may be an app in a folder. A folder goes with its last app. */
export function taken(places, id) {
  let thing;
  const rest = bothOf(places, (list) =>
    list.flatMap((item) => {
      if (item.id === id) return ((thing = item), []);
      const app = item.folder?.find((one) => 'app-' + one === id);
      if (!app) return [item];
      thing = iconOfApp(app);
      const folder = item.folder.filter((one) => one !== app);
      return folder.length ? [{ ...item, folder }] : [];
    }),
  );
  return { thing, ...rest };
}
/**
 * A thing goes to the place of `to` in a list, or to its end. The dock takes no widgets,
 * and nothing more once it is full.
 */
export function placed(places, id, list, to) {
  const at = places[list].findIndex((item) => item.id === to);
  const from = places[list].findIndex((item) => item.id === id);
  if (from >= 0) {
    const next = [...places[list]];
    next.splice(at < 0 ? next.length : at, 0, ...next.splice(from, 1));
    return { ...places, [list]: next };
  }
  const { thing, ...rest } = taken(places, id);
  if (!thing || (list === 'dock' && (thing.size || places.dock.length >= dockRoom))) return places;
  // Its folder can have gone with it, and then it takes the place of that.
  const after = rest[list].findIndex((item) => item.id === to);
  const next = [...rest[list]];
  next.splice(after >= 0 ? after : at >= 0 ? at : next.length, 0, thing);
  return { ...rest, [list]: next };
}
/** An icon can go into a folder, and on another icon to make one. */
export const canFold = (one, other) => !!one?.app && !!appsIn(other).length && one.id !== other.id;
/** The icon with `id` goes into the folder `onto`, or makes one with the icon `onto`. */
export function folded(places, id, onto, name) {
  const { thing, ...rest } = taken(places, id);
  const under = thingOf(rest, onto);
  if (!under || !canFold(thing, under)) return places;
  const whole = under.folder
    ? { ...under, folder: [...under.folder, thing.app] }
    : { id: fresh('f'), folder: [under.app, thing.app], name };
  return bothOf(rest, (list) => list.map((item) => (item === under ? whole : item)));
}
/** An app of a folder goes to the place of another one in it. */
export const sorted = (places, id, app, to) =>
  bothOf(places, (list) =>
    list.map((item) => {
      if (item.id !== id || !item.folder.includes(app) || !item.folder.includes(to)) return item;
      const folder = [...item.folder];
      folder.splice(item.folder.indexOf(to), 0, ...folder.splice(folder.indexOf(app), 1));
      return { ...item, folder };
    }),
  );
/** Another name for a folder. One without a name keeps the one it had. */
export const renamed = (places, id, name) =>
  bothOf(places, (list) => (name.trim() ? changed(list, id, { name: name.trim() }) : list));
/** Both lists without these apps, which then are only in the App Library. */
export const withoutApps = (places, apps) =>
  apps.reduce((rest, app) => {
    const { home, dock } = taken(rest, 'app-' + app);
    return { home, dock };
  }, places);
/**
 * Both lists as they are kept, with only the apps in `apps`, and the ones that have no
 * place yet at the end of the home screen. A widget that took the place of its app's icon
 * has that app in `as`.
 */
export function settled({ home, dock }, apps) {
  const seen = new Set();
  const own = (app) => apps.includes(app) && !seen.has(app) && !!seen.add(app);
  const clean = (list) =>
    list.flatMap((item) => {
      if (item.app) return own(item.app) ? [item] : [];
      if (!item.folder) return [item];
      const folder = item.folder.filter(own);
      return folder.length ? [{ ...item, folder }] : [];
    });
  const kept = { dock: clean(dock), home: clean(home) };
  const has = (app) => seen.has(app) || home.some(({ as }) => as === app);
  return { ...kept, home: [...kept.home, ...apps.filter((app) => !has(app)).map(iconOfApp)] };
}
