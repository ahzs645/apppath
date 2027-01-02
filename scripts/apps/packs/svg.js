// The shapes of an SVG icon as filled paths in a square from 0 to 1. Lines become shapes with
// round ends, as icon sets such as Lucide and Tabler draw them.

const round = (value) => Math.round(value * 1e5) / 1e5;

/** The path `d` as moves, lines, cubic curves and closes, all from the top left. */
export function curves(d) {
  const words = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) ?? [];
  const out = [];
  let at = 0;
  let [x, y, startX, startY] = [0, 0, 0, 0];
  let command;
  // The last control point, which S and T mirror.
  let mirror;
  const number = () => {
    const value = Number(words[at++]);
    if (Number.isNaN(value)) throw new Error('The path cannot be read.');
    return value;
  };
  // The two flags of an arc can be written without a space: `a1 1 0 01.5.5`.
  const flag = () => {
    const word = words[at];
    if (word.length > 1 && /^[01]/.test(word)) words[at] = word.slice(1);
    else at++;
    return word[0] === '1';
  };
  const cubic = (...p) => {
    out.push(['C', ...p]);
    [x, y] = p.slice(4);
  };
  while (at < words.length) {
    if (/[a-z]/i.test(words[at])) command = words[at++];
    const own = command.toUpperCase();
    const relative = command !== own;
    const [fromX, fromY] = relative ? [x, y] : [0, 0];
    const point = () => [number() + fromX, number() + fromY];
    const last = mirror;
    mirror = undefined;
    if (own === 'M') {
      [x, y] = [startX, startY] = point();
      out.push(['M', x, y]);
      command = relative ? 'l' : 'L';
    } else if (own === 'L' || own === 'H' || own === 'V') {
      if (own === 'L') [x, y] = point();
      else if (own === 'H') x = number() + fromX;
      else y = number() + fromY;
      out.push(['L', x, y]);
    } else if (own === 'C' || own === 'S') {
      const first = own === 'C' ? point() : last?.[0] === 'C' ? [2 * x - last[1], 2 * y - last[2]] : [x, y];
      const second = point();
      cubic(...first, ...second, ...point());
      mirror = ['C', ...second];
    } else if (own === 'Q' || own === 'T') {
      const middle = own === 'Q' ? point() : last?.[0] === 'Q' ? [2 * x - last[1], 2 * y - last[2]] : [x, y];
      const end = point();
      const near = ([a, b]) => [a + (2 / 3) * (middle[0] - a), b + (2 / 3) * (middle[1] - b)];
      cubic(...near([x, y]), ...near(end), ...end);
      mirror = ['Q', ...middle];
    } else if (own === 'A') {
      const [rx, ry, turn, large, sweep] = [number(), number(), number(), flag(), flag()];
      const end = point();
      for (const part of arc([x, y], [Math.abs(rx), Math.abs(ry)], turn, large, sweep, end)) cubic(...part);
      [x, y] = end;
    } else if (own === 'Z') {
      out.push(['Z']);
      [x, y] = [startX, startY];
    } else throw new Error('The path has an unknown letter: ' + command);
  }
  return out;
}

