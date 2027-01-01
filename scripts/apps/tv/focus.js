// Where a remote's arrow goes. A TV has no pointer: one thing has the focus, and an arrow
// moves it to the nearest thing straight ahead. What is only beside is never reached: then the
// focus stays. Measured with the remote of Apple's Simulator. A box is [x, y, width, height].

const middle = (box, axis) => box[axis] + box[axis + 2] / 2;
const shared = (a, b, axis) =>
  Math.min(a[axis] + a[axis + 2], b[axis] + b[axis + 2]) - Math.max(a[axis], b[axis]);
/** How far `b` is: first along the way of the arrow, and then to the side. */
const apart = (a, b, axis) =>
  Math.round(Math.max(0, -shared(a, b, axis))) * 1e4 + Math.max(0, -shared(a, b, 1 - axis));

/** How good `to` is for an arrow from `from`: less is better. Infinity when it is not ahead. */
function cost(from, to, way) {
  const axis = way === 'left' || way === 'right' ? 0 : 1;
  const gap = -shared(from, to, axis);
  const ahead = (middle(to, axis) - middle(from, axis)) * (way === 'left' || way === 'up' ? -1 : 1);
  // What overlaps a little, such as cards that touch, still counts.
  if (ahead <= 1 || gap < -Math.min(from[axis + 2], to[axis + 2]) / 2) return Infinity;
  const across = 1 - axis;
  const both = shared(from, to, across);
  if (both <= 0.5) return Infinity;
  // Of things as near as each other: the one before the middle of this one.
  const at = middle(from, across);
  const off = Math.max(0, to[across] - at, at - to[across] - to[across + 2]);
  const whole = both > to[across + 2] - 1;
  return Math.max(0, gap) * 1e4 + off * (whole ? 0.5 : 1);
}

const least = (list, value) => {
  let best = -1;
  let found = Infinity;
  list.forEach((one, i) => {
    const now = value(one, i);
    if (now < found) [found, best] = [now, i];
  });
  return best;
};

/**
 * The place in `boxes` that an arrow leads to from `boxes[at]`, or -1 if nothing is there.
 * A section, `{ box, has }` with places in `boxes`, is found as one large thing. The way into it
 * leads to what is nearest in it. With `one`, such as a picker, it is one large thing from the
 * inside as well: an arrow goes on from its edge.
 */
export function nextFocus(at, boxes, way, sections = []) {
  const whole = sections.find(({ one, has }) => one && has.includes(at));
  const inside =
    whole &&
    least(boxes, (box, i) => (i !== at && whole.has.includes(i) ? cost(boxes[at], box, way) : Infinity));
  if (inside >= 0) return inside;
  const from = whole?.box ?? boxes[at];
  const closed = sections.filter(({ has }) => has.length && !has.includes(at));
  const outer = closed.filter(
    (one) =>
      !closed.some(
        (other) => other.has.length > one.has.length && one.has.every((i) => other.has.includes(i)),
      ),
  );
  const targets = [
    ...boxes.map((box, i) => ({ box, to: i })).filter(({ to }) => !outer.some(({ has }) => has.includes(to))),
    ...outer,
  ];
  const target =
    targets[
      least(targets, ({ box, to }) =>
        to === at || whole?.has.includes(to) ? Infinity : cost(from, box, way),
      )
    ];
  if (!target) return -1;
  const axis = way === 'left' || way === 'right' ? 0 : 1;
  return target.to ?? target.has[least(target.has, (i) => apart(from, boxes[i], axis))];
}

/** What has the focus when a screen opens: what it prefers, or the nearest to the top left. */
export const firstFocus = (boxes, preferred = -1) =>
  preferred >= 0 ? preferred : least(boxes, ([x, y]) => Math.hypot(x, y));

/** Remembers what had the focus on each screen, so that going back finds it again. */
export function createMemory() {
  const kept = new Map();
  return {
    leave: (screen, name) => name && kept.set(screen, name),
    find: (screen, names) => names.indexOf(kept.get(screen)),
  };
}
