// Finds what is almost in line and almost evenly spaced. A few points off the
// others is rarely meant. This only sees boxes, so it is a hint to look.
const near = 4;
const round = (n) => Math.round(n * 10) / 10;
const most = (values) => {
  const counts = new Map();
  for (const value of values) counts.set(value, (counts.get(value) || 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0] || [undefined, 0];
};
const grouped = (items, keyOf) => {
  const groups = new Map();
  for (const item of items) groups.set(keyOf(item), [...(groups.get(keyOf(item)) || []), item]);
  return groups.values();
};
const half = (n) => Math.round(n * 2) / 2;

// Each item has a name, a box and the list or sheet that it is in.
export function alignment(items, width) {
  const found = [];
  for (const group of grouped(items, ({ within }) => within)) {
    // The edge that a column of things shares. Things side by side share none.
    const starts = group.filter(
      ({ box: [x, , w] }) => Math.abs(x + w / 2 - width / 2) > 1.5 || w > width * 0.6,
    );
    const edges = new Map();
    for (const item of starts) {
      const x = half(item.box[0]);
      edges.set(x, [...(edges.get(x) || []), item]);
    }
    for (const item of starts) {
      const x = half(item.box[0]);
      const mine = edges.get(x).length;
      const [edge, others] =
        [...edges]
          .filter(
            ([at, list]) => at !== x && Math.abs(at - x) < near && list.length >= 3 && list.length > mine * 2,
          )
          .sort((a, b) => Math.abs(a[0] - x) - Math.abs(b[0] - x))[0] || [];
      // Half a point is how a letter is drawn.
      if (!others || Math.abs(edge - x) < 1) continue;
      found.push({
        kind: 'edge',
        item,
        text: `starts at ${round(item.box[0])} pt. ${others.length} others start at ${round(others[0].box[0])}.`,
      });
    }
    // Rows of one kind, one under the other.
    const alike = grouped(group, ({ kind, box: [x, , w, h] }) =>
      [kind, half(x), half(w), Math.round(h / 8)].join(),
    );
    for (const rows of alike) {
      if (rows.length < 4) continue;
      const sorted = rows.toSorted((a, b) => a.box[1] - b.box[1]);
      const gaps = sorted.slice(1).map(({ box }, i) => half(box[1] - sorted[i].box[1] - sorted[i].box[3]));
      const [usual, count] = most(gaps);
      if (count < 3 || count < gaps.length * 0.6 || usual < 0) continue;
      gaps.forEach((gap, i) => {
        if (gap < 0 || Math.abs(gap - usual) < 1 || Math.abs(gap - usual) > 6) return;
        found.push({
          kind: 'spacing',
          item: sorted[i + 1],
          text: `is ${gap} pt below the one before it. The others are ${usual} pt apart.`,
        });
      });
    }
  }
  return found;
}
