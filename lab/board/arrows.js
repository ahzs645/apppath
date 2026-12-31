// The lines of a workflow, from the control that is pressed to the screen that it
// opens. They leave through the nearer side of the phone and go down the gap
// beside it, so that they never cover what is on the screen.
//
// The way of drawing them is adapted from ScreenAtlas,
// https://github.com/rio-sanjuan/screen-atlas, under this licence:
//
// MIT License. Copyright (c) 2026 Ryan San Juan
// Permission is hereby granted, free of charge, to any person obtaining a copy
// of this software and associated documentation files (the "Software"), to deal
// in the Software without restriction, including without limitation the rights
// to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
// copies of the Software, and to permit persons to whom the Software is
// furnished to do so, subject to the following conditions:
// The above copyright notice and this permission notice shall be included in all
// copies or substantial portions of the Software.
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
// IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
// FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
// AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
// LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
// OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
// SOFTWARE.
const svg = 'http://www.w3.org/2000/svg';
const few = 14;
// More lines than this at one screen say less than their number.
const most = 6;
const mix = (a, b, t) => a + (b - a) * t;
const curveAt = ([a, b, c, d], t) =>
  [0, 1].map((i) => {
    const [ab, bc, cd] = [mix(a[i], b[i], t), mix(b[i], c[i], t), mix(c[i], d[i], t)];
    return mix(mix(ab, bc, t), mix(bc, cd, t), t);
  });

// A line that goes back to a screen on the way here.
function isBefore(id, from, places) {
  let row = places.get(from).row;
  for (let i = 0; row?.parentId && i < 60; i++) {
    if (row.parentId === id) return true;
    row = places.get(row.parentId)?.row;
  }
  return false;
}

// Where a line begins: beside the control, on the side of the phone that is
// nearer to it. `lane` keeps lines that leave together apart.
function exitOf(from, [width, height], [cx, cy, w = 0, h = 0], lane) {
  const right = cx >= 50;
  const x = from.x + (width * (right ? Math.min(cx + w / 2 + 1.5, 98) : Math.max(cx - w / 2 - 1.5, 2))) / 100;
  const y = from.y + (height * Math.min(98.5, Math.max(1.5, cy))) / 100;
  const box = w && [
    from.x + (width * (cx - w / 2)) / 100,
    from.y + (height * (cy - h / 2)) / 100,
    (width * w) / 100,
    (height * h) / 100,
  ];
  const beside = 22 + 13 * Math.min(lane, 5);
  return { right, x, y, box, channel: right ? from.x + width + beside : from.x - beside };
}

// The nearest place to go straight down between two heights without crossing a
// screen.
function clearWay(frames, [width, height], [top, bottom], near, wanted) {
  const between = frames.filter(({ y }) => y < bottom && y + height > top);
  const free = (x) => between.every((one) => x < one.x - 24 || x > one.x + width + 24);
  const cost = (x) => Math.abs(x - wanted) + Math.abs(x - near) * 0.6;
  return [near, wanted, ...between.flatMap(({ x }) => [x - 60, x + width + 60])]
    .filter(free)
    .reduce((best, x) => (best === undefined || cost(x) < cost(best) ? x : best), undefined);
}

