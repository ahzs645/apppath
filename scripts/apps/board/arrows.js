// The lines of a workflow, from the control that is pressed to the screen that it
// opens. They leave through the nearer side of the phone and then stay in the gaps
// between the phones. A line on goes in at the top of a screen and one back at its
// side, always straight for the last piece, so that the head points where it goes.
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

// All in the phones' own points. A rail is the part of a line that runs along a row
// of screens, this far above it. Names stand higher, under the row before.
const above = 75;
// Or this far below one, where the rows are close.
const below = 125;
const between = 22;
// Beside a phone: the lanes of the lines that leave, and the one of those that come
// back, which no other line uses.
const lanes = [30, 42, 54, 78, 90];
const beside = 66;
const bend = 18;
// The piece before the head is always solid and straight. The head and its gap to
// the phone, which keep their size on the screen, never need more than this.
const straight = 57;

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
// nearer to it.
function exitOf(from, [width, height], [cx, cy, w = 0, h = 0]) {
  const right = cx >= 50;
  const x = from.x + (width * (right ? Math.min(cx + w / 2 + 1.5, 98) : Math.max(cx - w / 2 - 1.5, 2))) / 100;
  const y = from.y + (height * Math.min(98.5, Math.max(1.5, cy))) / 100;
  const box = w && [
    from.x + (width * (cx - w / 2)) / 100,
    from.y + (height * (cy - h / 2)) / 100,
    (width * w) / 100,
    (height * h) / 100,
  ];
  return { side: right ? 1 : -1, x, y, box };
}

// Corners become arcs. A short piece gets a smaller one.
export function rounded(points, radius = bend) {
  const kept = points.filter(
    ([x, y], i) => !i || Math.hypot(x - points[i - 1][0], y - points[i - 1][1]) > 0.5,
  );
  const toward = ([x, y], [a, b], by) => {
    const part = by / Math.hypot(a - x, b - y);
    return [x + (a - x) * part, y + (b - y) * part];
  };
  const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  let d = 'M' + kept[0].join(' ');
  kept.slice(1, -1).forEach((corner, i) => {
    const [before, after] = [kept[i], kept[i + 2]];
    const r = Math.min(radius, far(before, corner) / 2, far(corner, after) / 2);
    d += `L${toward(corner, before, r).join(' ')}Q${corner.join(' ')} ${toward(corner, after, r).join(' ')}`;
  });
  return d + 'L' + kept.at(-1).join(' ');
}

// The end of a line: where its body stops, the solid piece, and the head.
function ending([x, y], [fromX, fromY]) {
  const long = Math.hypot(x - fromX, y - fromY);
  const by = Math.min(straight, Math.max(long / 2, long - bend)) / long;
  const neck = [x + (fromX - x) * by, y + (fromY - y) * by];
  const turn = Math.round((Math.atan2(y - fromY, x - fromX) * 180) / Math.PI);
  return { neck, stem: `M${x} ${y}L${neck.join(' ')}`, tip: { x, y, turn } };
}

// Whether a screen goes in the way of a line down or along.
const inTheWay = (frames, [width, height], [ax, ay], [bx, by]) => {
  const [wide, tall] = ax === bx ? [8, 0] : [0, 8];
  const [left, right] = [Math.min(ax, bx) - wide, Math.max(ax, bx) + wide];
  const [top, foot] = [Math.min(ay, by) - tall, Math.max(ay, by) + tall];
  let n = 0;
  for (const { x, y } of frames) if (x < right && x + width > left && y < foot && y + height > top) n++;
  return n;
};

