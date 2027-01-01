import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { presentAlert } from '../controls/alert.js';
import { profiles } from '../controls/motion.js';
import { easingOf, stillness } from '../system/sheet.js';
import { apps, dockApps, homeApps } from './apps.jsx';
import { Customize, EditPages } from './customize.jsx';
import { useHold } from './hold.js';
import { AppIcon, Symbol } from './icons.jsx';
import {
  canStack,
  changed,
  iconToWidget,
  shownIn,
  stacked,
  widgetsIn,
  widgetToIcon,
  without,
} from './items.js';
import { arranged, moved, paginate, spans } from './layout.js';
import { phone } from './link.js';
import { Library } from './library.jsx';
import { HoldMenu } from './menu.jsx';
import { likelyOnes } from './smart.js';
import { EditStack, facesOf, Stack, turnByHand } from './stack.jsx';
import { get, set, useStore } from './state.js';
import { appOf, families, homeWidgets, isHome, isKind, useSkin, Widget, widgetOf } from './widgets.jsx';

export function AppButton({ id, open, menu, badge, bare, still }) {
  const hold = useHold(menu && !still ? (node) => menu(id, node) : undefined);
  const { name } = apps[id];
  return (
    <button
      type="button"
      className="ph-app"
      data-app={id}
      aria-label={badge ? `${name}, ${badge} ${badge === 1 ? 'notice' : 'notices'}` : name}
      {...hold}
      onClick={(event) => {
        if (hold.held(event) || still) return;
        open(id, undefined, event.currentTarget.querySelector('.ph-face'));
      }}
    >
      <span className="ph-face">
        <AppIcon id={id} />
      </span>
      {!!badge && <b>{badge}</b>}
      {!bare && <span className="ph-label">{name}</span>}
    </button>
  );
}

// What holding an icon offers, the nearest to the finger first.
const quick = {
  camera: [['Take Photo', () => phone.open('camera'), { sign: 'camera' }]],
  clock: [
    ['Set Timer', () => phone.open('clock', { tab: 'timer' }), { sign: 'timer' }],
    ['Start Stopwatch', () => phone.open('clock', { tab: 'stopwatch' }), { sign: 'clock' }],
  ],
  photos: [['Most Recent', () => phone.open('photos', { newest: true }), { sign: 'picture' }]],
  notes: [['New Note', () => phone.open('notes', { fresh: Date.now() }), { sign: 'write' }]],
  settings: [
    ['Location', () => phone.open('settings', { page: 'location' }), { sign: 'place' }],
    ['Display', () => phone.open('settings', { page: 'display' }), { sign: 'sun' }],
  ],
};
/** The question before something goes, in the words of iOS. */
const askRemove = (title, text, act, button = 'Remove') =>
  presentAlert(
    title,
    text,
    button === 'Remove'
      ? [
          { text: 'Cancel', style: 'cancel' },
          { text: button, style: 'destructive', onPress: act },
        ]
      : [
          { text: button, onPress: act },
          { text: 'Cancel', style: 'cancel' },
        ],
    { look: 'home', stacked: button !== 'Remove', cancelable: true },
  );

/** How many icons fit on a page, as the style of the page has it. */
function useRoom(box, ...reasons) {
  const [room, set] = useState({ columns: 4, rows: 6 });
  useLayoutEffect(() => {
    const measure = () => {
      const page = box.current?.querySelector('.ph-grid');
      if (!page) return;
      const style = getComputedStyle(page);
      const [tall, gap] = [style.gridAutoRows, style.rowGap].map(parseFloat);
      const columns = style.gridTemplateColumns.split(' ').length;
      const rows = Math.max(2, Math.floor((box.current.clientHeight + gap + 1) / (tall + gap)));
      set((old) => (old.columns === columns && old.rows === rows ? old : { columns, rows }));
    };
    measure();
    const seen = new ResizeObserver(measure);
    seen.observe(box.current);
    return () => seen.disconnect();
  }, reasons);
  return room;
}

