// Finds what changed between two pictures of the same screen: the areas whose
// content is different, and the areas that only moved. It takes two objects
// like ImageData ({ data, width, height }, four bytes a pixel), needs nothing
// else, and works in a browser and in Node.
//
// The approach (a mask that forgives the edges of letters, islands in it, a
// search of 90 pixels around each, boxes that are near each other joined, and
// no second box where something moved to) comes from visualDiff.js of Screenmap,
// https://github.com/aleqsio/screenmap. This version is written without its two
// libraries, pixelmatch and OpenCV. Screenmap's licence:
//
// MIT License
//
// Copyright (c) 2026 Aleksander Mikucki
//
// Permission is hereby granted, free of charge, to any person obtaining a copy
// of this software and associated documentation files (the "Software"), to deal
// in the Software without restriction, including without limitation the rights
// to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
// copies of the Software, and to permit persons to whom the Software is
// furnished to do so, subject to the following conditions:
//
// The above copyright notice and this permission notice shall be included in all
// copies or substantial portions of the Software.
//
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
// IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
// FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
// AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
// LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
// OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
// SOFTWARE.

const cell = 4; // the side of a square of the grid that islands grow on
const square = 8; // the side of a square that moved, or did not
const near = 8; // changed spots this close are one area
const inLine = 28; // and this close in one line of text
const nearMoved = 72; // the same for things that moved together, such as rows
const reach = 90; // how far something is looked for
const shortest = 2; // a move of less is an edge that is drawn a little differently
const ink = 40; // how far a letter is from the colour behind it
const alike = 40; // how much a moved letter may differ, for moves by half a pixel
const enough = 0.6; // the share of the letters that has to be in the new place
const enoughNear = 0.85; // the same for a word that stays on its line, where others look like it
const short = 10; // the way up or down that is still the same line
const fewest = 400; // pixels of letters that are more than a word

// Exact pictures, and pictures that lost detail when they were kept.
const exact = { tolerance: 6, colour: 8, least: 6 };
const lossy = { tolerance: 34, colour: 40, least: 26 };

// Brightness and two colours, as in a video. A picture that was made smaller
// loses colour first, so the colours may differ more.
function split({ data, width: across }, width, height) {
  const planes = [0, 1, 2].map(() => new Uint8ClampedArray(width * height));
  const [y, u, v] = planes;
  for (let row = 0, i = 0; row < height; row++)
    for (let column = 0, at = row * across * 4; column < width; column++, i++, at += 4) {
      const r = data[at],
        g = data[at + 1],
        b = data[at + 2];
      const light = 0.299 * r + 0.587 * g + 0.114 * b;
      y[i] = light;
      u[i] = 128 + 0.564 * (b - light);
      v[i] = 128 + 0.713 * (r - light);
    }
  return planes;
}

// The smallest and largest value around each pixel. Letters that are drawn half
// a pixel further stay between the two.
function spread(plane, width, height) {
  const run = (from, pick, step, limit) => {
    const to = new Uint8ClampedArray(from.length);
    for (let i = 0; i < from.length; i++) {
      const at = step === 1 ? i % width : (i / width) | 0;
      let value = from[i];
      if (at > 0) value = pick(value, from[i - step]);
      if (at < limit - 1) value = pick(value, from[i + step]);
      to[i] = value;
    }
    return to;
  };
  const both = (pick) => run(run(plane, pick, 1, width), pick, width, height);
  return [both((a, b) => (a < b ? a : b)), both((a, b) => (a > b ? a : b))];
}

function sides(image, width, height) {
  const planes = split(image, width, height);
  return { planes, ranges: planes.map((plane) => spread(plane, width, height)) };
}
// The pixel i of one picture could be the pixel j of the other. A thin line that
// stands between two pixels has half its strength in both, so an edge may differ
// by half of what it stands out.
const fits = (one, i, other, j, { tolerance, colour }, whole) => {
  for (let k = 0; k < 3; k++) {
    const value = one.planes[k][i],
      edge = whole ? 0 : (one.ranges[k][1][i] - one.ranges[k][0][i]) / 2,
      room = (k ? colour : tolerance) + edge;
    if (value < other.ranges[k][0][j] - room || value > other.ranges[k][1][j] + room) return false;
  }
  return true;
};

