// All the views of the list on one large sheet, as still pictures. The one that
// you play is the viewer's own phone, standing in its place on the sheet, so
// that every tool still works on it.
import { sayGroup } from '../views/app-menu.js';
import { createArrows } from './arrows.js';
import { fall, heading, layoutBoard } from './layout.js';
import { createWays } from './ways.js';

const smallest = 0.02,
  largest = 1.6;
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
const make = (tag, className, text) => {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
};

export function createBoard({
  stage,
  pictures,
  still,
  sizeOf,
  settings,
  play,
  moved,
  marked,
  pins,
  startsOf,
  linked,
  docked,
  room,
  every = () => false,
}) {
  const $ = (id) => document.getElementById(id);
  const sheet = make('div');
  sheet.id = 'sheet';
  sheet.hidden = true;
  stage.prepend(sheet);
  const arrows = createArrows(sheet, { startsOf });
  let on = false,
    rows = [],
    plan = layoutBoard([], [402, 874]),
    size = [402, 874],
    current,
    flight,
    asked,
    resting;
  const places = new Map();
  const nodes = new Map();
  const chosen = new Set();
  const camera = { x: 0, y: 0, z: 0.3 };

  // Pointing at a screen of a workflow shows its arrows and fades the rest.
  // The opened screen stands out in the same way until the empty board is clicked.
  let pointed, way, held, traced;
  function drawArrows() {
    const hidden = arrows.draw(places, size, current, pointed, {
      way,
      traced,
      every: every(),
    });
    $('board-arrows').textContent = hidden ? 'Point at a screen to see its lines.' : '';
    const near = way && new Set([...way].flatMap((key) => key.split(' ')));
    sheet.toggleAttribute('data-way', !!way);
    const named = sheet.querySelector('.ways')?.dataset.id;
    for (const [id, node] of nodes) {
      node.toggleAttribute('data-off-way', !!near && !near.has(id));
      node.toggleAttribute('data-named', id === named);
      node.toggleAttribute('data-traced', !!traced && traced.split(' ').includes(id));
    }
  }
  // One line that somebody asks for, by pointing at its name in a list.
  function trace(link) {
    const next = link && link.from + ' ' + link.to;
    if (next === traced) return;
    traced = next;
    if (on) drawArrows();
  }
  const isLinked = (row) =>
    !!row &&
    !!(
      row.links?.length || [...places.values()].some((one) => one.row.links?.some(({ to }) => to === row.id))
    );
  function fade() {
    const row = pointed || (held && !way && isLinked(current) ? current : undefined);
    const near = new Set(row && [row.id, ...(row.links || []).map(({ to }) => to)]);
    for (const [id, node] of nodes) {
      const linked = near.has(id) || places.get(id).row.links?.some(({ to }) => to === row?.id);
      node.toggleAttribute('data-aside', !!row && !linked);
    }
    sheet.toggleAttribute('data-held', !!row);
  }
  function point(row) {
    if (row === pointed) return;
    pointed = row;
    fade();
    drawArrows();
  }
  stage.addEventListener('pointerover', (event) => {
    if (event.pointerType === 'touch' || event.buttons) return;
    const node = event.target.closest('.frame');
    const row = node && places.get(node.dataset.id)?.row;
    if (node) return point(isLinked(row) ? row : undefined);
    if (!event.target.closest('.arrow-label,.ways') && !ways.open) point(undefined);
  });
  stage.addEventListener('pointerleave', () => ways.open || point(undefined));
  // The screens behind a number, as a list.
  const ways = createWays({
    titleOf: (id) => places.get(id)?.row.title,
    trace,
    go(link, side) {
      const { row } = places.get(side === 'in' ? link.from : link.to);
      goTo(row.id);
      if (row !== current) play(row, side === 'in' ? undefined : link.from);
    },
  });

  // The sheet
  function lay() {
    pointed = undefined;
    size = sizeOf();
    const groups = [];
    for (const row of rows) {
      if (groups.at(-1)?.title !== row.group) groups.push({ title: row.group, rows: [] });
      groups.at(-1).rows.push(row);
    }
    plan = layoutBoard(groups, size, [room(), stage.clientHeight]);
    places.clear();
    for (const frame of plan.frames) places.set(frame.row.id, frame);
    nodes.clear();
    sheet.replaceChildren(
      ...plan.titles.map(({ title, x, y, width, count }) => {
        const label = make('h3', 'board-title', sayGroup(title));
        label.append(' ', make('small', '', String(count)));
        label.style.cssText = `left:${x}px;top:${y}px;max-width:${width}px`;
        return label;
      }),
    );
    drawArrows();
  }
  function build({ row, x, y }) {
    const node = make('button', 'frame');
    node.dataset.id = row.id;
    node.title = row.title;
    node.setAttribute('aria-label', 'Open ' + row.title);
    node.style.cssText = `left:${x}px;top:${y}px;width:${size[0]}px;height:${size[1]}px`;
    node.append(make('span', 'frame-name', row.title));
    node.toggleAttribute('data-chosen', chosen.has(row.id));
    node.append(make('span', 'link-handle', '+'));
    drawPins(node, row);
    draw(node, row);
    return node;
  }
  function draw(node, row) {
    // Only the latest picture that was asked for, however long an earlier takes.
    const ask = (node.ask = {});
    const isWanted = () => nodes.get(row.id) === node && node.ask === ask;
    const small = isSmall();
    node.dataset.small = small;
    pictures.find(row, settings, isWanted, small).then((picture) => {
      if (!isWanted()) return;
      node.dataset.picture = !picture?.src ? 'none' : picture.exact ? 'exact' : 'other';
      node.querySelector('.frame-problem')?.remove();
      if (picture?.problem) node.append(make('span', 'frame-problem', picture.problem));
      if (!picture?.src) {
        node.querySelector('img')?.remove();
        return;
      }
      const image = node.querySelector('img') || node.insertBefore(make('img'), node.firstChild);
      image.alt = '';
      image.draggable = false;
      image.src = picture.src;
    });
  }
  // Far out, a small copy of each picture is enough, and takes far less memory.
  const isSmall = () => camera.z * size[0] * devicePixelRatio < 150;
  function drawPins(node, row) {
    for (const pin of node.querySelectorAll('.pin,.lens-mark,.past-name')) pin.remove();
    node.append(...pins(row));
  }
  // Only what is near the window has an element. What is on it stays while the
  // sheet moves.
  function fill() {
    const [w, h] = [room(), stage.clientHeight];
    const near = (x, y, room) =>
      x < w * (1 + room) &&
      y < h * (1 + room) &&
      x + size[0] * camera.z > -w * room &&
      y + size[1] * camera.z > -h * room;
    const added = [];
    for (const frame of plan.frames) {
      const node = nodes.get(frame.row.id);
      const x = frame.x * camera.z + camera.x,
        y = frame.y * camera.z + camera.y;
      if (node ? near(x, y, 1.2) : !near(x, y, 0.25)) continue;
      if (node) {
        node.remove();
        nodes.delete(frame.row.id);
      } else {
        const made = build(frame);
        nodes.set(frame.row.id, made);
        added.push(made);
      }
    }
    // The live screen's arrows stay on top.
    const top = sheet.querySelector('.arrows.over');
    for (const node of added) top.before(node);
    if (added.length && way) drawArrows();
    if (added.length) fade();
    mark();
  }
  function mark() {
    sheet.querySelector('[aria-current]')?.removeAttribute('aria-current');
    nodes.get(current?.id)?.setAttribute('aria-current', 'true');
  }

  // The camera
  function show() {
    asked = undefined;
    if (!on) return;
    sheet.style.transform = `translate(${camera.x}px,${camera.y}px) scale(${camera.z})`;
    sheet.style.setProperty('--z', camera.z);
    sheet.toggleAttribute('data-far', camera.z * size[0] < 46);
    sheet.toggleAttribute('data-tight', camera.z < 0.24);
    sheet.toggleAttribute('data-tiny', camera.z < 0.2);
    fill();
    moved({ ...camera }, true);
    clearTimeout(resting);
    resting = setTimeout(() => {
      if (!on) return;
      const small = String(isSmall());
      for (const [id, node] of nodes) if (node.dataset.small !== small) draw(node, places.get(id).row);
      moved({ ...camera }, false);
      sight = !!current && places.has(current.id) && inSight(places.get(current.id));
    }, 140);
  }
  const update = () => (asked ||= requestAnimationFrame(show));
  const land = () => {
    cancelAnimationFrame(flight);
    flight = undefined;
  };
  // Some of the sheet always stays in the window.
  function hold() {
    camera.z = clamp(camera.z, smallest, largest);
    const [w, h] = [room(), stage.clientHeight];
    camera.x = clamp(camera.x, 80 - plan.width * camera.z, w - 80);
    camera.y = clamp(camera.y, 80 - plan.height * camera.z, h - 80);
    // Between two sections there can be nothing. The nearest screen then stays at the edge.
    const [wide, tall] = size.map((side) => side * camera.z);
    const [rimX, rimY] = [Math.min(60, wide), Math.min(60, tall)];
    let best, far;
    for (const frame of plan.frames) {
      const x = frame.x * camera.z + camera.x,
        y = frame.y * camera.z + camera.y;
      const dx = x > w - rimX ? w - rimX - x : x + wide < rimX ? rimX - x - wide : 0;
      const dy = y > h - rimY ? h - rimY - y : y + tall < rimY ? rimY - y - tall : 0;
      if (!dx && !dy) return;
      const away = Math.abs(dx) + Math.abs(dy);
      if (!best || away < far) [best, far] = [[dx, dy], away];
    }
    if (best) {
      camera.x += best[0];
      camera.y += best[1];
    }
  }
  const middleAt = (frame) =>
    ['x', 'y'].map((side, i) => (frame[side] + size[i] / 2) * camera.z + camera[side]);
  function zoomAt(x, y, times) {
    land();
    const z = clamp(camera.z * times, smallest, largest);
    camera.x = x - ((x - camera.x) * z) / camera.z;
    camera.y = y - ((y - camera.y) * z) / camera.z;
    camera.z = z;
    hold();
    update();
  }
  function pan(x, y) {
    land();
    camera.x += x;
    camera.y += y;
    hold();
    update();
  }
  // Where a flight ends.
  let bound;
  // The way there passes the same number of sizes each moment.
  function fly(to, done) {
    land();
    bound = to;
    const from = { ...camera };
    const [w, h] = [room() / 2, stage.clientHeight / 2];
    const middle = ({ x, y, z }) => [(w - x) / z, (h - y) / z];
    const [a, b] = [middle(from), middle(to)];
    const started = performance.now();
    const ms = still() ? 0 : 420;
    const step = (now) => {
      const part = ms ? clamp((now - started) / ms, 0, 1) : 1;
      const eased = part < 0.5 ? 4 * part ** 3 : 1 - (2 - 2 * part) ** 3 / 2;
      camera.z = from.z * (to.z / from.z) ** eased;
      // Moves on the screen stay even while the sheet grows.
      const along =
        Math.abs(to.z - from.z) < 1e-4 ? eased : (1 / camera.z - 1 / from.z) / (1 / to.z - 1 / from.z);
      camera.x = w - (a[0] + (b[0] - a[0]) * along) * camera.z;
      camera.y = h - (a[1] + (b[1] - a[1]) * along) * camera.z;
      if (part === 1) Object.assign(camera, to);
      show();
      flight = part < 1 ? requestAnimationFrame(step) : undefined;
      if (part === 1) done?.();
    };
    step(started);
  }
  // Names are under the phones.
  const [above, below] = [44, 58];
  const middleOf = ({ x, y, width, height }, z) => ({
    x: room() / 2 - (x + width / 2) * z,
    y: (stage.clientHeight + above - below) / 2 - (y + height / 2) * z,
    z,
  });
  const box = (frame) => ({ x: frame.x, y: frame.y, width: size[0], height: size[1] });
  const full = () => Math.min(1, (room() - 36) / size[0], (stage.clientHeight - above - below) / size[1]);
  const whole = () =>
    middleOf(
      { x: 0, y: 0, width: plan.width, height: plan.height },
      clamp(
        Math.min((room() - 60) / plan.width, (stage.clientHeight - above - below - 12) / plan.height),
        smallest,
        full(),
      ),
    );
  // Small screens say little, so a large board starts near the open one, with
  // what follows it below.
  function first(frame) {
    const all = whole();
    if (!frame || all.z * size[0] > 52) return all;
    const z = 0.21;
    const near = middleOf(box(frame), z);
    if (isLinked(frame.row) && frame.row.parentId === undefined && frame.y < heading * 2)
      near.y = above + 36 - frame.y * z;
    // Nothing is beyond the board's edges, so they stay near the window's.
    near.x = clamp(near.x, room() - 40 - plan.width * z, 40);
    near.y = clamp(near.y, stage.clientHeight - below - plan.height * z, 12);
    return near;
  }
  // The live phone is in the details beside the board, or in its place on it. In
  // its place the camera goes so near that it can be used.
  function goTo(id) {
    const frame = places.get(id);
    if (!frame) return;
    if (!docked()) {
      // Where lines go on from this screen, the next ones stay in reach.
      const goesOn = frame.row.links?.some(({ to }) => places.get(to)?.y > frame.y + size[1]);
      const all = { ...box(frame), height: size[1] + (goesOn ? fall + 40 : 0) };
      const z = Math.min(full(), (stage.clientHeight - above - 20) / all.height);
      return fly({ ...middleOf(all, z), y: above - 10 - frame.y * z });
    }
    const z = Math.max(camera.z, Math.min(0.26, full()));
    if (z !== camera.z || !inSight(frame)) fly(middleOf(box(frame), z));
  }
  function inSight(frame, { x, y, z } = camera) {
    const [left, top] = [frame.x * z + x, frame.y * z + y];
    return left >= 0 && top >= 0 && left + size[0] * z <= room() && top + size[1] * z <= stage.clientHeight;
  }

  // The live phone stays in the window when the window or the phone changes.
  let sight = false;
  function follow() {
    const frame = current && places.get(current.id);
    if (frame && sight && !flight && !inSight(frame)) fly(middleOf(box(frame), Math.min(camera.z, full())));
  }

  // A line drawn from the + of one screen to another screen.
  let pulling;
  const line = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  line.id = 'pull';
  line.innerHTML = '<path/>';
  sheet.addEventListener('pointerdown', (event) => {
    const handle = event.target.closest('.link-handle');
    if (!handle) return;
    event.stopPropagation();
    event.preventDefault();
    pulling = { row: places.get(handle.parentElement.dataset.id).row, from: at(event) };
    handle.setPointerCapture(event.pointerId);
    stage.append(line);
    stage.dataset.pulling = '';
  });
  const under = ({ clientX, clientY }) => {
    const [el] = document
      .elementsFromPoint(clientX, clientY)
      .filter((one) => one.closest('.frame,.device') && !one.matches('.link-handle'));
    if (el?.closest('.device')) return current;
    return places.get(el?.closest('.frame').dataset.id)?.row;
  };
  sheet.addEventListener('pointermove', (event) => {
    if (!pulling) return;
    const [x, y] = at(event);
    line.firstChild.setAttribute('d', `M${pulling.from.join(' ')}L${x} ${y}`);
    const to = under(event);
    for (const [id, node] of nodes) node.toggleAttribute('data-target', id === to?.id && to !== pulling.row);
  });
  for (const type of ['pointerup', 'pointercancel'])
    sheet.addEventListener(type, (event) => {
      if (!pulling) return;
      const { row } = pulling;
      const to = type === 'pointerup' && under(event);
      pulling = undefined;
      line.firstChild.removeAttribute('d');
      line.remove();
      delete stage.dataset.pulling;
      for (const node of nodes.values()) node.removeAttribute('data-target');
      dragged = true;
      if (to && to !== row) linked(row, to);
    });

  // Hands
  const fingers = new Map();
  let dragged = false;
  const at = ({ clientX, clientY }) => {
    const edge = stage.getBoundingClientRect();
    return [clientX - edge.left, clientY - edge.top];
  };
  stage.addEventListener('pointerdown', (event) => {
    if (!on || event.target.closest('#board-bar,#details')) return;
    if (event.pointerType === 'mouse' && event.button > 1) return;
    if (event.button === 1) event.preventDefault();
    if (!fingers.size) dragged = false;
    fingers.set(event.pointerId, at(event));
  });
  stage.addEventListener('pointermove', (event) => {
    const before = fingers.get(event.pointerId);
    if (!on || !before) return;
    const now = at(event);
    if (!dragged && fingers.size === 1 && Math.hypot(now[0] - before[0], now[1] - before[1]) < 5) return;
    if (!dragged) {
      dragged = true;
      stage.dataset.panning = '';
      for (const id of fingers.keys()) if (stage.isConnected) stage.setPointerCapture(id);
    }
    const others = [...fingers].filter(([id]) => id !== event.pointerId).map(([, place]) => place);
    fingers.set(event.pointerId, now);
    if (!others.length) return pan(now[0] - before[0], now[1] - before[1]);
    const [other] = others;
    const reach = ([x, y]) => Math.max(20, Math.hypot(x - other[0], y - other[1]));
    const centre = ([x, y]) => [(x + other[0]) / 2, (y + other[1]) / 2];
    const [from, to] = [centre(before), centre(now)];
    pan(to[0] - from[0], to[1] - from[1]);
    zoomAt(...to, reach(now) / reach(before));
  });
  for (const type of ['pointerup', 'pointercancel'])
    stage.addEventListener(type, (event) => {
      fingers.delete(event.pointerId);
      if (!fingers.size) delete stage.dataset.panning;
    });
  sheet.addEventListener('click', (event) => {
    const count = event.target.closest('.ways button');
    if (count) return ways.show(count);
    const label = event.target.closest('.arrow-label');
    if (label) {
      if (dragged && event.detail) return;
      const place = places.get(label.dataset.to);
      goTo(place.row.id);
      if (place.row !== current) play(place.row, label.dataset.from);
      return;
    }
    const node = event.target.closest('.frame');
    if (!node || event.target.closest('.link-handle')) return;
    // The pointer can have come up over another screen after a drag.
    if (dragged && event.detail) return;
    const { row } = places.get(node.dataset.id);
    if (event.shiftKey) {
      if (!chosen.delete(row.id)) chosen.add(row.id);
      node.toggleAttribute('data-chosen', chosen.has(row.id));
      return marked([...chosen].map((id) => places.get(id)?.row).filter(Boolean));
    }
    goTo(row.id);
    if (row !== current) play(row);
  });
  const release = () => {
    held = false;
    fade();
  };
  stage.addEventListener('click', (event) => {
    if (on && !dragged && (event.target === stage || event.target === sheet)) release();
  });
  // The keyboard can reach a screen outside the window.
  sheet.addEventListener('focusin', (event) => {
    stage.scrollTop = stage.scrollLeft = 0;
    const frame = places.get(event.target.dataset.id);
    if (frame && event.target.matches(':focus-visible') && !inSight(frame))
      fly(middleOf(box(frame), Math.min(camera.z, full())));
  });
  let rolling;
  function wheel(event, point = at(event)) {
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 18 : event.deltaMode === 2 ? stage.clientHeight : 1;
    if (event.ctrlKey || event.metaKey)
      return zoomAt(...point, Math.exp(-clamp(event.deltaY * unit, -24, 24) * 0.011));
    pan(-event.deltaX * unit, -event.deltaY * unit);
  }
  stage.addEventListener(
    'wheel',
    (event) => {
      if (!on || event.target.closest('#board-bar,#details')) return;
      wheel(event);
      // A phone that comes under the pointer does not take the movement over.
      stage.dataset.panning ??= '';
      clearTimeout(rolling);
      rolling = setTimeout(() => fingers.size || delete stage.dataset.panning, 180);
    },
    {
      passive: false,
    },
  );
  const redraw = () => {
    const [w, h] = [room() / 2, stage.clientHeight / 2];
    const kept = current && places.get(current.id);
    const before = kept && [kept.x * camera.z + camera.x, kept.y * camera.z + camera.y];
    const middle = [(w - camera.x) / camera.z, (h - camera.y) / camera.z];
    lay();
    const now = current && places.get(current.id);
    // The phone that you use stays where it is.
    if (before && now && before[0] > -9999) {
      camera.x = before[0] - now.x * camera.z;
      camera.y = before[1] - now.y * camera.z;
    } else {
      camera.x = w - middle[0] * camera.z;
      camera.y = h - middle[1] * camera.z;
    }
    hold();
    show();
  };

  return {
    get on() {
      return on;
    },
    get chosen() {
      return [...chosen];
    },
    get zoom() {
      return camera.z;
    },
    // Where the live phone stands, or nothing if the list does not have it.
    place() {
      const frame = current && places.get(current.id);
      return (
        frame && {
          x: frame.x * camera.z + camera.x + (size[0] * camera.z) / 2,
          y: frame.y * camera.z + camera.y + (size[1] * camera.z) / 2,
          z: camera.z,
        }
      );
    },
    // `from` is the phone's box as it stands now, so that the sheet opens round it.
    open(from) {
      on = true;
      sheet.hidden = false;
      stage.dataset.board = '';
      lay();
      const frame = current && places.get(current.id);
      if (!frame) {
        Object.assign(camera, whole());
        return show();
      }
      if (docked()) {
        Object.assign(camera, first(frame));
        hold();
        return show();
      }
      camera.z = from.scale;
      camera.x = from.x - frame.x * camera.z;
      camera.y = from.y - frame.y * camera.z;
      show();
      // In its place the phone has to be large enough to use.
      const near = clamp(room() / (size[0] * 5.2), whole().z, from.scale * 0.55);
      fly(plan.frames.length > 60 ? middleOf(box(frame), near) : whole());
    },
    close() {
      land();
      on = false;
      sheet.hidden = true;
      sheet.replaceChildren();
      nodes.clear();
      chosen.clear();
      delete stage.dataset.board;
    },
    list(next) {
      rows = next;
      for (const id of chosen) if (!next.some((row) => row.id === id)) chosen.delete(id);
      way = undefined;
      if (!on) return;
      redraw();
      if (!places.has(current?.id) || !inSight(places.get(current.id))) fly(whole());
      marked([...chosen].map((id) => places.get(id)?.row).filter(Boolean));
    },
    // The view that plays. The camera follows if it is out of sight.
    select(row) {
      current = row;
      held = on;
      if (!on) return;
      fade();
      mark();
      drawArrows();
      const frame = places.get(row.id);
      // The board can still be on its way to the view before.
      const end = flight ? bound : camera;
      if (frame && !inSight(frame, end)) fly(middleOf(box(frame), clamp(end.z, 0.2, full())));
      else update();
    },
    resized() {
      if (!on) return;
      hold();
      update();
      follow();
    },
    // Another phone or other settings.
    refresh() {
      if (!on) return;
      redraw();
      follow();
    },
    repaint(row) {
      if (on && row.links) drawArrows();
      const node = nodes.get(row.id);
      if (node) {
        draw(node, row);
        drawPins(node, row);
      }
    },
    trace,
    // Every picture that is near, for when the map shows another version.
    repaintAll() {
      for (const [id, node] of nodes) {
        const { row } = places.get(id);
        draw(node, row);
        drawPins(node, row);
      }
    },
    // Other marks on the pictures.
    // The lines of a way through the app, or nothing.
    set way(links) {
      // Every press in the app ends a way, also when there is none.
      if (!links && !way) return;
      way = links && new Set(links.map(({ from, to }) => from + ' ' + to));
      if (on) drawArrows();
    },
    repin() {
      for (const [id, node] of nodes) drawPins(node, places.get(id).row);
    },
    clear() {
      chosen.clear();
      for (const node of nodes.values()) node.removeAttribute('data-chosen');
      marked([]);
    },
    overview() {
      release();
      fly(whole());
    },
    start() {
      if (!on) return;
      release();
      fly(first(current && places.get(current.id)));
    },
    // As near as these screens allow together.
    frame(ids) {
      const frames = ids.map((id) => places.get(id)).filter(Boolean);
      if (!on || !frames.length) return;
      const [left, top] = ['x', 'y'].map((side) => Math.min(...frames.map((one) => one[side])));
      const width = Math.max(...frames.map(({ x }) => x)) + size[0] - left;
      const height = Math.max(...frames.map(({ y }) => y)) + size[1] - top;
      const z = Math.min((room() - 60) / width, (stage.clientHeight - above - below - 12) / height);
      fly(middleOf({ x: left, y: top, width, height }, clamp(z, whole().z, Math.min(0.5, full()))));
    },
    goTo,
    // Around the open screen where you see it, or else around the middle.
    zoomBy(times) {
      const frame = current && places.get(current.id);
      const [x, y] = frame && inSight(frame) ? middleAt(frame) : [room() / 2, stage.clientHeight / 2];
      zoomAt(x, y, times);
    },
    // A pinch over the live phone reaches its own page.
    wheel,
    seen: () =>
      plan.frames
        .filter(({ row }) => nodes.has(row.id))
        .filter((frame) => {
          const x = frame.x * camera.z + camera.x,
            y = frame.y * camera.z + camera.y;
          return (
            x + size[0] * camera.z > 0 && y + size[1] * camera.z > 0 && x < room() && y < stage.clientHeight
          );
        })
        .map(({ row }) => row),
  };
}