// The way of one line. `rails` are its parts along a row of screens, which can still
// move up to make room for each other, and `tag` is where its name stands: above a
// row, on the line.
export function planLine(from, to, size, { start, at = 0, arrival = 0, frames = [from, to], front } = {}) {
  const [width, height] = size;
  const middle = from.x + width / 2;
  const foot = from.y + height;
  const up = to.y + height <= from.y;
  // Without a tree the screens stand close, with titles above them. Lines then keep
  // just below the names, and go into the side.
  const inSide = up || !!to.close;
  const next = Math.min(...frames.map(({ y }) => y).filter((y) => y >= foot));
  const under = from.close ? foot + below : (next < Infinity ? next : foot + 170) - above;
  const over = from.y - above;

  const exit = start && exitOf(from, size, start);
  let points, x;
  // Straight down it goes behind the name of the screen. One that lies on top cannot.
  if (exit || front || inSide || to.y < foot) {
    const side = exit?.side ?? (to.x + width / 2 >= middle ? 1 : -1);
    const y = exit?.y ?? from.y + height * 0.62;
    const edge = side > 0 ? from.x + width : from.x;
    x = edge + side * lanes[Math.min(at, from.close ? 2 : lanes.length - 1)];
    points = [[exit?.x ?? edge, y]];
    points.edge = edge;
  } else {
    x = middle;
    points = [[middle, foot]];
  }
  const y = points[0][1];

  // Into the top of the other screen, or into the side that is nearer.
  let end, goal;
  if (inSide) {
    const right = Math.abs(x - to.x - width) <= Math.abs(x - to.x);
    end = [right ? to.x + width : to.x, to.y + height / 2 + arrival];
    goal = [end[0] + (right ? 1 : -1) * beside, end[1]];
    // Straight up the same gap needs no turn.
    if (Math.abs(goal[0] - x) < 40) x = goal[0];
  } else goal = end = [to.x + width / 2 + arrival, to.y];

  let best;
  const offer = (...way) => {
    const all = [[x, y], ...way, goal];
    let cost = 0;
    for (let i = 1; i < all.length; i++) {
      const [a, b] = [all[i - 1], all[i]];
      cost += Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + 60;
      cost += 1e5 * inTheWay(frames, size, a, b);
    }
    if (!best || cost < best.cost) best = { cost, way: all };
  };
  const near = from.close ? [under] : [over, under];
  const last = to.close ? [...near, to.y + height + below] : inSide ? near : [to.y - above];
  if (x === goal[0]) offer();
  for (const rail of last) offer([x, rail], [goal[0], rail]);
  // Something is between them, so it takes another gap.
  if (best.cost >= 1e5) {
    const gaps = new Set(frames.flatMap((one) => [one.x - beside, one.x + width + beside]));
    for (const gap of gaps)
      for (const one of near) for (const two of last) offer([x, one], [gap, one], [gap, two], [goal[0], two]);
  }
  points.push(...best.way);
  if (inSide) points.push(end);
  const rails = points.flatMap(([, rail], i) =>
    i > 1 && points[i - 1][1] === rail && !(inSide && i === points.length - 1)
      ? [{ row: rail, from: points[i - 1], to: points[i] }]
      : [],
  );
  const leaves = Math.sign(points[2][1] - y) || 1;
  // Between close rows the name lies on the line. Everywhere else it stands above a row.
  const along = to.close ? rails.at(-1) : undefined;
  const reach = along ? along.from[0] - along.to[0] : 0;
  const tag = to.close
    ? [goal[0] + Math.sign(reach) * Math.min(320, Math.abs(reach) / 2), to.y + height + below]
    : inSide
      ? [x, leaves < 0 ? from.y : under + above]
      : end;
  return { points, rails, tag, along, level: !!to.close, box: exit?.box, start: points[0], leaves, inSide };
}

// The drawing of a planned line. One that lies under the phones starts at the edge.
// It is drawn from the head back, so that the dashes of lines that come together lie
// on each other.
export function drawLine({ points }, hidden) {
  const { edge } = points;
  const { neck, stem, tip } = ending(points.at(-1), points.at(-2));
  const first = hidden && edge !== undefined ? [edge, points[0][1]] : points[0];
  return { d: rounded([neck, ...points.slice(1, -1).reverse(), first]), stem, tip };
}

// Rails above one row keep apart: each takes the lowest place that is free. Those of
// lines that come together at one screen share theirs.
export function spreadRails(plans, frames, [, height], taken = []) {
  const rows = new Map();
  const take = (row, a, b, room, into) => {
    const used = rows.get(row) || [];
    let n = 0;
    const meets = (one) => one.a < b + 40 && one.b > a - 40 && !(into && one.into === into);
    while (n < room && used.some((one) => one.n === n && meets(one))) n++;
    rows.set(row, [...used, { a, b, n, into }]);
    return n;
  };
  for (const { row, a, b } of taken) take(row, a, b, 0);
  const all = plans.flatMap(({ rails, into }) =>
    rails.map((rail, i) => ({ rail, into: i === rails.length - 1 && into })),
  );
  const long = ({ rail: { from, to } }) => Math.abs(from[0] - to[0]);
  for (const { rail, into } of all.sort((a, b) => long(a) - long(b))) {
    const top = rail.row + above;
    const feet = Math.max(-Infinity, ...frames.map(({ y }) => y + height).filter((y) => y <= top));
    // The names under the row before need some room.
    const room = Math.max(0, Math.min(5, Math.floor((top - feet - above - 100) / between)));
    const [a, b] = [rail.from[0], rail.to[0]].sort((one, two) => one - two);
    const y = rail.row - between * take(rail.row, a, b, room, into);
    rail.from[1] = rail.to[1] = y;
  }
  for (const { along, tag } of plans) if (along) tag[1] = along.to[1];
}