/** An arc as cubic curves, after the notes in the SVG standard. */
function arc([x1, y1], [rx, ry], degrees, large, sweep, [x2, y2]) {
  if (x1 === x2 && y1 === y2) return [];
  if (!rx || !ry) return [[x1, y1, x2, y2, x2, y2]];
  const [cos, sin] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
  const [dx, dy] = [(x1 - x2) / 2, (y1 - y2) / 2];
  const [x, y] = [cos * dx + sin * dy, cos * dy - sin * dx];
  const grow = Math.max(1, Math.hypot(x / rx, y / ry));
  rx *= grow;
  ry *= grow;
  const below = (rx * y) ** 2 + (ry * x) ** 2;
  const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, ((rx * ry) ** 2 - below) / below));
  const [cx, cy] = [(k * rx * y) / ry, (-k * ry * x) / rx];
  const start = Math.atan2((y - cy) / ry, (x - cx) / rx);
  let sweepBy = Math.atan2((-y - cy) / ry, (-x - cx) / rx) - start;
  if (sweep && sweepBy < 0) sweepBy += 2 * Math.PI;
  if (!sweep && sweepBy > 0) sweepBy -= 2 * Math.PI;
  const parts = Math.ceil(Math.abs(sweepBy) / (Math.PI / 2) - 1e-6);
  const by = sweepBy / parts;
  const handle = (4 / 3) * Math.tan(by / 4);
  const place = (u, v) => [
    cos * (u * rx + cx) - sin * (v * ry + cy) + (x1 + x2) / 2,
    sin * (u * rx + cx) + cos * (v * ry + cy) + (y1 + y2) / 2,
  ];
  return Array.from({ length: parts }, (_, n) => {
    const [a, b] = [start + n * by, start + (n + 1) * by];
    return [
      ...place(Math.cos(a) - handle * Math.sin(a), Math.sin(a) + handle * Math.cos(a)),
      ...place(Math.cos(b) + handle * Math.sin(b), Math.sin(b) - handle * Math.cos(b)),
      ...place(Math.cos(b), Math.sin(b)),
    ];
  });
}

const circle = (x, y, rx, ry = rx) =>
  `M${x - rx} ${y}A${rx} ${ry} 0 1 1 ${x + rx} ${y}A${rx} ${ry} 0 1 1 ${x - rx} ${y}Z`;

/** A line `width` wide along `path`: a strip for each part and a circle at corners, and at ends that are `round`. */
function stroked(path, width, round) {
  const half = width / 2;
  let out = '';
  let line = [];
  const end = (closed) => {
    const points = line.filter(
      (p, n) => !n || Math.hypot(p[0] - line[n - 1][0], p[1] - line[n - 1][1]) > 1e-6,
    );
    line = [];
    if (!points.length) return;
    if (closed && Math.hypot(points[0][0] - points.at(-1)[0], points[0][1] - points.at(-1)[1]) > 1e-6)
      points.push(points[0]);
    let before;
    for (let n = 1; n < points.length; n++) {
      const [[ax, ay], [bx, by]] = [points[n - 1], points[n]];
      const long = Math.hypot(bx - ax, by - ay);
      const [nx, ny] = [((ay - by) / long) * half, ((bx - ax) / long) * half];
      out += `M${ax + nx} ${ay + ny}L${ax - nx} ${ay - ny}L${bx - nx} ${by - ny}L${bx + nx} ${by + ny}Z`;
      const way = Math.atan2(by - ay, bx - ax);
      // Where the line bends a little, the strips meet without a gap that can be seen.
      const first = before === undefined;
      if (first ? closed || round : Math.abs(Math.sin((way - before) / 2)) > 0.12)
        out += circle(ax, ay, half);
      before = way;
    }
    if (closed || round || points.length === 1) out += circle(...points.at(-1), half);
  };
  for (const [letter, ...p] of path) {
    if (letter === 'M') {
      end(false);
      line = [p];
    } else if (letter === 'L') line.push(p);
    else if (letter === 'C') {
      const from = line.at(-1);
      const pieces = Math.max(4, Math.ceil(Math.hypot(p[4] - from[0], p[5] - from[1]) * 2));
      for (let n = 1; n <= pieces; n++) {
        const t = n / pieces;
        const at = (axis) =>
          (1 - t) ** 3 * from[axis] +
          3 * (1 - t) ** 2 * t * p[axis] +
          3 * (1 - t) * t * t * p[2 + axis] +
          t ** 3 * p[4 + axis];
        line.push([at(0), at(1)]);
      }
    } else {
      const first = line[0];
      end(true);
      line = [first];
    }
  }
  if (line.length > 1) end(false);
  return curves(out);
}

