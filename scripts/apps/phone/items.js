// What can be on the home screen: an icon { id, app }, a widget { id, kind, size, chosen }
// and a stack of widgets of one size { id, size, stack: [{ id, kind, chosen }], at }.
// Each of these takes the list and gives a new one.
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
