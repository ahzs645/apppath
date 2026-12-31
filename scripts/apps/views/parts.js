// Which components of the app are on the screen, and where. PGMaps' elements
// know their place in the source, and so does the instant Swift preview. Compose
// knows the name and the file of each. A compiled Swift app keeps no such record.
export const appOf = (view) =>
  view.appPathInstant
    ? 'tcger'
    : view.appPathParts
      ? 'pgmaps'
      : view.AppPathDevice?.look
        ? 'android'
        : undefined;

// The component that a line of the source is in.
export function componentAt(files, place) {
  const [, path, line] = place.match(/^(.*):(\d+)$/) || [];
  const list = files[path] || files[path?.replace(/^newer\//, '')];
  const inside = list?.filter(([, from, to]) => line >= from && line <= to);
  // The innermost, for one that is written inside another.
  const [name, from] = inside?.sort((a, b) => a[2] - a[1] - (b[2] - b[1]))[0] || [];
  return name && { name, file: path, line: from };
}

const round = (box) => box.map((n) => Math.round(n));

// One entry for each time that a component is on the screen.
export function partsOf(view, index) {
  const app = appOf(view);
  const files = app && index[app];
  if (!files) return undefined;
  const { innerWidth: w, innerHeight: h } = view;
  const known = new Map(),
    parts = new Map();
  const at = (place) => {
    if (!known.has(place)) {
      const part = componentAt(files, place);
      const key = part && part.file + part.line;
      if (part && !parts.has(key)) parts.set(key, part);
      known.set(place, parts.get(key));
    }
    return known.get(place);
  };
  const found = [];
  const add = ({ name, file, line }, [x, y, width, height]) => {
    // What is wholly outside the screen cannot be seen in its picture.
    if (width < 2 || height < 2 || x >= w - 1 || y >= h - 1 || x + width <= 1 || y + height <= 1) return;
    found.push({ name, file, line, box: round([x, y, width, height]) });
  };
  if (view.appPathInstant) {
    const union = ([x, y, w, h], [a, b, c, d]) => {
      const [left, top] = [Math.min(x, a), Math.min(y, b)];
      return [left, top, Math.max(x + w, a + c) - left, Math.max(y + h, b + d) - top];
    };
    const visit = (nodes, above) => {
      // The tree leaves out stacks, so what is in one comes side by side. A
      // component starts again where its first line does.
      let open;
      for (const node of nodes) {
        const part = node.source && at(node.source);
        const box = node.visibleFrame || node.frame;
        // What is passed into a component still belongs to the one that wrote it.
        const isNew = part && box && !above.includes(part.name);
        if (!isNew || open?.part !== part || open.first === node.source) {
          if (open) add(open.part, open.box);
          open = isNew ? { part, first: node.source, box } : undefined;
        } else open.box = union(open.box, box);
        visit(node.children || [], isNew ? [...above, part.name] : above);
      }
      if (open) add(open.part, open.box);
    };
    visit(view.appPathInstant.tree(), []);
  } else if (app === 'android') {
    // Material's own components are not in this list.
    const own = new Map();
    for (const [file, list] of Object.entries(files))
      for (const [name, line] of list) own.set(file.split('/').at(-1) + ' ' + name, { name, file, line });
    for (const { name, file, box } of view.AppPathDevice.look()?.parts || []) {
      const part = own.get(file + ' ' + name);
      if (part) add(part, box);
    }
  } else
    for (const { used, body, boxes } of view.appPathParts()) {
      const part = at(body);
      if (!part || at(used)?.name === part.name) continue;
      const [left, top] = [0, 1].map((i) => Math.min(...boxes.map((box) => box[i])));
      const [right, bottom] = [0, 1].map((i) => Math.max(...boxes.map((box) => box[i] + box[i + 2])));
      add(part, [left, top, right - left, bottom - top]);
    }
  // A wrapper round the same thing counts once.
  const seen = new Set();
  return found.filter(({ name, box }) => {
    const key = name + box;
    return !seen.has(key) && seen.add(key);
  });
}
