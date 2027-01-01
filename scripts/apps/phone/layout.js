// Where the icons and widgets of the home screen go. They are one list, and each takes
// the first free place on its page. What no longer fits begins the next page.
export const spans = {
  app: [1, 1],
  systemSmall: [2, 2],
  systemMedium: [4, 2],
  systemLarge: [4, 4],
  systemExtraLargePortrait: [4, 6],
};
const smaller = {
  systemExtraLargePortrait: 'systemLarge',
  systemLarge: 'systemMedium',
  systemMedium: 'systemSmall',
};

/** One page for each part of the list: [{ item, size, column, row, wide, tall }], from 0. */
export function paginate(items, { columns, rows }) {
  const pages = [];
  let taken;
  const begin = () => {
    taken = new Set();
    pages.push([]);
  };
  const place = (wide, tall) => {
    for (let row = 0; row + tall <= rows; row++)
      for (let column = 0; column + wide <= columns; column++) {
        const cells = [];
        for (let y = 0; y < tall; y++) for (let x = 0; x < wide; x++) cells.push(`${column + x},${row + y}`);
        if (cells.some((cell) => taken.has(cell))) continue;
        cells.forEach((cell) => taken.add(cell));
        return { column, row, wide, tall };
      }
  };
  begin();
  for (const item of items) {
    let size = item.size || 'app';
    // A phone on its side has no room for a large widget, so it shows a smaller one.
    while (smaller[size] && (spans[size][0] > columns || spans[size][1] > rows)) size = smaller[size];
    const [wide, tall] = spans[size].map((n, i) => Math.min(n, [columns, rows][i]));
    let at = place(wide, tall);
    if (!at) {
      begin();
      at = place(wide, tall);
    }
    pages.at(-1).push({ item, size, ...at });
  }
  return pages;
}

/** The list with one of its things at the place of another. */
export function moved(items, id, to) {
  const from = items.findIndex((item) => item.id === id);
  if (from < 0 || to < 0 || to >= items.length || from === to) return items;
  const next = [...items];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}
/**
 * The home screen as it is kept, with the apps that it does not know yet at the end. A
 * widget that took the place of its app's icon has that app in `as`.
 */
export const arranged = (items, apps) => [
  ...items.filter(({ app }) => !app || apps.includes(app)),
  ...apps
    .filter((id) => !items.some(({ app, as }) => app === id || as === id))
    .map((id) => ({ id: 'app-' + id, app: id })),
];
