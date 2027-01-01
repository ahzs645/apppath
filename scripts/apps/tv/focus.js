// Where a remote's arrow goes. A TV has no pointer: one thing has the focus, and an arrow
// moves it to the nearest thing on that side. A box is [x, y, width, height].

const sides = {
  left: (from, to) => [from[0] - (to[0] + to[2]), 0],
  right: (from, to) => [to[0] - (from[0] + from[2]), 0],
  up: (from, to) => [from[1] - (to[1] + to[3]), 1],
  down: (from, to) => [to[1] - (from[1] + from[3]), 1],
};
const middle = (box, axis) => box[axis] + box[axis + 2] / 2;
/** How much two boxes miss each other by along an axis. 0 when they face each other. */
const missed = (a, b, axis) =>
  Math.max(0, Math.max(a[axis], b[axis]) - Math.min(a[axis] + a[axis + 2], b[axis] + b[axis + 2]));

/** The place in `boxes` that an arrow leads to from `from`, or -1 if nothing is there. */
export function nextFocus(from, boxes, way) {
  let best = -1;
  let least = Infinity;
  boxes.forEach((box, i) => {
    const [gap, axis] = sides[way](from, box);
    const ahead = (middle(box, axis) - middle(from, axis)) * (way === 'left' || way === 'up' ? -1 : 1);
    // What overlaps a little, such as cards that touch, still counts. What is beside does not.
    if (ahead <= 1 || gap < -Math.min(from[axis + 2], box[axis + 2]) / 2) return;
    const across = 1 - axis;
    const off = missed(from, box, across);
    const aside = Math.abs(middle(box, across) - middle(from, across));
    // What faces it comes first, however far. Only then what is beside.
    const cost = Math.max(0, gap) + (off ? 1e5 + off * 3 : aside * 0.05);
    if (cost < least) [least, best] = [cost, i];
  });
  return best;
}

/** What has the focus when a screen opens: what it prefers, or the first from the top left. */
export function firstFocus(boxes, preferred = -1) {
  if (preferred >= 0) return preferred;
  let best = -1;
  boxes.forEach(([x, y], i) => {
    if (best < 0 || y < boxes[best][1] - 8 || (Math.abs(y - boxes[best][1]) <= 8 && x < boxes[best][0]))
      best = i;
  });
  return best;
}

/** Remembers what had the focus on each screen, so that going back finds it again. */
export function createMemory() {
  const kept = new Map();
  return {
    leave: (screen, name) => name && kept.set(screen, name),
    find: (screen, names) => names.indexOf(kept.get(screen)),
  };
}
