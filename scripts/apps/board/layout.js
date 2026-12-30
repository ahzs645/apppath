// Where each screen lies on the board, in the phones' own points. Sections go
// from left to right like words, and a long one takes several rows. The screens
// of a workflow go from left to right in the order of its steps.
export const gap = [92, 150];
const heading = 190;
// Room for the arrows between the steps.
const stride = 430;

export function layoutBoard(groups, [width, height], [roomX, roomY] = [16, 9]) {
  const cell = [width + gap[0], height + gap[1]];
  const trees = new Map(
    groups
      .filter(({ rows }) => rows.some(({ parentId }) => parentId))
      .map((group) => [group, tree(group.rows)]),
  );
  const total = groups.reduce((sum, { rows }) => sum + rows.length, 0);
  let best;
  for (let columns = 1; columns <= Math.max(1, Math.min(48, total)); columns++) {
    const made = place(columns);
    made.zoom = Math.min(roomX / made.width, roomY / made.height);
    if (!best || made.zoom > best.zoom) best = made;
  }
  return best || { frames: [], titles: [], width: 1, height: 1 };

  function place(columns) {
    const frames = [],
      titles = [];
    let x = 0,
      y = 0,
      tall = 0,
      wide = 0;
    for (const group of groups) {
      const { title, rows } = group;
      const across = Math.min(rows.length, columns);
      const block = trees.get(group) || {
        width: across * cell[0],
        height: Math.ceil(rows.length / columns) * cell[1],
        frames: rows.map((row, i) => ({
          row,
          x: (i % columns) * cell[0],
          y: Math.floor(i / columns) * cell[1],
        })),
      };
      if (x && x + block.width > columns * cell[0]) {
        y += tall;
        x = tall = 0;
      }
      titles.push({ title, x, y: y + heading, width: block.width - gap[0], count: rows.length });
      for (const frame of block.frames)
        frames.push({ row: frame.row, x: x + frame.x, y: y + heading + frame.y });
      tall = Math.max(tall, heading + block.height);
      x += block.width;
      wide = Math.max(wide, x);
    }
    return { frames, titles, width: wide - gap[0], height: y + tall - gap[1] };
  }

  // Each screen has what follows it on its right: first the ways that go on,
  // one under the other, then the ends in a few columns.
  function tree(rows) {
    const after = (id) => rows.filter(({ parentId }) => parentId === id);
    const step = [width + stride, cell[1]];
    const build = (row) => {
      const next = after(row.id);
      const frames = [{ row, x: 0, y: 0 }];
      let y = 0,
        right = 0;
      const ends = next.filter(({ id }) => !after(id).length);
      for (const child of next) {
        if (ends.includes(child)) continue;
        const block = build(child);
        for (const frame of block.frames) frames.push({ ...frame, x: frame.x + step[0], y: frame.y + y });
        y += block.height;
        right = Math.max(right, block.width);
      }
      const columns = ends.length < 4 ? 1 : Math.ceil(Math.sqrt(ends.length * 1.6));
      ends.forEach((child, i) =>
        frames.push({
          row: child,
          x: step[0] + (i % columns) * cell[0],
          y: y + Math.floor(i / columns) * cell[1],
        }),
      );
      if (ends.length) {
        y += Math.ceil(ends.length / columns) * cell[1];
        right = Math.max(right, columns * cell[0]);
      }
      return { frames, width: next.length ? step[0] + right : cell[0], height: Math.max(cell[1], y) };
    };
    return build(rows.find(({ parentId }) => !parentId));
  }
}
