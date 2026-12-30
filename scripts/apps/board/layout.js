// Where each screen lies on the board, in the phones' own points. Sections go
// from left to right like words, and a long one takes several rows.
export const gap = [92, 150];
const heading = 190;

export function layoutBoard(groups, [width, height], [roomX, roomY] = [16, 9]) {
  const cell = [width + gap[0], height + gap[1]];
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
    for (const { title, rows } of groups) {
      const across = Math.min(rows.length, columns);
      if (x && x + across > columns) {
        y += tall;
        x = tall = 0;
      }
      titles.push({
        title,
        x: x * cell[0],
        y: y + heading,
        width: across * cell[0] - gap[0],
        count: rows.length,
      });
      rows.forEach((row, i) =>
        frames.push({
          row,
          x: (x + (i % columns)) * cell[0],
          y: y + heading + Math.floor(i / columns) * cell[1],
        }),
      );
      tall = Math.max(tall, heading + Math.ceil(rows.length / columns) * cell[1]);
      x += across;
      wide = Math.max(wide, x);
    }
    return { frames, titles, width: wide * cell[0] - gap[0], height: y + tall - gap[1] };
  }
}
