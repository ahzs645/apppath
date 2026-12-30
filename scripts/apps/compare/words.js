// Says in plain words what is different between two screens. A screen is a list
// of things on it, each with what it is, what it says and where it stands.

// What people call each part. The other parts of a tree only hold these.
const names = {
  text: 'text',
  button: 'button',
  link: 'link',
  menu: 'menu',
  tab: 'tab',
  toggle: 'switch',
  slider: 'slider',
  picker: 'choice',
  segment: 'choice',
  textField: 'text field',
  secureField: 'password field',
  searchField: 'search field',
  textEditor: 'text field',
  image: 'picture',
  placeholder: 'grey box',
  // As the board's measurements name them.
  field: 'text field',
  switch: 'switch',
  radio: 'choice',
  checkbox: 'switch',
  choice: 'choice',
  menuitem: 'menu item',
};
const quiet = ['text', 'image', 'placeholder', 'segment'];
const clean = (text) =>
  String(text ?? '')
    .replace(/\s+/g, ' ')
    .trim();

// The parts of appPathInstant.tree() that a person sees or presses.
export function thingsOf(tree) {
  const things = [];
  const visit = (node) => {
    const { role, frame, children = [] } = node;
    const label = clean(node.label),
      value = clean(node.value);
    const choices = role === 'picker' && children.some((child) => child.role === 'segment');
    if (Object.hasOwn(names, role) && frame && !choices && !node.accessibilityHidden && (label || value))
      things.push({
        role,
        label,
        value,
        file: node.source?.replace(/:\d+$/, ''),
        box: frame,
        below: !!node.offscreen,
        chosen: !!node.selected || !!node.traits?.includes('selected'),
        off: node.enabled === false,
      });
    // A button says what is in it.
    if (choices || quiet.includes(role) || !Object.hasOwn(names, role)) children.forEach(visit);
  };
  tree.forEach(visit);
  return things;
}
export function filesOf(tree) {
  const files = new Set();
  const visit = ({ source, children }) => {
    if (source) files.add(source.replace(/:\d+$/, ''));
    children?.forEach(visit);
  };
  tree.forEach(visit);
  return files;
}

// Matching. First what is the same in both, then what is alike.
const middle = ([x, y, w, h]) => [x + w / 2, y + h / 2];
const far = (a, b) => {
  const [one, two] = [middle(a.box), middle(b.box)];
  return Math.hypot(one[0] - two[0], one[1] - two[1]);
};
function pairsOf(text) {
  const plain = text.toLowerCase();
  const pairs = new Map();
  for (let i = 0; i < plain.length - 1; i++) {
    const pair = plain.slice(i, i + 2);
    pairs.set(pair, (pairs.get(pair) || 0) + 1);
  }
  return pairs;
}
// From 0 to 1: how many pairs of letters two texts share.
export function likeness(a, b) {
  if (a === b) return 1;
  const [one, two] = [pairsOf(a), pairsOf(b)];
  let shared = 0;
  for (const [pair, count] of one) shared += Math.min(count, two.get(pair) || 0);
  return (2 * shared) / Math.max(1, a.length + b.length - 2);
}
function match(before, after) {
  const pairs = [];
  let [one, two] = [before, after];
  const take = (a, b) => {
    pairs.push([a, b]);
    one = one.filter((thing) => thing !== a);
    two = two.filter((thing) => thing !== b);
  };
  const best = (list) => {
    const used = new Set();
    for (const { a, b } of list.sort((x, y) => x.cost - y.cost)) {
      if (used.has(a) || used.has(b)) continue;
      used.add(a).add(b);
      take(a, b);
    }
  };
  for (const key of [({ role, label, file }) => [role, label, file], ({ role, label }) => [role, label]]) {
    const groups = Map.groupBy(two, (thing) => JSON.stringify(key(thing)));
    for (const [name, list] of Map.groupBy(one, (thing) => JSON.stringify(key(thing)))) {
      const others = groups.get(name) || [];
      if (list.length === others.length) list.forEach((a, i) => take(a, others[i]));
      else best(list.flatMap((a) => others.map((b) => ({ a, b, cost: far(a, b) }))));
    }
  }
  best(
    one.flatMap((a) =>
      two.flatMap((b) => {
        if (a.role !== b.role || !!a.label !== !!b.label) return [];
        const alike = likeness(a.label, b.label);
        const inPlace = Math.abs(a.box[0] - b.box[0]) <= 12 && Math.abs(a.box[1] - b.box[1]) <= 12;
        if (alike < 0.5 && !(inPlace && a.file === b.file)) return [];
        // Two rows of a list are named alike too.
        if (alike < 0.8 && far(a, b) > 150) return [];
        return [{ a, b, cost: 1 - alike + (a.file === b.file ? 0 : 0.3) + Math.min(1, far(a, b) / 400) }];
      }),
    ),
  );
  return { pairs, gone: one, fresh: two };
}