export function arrowPath(from, to, size, start, lane = 0, arrival = 0, frames = []) {
  const [width, height] = size;
  const exit = start && exitOf(from, size, start, lane);
  const round = 15;
  const side = exit?.right ? 1 : -1;
  const below = from.y + height + 30;
  const out = (y) =>
    `M${exit.x} ${exit.y}H${exit.channel - side * round}Q${exit.channel} ${exit.y} ${exit.channel} ${exit.y + round * Math.sign(y - exit.y || 1)}V${y}`;
  const drop = (a, b) => {
    const bend = (b[1] - a[1]) * 0.5;
    return [a, [a[0], a[1] + bend], [b[0], b[1] - bend], b];
  };
  const say = ([, b, c, d]) => `C${b.join(' ')} ${c.join(' ')} ${d.join(' ')}`;
  const base = { start: exit ? [exit.x, exit.y] : undefined, box: exit?.box };
  const end = [to.x + width / 2 + arrival, to.y - 8];

  if (to.y >= from.y + height) {
    const first = exit ? [exit.channel, below] : [from.x + width / 2, from.y + height + 8];
    let d = exit ? out(below) : `M${first.join(' ')}`;
    let last = drop(first, end);
    // Past other rows of screens, it goes down the gap beside the last one.
    if (to.y - (from.y + height) > height) {
      const [high, low] = [below + 215, to.y - 215];
      const x = clearWay(frames, size, [high, low], first[0], end[0]) ?? first[0];
      d += say(drop(first, [x, high])) + `V${low}`;
      last = drop([x, low], end);
    }
    return { ...base, start: base.start || first, d: d + say(last), middle: curveAt(last, 0.7) };
  }
  // Back up, or to a screen in the same row: into the side of the other screen.
  const onRight = to.x + width / 2 > from.x + width / 2;
  const enter = [onRight ? to.x - 12 : to.x + width + 12, to.y + height * 0.5 + arrival];
  // First up the gap beside the phone, so that it does not cross it.
  const up = exit && to.y + height < from.y;
  const first = up
    ? [exit.channel, from.y - 40]
    : exit
      ? [exit.channel, exit.y]
      : [onRight ? from.x + width + 8 : from.x - 8, from.y + height * 0.5];
  const bend = Math.max(90, Math.abs(enter[0] - first[0]) * 0.4);
  const turn = [
    first,
    up ? [first[0], first[1] - 160] : [first[0] + (exit ? side : onRight ? 1 : -1) * bend, first[1]],
    [enter[0] + (onRight ? -bend : bend), enter[1]],
    enter,
  ];
  const lead = up ? out(first[1]) : exit ? `M${exit.x} ${exit.y}H${exit.channel}` : `M${first.join(' ')}`;
  return {
    ...base,
    start: base.start || first,
    d: lead + say(turn),
    middle: curveAt(turn, 0.6),
    aside: true,
  };
}

// Several ways on from a screen share one line, as in a family tree: down from the
// phone, along each row of screens, and a short one to each. A part that carries more
// of them is thicker. `left` is the edge of the tree, where the line goes down to the
// rows that are not right below, `apart` from the line of the row that is.
export function sharedLine(from, tos, [width, height], left, apart = 0) {
  const middle = from.x + width / 2;
  const foot = from.y + height;
  const top = foot + 215;
  const rows = new Map();
  for (const to of tos) rows.set(to.y, [...(rows.get(to.y) || []), to.x + width / 2]);
  const parts = [{ d: `M${middle} ${foot + 8}V${top}`, n: tos.length, first: true }];
  const counts = [];
  const far = [...rows].filter(([y]) => y >= from.y + height * 2).sort(([a], [b]) => a - b);
  let below = far.reduce((sum, [, xs]) => sum + xs.length, 0);
  let at = top - apart;
  if (far.length) parts.push({ d: `M${middle} ${at}H${left}`, n: below });
  for (const [y, xs] of [...rows].sort(([a], [b]) => a - b)) {
    const near = y < from.y + height * 2;
    const rail = near ? top : y - 60;
    const start = near ? middle : left;
    if (!near) {
      parts.push({ d: `M${left} ${at}V${rail}`, n: below });
      at = rail;
      below -= xs.length;
      counts.push({ x: left, y: rail, n: xs.length });
    }
    // Along the row it gets thinner after each screen.
    for (const side of [-1, 1]) {
      const on = xs.filter((x) => (x - start) * side > 0).sort((a, b) => (a - b) * side);
      on.forEach((x, i) => parts.push({ d: `M${i ? on[i - 1] : start} ${rail}H${x}`, n: on.length - i }));
    }
    for (const x of xs) parts.push({ d: `M${x} ${rail}V${y - 8}`, n: 1, last: true });
  }
  return { parts, counts };
}
// One way is a thin line. Thirty are four times as thick, and no line is thicker.
export const thickness = (n) => Math.min(4, 1 + 0.6 * Math.log2(n));

