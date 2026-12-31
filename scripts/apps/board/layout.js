// Where each screen lies on the board, in the phones' own points. Sections go
// from left to right like words, and a long one takes several rows. A workflow
// goes from the top down: a phone is tall and narrow, so a screen with many ways
// out spreads into a row.
export const gap = [92, 170];
export const heading = 190;
// Between the screens of a workflow there is room for lines beside each one, and
// for their names under a row.
const lanes = 120;
export const fall = 310;
// Between the rows of the last screens, for a name, the name of a line and its head.
const short = 270;

export function layoutBoard(groups, [width, height], [roomX, roomY] = [16, 9]) {
  const cell = [width + gap[0], height + gap[1]];
  const trees = new Map(
    groups
      .filter(({ rows }) => rows.some(({ parentId }) => parentId))
      .map((group) => {
        // Try a few widths, and keep the one that shows the screens largest.
        let best;
        for (let across = 2; across <= 40; across = Math.ceil(across * 1.25)) {
          const made = tree(group.rows, across * (width + lanes));
          made.zoom = Math.min(roomX / made.width, roomY / (made.height + heading));
          if (!best || made.zoom > best.zoom * 1.02) best = made;
        }
        return [group, best];
      }),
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
          close: true,
        })),
      };
      if (x && x + block.width > columns * cell[0]) {
        y += tall;
        x = tall = 0;
      }
      titles.push({ title, x, y: y + heading, width: block.width - gap[0], count: rows.length });
      for (const frame of block.frames) frames.push({ ...frame, x: x + frame.x, y: y + heading + frame.y });
      tall = Math.max(tall, heading + block.height);
      x += block.width;
      wide = Math.max(wide, x);
    }
    return { frames, titles, width: wide - gap[0], height: y + tall - gap[1] };
  }

  // Each screen has what follows it below: first the ways that go on, side by
  // side, then the ends in a few rows. What is too wide goes on in a next row.
  function tree(rows, limit) {
    const after = (id) => rows.filter(({ parentId }) => parentId === id);
    const step = [width + lanes, height + fall];
    const build = (row) => {
      const next = after(row.id);
      if (!next.length) return { frames: [{ row, x: 0, y: 0 }], width: step[0], height: step[1] };
      const ends = next.filter(({ id }) => !after(id).length);
      const blocks = next.filter((child) => !ends.includes(child)).map(build);
      if (ends.length) {
        const columns =
          ends.length < 6
            ? ends.length
            : Math.min(Math.ceil(Math.sqrt(ends.length * 3)), Math.max(3, Math.floor(limit / step[0])));
        blocks.push({
          frames: ends.map((child, i) => ({
            row: child,
            x: (i % columns) * step[0],
            y: Math.floor(i / columns) * (height + short),
          })),
          width: columns * step[0],
          height: Math.ceil(ends.length / columns) * (height + short) + fall - short,
        });
      }
      const shelves = [];
      for (const block of blocks) {
        const last = shelves.at(-1);
        if (last && last.width + block.width <= limit) {
          last.blocks.push(block);
          last.width += block.width;
          last.height = Math.max(last.height, block.height);
        } else shelves.push({ blocks: [block], width: block.width, height: block.height });
      }
      const wide = Math.max(...shelves.map((shelf) => shelf.width));
      const frames = [{ row, x: (wide - step[0]) / 2, y: 0 }];
      let y = step[1];
      for (const shelf of shelves) {
        let x = (wide - shelf.width) / 2;
        for (const block of shelf.blocks) {
          for (const frame of block.frames) frames.push({ row: frame.row, x: x + frame.x, y: y + frame.y });
          x += block.width;
        }
        y += shelf.height;
      }
      return { frames, width: wide, height: y };
    };
    const made = build(rows.find(({ parentId }) => !parentId));
    // Without the empty edge that is left of some screens.
    const left = Math.min(...made.frames.map(({ x }) => x));
    for (const frame of made.frames) frame.x -= left - lanes / 2;
    return made;
  }
}