const longest = 70;
const cut = (text) => (text.length > longest ? text.slice(0, longest - 1).trimEnd() + '…' : text);
const quote = (text) => '“' + cut(text) + '”';
// Two long texts that begin alike are shown from shortly before they differ.
export function quoteBoth(a, b) {
  let same = 0;
  while (same < Math.min(a.length, b.length) && a[same] === b[same]) same++;
  const start = same > 30 && Math.max(a.length, b.length) > longest ? a.lastIndexOf(' ', same - 12) + 1 : 0;
  return [a, b].map((text) => quote((start ? '…' : '') + text.slice(start)));
}
const points = (n) => Math.abs(n) + (Math.abs(n) === 1 ? ' point' : ' points');
const sayMove = (dx, dy) =>
  [
    dy && points(dy) + (dy > 0 ? ' down' : ' up'),
    dx && points(dx) + (dx > 0 ? ' to the right' : ' to the left'),
  ]
    .filter(Boolean)
    .join(' and ');
const called = ({ role, label, value }) => names[role] + ' ' + quote(label || value);
const The = (thing) => 'The ' + called(thing);
// A text is known by its words.
const subject = (thing) => (thing.role === 'text' ? quote(thing.label || thing.value) : The(thing));

// What changed, the most useful first. Each entry has { kind, text } and, where
// it has a place on the screen, `box` in the second version or `from` in the
// first, in points. The files are those of the parts in question.
export function describeChanges(before, after) {
  const { pairs, gone, fresh } = match(before, after);
  const entries = [];
  const add = (kind, text, a, b) =>
    entries.push({
      kind,
      text,
      ...(a && !a.below && { from: a.box }),
      ...(b && !b.below && { box: b.box }),
      files: [...new Set([a?.file, b?.file].filter(Boolean))],
    });
  const where = ({ below }) => (below ? ', further down the screen' : '');
  const moves = new Map();
  for (const [a, b] of pairs) {
    if (a.label !== b.label) {
      const [old, now] = quoteBoth(a.label, b.label);
      const what = a.role === 'text' ? 'Text' : 'The ' + names[a.role];
      add('text', `${what} changed from ${old} to ${now}${where(b)}`, a, b);
    }
    if (a.value !== b.value) {
      const [old, now] = quoteBoth(a.value, b.value);
      const text = !a.value
        ? `${subject(b)} now says ${now}`
        : !b.value
          ? `${subject(b)} no longer says ${old}`
          : `${subject(b)} changed from ${old} to ${now}`;
      add('text', text + where(b), a, b);
    }
    if (a.chosen !== b.chosen)
      add('state', subject(b) + (b.chosen ? ' is now chosen' : ' is no longer chosen'), a, b);
    if (a.off !== b.off)
      add('state', subject(b) + (b.off ? ' can no longer be pressed' : ' can now be pressed'), a, b);
    const [dx, dy, dw, dh] = b.box.map((n, i) => Math.round(n - a.box[i]));
    const said = a.label !== b.label || a.value !== b.value;
    if (!said && (Math.abs(dw) > 1 || Math.abs(dh) > 1)) {
      const parts = [
        Math.abs(dh) > 1 && points(dh) + (dh > 0 ? ' taller' : ' shorter'),
        Math.abs(dw) > 1 && points(dw) + (dw > 0 ? ' wider' : ' narrower'),
      ].filter(Boolean);
      add('size', `${subject(b)} is ${parts.join(' and ')}${where(b)}`, a, b);
    }
    // New words or a new size already say why something stands elsewhere.
    const across = said || Math.abs(dw) > 1 ? 0 : dx;
    if (!across && !dy) continue;
    const key = across + ',' + dy;
    if (!moves.has(key)) moves.set(key, { dx: across, dy, list: [] });
    moves.get(key).list.push([a, b]);
  }
  for (const thing of fresh) add('new', `New ${called(thing)}${where(thing)}`, undefined, thing);
  for (const thing of gone) add('gone', `${The(thing)} is gone${where(thing)}`, thing);

  const seen = ([a, b]) => !a.below || !b.below;
  const all = [...moves.values()];
  // Whatever lies further down also moves. That only matters if it is all there is.
  const shown = all
    .map((move) => ({ ...move, list: move.list.filter(seen) }))
    .filter(({ list }) => list.length);
  for (const { dx, dy, list } of shown.length || entries.length ? shown : all) {
    const [[a, b]] = list;
    const how = sayMove(dx, dy);
    if (list.length === 1) add('moved', `${subject(b)} moved ${how}${where(b)}`, a, b);
    else {
      // A symbol's name is not a word on the screen.
      const said = list.map((pair) => pair[1]).filter(({ role }) => role !== 'image');
      const [first, last] = [said[0] || b, said.at(-1) || list.at(-1)[1]];
      const name = (thing) => quote(thing.label || thing.value);
      const text = `${list.length} things moved ${how}, from ${name(first)} to ${name(last)}${where(b)}`;
      const around = (side) => {
        const boxes = list.filter((pair) => !pair[side].below).map((pair) => pair[side].box);
        if (!boxes.length) return undefined;
        const [x, y] = [0, 1].map((k) => Math.min(...boxes.map((box) => box[k])));
        const [right, bottom] = [0, 1].map((k) => Math.max(...boxes.map((box) => box[k] + box[k + 2])));
        return [x, y, right - x, bottom - y];
      };
      const [then, now] = [around(0), around(1)];
      entries.push({
        kind: 'moved',
        text,
        ...(then && { from: then }),
        ...(now && { box: now }),
        files: [...new Set(list.flat().flatMap(({ file }) => file || []))],
      });
    }
  }
  const order = ['new', 'gone', 'text', 'state', 'size', 'moved'];
  return entries.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
}