export const Home = React.forwardRef(function Home({ open, search, notices, running, away }, ref) {
  const [menu, setMenu] = useState(null);
  const turns = useRef(0);
  const show = (next) => setMenu({ ...next, turn: ++turns.current });
  const [editing, edit] = useState(false);
  const [page, setPage] = useState(0);
  const [lifted, lift] = useState(null);
  const finger = useRef(null);
  const swiped = useRef(false);
  const wheel = useRef(0);
  const main = useRef(null);
  const box = useRef(null);
  const { widgets, badges, pull, home, hold, removed, look, large, ...store } = useStore();
  const labels = store.labels && !large;
  const { skin, dark } = useSkin();
  const room = useRoom(box, labels, large);
  const here = useMemo(() => homeApps.filter((id) => !removed.includes(id)), [removed]);
  const all = useMemo(
    () =>
      arranged(home, here).filter(
        (item) => item.app || (widgets && widgetsIn(item).every(({ kind }) => isKind(kind))),
      ),
    [home, widgets, here],
  );
  const items = useMemo(() => all.filter(({ off }) => !off), [all]);
  const pages = useMemo(() => paginate(items, room), [items, room]);
  const hidden = useMemo(() => {
    const off = all.filter((item) => item.off);
    return off.length ? paginate(off, room) : [];
  }, [all, room]);
  const [over, setOver] = useState(null);
  const [paging, setPaging] = useState(false);
  // What you are likely to want changes with the time, and with each app that you leave.
  const [time, tick] = useState(Date.now);
  useEffect(() => {
    if (away) return;
    tick(Date.now());
    const timer = setInterval(() => tick(Date.now()), 60000);
    return () => clearInterval(timer);
  }, [away]);
  const likely = useMemo(() => (store.learn ? likelyOnes(get().uses, time) : []), [time, store.learn]);
  // After the last page comes the App Library, but not while the home screen is changed.
  const last = editing ? pages.length - 1 : pages.length;
  const now = Math.min(page, last);
  const inLibrary = now === pages.length;
  // What a finger does goes on between two pictures, so it reads the last of these.
  const live = useRef({});
  live.current = { items, pages, now, last };
  const list = () => arranged(get().home, here);

  const asked = useRef();
  phone.edit = (on = true) => edit(on);
  phone.customize = () => setOver({ what: 'look' });
  phone.library = () => setPage(Infinity);
  phone.firstPage = () => setPage(0);
  /** Shows the page with this widget. */
  phone.showItem = (id) => (asked.current = id);
  useEffect(() => {
    const at = pages.findIndex((list) => list.some(({ item }) => item.id === asked.current));
    if (at >= 0) setPage(at);
    asked.current = undefined;
  }, [pages]);
  useEffect(() => {
    if (!away) return;
    edit(false);
    setMenu(null);
    setOver(null);
  }, [away]);
  // The dots take the place of Search while the pages move.
  useEffect(() => {
    if (pages.length < 2) return;
    setPaging(true);
    const timer = setTimeout(() => setPaging(false), 1300);
    return () => clearTimeout(timer);
  }, [now]);
  useEffect(() => {
    // The buttons at the top take the place of the status bar.
    document.documentElement.toggleAttribute(
      'data-changing',
      editing || ['stack', 'pages'].includes(over?.what),
    );
    if (!editing) return;
    const key = (event) => event.key === 'Escape' && !event.defaultPrevented && edit(false);
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [editing, over]);

  // In a right to left language the next page is on the left.
  const way = () => (getComputedStyle(document.documentElement).direction === 'rtl' ? -1 : 1);

  // Things glide to their new places, and one with a new size grows into it.
  const places = useRef(new Map());
  const morph = useRef(null);
  useLayoutEffect(() => {
    const before = places.current;
    const next = (places.current = new Map());
    const mine = morph.current;
    morph.current = null;
    const options = { duration: profiles.push.duration, easing: easingOf(profiles.push) };
    pages.forEach((list, at) =>
      list.forEach(({ item, size }) => {
        const node = box.current.querySelector(`.ph-strip-pages [data-item="${item.id}"]`);
        const face = node.querySelector('.ph-widget-size, .ph-widget, .ph-face');
        const spot = {
          x: way() * at * innerWidth + node.offsetLeft,
          y: node.offsetTop,
          size,
          ...faceIn(face, node),
        };
        next.set(item.id, spot);
        const old = before.get(item.id) || (mine?.to === item.id && before.get(mine.from));
        if ((!editing && !mine) || !old || stillness()) return;
        if (old.size !== spot.size) {
          const [dx, dy] = [old.x + old.left - spot.x - spot.left, old.y + old.top - spot.y - spot.top];
          const begin = `translate(${dx}px, ${dy}px) scale(${old.width / spot.width}, ${old.height / spot.height})`;
          face.animate(
            [
              { transformOrigin: '0 0', transform: begin, filter: 'blur(10px)' },
              { transformOrigin: '0 0', transform: 'none', filter: 'blur(0)' },
            ],
            options,
          );
        } else if (old.x !== spot.x || old.y !== spot.y)
          node.animate(
            [{ translate: `${old.x - spot.x}px ${old.y - spot.y}px` }, { translate: '0 0' }],
            options,
          );
      }),
    );
  }, [pages]);
  const strip = useRef(null);
  // How far the App Library is on the screen: the dock leaves and the wallpaper blurs with it.
  const reveal = (part, follows) => {
    const { style } = main.current.parentNode;
    style.transition = follows ? 'none' : '';
    style.setProperty('--library', Math.max(0, Math.min(1, part)));
  };
  const slide = (from) => {
    const to = `translateX(${-way() * live.current.now * 100}%)`;
    strip.current.style.transform = to;
    reveal(live.current.now - live.current.pages.length + 1);
    if (from === undefined || stillness()) return;
    strip.current.animate([{ transform: from }, { transform: to }], {
      duration: profiles.push.duration,
      easing: easingOf(profiles.push),
    });
  };
  useLayoutEffect(() => {
    const { transform } = getComputedStyle(strip.current);
    slide(transform === 'none' ? undefined : transform);
  }, [now, pages.length]);
  const turnTo = (at) => setPage(Math.max(0, Math.min(live.current.last, at)));

  const put = (next) => set({ home: next });
  const reorder = (id, to) =>
    put(
      moved(
        list(),
        id,
        list().findIndex((item) => item.id === to),
      ),
    );
  const change = (id, next) => {
    morph.current ||= { from: id, to: id };
    put(next ? changed(list(), id, next) : without(list(), id));
  };
  const hideApp = (app) =>
    set((state) => ({
      removed: [...state.removed, app],
      home: state.home.filter((item) => item.app !== app),
    }));
  /** The icon of an app turns into its widget. */
  const grow = (app, size) => {
    const widget = homeWidgets(app).find(({ families: all }) => all.includes(size));
    const next = iconToWidget(list(), app, { kind: widget.kind, size });
    morph.current = { from: 'app-' + app, to: next.find(({ as }) => as === app).id };
    put(next);
  };
  const shrink = (item) => {
    const app = appOf(item.kind);
    morph.current = { from: item.id, to: 'app-' + app };
    set((state) => ({ removed: state.removed.filter((id) => id !== app) }));
    put(widgetToIcon(arranged(get().home, homeApps), item.id, app));
  };

  // A thing that a finger holds is a copy of it. The real one shows where it will be.
  function take(drag) {
    const node = box.current.querySelector(`[data-item="${drag.item}"]`);
    if (!node) return;
    const { left, top, width, height } = node.getBoundingClientRect();
    const copy = node.cloneNode(true);
    copy.classList.add('ph-held');
    Object.assign(copy.style, {
      left: left + 'px',
      top: top + 'px',
      width: width + 'px',
      height: height + 'px',
    });
    copy.inert = true;
    main.current.append(copy);
    Object.assign(drag, { copy, cell: undefined, left, top, onto: undefined });
    lift(drag.item);
  }
  function carry(drag, x, y) {
    drag.copy.style.translate = `${x - drag.x}px ${y - drag.y}px`;
    const side = x < 22 ? -1 : x > innerWidth - 22 ? 1 : 0;
    if (side !== drag.side) {
      clearTimeout(drag.timer);
      drag.side = side;
      if (side) drag.timer = setTimeout(() => turnTo(live.current.now + way() * side), 600);
    }
    if (side) return;
    const { top, width } = box.current.getBoundingClientRect();
    const { columns, rows } = room;
    const style = getComputedStyle(box.current.querySelector('.ph-grid'));
    const [left, right, tall, gap] = ['paddingLeft', 'paddingRight', 'gridAutoRows', 'rowGap'].map((key) =>
      parseFloat(style[key]),
    );
    const across = Math.floor(((x - left) / (width - left - right)) * columns);
    const column = way() < 0 ? columns - 1 - across : across;
    const row = Math.floor((y - top) / (tall + gap));
    const list = live.current.pages[live.current.now];
    const under = list.find(
      (one) =>
        column >= one.column && column < one.column + one.wide && row >= one.row && row < one.row + one.tall,
    );
    // Over the middle of a widget of the same size the two become a stack.
    const mine = live.current.items.find(({ id }) => id === drag.item);
    const onto = under && canStack(mine, under.item) && nearMiddle(under.item.id, x, y) && under.item.id;
    if (onto !== drag.onto) {
      box.current.querySelector('[data-onto]')?.removeAttribute('data-onto');
      if (onto) box.current.querySelector(`[data-item="${onto}"]`).setAttribute('data-onto', '');
      drag.onto = onto;
    }
    const cell = onto ? 'onto' : [live.current.now, column, row].join();
    // Only a new place counts. The things move under a finger that rests, and wait for it
    // to stay, so that it can reach the middle of a widget.
    if (cell === drag.cell) return;
    clearTimeout(drag.waiting);
    drag.move = undefined;
    drag.cell = cell;
    if (onto || column < 0 || column >= columns || row < 0 || row >= rows) return;
    const to = under || list.at(-1);
    if (!to || to.item.id === drag.item) return;
    drag.move = () => {
      drag.move = undefined;
      reorder(drag.item, to.item.id);
    };
    drag.waiting = setTimeout(() => drag.move?.(), canStack(mine, to.item) ? 320 : 60);
  }
  function nearMiddle(id, x, y) {
    const { left, top, width, height } = box.current
      .querySelector(`[data-item="${id}"] :is(.ph-widget-size, .ph-widget)`)
      .getBoundingClientRect();
    return Math.abs(x - left - width / 2) < width * 0.3 && Math.abs(y - top - height / 2) < height * 0.3;
  }
  function drop(drag) {
    clearTimeout(drag.timer);
    clearTimeout(drag.waiting);
    box.current.querySelector('[data-onto]')?.removeAttribute('data-onto');
    if (drag.onto) flushSync(() => put(stacked(list(), drag.item, drag.onto)));
    else if (drag.move) flushSync(drag.move);
    lift(null);
    if (drag.onto) return drag.copy.remove();
    const node = box.current.querySelector(`[data-item="${drag.item}"]`);
    const { copy } = drag;
    if (!node || stillness()) return copy.remove();
    const { left, top } = node.getBoundingClientRect();
    copy
      .animate([{}, { translate: `${left - drag.left}px ${top - drag.top}px`, scale: '1' }], {
        duration: 220,
        easing: 'ease-out',
      })
      .finished.finally(() => copy.remove());
  }

  const showInStack = (node, by) => {
    const item = list().find(({ id }) => id === node.dataset.stack);
    turnByHand(item, facesOf(item, likely), by);
  };
  // A stack turns under the finger, and comes to rest on one of its widgets.
  function turnStack(drag, y, time) {
    if (time > drag.time) drag.speed = (y - drag.lastY) / (time - drag.time);
    Object.assign(drag, { lastY: y, time });
    const { at, count } = drag.stack.dataset;
    const by = y - drag.y;
    const beyond = (at === '0' && by > 0) || (Number(at) === count - 1 && by < 0);
    const faces = drag.stack.querySelector('.ph-stack-strip');
    faces.style.transition = 'none';
    faces.style.transform = `translateY(calc(${-at * 100}% + ${beyond ? by / 3 : by}px))`;
    drag.stack.toggleAttribute('data-turning', true);
  }
  function restStack(drag, event) {
    const { stack: node } = drag;
    const faces = node.querySelector('.ph-stack-strip');
    const speed = event.timeStamp - drag.time > 90 ? 0 : drag.speed;
    const far = event.type === 'pointercancel' ? 0 : drag.lastY - drag.y + speed * 160;
    const by = Math.abs(far) > node.clientHeight * 0.35 ? -Math.sign(far) : 0;
    node.removeAttribute('data-turning');
    faces.style.transition = '';
    faces.style.transform = `translateY(${-node.dataset.at * 100}%)`;
    if (by) flushSync(() => showInStack(node, by));
  }

  const events = {
    onPointerDown(event) {
      swiped.current = false;
      if (!event.isPrimary || event.button || menu) return;
      const { clientX: x, clientY: y, target } = event;
      if (over || target.closest('.ph-size')) return;
      const item = !target.closest('.ph-minus') && target.closest('[data-item]')?.dataset.item;
      const empty = !target.closest('button');
      finger.current = {
        ...{ id: event.pointerId, x, y, item, empty, last: x, lastY: y, time: event.timeStamp, speed: 0 },
        stack: target.closest('.ph-stack'),
      };
      if (empty && !editing && !inLibrary)
        finger.current.timer = setTimeout(() => {
          swiped.current = true;
          edit(true);
        }, hold);
    },
    onPointerMove(event) {
      const drag = finger.current;
      if (event.pointerId !== drag?.id) return;
      const { clientX: x, clientY: y, timeStamp } = event;
      const [dx, dy] = [x - drag.x, y - drag.y];
      if (!drag.on) {
        if (Math.hypot(dx, dy) < 8) return;
        clearTimeout(drag.timer);
        // A finger that holds something and then moves takes it along.
        if (menu && drag.item && menu.item === drag.item) {
          flushSync(() => {
            setMenu(null);
            edit(true);
          });
          drag.on = 'item';
        } else if (menu) return;
        else if (editing && drag.item) drag.on = 'item';
        else if (drag.stack && Math.abs(dy) > Math.abs(dx)) drag.on = 'stack';
        else if (last > 0 && Math.abs(dx) > Math.abs(dy)) drag.on = 'pages';
        else {
          if (pull && !editing && !inLibrary && dy > 46 && Math.abs(dx) < 60 && !menu) {
            finger.current = null;
            search();
          }
          return;
        }
        swiped.current = true;
        main.current.setPointerCapture(event.pointerId);
        if (drag.on === 'item') take(drag);
        if (drag.on === 'pages' && pages.length > 1) setPaging(true);
      }
      if (drag.on === 'stack') return turnStack(drag, y, timeStamp);
      if (drag.on === 'item') return drag.copy && carry(drag, x, y);
      if (timeStamp > drag.time) drag.speed = (x - drag.last) / (timeStamp - drag.time);
      Object.assign(drag, { last: x, time: timeStamp });
      const beyond = (now === 0 && way() * dx > 0) || (now === last && way() * dx < 0);
      drag.by = beyond ? dx / 3 : dx;
      for (const animation of strip.current.getAnimations()) animation.cancel();
      strip.current.style.transform = `translateX(calc(${-way() * now * 100}% + ${drag.by}px))`;
      reveal(now - pages.length + 1 - (way() * drag.by) / innerWidth, true);
    },
    onPointerUp(event) {
      const drag = finger.current;
      if (event.pointerId !== drag?.id) return;
      finger.current = null;
      clearTimeout(drag.timer);
      if (drag.on === 'item') return drag.copy && drop(drag);
      if (drag.on === 'stack') return restStack(drag, event);
      if (drag.on === 'pages') {
        const speed = event.timeStamp - drag.time > 90 ? 0 : drag.speed;
        const far = way() * (drag.by + speed * 160);
        const to =
          event.type === 'pointercancel'
            ? now
            : now + (far < -innerWidth / 3 ? 1 : far > innerWidth / 3 ? -1 : 0);
        const next = Math.max(0, Math.min(last, to));
        if (next === now) {
          slide(getComputedStyle(strip.current).transform);
          setPaging(false);
        } else setPage(next);
        return;
      }
      // A tap beside the icons ends the changes.
      if (editing && drag.empty && !swiped.current) edit(false);
    },
    onPointerCancel: (event) => events.onPointerUp(event),
    onClickCapture(event) {
      if (!swiped.current || !event.detail) return;
      swiped.current = false;
      event.preventDefault();
      event.stopPropagation();
    },
    onWheel(event) {
      const stack = event.target.closest('.ph-stack');
      if (
        stack &&
        !editing &&
        !over &&
        Math.abs(event.deltaY) > 24 &&
        Math.abs(event.deltaY) > Math.abs(event.deltaX)
      ) {
        if (event.timeStamp - wheel.current > 400) showInStack(stack, Math.sign(event.deltaY));
        wheel.current = event.timeStamp;
        return;
      }
      if (Math.abs(event.deltaX) < 24 || Math.abs(event.deltaX) < Math.abs(event.deltaY)) return;
      if (event.timeStamp - wheel.current > 450) turnTo(now + way() * Math.sign(event.deltaX));
      wheel.current = event.timeStamp;
    },
  };
  // The arrow keys move a thing while the home screen is being changed.
  const keys = (event, id) => {
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!editing || !by) return;
    event.preventDefault();
    const at = items.findIndex((item) => item.id === id) + by;
    if (!items[at]) return;
    reorder(id, items[at].id);
    phone.showItem(id);
    const { key: _, currentTarget } = event;
    requestAnimationFrame(
      () => currentTarget.isConnected || box.current.querySelector(`[data-item="${id}"] button`)?.focus(),
    );
  };

  const count = (id) => notices.filter((notice) => notice.app === id).length;
  const editItem = ['Edit Home Screen', () => edit(true), { sign: 'home' }];
  const removeApp = (id) =>
    askRemove(
      `Remove “${apps[id].name}”?`,
      'Removing from Home Screen will keep the app in your App Library.',
      () => hideApp(id),
      'Remove from Home Screen',
    );
  const sizeName = (family) => families[family].name + ' widget';
  const iconMenu = (id, node, docked) => {
    const sizes = docked || !widgets ? [] : sizesFor(id);
    show({
      node,
      item: docked ? undefined : 'app-' + id,
      name: apps[id].name,
      sizes: sizes.length
        ? [
            ['app', 'App icon', undefined, true],
            ...sizes.map((size) => [size, sizeName(size), () => grow(id, size), false]),
          ]
        : [],
      items: [
        ...(quick[id] || []),
        editItem,
        ['Remove App', () => removeApp(id), { sign: 'remove', danger: true }],
      ],
    });
  };
  // In the App Library: what the app offers, and its way back to the home screen.
  const libraryMenu = (id) => {
    const items = [
      ...(quick[id] || []),
      ...(removed.includes(id)
        ? [
            [
              'Add to Home Screen',
              () => set((state) => ({ removed: state.removed.filter((one) => one !== id) })),
              { sign: 'addHome' },
            ],
          ]
        : []),
    ];
    // A hold is never a tap, also when there is nothing to offer.
    return (_, node) => items.length && show({ node, name: apps[id].name, items });
  };
  const icon = (id, bare) => (
    <AppButton
      key={id}
      id={id}
      open={open}
      still={editing}
      badge={badges ? count(id) : 0}
      bare={bare || !labels}
      menu={(app, node) => iconMenu(app, node, bare)}
    />
  );
  const gone = (item) => {
    change(item.id);
  };
  const removeWidget = (item) =>
    item.stack
      ? askRemove('Remove Stack?', 'Removing this widget stack will not delete any apps or data.', () =>
          gone(item),
        )
      : askRemove(
          `Remove “${apps[appOf(item.kind)].name}” Widget?`,
          'Removing this widget will not delete any apps or data.',
          () => gone(item),
        );
  const menuOf = (item, node) => {
    const shown = item.stack ? facesOf(item, likely)[item.at || 0] || shownIn(item) : item;
    const widget = widgetOf(shown.kind);
    const name = widget?.name || 'Widget';
    const all = widgetsIn(item).map(({ kind }) => widgetOf(kind)?.families || [item.size]);
    const sizes = Object.keys(families).filter(
      (size) => isHome(size) && fits(size) && all.every((list) => list.includes(size)),
    );
    // A stack lifts as a whole.
    const whole = node.closest('.ph-stack')?.querySelector('.ph-stack-faces') || node;
    show({
      node: whole,
      item: item.id,
      name,
      sizes: [
        ...(item.stack || dockApps.includes(appOf(item.kind))
          ? []
          : [['app', 'App icon', () => shrink(item), false]]),
        ...sizes.map((size) => [size, sizeName(size), () => change(item.id, { size }), size === item.size]),
      ],
      items: [
        ...(widget?.parameters?.length && shown.id !== 'suggested'
          ? [
              [
                item.stack ? `Edit “${apps[appOf(shown.kind)].name}”` : 'Edit Widget',
                () => phone.adjust(shown.id, whole),
                { sign: 'info' },
              ],
            ]
          : []),
        ...(item.stack
          ? [['Edit Stack', () => setOver({ what: 'stack', id: item.id }), { sign: 'stack' }]]
          : []),
        ...(editing ? [] : [editItem]),
        [
          item.stack ? 'Remove Stack' : 'Remove Widget',
          () => removeWidget(item),
          { sign: 'remove', danger: true },
        ],
      ],
    });
  };
  const fits = (size) => pages && spans[size][0] <= room.columns && spans[size][1] <= room.rows;
  const sizesFor = (app) =>
    Object.keys(families).filter(
      (size) =>
        isHome(size) && fits(size) && homeWidgets(app).some(({ families: all }) => all.includes(size)),
    );
  const brush = (node) => {
    const { left, bottom } = node.getBoundingClientRect();
    show({
      name: 'Edit',
      at: { left: Math.max(14, left - 1), top: bottom + 15, transformOrigin: 'left top' },
      items: [
        ['Add Widget', () => phone.gallery({ place: 'Home Screen' }), { sign: 'addWidget' }],
        ['Customize', () => (edit(false), setOver({ what: 'look' })), { sign: 'customize' }],
        ['Edit Wallpaper', () => phone.open('settings', { page: 'wallpaper' }), { sign: 'wallpaper' }],
        ['Edit Pages', () => setOver({ what: 'pages' }), { sign: 'pages' }],
      ],
    });
  };
  const draw = (list) =>
    list.map(({ item, size, column, row, wide, tall }) => {
      const name = item.app ? apps[item.app].name : item.stack ? 'the stack' : widgetOf(item.kind)?.name;
      return (
        <div
          key={item.id}
          className={item.app ? 'ph-place' : 'ph-place ph-widget-place'}
          data-item={item.id}
          data-of={item.app ? undefined : appOf(shownIn(item).kind)}
          data-size={item.app ? undefined : size}
          data-lifted={lifted === item.id || undefined}
          style={{
            gridColumn: `${column + 1} / span ${wide}`,
            gridRow: `${row + 1} / span ${tall}`,
            '--turn': ((column * 7 + row * 3) % 5) / 5,
          }}
          onKeyDown={(event) => keys(event, item.id)}
        >
          {item.app ? (
            icon(item.app)
          ) : (
            <>
              <WidgetButton
                item={size === item.size ? item : { ...item, size }}
                likely={likely}
                time={time}
                away={away}
                editing={editing}
                menu={menuOf}
              />
              {labels && <span className="ph-label">{apps[appOf(shownIn(item).kind)].name}</span>}
            </>
          )}
          {editing && (
            <button
              type="button"
              className="ph-minus"
              aria-label={'Remove ' + (name || 'the widget')}
              onClick={() => (item.app ? removeApp(item.app) : removeWidget(item))}
            />
          )}
          {editing && !item.app && (
            <SizeHandle
              sizes={Object.keys(families).filter(
                (one) =>
                  isHome(one) &&
                  fits(one) &&
                  widgetsIn(item).every(({ kind }) => (widgetOf(kind)?.families || [size]).includes(one)),
              )}
              size={size}
              name={name || 'the widget'}
              change={(next) => change(item.id, { size: next })}
            />
          )}
        </div>
      );
    });
  const hidePage = (list, on) => {
    const ids = list.map(({ item }) => item.id);
    put(
      arranged(get().home, here).map((item) =>
        ids.includes(item.id) ? { ...item, off: on || undefined } : item,
      ),
    );
  };
  const dock = dockApps.filter((id) => !removed.includes(id));
  return (
    <main
      ref={(node) => {
        main.current = node;
        ref.current = node;
      }}
      className="ph-home"
      aria-label="Home Screen"
      inert={away}
      data-editing={editing || undefined}
      data-skin={skin}
      data-skin-dark={dark || undefined}
      data-large={large || undefined}
      data-library={inLibrary || undefined}
      style={{ '--hue': look.hue, '--strength': look.strength + '%' }}
      {...events}
    >
      <div className="ph-home-inside" inert={!!over}>
        <div ref={box} className="ph-pages">
          <div ref={strip} className="ph-strip-pages">
            {pages.map((list, at) => (
              <div
                key={at}
                className="ph-grid"
                data-now={at === now || undefined}
                inert={at !== now}
                style={{ transform: `translateX(${way() * at * 100}%)` }}
              >
                {draw(list)}
              </div>
            ))}
            <Library
              open={open}
              now={inLibrary}
              menuOf={libraryMenu}
              likely={likely}
              suggests={store.suggest}
              style={{ transform: `translateX(${way() * pages.length * 100}%)` }}
            />
          </div>
        </div>
        {editing && (
          <div className="ph-edit" data-appearance="dark">
            <button
              type="button"
              data-ios-material="regular"
              data-ios-surface="bare"
              aria-label="Edit"
              aria-haspopup="menu"
              onClick={(event) => brush(event.currentTarget)}
            >
              <svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M19.800 4.200q1.200 1.200-.200 2.800l-6.100 6.600-3.100-3.100 6.600-6.100q1.600-1.400 2.800-.200ZM9.300 11.600l3.100 3.100-1.200 1.200-3.100-3.100Zm-2.200 2.500 2.800 2.800q-.300 3.100-5.900 3.300 1.300-1.200 1.200-3.100 0-2.500 1.900-3Z"
                />
              </svg>
            </button>
            <button
              type="button"
              data-ios-material="regular"
              data-ios-surface="bare"
              aria-label="Done"
              onClick={() => edit(false)}
            >
              <Symbol name="done" size={20} width={2.8} />
            </button>
          </div>
        )}
        <div
          className="ph-pill"
          data-appearance="dark"
          data-ios-material="regular"
          data-ios-surface="bare"
          data-dots={editing || paging || undefined}
          inert={inLibrary}
        >
          <button type="button" className="ph-find" inert={editing} onClick={search}>
            <Symbol name="search" size={13} width={2.6} />
            Search
          </button>
          <nav className="ph-dots" aria-label="Pages">
            {pages.map((_, at) => (
              <button
                key={at}
                type="button"
                aria-label={`Page ${at + 1} of ${pages.length}`}
                aria-current={at === now || undefined}
                onClick={() => setPage(at)}
              />
            ))}
            {/* A finger swipes to it. Keys and screen readers have this. */}
            {!editing && (
              <button
                type="button"
                className="ph-to-library"
                aria-label="App Library"
                onClick={() => setPage(pages.length)}
              />
            )}
          </nav>
        </div>
        <nav
          className="ph-dock"
          data-ios-material="bar"
          data-ios-surface="bare"
          aria-label="Dock"
          inert={inLibrary}
        >
          {dock.map((id) => (
            <div key={id} className="ph-place">
              {icon(id, true)}
              {editing && (
                <button
                  type="button"
                  className="ph-minus"
                  aria-label={'Remove ' + apps[id].name}
                  onClick={() => removeApp(id)}
                />
              )}
            </div>
          ))}
        </nav>
      </div>
      {menu && (
        <HoldMenu
          key={menu.turn}
          {...menu}
          // Another one may be open by the time this one has gone.
          close={() => setMenu((now) => (now === menu ? null : now))}
        />
      )}
      {over?.what === 'stack' && <EditStack id={over.id} shut={() => setOver(null)} />}
      {over?.what === 'look' && <Customize shut={() => setOver(null)} />}
      {over?.what === 'pages' && (
        <EditPages pages={pages} hidden={hidden} draw={draw} hide={hidePage} shut={() => setOver(null)} />
      )}
    </main>
  );
});
/** Where the face of a thing is in its place, and how large it is. */
function faceIn(face, node) {
  let [left, top] = [0, 0];
  for (let at = face; at && at !== node; at = at.offsetParent) {
    left += at.offsetLeft;
    top += at.offsetTop;
  }
  return { left, top, width: face.offsetWidth, height: face.offsetHeight };
}
function WidgetButton({ item, likely, time, away, editing, menu }) {
  const hold = useHold(editing ? undefined : (node) => menu(item, node));
  const press = editing ? (_, node) => menu(item, node) : undefined;
  if (item.stack) return <Stack {...{ item, likely, time, away, editing, hold, press }} />;
  return (
    <Widget kind={item.kind} family={item.size} chosen={item.chosen} hold={hold} press={press} skinned />
  );
}
/** The handle at the corner of a widget. The size goes with the finger, in steps. */
function SizeHandle({ sizes, size, name, change }) {
  const drag = useRef(null);
  const now = useRef(size);
  now.current = size;
  if (sizes.length < 2) return null;
  const step = (by) => {
    const next = sizes[sizes.indexOf(now.current) + by];
    if (next) change(next);
  };
  return (
    <button
      type="button"
      className="ph-size"
      aria-label={`Size of ${name}: ${families[size].name}. The arrow keys change it`}
      onPointerDown={(event) => {
        event.stopPropagation();
        event.currentTarget.setPointerCapture(event.pointerId);
        const grid = event.currentTarget.closest('.ph-grid');
        const face = event.currentTarget.parentNode.querySelector('.ph-widget-size, .ph-widget');
        const style = getComputedStyle(grid);
        const wide =
          (grid.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)) /
          style.gridTemplateColumns.split(' ').length;
        drag.current = {
          ...{ x: event.clientX, y: event.clientY, width: face.offsetWidth, height: face.offsetHeight },
          ...{ wide, tall: parseFloat(style.gridAutoRows) + parseFloat(style.rowGap) },
        };
      }}
      onPointerMove={(event) => {
        const from = drag.current;
        if (!from) return;
        const [width, height] = [from.width + event.clientX - from.x, from.height + event.clientY - from.y];
        const far = (one) =>
          Math.hypot(spans[one][0] * from.wide - width, spans[one][1] * from.tall - height);
        const next = [...sizes].sort((a, b) => far(a) - far(b))[0];
        if (next !== now.current) change(next);
      }}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
      onKeyDown={(event) => {
        const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
        if (!by) return;
        event.preventDefault();
        event.stopPropagation();
        step(by);
      }}
    >
      <svg viewBox="0 0 30 30" aria-hidden="true">
        <path d="M5 25Q25 25 25 5" />
      </svg>
    </button>
  );
}
