// The arrows of a workflow, from the control that is pressed to the screen that
// it opens. They lie under the pictures. Those of the live screen are on top.
const svg = 'http://www.w3.org/2000/svg';
const few = 14;

// Right angles with round corners, so that ways from one screen share a line.
function tidyPath(from, to, [width, height]) {
  const [sx, sy, ex, ey] = [from.x + width, from.y + height / 2, to.x - 14, to.y + height / 2];
  const middle = [ex - 200, ey];
  if (sy === ey) return { d: `M${sx} ${sy}H${ex}`, middle, start: [sx, sy] };
  const turn = sx + 90;
  const r = 40 * Math.sign(ey - sy);
  return {
    d: `M${sx} ${sy}H${turn - 40}Q${turn} ${sy} ${turn} ${sy + r}V${ey - r}Q${turn} ${ey} ${turn + 40} ${ey}H${ex}`,
    middle,
    start: [sx, sy],
  };
}

export function arrowPath(from, to, [width, height], start) {
  const at = start ? [from.x + (width * start[0]) / 100, from.y + (height * start[1]) / 100] : undefined;
  const right = to.x > from.x + width,
    left = to.x + width < from.x;
  const [sx, sy] = at || [from.x + (left ? 0 : width), from.y + height * (left ? 0.82 : 0.5)];
  if (right || left) {
    // It ends beside the other screen, near the height where it began.
    const ex = right ? to.x - 14 : to.x + width + 14;
    const ey = left ? to.y + height * 0.82 : Math.min(to.y + height * 0.7, Math.max(to.y + height * 0.2, sy));
    const bend = Math.max(110, Math.abs(ex - sx) * 0.45) * (right ? 1 : -1);
    return {
      d: `M${sx} ${sy}C${sx + bend} ${sy} ${ex - bend} ${ey} ${ex} ${ey}`,
      middle: [ex + (right ? -200 : 200), ey],
      start: [sx, sy],
    };
  }
  const down = to.y > from.y;
  const ex = to.x + width / 2,
    ey = down ? to.y - 14 : to.y + height + 14;
  const bend = Math.max(110, Math.abs(ey - sy) * 0.45) * (down ? 1 : -1);
  return {
    d: `M${sx} ${sy}C${sx} ${sy + bend} ${ex} ${ey - bend} ${ex} ${ey}`,
    middle: [ex, ey - (down ? 70 : -70)],
    start: [sx, sy],
  };
}

export function createArrows(sheet, { startsOf }) {
  const layer = (name) => {
    const el = document.createElementNS(svg, 'svg');
    el.setAttribute('class', 'arrows ' + name);
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = `<defs><marker id="arrow-${name}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse"><path d="M0 0 10 5 0 10z"/></marker></defs><g></g>`;
    return el;
  };
  const [under, over] = [layer('under'), layer('over')];
  const labels = document.createElement('div');
  labels.className = 'arrow-labels';
  const line = (link, name, places, size) => {
    const [from, to] = [places.get(link.from), places.get(link.to)];
    if (!from || !to || from === to) return undefined;
    const tidy = name === 'under' && to.row.parentId === link.from && to.x > from.x + size[0];
    const path = tidy ? tidyPath(from, to, size) : arrowPath(from, to, size, startsOf(from.row)?.[link.to]);
    const el = document.createElementNS(svg, 'g');
    if (link.drawn) el.setAttribute('class', link.note ? 'drawn note' : 'drawn');
    const curve = document.createElementNS(svg, 'path');
    curve.setAttribute('d', path.d);
    curve.setAttribute('marker-end', `url(#arrow-${name})`);
    el.append(curve);
    if (name === 'over') {
      const dot = document.createElementNS(svg, 'circle');
      dot.setAttribute('cx', path.start[0]);
      dot.setAttribute('cy', path.start[1]);
      el.append(dot);
    }
    return { el, path, link };
  };
  return {
    // Pointing at a screen shows every arrow to and from it.
    draw(places, size, live, pointed) {
      const current = pointed || live;
      let hidden = 0;
      const rows = [...places.values()].map(({ row }) => row).filter(({ links }) => links);
      const groups = Map.groupBy ? Map.groupBy(rows, ({ group }) => group) : new Map();
      if (!Map.groupBy)
        for (const row of rows) groups.set(row.group, [...(groups.get(row.group) || []), row]);
      const base = [],
        front = [];
      for (const list of groups.values()) {
        const links = list.flatMap((row) => row.links);
        const small = links.length <= few;
        for (const link of links) {
          // On a large map only the shortest ways are always there.
          const shortest = places.get(link.to)?.row.parentId === link.from;
          if (link.from === current?.id || (pointed && link.to === pointed.id)) front.push([link, true]);
          else if (small || shortest || link.drawn) base.push([link, small || link.drawn]);
          else hidden++;
        }
      }
      const make = (list, name) =>
        list.flatMap(([link, named]) => {
          const made = line(link, name, places, size);
          return made ? { ...made, named } : [];
        });
      const [below, above] = [make(base, 'under'), make(front, 'over')];
      under.querySelector('g').replaceChildren(...below.map(({ el }) => el));
      over.querySelector('g').replaceChildren(...above.map(({ el }) => el));
      const stacked = [];
      labels.replaceChildren(
        ...[...below, ...(above.length > few ? [] : above)].flatMap(({ link, path, named }) => {
          if (!named) return [];
          const button = document.createElement('button');
          button.className = 'arrow-label';
          button.textContent = link.label;
          button.dataset.to = link.to;
          button.dataset.from = link.from;
          if (link.drawn) button.dataset.drawn = '';
          if (link.from === current?.id || (pointed && link.to === pointed.id)) button.dataset.on = '';
          // The names of the live screen's arrows are beside the phone, so that
          // each is in reach. The others are where their arrow ends. Those that
          // would cover each other go one under the other.
          const from = places.get(link.from);
          const mine = link.from === current?.id;
          const back = places.get(link.to).x + size[0] < from.x;
          const [x, y] = mine ? [back ? from.x - 24 : from.x + size[0] + 24, path.start[1]] : path.middle;
          const near = stacked.find((spot) => spot.x === x && Math.abs(spot.y - y) < 60);
          if (near) near.n++;
          else stacked.push({ x, y, n: 0 });
          if (mine) button.dataset.side = back ? 'left' : 'right';
          button.style.cssText = `left:${x}px;top:${near?.y ?? y}px;--n:${near?.n ?? 0}`;
          return button;
        }),
      );
      sheet.prepend(under);
      sheet.append(over, labels);
      return hidden;
    },
  };
}