// Several ways on from a screen share one line, as in a family tree: down from the
// phone, along each row of screens, and a short one to each. A part that carries more
// of them is thicker. `left` is the edge of the tree, where the line goes down to the
// rows that are not right below, `apart` from the line of the row that is.
export function sharedLine(from, tos, [width, height], left, apart = 0) {
  const middle = from.x + width / 2;
  const foot = from.y + height;
  const isNear = (y) => y < from.y + height * 2;
  const rows = new Map();
  for (const to of tos) rows.set(to.y, [...(rows.get(to.y) || []), { x: to.x + width / 2, id: to.row?.id }]);
  const sorted = [...rows].sort(([a], [b]) => a - b);
  const near = sorted.filter(([y]) => isNear(y));
  const far = sorted.filter(([y]) => !isNear(y));
  const top = (near.length ? near[0][0] : foot + 310) - above;
  const counts = [];
  const isBelow = near.some(([, list]) => list.some(({ x }) => Math.abs(x - middle) < 1));
  const at = top - apart;
  const parts = [
    {
      d: `M${middle} ${foot}V${isBelow ? top : (near.length ? top : at) - bend}`,
      n: tos.length,
      first: true,
    },
  ];
  let below = far.reduce((sum, [, list]) => sum + list.length, 0);
  let fromY;
  for (const [y, list] of sorted) {
    const next = isNear(y);
    const rail = y - above;
    const start = next ? middle : left;
    if (!next) {
      const lead = fromY
        ? [[left, fromY]]
        : [
            [middle, at - bend],
            [middle, at],
            [left, at],
          ];
      fromY = rail - bend;
      parts.push({ d: rounded([...lead, [left, fromY]]), n: below });
      below -= list.length;
      counts.push({ x: left, y: rail, n: list.length });
    }
    // Along the row it gets thinner after each screen, and each way leaves in an arc.
    for (const side of [-1, 1]) {
      const on = list.filter(({ x }) => (x - start) * side >= 1).sort((a, b) => (a.x - b.x) * side);
      on.forEach(({ x }, i) => {
        const end = i === on.length - 1 ? x - side * bend : x;
        const way = i
          ? [[on[i - 1].x, rail]]
          : [
              [start, rail - bend],
              [start, rail],
            ];
        parts.push({ d: rounded([...way, [end, rail]]), n: on.length - i });
      });
    }
    for (const { x, id } of list) {
      const side = Math.abs(x - start) < 1 ? 0 : Math.sign(x - start);
      const { neck, stem, tip } = ending([x, y], [x, rail]);
      const way = side
        ? [
            [x - side * bend, rail],
            [x, rail],
          ]
        : [[x, rail - 1]];
      parts.push({ d: rounded([...way, neck]), n: 1, last: true, stem, tip, id });
    }
  }
  return { parts, counts };
}
// One way is a thin line. Thirty are four times as thick, and no line is thicker.
export const thickness = (n) => Math.min(4, 1 + 0.6 * Math.log2(n));