// The marks on the pictures. What the words are about has an exact place. The
// areas found in the pictures add what words cannot say, such as a colour.
const area = ([, , w, h]) => w * h;
const shared = ([ax, ay, aw, ah], [bx, by, bw, bh]) =>
  Math.max(0, Math.min(ax + aw, bx + bw) - Math.max(ax, bx)) *
  Math.max(0, Math.min(ay + ah, by + bh) - Math.max(ay, by));
export function marksOf(boxes, words) {
  const marks = words.flatMap(({ kind, box, from }) =>
    box || from
      ? [{ kind: kind === 'moved' ? 'moved' : 'changed', ...(box && { box }), ...(from && { from }) }]
      : [],
  );
  const moved = marks.some(({ kind }) => kind === 'moved');
  const known = (box) =>
    marks.some((mark) =>
      [mark.box, mark.from].some(
        (place) =>
          place &&
          shared(place, box) >= 0.5 * area(box) &&
          // In a large area that moved, something else can have changed too. What
          // came from further down cannot be compared.
          (mark.kind === 'changed' || !mark.from || area(box) < 500 || area(place) < 6 * area(box)),
      ),
    );
  for (const box of boxes)
    if (!(box.kind === 'moved' && moved) && !known(box.box))
      marks.push(box.kind === 'changed' ? { ...box, from: box.box } : box);
  return marks;
}

// The names of types that a file makes, and what it adds to others.
function madeIn(text) {
  const made = new Set();
  for (const [, name] of text.matchAll(/\b(?:struct|class|enum|protocol|actor|typealias)\s+([A-Z]\w+)/g))
    made.add(name);
  if (/^\s*(?:public |private |fileprivate )?extension\s/m.test(text))
    for (const [, name] of text.matchAll(/\b(?:func|static (?:let|var))\s+([a-z]\w{7,})/g)) made.add(name);
  return made;
}
const wordsIn = (text) => new Set(text.match(/[A-Za-z_]\w*/g));

// Which of the changed files lead to a screen: those that draw a part of it,
// then those that the drawing files use, one or two steps away.
export function createTrail(before, after, changed) {
  const reads = new Map();
  const wordsOf = (name) => {
    if (!reads.has(name)) reads.set(name, wordsIn((before[name] || '') + '\n' + (after[name] || '')));
    return reads.get(name);
  };
  const all = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((name) =>
    /\.swift$/.test(name),
  );
  const makes = new Map(
    all.map((name) => [name, new Set([...madeIn(before[name] || ''), ...madeIn(after[name] || '')])]),
  );
  const uses = (name, other) => {
    const words = wordsOf(name);
    for (const made of makes.get(other)) if (words.has(made)) return true;
    return false;
  };
  return (drawing) => {
    const rows = [];
    const left = new Map(changed.map((file) => ['TCGer/' + file.name, file]));
    const take = (how, test) => {
      for (const [name, file] of left) {
        if (!test(name)) continue;
        rows.push({ ...file, how });
        left.delete(name);
      }
    };
    take('draws', (name) => drawing.has(name));
    let ring = [...drawing].filter((name) => makes.has(name));
    const known = new Set(ring);
    for (const step of [1, 2]) {
      if (step === 2 && rows.length) break;
      const next = all.filter((name) => !known.has(name) && ring.some((from) => uses(from, name)));
      next.forEach((name) => known.add(name));
      take('used', (name) => next.includes(name));
      ring = next;
    }
    if (!rows.length) take('maybe', () => true);
    return rows;
  };
}