// Groups of marked pixels with the box around each.
function islands(marked, width, height, gap) {
  const columns = Math.ceil(width / cell),
    rows = Math.ceil(height / cell);
  const grid = new Map();
  for (let i = 0; i < marked.length; i++) {
    if (!marked[i]) continue;
    const x = i % width,
      y = (i / width) | 0;
    const key = ((y / cell) | 0) * columns + ((x / cell) | 0);
    const spot = grid.get(key);
    if (!spot) grid.set(key, [x, y, x, y, 1]);
    else {
      if (x < spot[0]) spot[0] = x;
      if (x > spot[2]) spot[2] = x;
      if (y > spot[3]) spot[3] = y;
      spot[4]++;
    }
  }
  const step = Math.max(1, Math.round(gap / cell));
  const found = [];
  while (grid.size) {
    const [[first, start]] = grid;
    grid.delete(first);
    const box = [...start];
    const waiting = [first];
    for (let key; (key = waiting.pop()) !== undefined;) {
      const cx = key % columns,
        cy = (key / columns) | 0;
      for (let ny = Math.max(0, cy - step); ny <= Math.min(rows - 1, cy + step); ny++)
        for (let nx = Math.max(0, cx - step); nx <= Math.min(columns - 1, cx + step); nx++) {
          const next = ny * columns + nx;
          const spot = grid.get(next);
          if (!spot) continue;
          grid.delete(next);
          waiting.push(next);
          for (const k of [0, 1]) box[k] = Math.min(box[k], spot[k]);
          for (const k of [2, 3]) box[k] = Math.max(box[k], spot[k]);
          box[4] += spot[4];
        }
    }
    const [left, top, right, bottom, count] = box;
    found.push({ box: [left, top, right - left + 1, bottom - top + 1], count });
  }
  return found;
}

const meets = ([ax, ay, aw, ah], [bx, by, bw, bh], gap, across = gap) =>
  ax < bx + bw + across && bx < ax + aw + across && ay < by + bh + gap && by < ay + ah + gap;
const oneLine = (a, b) =>
  meets(a, b, 0, inLine) && Math.max(a[3], b[3]) < 40 && Math.abs(a[1] + a[3] / 2 - b[1] - b[3] / 2) < 6;
function join(list, gap) {
  const joined = [];
  for (let { box, count } of list) {
    for (let i = 0; i < joined.length; i++) {
      const other = joined[i];
      if (!meets(box, other.box, gap) && !oneLine(box, other.box)) continue;
      const [x, y] = [0, 1].map((k) => Math.min(box[k], other.box[k]));
      const [right, bottom] = [0, 1].map((k) =>
        Math.max(box[k] + box[k + 2], other.box[k] + other.box[k + 2]),
      );
      box = [x, y, right - x, bottom - y];
      count += other.count;
      joined.splice(i, 1);
      // The larger box can meet one that was passed already.
      i = -1;
    }
    joined.push({ box, count });
  }
  return joined;
}

// Most of the second area is in the first.
const holds = ([ax, ay, aw, ah], [bx, by, bw, bh]) => {
  const w = Math.min(ax + aw, bx + bw) - Math.max(ax, bx),
    h = Math.min(ay + ah, by + bh) - Math.max(ay, by);
  return w > 0 && h > 0 && w * h > 0.7 * bw * bh;
};

// The colour that most of an area has.
function usual(plane, [x, y, w, h], width) {
  const counts = new Uint32Array(32);
  for (let row = y; row < y + h; row++)
    for (let i = row * width + x; i < row * width + x + w; i++) counts[plane[i] >> 3]++;
  return counts.indexOf(Math.max(...counts)) * 8 + 4;
}