export function createArrows(sheet, { startsOf }) {
  const make = (name, attributes) => {
    const el = document.createElementNS(svg, name);
    for (const [key, value] of Object.entries(attributes)) if (value) el.setAttribute(key, value);
    return el;
  };
  const layer = (name) => {
    const el = make('svg', { class: 'arrows ' + name, 'aria-hidden': 'true' });
    el.append(make('g', {}));
    return el;
  };
  const [under, over] = [layer('under'), layer('over')];
  const labels = document.createElement('div');
  labels.className = 'arrow-labels';
  // Every line ends in the same way: a solid piece, a head that keeps its size on
  // the screen, and a small gap to the phone. The style has their sizes.
  const headOf = ({ stem, tip: { x, y, turn } }) => {
    const tip = make('path', { class: 'tip', d: 'M0 0L-9-4.5Q-7 0-9 4.5Z' });
    tip.style.cssText = `--x:${x}px;--y:${y}px;--turn:${turn}deg`;
    return [make('path', { class: 'stem', d: stem }), tip];
  };
  const line = ({ link, on, plan }, name, places, current) => {
    const isOver = name === 'over';
    const { d, stem, tip } = drawLine(plan, !isOver);
    const back = isBefore(link.to, link.from, places);
    const look = {
      class: [
        link.drawn && 'drawn',
        link.note && 'note',
        back && 'return',
        link.to === current?.id && 'here',
        typeof on === 'string' && on,
      ]
        .filter(Boolean)
        .join(' '),
      'data-way': link.from + ' ' + link.to,
    };
    const [el, head] = [make('g', look), make('g', look)];
    el.append(make('path', { d }));
    head.append(...headOf({ stem, tip }));
    if (isOver && plan.box !== undefined) el.append(make('circle', { cx: plan.start[0], cy: plan.start[1] }));
    // What a line crosses is cut, so that you can tell the two apart.
    const [around, before] = isOver
      ? [
          make('path', { class: 'around', d }),
          make('path', { class: 'around ahead ' + (link.to === current?.id ? 'here' : ''), d: stem }),
        ]
      : [];
    return { el, head, around, before, link };
  };
  // Lines that come together do not cut each other. Heads lie on top.
  const stack = (lines) => {
    const bundles = [...Map.groupBy(lines, ({ into }) => into).values()];
    const parts = (...names) =>
      bundles.flatMap((bundle) => names.flatMap((name) => bundle.map((one) => one[name])));
    return [...parts('around', 'el'), ...parts('before', 'head')].filter(Boolean);
  };
  // Resting on a name shows which line it belongs to.
  const light = (event) => {
    const ways = event.target.closest?.('.arrow-label')?.dataset.ways?.split(',') || [];
    for (const el of [...under.querySelectorAll('[data-way]'), ...over.querySelectorAll('[data-way]')])
      el.classList.toggle('lit', ways.includes(el.dataset.way));
  };
  for (const type of ['pointerover', 'pointerleave', 'focusin', 'focusout'])
    labels.addEventListener(type, light);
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
        const rails = [...new Set(tos.map(({ y }) => y))].map((y) => {
          const row = tos.filter((to) => to.y === y).map(({ x }) => x + size[0] / 2);
          const from = y < start.y + size[1] * 2 ? start.x + size[0] / 2 : left;
          return { row: y - above, a: Math.min(from, ...row), b: Math.max(from, ...row) };
        });
        shared.push({ items, ...sharedLine(start, tos, size, left, apart), mine, rails });
        for (const item of items) base.splice(base.indexOf(item), 1);
      }
      const all = [...base, ...front];
      const frames = [...places.values()];
      const onTop = new Set(front);
      const joined = new Set(shared.flatMap(({ items }) => items.map(({ link }) => link.to)));
      // Lines that come to one place at a screen join there and have one head. Yours
      // have another colour, so they come in beside the others.
      const kinds = new Map();
      for (const item of all) {
        const { from, to, drawn } = item.link;
        item.start = startsOf(places.get(from).row)?.[to];
        item.plan = planLine(places.get(from), places.get(to), size, {
          ...item,
          frames,
          front: onTop.has(item),
        });
        item.place = item.plan.inSide ? to + ' ' + item.plan.points.at(-1)[0] : to;
        item.into = item.place + (drawn ? ' yours' : '');
        const seen = kinds.get(item.place) || new Set(!item.plan.inSide && joined.has(to) ? [false] : []);
        kinds.set(item.place, seen.add(!!drawn));
      }
      for (const item of all) if (item.link.drawn && kinds.get(item.place).size > 1) item.arrival = 80;
      // Lines that leave one side of a screen take a lane each, unless one goes up
      // and the other down. Of those that go down, the lowest has the inner lane.
      const sides = new Map();
      for (const item of all) {
        const { points, leaves, start } = item.plan;
        if (points.edge === undefined) continue;
        const key = item.link.from + points.edge;
        sides.set(key, [...(sides.get(key) || []), { item, leaves, y: start[1] }]);
      }
      for (const items of sides.values()) {
        const used = [];
        for (const one of items.sort((a, b) => a.leaves - b.leaves || (b.y - a.y) * a.leaves)) {
          const meets = (other) => other.leaves === one.leaves || (one.y - other.y) * other.leaves > -30;
          one.item.at = 0;
          while (used.some((other) => other.item.at === one.item.at && meets(other))) one.item.at++;
          used.push(one);
        }
      }
      for (const item of all)
        item.plan = planLine(places.get(item.link.from), places.get(item.link.to), size, {
          ...item,
          frames,
          front: onTop.has(item),
        });
      spreadRails(
        all.map(({ plan, into }) => ({ ...plan, into })),
        frames,
        size,
        shared.flatMap(({ rails }) => rails),
      );
      const drawAll = (list, name) => list.map((item) => ({ ...line(item, name, places, current), ...item }));
      const [below, upper] = [drawAll(base, 'under'), drawAll(front, 'over')];
      const tracks = shared.map(({ parts, mine, items }) => {
        const el = make('g', { class: mine ? 'shared mine' : 'shared' });
        const { from } = items[0].link;
        for (const { d, n, last, stem, tip, id } of parts) {
          const path = make('path', { d });
          path.style.setProperty('--thick', thickness(n));
          if (!last) {
            el.append(path);
            continue;
          }
          const branch = make('g', { 'data-way': from + ' ' + id, class: id === current?.id && 'here' });
          branch.append(path, ...headOf({ stem, tip }));
          el.append(branch);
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
      under.querySelector('g').replaceChildren(...tracks, ...stack(below));
      over.querySelector('g').replaceChildren(...stack(upper));
      // The controls of a busy screen are marked too, without their lines.
      const marked = quiet.flatMap((link) => {
        const from = places.get(link.from);
        const start = startsOf(from.row)?.[link.to];
        return start ? [{ link, plan: exitOf(from, size, start) }] : [];
      });
      const spots = [...upper, ...marked].flatMap(({ plan, link }) => {
        if (!plan.box) return [];
        const spot = document.createElement('i');
        spot.className = 'spot';
        if (link.drawn) spot.dataset.drawn = '';
        const [x, y, w, h] = plan.box;
        spot.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px`;
        return [spot];
      });
      const about = !way && places.get(current?.id);
      // Every name stands above a row of screens, on its line and clear of the phones.
      const branches = shared.flatMap(({ items, mine }) =>
        items.map((item) => {
          const { x, y } = places.get(item.link.to);
          return { ...item, on: mine, joined: true, plan: { tag: [x + size[0] / 2, y] } };
        }),
      );
      // Lines that come together have one name with the number of the others.
      const alone = [...(upper.length > few * 2 ? [] : upper), ...below.filter(({ on }) => !on)];
      const heads = new Map();
      for (const item of alone) {
        const key = item.plan.tag.join(' ') + item.into;
        const first = heads.get(key);
        if (!first) heads.set(key, { ...item, all: [item.link] });
        else if (first.on || !item.on) first.all.push(item.link);
      }
      const named = [...branches, ...heads.values()].map(({ link, plan, on, more, joined, all = [link] }) => {
        const said = [...new Set(all.map(({ label }) => label))];
        const others = said.length - 1 + more;
        const button = document.createElement('button');
        button.className = 'arrow-label';
        button.textContent = link.label.replace(/^Tap “(.*)”$/, '$1') + (others ? ` +${others}` : '');
        button.title = said.join(', ') + (more ? ` and ${more} more` : '');
        button.dataset.to = link.to;
        button.dataset.from = link.from;
        button.dataset.ways = all.map(({ from, to }) => from + ' ' + to).join(',');
        if (link.drawn) button.dataset.drawn = '';
        if (on) button.dataset.on = '';
        if (joined) button.dataset.joined = '';
        if (plan.level) button.dataset.level = '';
        const [x, y] = plan.tag;
        // The sign of the open screen needs this room when the map is small. The name
        // then goes beside it, on the side that the line comes from.
        const off = about ? x - about.x - size[0] / 2 : 0;
        if (about && y > about.y && y - about.y - size[1] < 330 && Math.abs(off) < 330) {
          const middle = Math.abs(off) < 90;
          const left = middle ? plan.points?.at(-3)?.[0] < x : off < 0;
          button.dataset.close = left ? 'left' : 'right';
          if (!middle) button.dataset.beside = '';
        }
        if (link.to === current?.id && !plan.inSide) button.dataset.here = '';
        button.style.cssText = `left:${x}px;top:${y}px`;
        return { button, x, y, joined, wide: Math.min(470, (button.textContent.length * 6.5 + 18) / 0.3) };
      });
      // Names that would touch go one above the other.
      const stood = [];
      for (const one of named.filter(({ joined }) => !joined)) {
        one.n = 0;
        const touches = (other) =>
          other.y === one.y && other.n === one.n && Math.abs(other.x - one.x) < (other.wide + one.wide) / 2;
        while (stood.some(touches)) one.n++;
        one.button.style.setProperty('--n', one.n);
        stood.push(one);
      }
      labels.replaceChildren(
        ...spots,
        ...counts,
        ...(about && (out.length || into.length) ? [signOf(about, size, out, into)] : []),
        ...named.map(({ button }) => button),
      );
      sheet.prepend(under);
      sheet.append(over, labels);
      return hidden;
    },
  };
}
