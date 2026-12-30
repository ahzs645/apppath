// The shortest way through an app from one screen to another, as the links that
// lead there.
export function wayTo(rows, from, to) {
  if (from === to) return [];
  const known = new Map(rows.map((row) => [row.id, row]));
  const cameBy = new Map([[from, undefined]]);
  const line = [from];
  while (line.length) {
    const links = known.get(line.shift())?.links || [];
    for (const link of links) {
      if (cameBy.has(link.to) || !known.has(link.to)) continue;
      cameBy.set(link.to, link);
      line.push(link.to);
      if (link.to !== to) continue;
      const way = [];
      for (let step = link; step; step = cameBy.get(step.from)) way.unshift(step);
      return way;
    }
  }
  return undefined;
}
// Where the app begins, for a screen that links lead to.
export function firstOf(rows, row) {
  const known = new Map(rows.map((item) => [item.id, item]));
  let first = row;
  for (let i = 0; first?.parentId && i < 60; i++) first = known.get(first.parentId);
  return first || row;
}