/** The same picture for a path whose holes are where an even number of its parts lie (`evenodd`). */
function nested(path) {
  const parts = [];
  for (const step of path) {
    if (step[0] === 'M') parts.push([]);
    parts.at(-1)?.push(step);
  }
  // Corners are enough to say which part lies in which.
  const corners = parts.map((part) =>
    part.filter(([letter]) => letter !== 'Z').map((step) => step.slice(-2)),
  );
  const around = (points, test) =>
    points.reduce((sum, [ax, ay], n) => sum + test([ax, ay], points[(n + 1) % points.length]), 0);
  const inside = ([x, y], points) =>
    around(
      points,
      ([ax, ay], [bx, by]) => +(ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax),
    ) % 2;
  return parts.flatMap((part, n) => {
    const depth = corners.filter((other, m) => m !== n && inside(corners[n][0], other)).length;
    const clockwise = around(corners[n], ([ax, ay], [bx, by]) => ax * by - bx * ay) > 0;
    return clockwise === !(depth % 2) ? part : backwards(part);
  });
}
function backwards(part) {
  const steps = part.filter(([letter]) => letter !== 'Z');
  const out = [['M', ...steps.at(-1).slice(-2)]];
  for (let n = steps.length - 1; n; n--) {
    const [letter, ...p] = steps[n];
    const to = steps[n - 1].slice(-2);
    out.push(letter === 'C' ? ['C', p[2], p[3], p[0], p[1], ...to] : [letter, ...to]);
  }
  return [...out, ['Z']];
}

/** The filled shapes of the SVG in `text`, in a square from 0 to 1. */
export function shapesOf(text) {
  const clean = text.replace(/<!--[\s\S]*?-->|<(defs|clipPath|mask|title|desc)[\s\S]*?<\/\1>/g, '');
  const attributes = (tag) =>
    Object.fromEntries(
      [...tag.matchAll(/([\w-]+)\s*=\s*"([^"]*)"/g)].map(([, name, value]) => [name, value]),
    );
  const root = attributes(clean.match(/<svg[^>]*>/)?.[0] ?? '');
  const box = root.viewBox
    ?.trim()
    .split(/[\s,]+/)
    .map(Number) ?? [0, 0, parseFloat(root.width), parseFloat(root.height)];
  const side = Math.max(box[2], box[3]);
  if (!(side > 0)) throw new Error('The picture has no size.');
  if (/\stransform=/.test(clean)) throw new Error('A picture with `transform` cannot be read.');
  const shapes = [];
  for (const [tag, kind] of clean.matchAll(/<(path|circle|ellipse|rect|line|polyline|polygon)\b[^>]*>/g)) {
    const own = attributes(tag);
    const n = (name, other = 0) => (own[name] === undefined ? other : parseFloat(own[name]));
    let d;
    if (kind === 'path') d = own.d ?? '';
    else if (kind === 'circle') d = circle(n('cx'), n('cy'), n('r'));
    else if (kind === 'ellipse') d = circle(n('cx'), n('cy'), n('rx'), n('ry'));
    else if (kind === 'line') d = `M${n('x1')} ${n('y1')}L${n('x2')} ${n('y2')}`;
    else if (kind === 'rect') {
      const [x, y, w, h] = [n('x'), n('y'), n('width'), n('height')];
      const r = Math.min(n('rx', n('ry')), w / 2, h / 2);
      d = r
        ? `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`
        : `M${x} ${y}H${x + w}V${y + h}H${x}Z`;
    } else d = 'M' + (own.points ?? '') + (kind === 'polygon' ? 'Z' : '');
    const fill = own.fill ?? root.fill ?? 'black';
    const stroke = own.stroke ?? root.stroke ?? 'none';
    const cap = own['stroke-linecap'] ?? root['stroke-linecap'] ?? 'butt';
    const path = curves(d);
    if (!path.length) continue;
    const rule = own['fill-rule'] ?? root['fill-rule'];
    if (fill !== 'none') shapes.push(rule === 'evenodd' ? nested(path) : path);
    if (stroke !== 'none')
      shapes.push(stroked(path, n('stroke-width', parseFloat(root['stroke-width'] ?? 1)), cap !== 'butt'));
  }
  if (!shapes.length) throw new Error('The picture has no shapes.');
  const [left, top] = [box[0] - (side - box[2]) / 2, box[1] - (side - box[3]) / 2];
  return shapes.map((path) =>
    path
      .map(
        ([letter, ...p]) =>
          letter + p.map((value, n) => round((value - (n % 2 ? top : left)) / side)).join(' '),
      )
      .join(''),
  );
}