// Where the letters of an area went, as [dx, dy, whole, count]. There can be more
// than one answer, if a part of it went somewhere else. `whole` says that it
// moved by whole pixels, so its letters look the same in the new place.
function movesOf(box, mask, a, b, width, height, known, { tolerance }) {
  const old = a.planes[0],
    now = b.planes[0];
  const back = usual(old, box, width);
  let points = [];
  for (let y = box[1]; y < box[1] + box[3]; y++)
    for (let x = box[0]; x < box[0] + box[2]; x++) {
      const i = y * width + x;
      if (mask[i] && Math.abs(old[i] - back) > ink) points.push(i);
    }
  const all = points.length;
  const score = (some, dx, dy, room = alike) => {
    let hits = 0;
    for (const i of some) {
      const x = (i % width) + dx,
        y = ((i / width) | 0) + dy;
      if (x < 0 || y < 0 || x >= width || y >= height) continue;
      if (Math.abs(old[i] - now[y * width + x]) <= room) hits++;
    }
    return hits / some.length;
  };
  const thin = (count) => {
    const step = Math.max(1, points.length / count);
    return Array.from({ length: Math.min(count, points.length) }, (_, i) => points[Math.floor(i * step)]);
  };
  const found = [];
  while (points.length >= 12 && found.length < 3) {
    const few = thin(60),
      many = thin(400);
    let best = [0, 0, 0];
    const consider = (dx, dy, sure) => {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < shortest) return;
      if (score(few, dx, dy) < Math.max(0.45, best[2] - 0.15)) return;
      const value = score(many, dx, dy);
      if (value < enoughNear && !sure && all < fewest && Math.abs(dy) < short) return;
      // Of two equal places, the nearer one.
      const closer = Math.hypot(dx, dy) < Math.hypot(best[0], best[1]);
      if (value > best[2] + 0.02 || (value > best[2] - 0.02 && closer)) best = [dx, dy, value];
    };
    // Usually everything below a new row moves by the same.
    for (const [dx, dy] of known) consider(dx, dy, true);
    // Most things in an app move straight down, up or to a side.
    if (best[2] < enough)
      for (let far = shortest; far <= reach; far++)
        for (const way of [far, -far]) {
          consider(0, way);
          consider(way, 0);
        }
    if (best[2] < enough)
      for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) consider(dx, dy);
    const [dx, dy, value] = best;
    if (value < enough) break;
    // The few letters that are left can look like others by chance.
    if (found.length && points.length < 0.15 * all) break;
    found.push([dx, dy, score(many, dx, dy, tolerance) > 0.8 * value, value * points.length]);
    points = points.filter((i) => {
      const x = (i % width) + dx,
        y = ((i / width) | 0) + dy;
      return x < 0 || y < 0 || x >= width || y >= height || Math.abs(old[i] - now[y * width + x]) > alike;
    });
  }
  return found;
}

// A flat area can get a slightly different colour, which the allowance for lost
// detail would hide. The average of a square is still right.
function flatChanges(mask, a, b, width, height) {
  const side = 8;
  for (let y = 0; y + side <= height; y += side)
    for (let x = 0; x + side <= width; x += side) {
      let most = 0;
      for (let k = 0; k < 3 && most <= 5; k++) {
        let sum = 0,
          flat = true;
        for (let row = y; row < y + side && flat; row++)
          for (let i = row * width + x; i < row * width + x + side; i++) {
            sum += b.planes[k][i] - a.planes[k][i];
            if ([a, b].some(({ ranges }) => ranges[k][1][i] - ranges[k][0][i] > 12)) {
              flat = false;
              break;
            }
          }
        if (!flat) {
          most = 0;
          break;
        }
        most = Math.max(most, Math.abs(sum) / (side * side));
      }
      if (most > 5)
        for (let row = y; row < y + side; row++) mask.fill(1, row * width + x, row * width + x + side);
    }
}

const samePixels = (a, b) => {
  if (a.width !== b.width || a.height !== b.height) return false;
  for (let i = 0; i < a.data.length; i++) if (a.data[i] !== b.data[i]) return false;
  return true;
};

