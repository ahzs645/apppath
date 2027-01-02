// Split View on the inside screen of the iPhone Duo: two apps, each with one half. The
// halves are always equal, as Apple has them. The measures are from the diagram in Apple's
// Human Interface Guidelines. See PHONE.md.
//
// `split` is { left, right, paired }. A half without an app shows the home screen.

/** Between the halves, in points, and how round their inner corners are. */
export const gap = 14;
export const innerCorner = 29;

/** Only the inside screen, held as it opens, has room for two. */
export const canSplit = (device, width, height) => device === 'duo' && width > 800 && width > height;
export const sides = ['left', 'right'];
export const otherSide = (side) => (side === 'left' ? 'right' : 'left');
export const sideOf = (split, id) => sides.find((side) => split?.[side] === id);
/** The side with the home screen, while only one half has an app. */
export const freeSide = (split) => (split ? sides.find((side) => !split[side]) : undefined);
/** Where a half is, from the left of a screen that is so wide. */
export function boxOfSide(side, width) {
  const wide = (width - gap) / 2;
  return { left: side === 'right' ? width - wide : 0, width: wide };
}
/** The half that a finger is over with an app. In the middle it is none. */
export const sideAt = (x, width) => (x < width * 0.36 ? 'left' : x > width * 0.64 ? 'right' : undefined);

/** An app goes to a half. One that is there already changes places with it. */
export function inHalf(split, id, side) {
  const from = sideOf(split, id);
  const there = split?.[side];
  if (from === side) return split;
  const next = { left: null, right: null, ...split, [side]: id };
  if (from) next[from] = there ?? null;
  // Another app beside it is another pair.
  return from ? next : { ...next, paired: false };
}
/** Without one app. Its half shows the home screen, and with none left there is no split. */
export function outOfHalf(split, id) {
  const side = sideOf(split, id);
  if (!side) return split;
  return split[otherSide(side)] ? { ...split, [side]: null, paired: false } : null;
}

// Pairs are kept as lists of [left, right], and an app is in one of them at most.
export const pairOf = (pairs, id) => pairs.find((pair) => pair.includes(id));
export const unpaired = (pairs, ...ids) => pairs.filter((pair) => !ids.some((id) => pair.includes(id)));
export const paired = (pairs, { left, right }) => [...unpaired(pairs, left, right), [left, right]];