export function createArrows(sheet, { startsOf }) {
  const layer = (name) => {
    const el = document.createElementNS(svg, 'svg');
    el.setAttribute('class', 'arrows ' + name);
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = `<defs><marker id="arrow-${name}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M1 1.5 9 5 1 8.5"/></marker>${name === 'under' ? '<marker id="arrow-back" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="30" markerHeight="30" orient="auto-start-reverse"><path d="M1 1.5 9 5 1 8.5"/></marker>' : ''}</defs><g></g>`;
    return el;
  };
  const [under, over] = [layer('under'), layer('over')];
  const labels = document.createElement('div');
  labels.className = 'arrow-labels';
  const line = ({ link, on, start, lane, arrival }, name, places, size) => {
    const path = arrowPath(places.get(link.from), places.get(link.to), size, start, lane, arrival, [
      ...places.values(),
    ]);
    const back = isBefore(link.to, link.from, places);
    const el = document.createElementNS(svg, 'g');
    el.setAttribute(
      'class',
      [link.drawn && 'drawn', link.note && 'note', back && 'back', typeof on === 'string' && on]
        .filter(Boolean)
        .join(' '),
    );
    const curve = document.createElementNS(svg, 'path');
    curve.setAttribute('d', path.d);
    curve.setAttribute('marker-end', `url(#arrow-${name})`);
    el.append(curve);
    if (start) {
      const dot = document.createElementNS(svg, 'circle');
      dot.setAttribute('cx', path.start[0]);
      dot.setAttribute('cy', path.start[1]);
      el.append(dot);
    }
    return { el, path, link };
  };
  // Under the screen that you look at: its name, and how many ways go on and come in.
  function signOf({ row, x, y }, [width, height], out, into) {
    const sign = document.createElement('div');
    sign.className = 'ways';
    sign.dataset.id = row.id;
    const name = document.createElement('b');
    name.textContent = row.title;
    sign.append(name);
    for (const [side, links, words] of [
      ['out', out, 'out'],
      ['in', into, 'in'],
    ]) {
      if (!links.length) continue;
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.side = side;
      const said = document.createElement('span');
      said.textContent = ' ' + words;
      button.append(String(links.length), said);
      button.title =
        side === 'out'
          ? `Goes to ${links.length} ${links.length > 1 ? 'screens' : 'screen'}`
          : `Comes from ${links.length} ${links.length > 1 ? 'screens' : 'screen'}`;
      button.setAttribute('aria-label', button.title);
      button.links = links;
      sign.append(button);
    }
    sign.style.cssText = `left:${x + width / 2}px;top:${y + height}px`;
    return sign;
  }
  return {
    // Pointing at a screen shows the lines to and from it. A busy screen says how many
    // there are instead, unless `every` line is wanted. `way` has the lines of a chosen
    // way through the app, and `traced` is one line that somebody asks for.
    draw(places, size, live, pointed, { way, traced, every } = {}) {
      const current = pointed || live;
      let hidden = 0;
      const rows = [...places.values()].map(({ row }) => row).filter(({ links }) => links);
      const groups = new Map();
      for (const row of rows) groups.set(row.group, [...(groups.get(row.group) || []), row]);
      const base = [],
        front = [],
        quiet = [];
      let into = [],
        out = [];
      for (const list of groups.values()) {
        const links = list
          .flatMap((row) => row.links)
          .filter(({ from, to }) => from !== to && places.has(from) && places.has(to));
        const small = links.length <= few;
        // Several controls can open the same screen. They share one line.
        const ways = new Map();
        for (const link of links) {
          const key = [link.from, link.to, !!link.drawn].join(' ');
          if (ways.has(key)) ways.get(key).more++;
          else ways.set(key, { link, more: 0 });
        }
        const all = [...ways.values()];
        const mine = all.filter(({ link }) => link.from === current?.id);
        const others = all.filter(({ link }) => link.to === current?.id);
        if (mine.length || others.length)
          [out, into] = [out, into].map((list, i) => list.concat([mine, others][i].map(({ link }) => link)));
        const isBusy = ({ from, drawn }) =>
          !every && !drawn && (from === current?.id ? mine : others).length > most;
        const isNext = (link) => !link.drawn && places.get(link.to).row.parentId === link.from;
        const joined = !every && mine.filter(({ link }) => isNext(link)).length > 1;
        for (const { link, more } of all) {
          // On a large map only the shortest ways are always there, and the ones that
          // you drew yourself.
          const first = places.get(link.to).row.parentId === link.from;
          const key = link.from + ' ' + link.to;
          const near = !way && (link.from === current?.id || (pointed && link.to === pointed.id));
          if (way?.has(key) || traced === key) front.push({ link, more, on: 'way' });
          else if (near && joined && link.from === current.id && isNext(link)) {
            quiet.push(link);
            base.push({ link, more, on: 'mine' });
          } else if (near && !isBusy(link)) front.push({ link, more, on: true });
          else if (near && link.from === current.id) {
            quiet.push(link);
            const [here, there] = [current, places.get(link.to)];
            if (first || (there.row.group === here.row?.group && there.y > (places.get(here.id)?.y ?? 0)))
              base.push({ link, more, on: 'mine' });
          } else if (small || first || link.yours) base.push({ link, more });
          else hidden++;
        }
      }
      // The ways on from one screen share a line.
      const shared = [];
      const taken = [];
      let lane = 0;
      const from = Map.groupBy(
        base.filter(({ link, on }) => !link.drawn && (on || places.get(link.to).row.parentId === link.from)),
        ({ link }) => link.from,
      );
      const wrapping = [...from].filter(
        ([id, items]) =>
          items.length > most &&
          items.some(({ link }) => places.get(link.to).y >= places.get(id).y + size[1] * 2),
      ).length;
      for (const [id, items] of every ? [] : [...from].sort(([, a], [, b]) => b.length - a.length)) {
        if (items.length < 2) continue;
        const start = places.get(id);
        const tos = items.map(({ link }) => places.get(link.to));
        if (tos.some((to) => to.y <= start.y)) continue;
        const mine = id === current?.id;
        const busy = mine || tos.length > most;
        // Two families in one row each need their own part of the gap above it.
        const xs = [start, ...tos.filter(({ y }) => y < start.y + size[1] * 2)].map(({ x }) => x);
        const span = [start.y, Math.min(...xs), Math.max(...xs)];
        if (!busy) {
          if (tos.some(({ y }) => y >= start.y + size[1] * 2)) continue;
          if (taken.some(([y, a, b]) => y === span[0] && a <= span[2] && b >= span[1])) continue;
        }
        taken.push(span);
        const tree = [...places.values()].filter(({ row }) => row.group === start.row.group);
        // The largest family has the outer lane, and each of the others one of its own.
        const wraps = tos.some(({ y }) => y >= start.y + size[1] * 2);
        const left =
          Math.min(...tree.map(({ x }) => x)) - 45 - (wraps ? 34 * Math.max(0, wrapping - 1 - lane) : 0);
        const apart = wraps && lane ? 34 : 0;
        if (wraps) lane++;
        const ids = new Set(items.map(({ link }) => link.to));
        const back = mine ? into.some(({ from }) => ids.has(from)) : false;
        shared.push({ items, ...sharedLine(start, tos, size, left, apart), mine, back });
        for (const item of items) base.splice(base.indexOf(item), 1);
      }
      // Lines that leave one side of a screen: the highest takes the outer lane,
      // so that none crosses another. Lines into one screen spread along its top.
      const all = [...base, ...front];
      const sides = new Map();
      for (const item of all) {
        const { row } = places.get(item.link.from);
        item.start = startsOf(row)?.[item.link.to];
        if (!item.start) continue;
        const key = row.id + (item.start[0] >= 50);
        sides.set(key, [...(sides.get(key) || []), item]);
      }
      for (const items of sides.values())
        items.sort((a, b) => b.start[1] - a.start[1]).forEach((item, i) => (item.lane = i));
      const ends = new Map();
      for (const item of all) ends.set(item.link.to, [...(ends.get(item.link.to) || []), item]);
      for (const items of ends.values()) {
        const step = Math.min(70, (size[0] * 0.7) / Math.max(1, items.length - 1));
        items
          .sort((a, b) => places.get(a.link.from).x - places.get(b.link.from).x)
          .forEach((item, i) => (item.arrival = (i - (items.length - 1) / 2) * step));
      }
      const make = (list, name) => list.map((item) => ({ ...line(item, name, places, size), ...item }));
      const [below, above] = [make(base, 'under'), make(front, 'over')];
      const tracks = shared.map(({ parts, mine, back }) => {
        const el = document.createElementNS(svg, 'g');
        el.setAttribute('class', mine ? 'shared mine' : 'shared');
        for (const { d, n, first, last } of parts) {
          const path = document.createElementNS(svg, 'path');
          path.setAttribute('d', d);
          path.style.setProperty('--thick', thickness(n));
          if (last) path.setAttribute('marker-end', 'url(#arrow-under)');
          // Some of these screens lead back, so the line has a point at both ends.
          if (first && back) path.setAttribute('marker-start', 'url(#arrow-back)');
          el.append(path);
        }
        return el;
      });
      const counts = shared
        .filter(({ mine }) => mine)
        .flatMap(({ counts }) => counts)
        .map(({ x, y, n }) => {
          const el = document.createElement('i');
          el.className = 'shared-count';
          el.textContent = n;
          el.title = `${n} screens in this row`;
          el.style.cssText = `left:${x}px;top:${y}px`;
          return el;
        });
      under.querySelector('g').replaceChildren(...tracks, ...below.map(({ el }) => el));
      over.querySelector('g').replaceChildren(...above.map(({ el }) => el));
      // The controls of a busy screen are marked too, without their lines.
      const marked = quiet.flatMap((link) => {
        const from = places.get(link.from);
        const start = startsOf(from.row)?.[link.to];
        return start ? [{ link, path: exitOf(from, size, start, 0) }] : [];
      });
      const spots = [...above, ...marked].flatMap(({ path, link }) => {
        if (!path.box) return [];
        const spot = document.createElement('i');
        spot.className = 'spot';
        if (link.drawn) spot.dataset.drawn = '';
        const [x, y, w, h] = path.box;
        spot.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px`;
        return [spot];
      });
      const rank = new Map();
      const about = !way && places.get(current?.id);
      // On a joined line, each name is where its branch leaves.
      const branches = shared.flatMap(({ items, mine }) =>
        items.map((item) => {
          const { x, y } = places.get(item.link.to);
          return { ...item, on: mine, joined: true, path: { middle: [x + size[0] / 2, y - 57] } };
        }),
      );
      labels.replaceChildren(
        ...spots,
        ...counts,
        ...(about && (out.length || into.length) ? [signOf(about, size, out, into)] : []),
        ...[...branches, ...below.filter(({ on }) => !on), ...(above.length > few * 2 ? [] : above)].map(
          ({ link, path, on, more, joined }) => {
            const button = document.createElement('button');
            button.className = 'arrow-label';
            button.textContent = link.label.replace(/^Tap “(.*)”$/, '$1') + (more ? ` +${more}` : '');
            button.title = link.label + (more ? ` and ${more} more` : '');
            button.dataset.to = link.to;
            button.dataset.from = link.from;
            if (link.drawn) button.dataset.drawn = '';
            if (on) button.dataset.on = '';
            if (joined) button.dataset.joined = '';
            // Names of lines into one screen go one above the other.
            const n = rank.get(link.to) || 0;
            rank.set(link.to, n + 1);
            const [x, y] = path.middle;
            button.style.cssText = `left:${x}px;top:${y}px;--n:${n}`;
            return button;
          },
        ),
      );
      sheet.prepend(under);
      sheet.append(over, labels);
      return hidden;
    },
  };
}