// `lossy` is for pictures that were kept as WebP or JPEG. `scale` is the number
// of pixels in a point: 2 for a picture of a phone taken at twice its size.
//
// Returns the boxes from top to bottom, in points: { kind: 'changed', box } or
// { kind: 'moved', box, from }, where `from` is the place in the first picture.
// `share` is the part of the picture that is different, from 0 to 1.
export function findDifference(before, after, { lossy: lost = false, scale = 1 } = {}) {
  const width = Math.min(before.width, after.width),
    height = Math.min(before.height, after.height);
  const resized = before.width !== after.width || before.height !== after.height;
  if (!width || !height || samePixels(before, after)) return { boxes: [], share: 0, resized };
  const allowed = lost ? lossy : exact;
  const a = sides(before, width, height),
    b = sides(after, width, height);
  const mask = new Uint8Array(width * height);
  for (let i = 0; i < mask.length; i++)
    if (!fits(a, i, b, i, allowed) || !fits(b, i, a, i, allowed)) mask[i] = 1;
  if (lost) flatChanges(mask, a, b, width, height);
  const spots = islands(mask, width, height, near).filter(({ count }) => count >= allowed.least);
  const total = spots.reduce((sum, { count }) => sum + count, 0);
  const share = total / mask.length;

  // A screen that is mostly new has nothing that moved.
  const moves = [];
  if (share < 0.5)
    for (const { box } of spots.toSorted((one, two) => two.count - one.count).slice(0, 24))
      for (const move of movesOf(box, mask, a, b, width, height, moves, allowed)) {
        const same = moves.find(([dx, dy]) => dx === move[0] && dy === move[1]);
        if (same) same[3] += move[3];
        else moves.push(move);
      }
  // What moved most comes first. The others only get what that leaves over.
  moves.sort((one, two) => two[3] - one[3]);

  const boxes = [];
  const left = mask.slice();
  for (const [dx, dy, whole] of moves) {
    const source = new Uint8Array(mask.length),
      taken = new Uint8Array(mask.length);
    const inside = (x, y) => x >= 0 && y >= 0 && x < width && y < height;
    // Other letters can fit in some of their pixels by chance, so each small
    // square has to fit as a whole.
    for (let top = 0; top < height; top += square)
      for (let start = 0; start < width; start += square) {
        const fit = [];
        let all = 0;
        for (let y = top; y < Math.min(height, top + square); y++)
          for (let x = start; x < Math.min(width, start + square); x++) {
            const i = y * width + x;
            if (!left[i]) continue;
            all++;
            const to = inside(x + dx, y + dy) && i + dy * width + dx,
              from = inside(x - dx, y - dy) && i - dy * width - dx;
            // What was here is there now, and what is here now was there before.
            const gone = to === false || fits(a, i, b, to, allowed, whole),
              came = from === false || fits(b, i, a, from, allowed, whole);
            if (gone && came) fit.push([i, to !== false]);
          }
        if (!all || fit.length < 0.85 * all) continue;
        for (const [i, there] of fit) {
          left[i] = 0;
          taken[i] = 1;
          if (there && a.ranges[0][1][i] - a.ranges[0][0][i] > 16) source[i] = 1;
        }
      }
    // A thing moved if all of it did. Otherwise a part of one letter only fits
    // another by chance, and its old and new place stay as they were.
    for (const { box, count } of islands(source, width, height, near)) {
      const [x, y, w, h] = box;
      const each = (act, sx = 0, sy = 0) => {
        for (let row = Math.max(0, y + sy); row < Math.min(height, y + sy + h); row++)
          for (let column = Math.max(0, x + sx); column < Math.min(width, x + sx + w); column++)
            act(row * width + column);
      };
      let others = 0;
      each((i) => (others += left[i]));
      if (count >= 12 && others < 0.35 * count) continue;
      const undo = (i) => {
        if (taken[i]) left[i] = 1;
        source[i] = 0;
      };
      each(undo);
      each(undo, dx, dy);
    }
    const parts = islands(source, width, height, nearMoved).filter(({ count }) => count >= 12);
    for (const { box } of join(parts, near))
      // A switch in a list that moved also looks like the one of the next row.
      if (!boxes.some((other) => holds(other.box, box) || holds(other.from, box)))
        boxes.push({ kind: 'moved', box: [box[0] + dx, box[1] + dy, box[2], box[3]], from: box });
  }
  // Thin edges and single letters remain where a moved letter is drawn a little differently.
  const within = ({ box, count }) =>
    count < 40 && boxes.some((other) => holds(other.box, box) || holds(other.from, box));
  const rest = islands(left, width, height, near).filter(
    (part) => part.count >= allowed.least && !within(part),
  );
  for (const { box } of join(rest, near)) boxes.push({ kind: 'changed', box });

  // A thin line that moved with the rest says nothing new.
  const thin = ({ kind, box }) => kind === 'moved' && Math.min(box[2], box[3]) < 6;
  const shown = boxes.some((one) => !thin(one)) ? boxes.filter((one) => !thin(one)) : boxes;

  const points = ([x, y, w, h]) => {
    const [l, t] = [x, y].map((n) => Math.floor(n / scale));
    return [l, t, Math.ceil((x + w) / scale) - l, Math.ceil((y + h) / scale) - t];
  };
  return {
    boxes: shown
      .map(({ kind, box, from }) => ({ kind, box: points(box), ...(from && { from: points(from) }) }))
      .sort((one, two) => one.box[1] - two.box[1] || one.box[0] - two.box[0]),
    share,
    resized,
  };
}
