// The whole phone: a home screen whose apps are the real ones, each in a frame.
import { letGo } from './gesture.js';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { stillness } from '../system/sheet.js';
import { createRoot } from 'react-dom/client';
import { galleryPrograms } from '../views/programs.js';
import { askPermission } from '../system/permissions.js';
import { apps, nameOf } from './apps.jsx';
import { startAlarms } from './apps/clock.jsx';
import { Adjust } from './adjust.jsx';
import { addWidget, Gallery } from './gallery.jsx';
import { Hardware } from './hardware.jsx';
import { Home } from './home.jsx';
import { AppIcon } from './icons.jsx';
import { change, device, phone } from './link.js';
import { ControlCentre, Lock, NoticeCentre } from './panels.jsx';
import { Search } from './search.jsx';
import { learned } from './smart.js';
import { Divider, useRoomForTwo, Zones } from './split.jsx';
import {
  freeSide,
  inHalf,
  otherSide,
  outOfHalf,
  paired,
  pairOf,
  sideAt,
  sideOf,
  sides,
  unpaired,
} from './split.js';
import { allow, get, permissionOf, set, useStore } from './state.js';
import { Posters } from './posters.jsx';
import { Wallpaper } from './wallpaper.jsx';
import { forTests } from './widgets.jsx';
import { asCard, createWindows, overIcon, pulled, sampleDrag, whole } from './windows.js';

const page = document.documentElement;
const program = galleryPrograms();
const outer = (() => {
  try {
    return window.frameElement || undefined;
  } catch {
    return undefined;
  }
})();

// What a frame has to know before its app starts. See system/install.js.
const once = new Map();
phone.join = (frame, app) => {
  frame.appPathPhone = {
    name: nameOf(app),
    permission: (kind) => once.get(app + kind) || permissionOf(app, kind),
    async ask(kind) {
      const answer = await askPermission(nameOf(app), kind);
      if (answer === 'once') once.set(app + kind, answer);
      else allow(app, kind, answer);
      return answer;
    },
    notify: (notice) => phone.notice(app, notice),
    openSettings: (kind) => phone.open('settings', { page: `app:${app}:${kind}` }),
  };
  if (app === 'tcger')
    frame.appPathPhone.collection = () => ({
      saved: get().tcger,
      // What comes from the frame would go with it.
      changed: (next) => set({ tcger: { ...JSON.parse(JSON.stringify(next)), at: Date.now() } }),
    });
  frame.appPathFeedback = outer?.appPathFeedback;
  frame.appPathPictures = outer?.appPathPictures;
  if (apps[app].swift) program(frame, apps[app].swift);
};
// An app gets the settings that the phone has now with its address.
function addressOf(url, base = location.href) {
  const address = new URL(url, base);
  const start = new URLSearchParams(location.search);
  for (const [key, value] of Object.entries(device().settings.get()))
    if (start.has('ap-' + key) || value !== usual[key])
      address.searchParams.set('ap-' + key, value === true ? '1' : value === false ? '0' : value);
  return address.href;
}
let usual;

/** An app that has a page of its own. */
function Framed({ id, url, asked, loaded }) {
  const box = useRef(null);
  useEffect(() => {
    const frame = document.createElement('iframe');
    frame.title = nameOf(id);
    frame.allow = 'camera; microphone; geolocation; clipboard-write; web-share';
    phone.join(frame, id);
    frame.src = addressOf(url);
    frame.onload = () => {
      loaded?.();
      follow(frame);
    };
    box.current.append(frame);
    return () => frame.remove();
    // A link that is asked for again starts its screen again.
  }, [url, asked?.url && asked]);
  return <div ref={box} className="ph-frame" />;
}
// The phone's status bar is dark or light with the app below it.
const looks = new WeakMap();
let fronted;
function showStatus() {
  const inside = fronted && looks.get(fronted)?.();
  for (const [name, value] of [
    ['statusStyle', inside?.statusStyle],
    ['locating', inside?.locating],
  ])
    if (value === undefined) delete page.dataset[name];
    else page.dataset[name] = value;
}
function follow(frame) {
  let doc;
  try {
    doc = frame.contentDocument.documentElement;
  } catch {
    return;
  }
  looks.set(frame, () => ({
    statusStyle: doc.dataset.statusStyle,
    locating: doc.hasAttribute('data-locating') ? '' : undefined,
  }));
  // The app that you used last is the one that the cover screen shows.
  doc.addEventListener('pointerdown', () => phone.touched(frame.closest('.ph-window')?.dataset.app), true);
  new frame.contentWindow.MutationObserver(showStatus).observe(doc, {
    attributes: true,
    attributeFilter: ['data-status-style', 'data-locating'],
  });
  showStatus();
}

const size = () => [innerWidth, innerHeight];
function Phone() {
  // The open apps, the last used at the end, and the one in front.
  const [open, setOpen] = useState([]);
  const [front, setFront] = useState(null);
  const [switching, setSwitching] = useState(false);
  const [panel, setPanel] = useState(null);
  const [light, setLight] = useState(false);
  const [gallery, setGallery] = useState(null);
  const [posters, setPosters] = useState(null);
  const [adjusting, setAdjusting] = useState(null);
  // on, asleep, off, or starts while it comes back.
  const [power, setPower] = useState('on');
  // Which app has which half. Folded or held upright the phone shows one of them, and both
  // are back once there is room again.
  const [split, setSplit] = useState(null);
  const [drop, setDrop] = useState(null);
  // An app keeps its half while it leaves it.
  const [goes, setGoes] = useState({});
  const { notices, gestures, dim } = useStore();
  const room = useRoomForTwo();
  const nodes = useRef(new Map()).current;
  const home = useRef(null);
  const state = useRef({});
  const halves = room ? split : null;
  const free = freeSide(halves);
  state.current = { open, front, switching, halves, room };
  const windows = useMemo(
    () =>
      createWindows({
        nodes,
        home,
        size,
        // One on another page of the home screen has no place to go to.
        iconOf: (id) =>
          home.current?.querySelector(`.ph-folder [data-app="${id}"] .ph-face`) ||
          home.current?.querySelector(`:is([data-now], .ph-dock) [data-app="${id}"] .ph-face`) ||
          home.current?.querySelector(`:is([data-now], .ph-dock) [data-holds~="${id}"] .ph-face`) ||
          home.current?.querySelector(`[data-now] [data-of="${id}"] :is(.ph-widget-size, .ph-widget)`),
      }),
    [],
  );
  const starting = useRef(null);
  // What is still on its way when something else begins no longer counts.
  const turn = useRef(0);

  /** The apps on the screen: none, one, or one for each half. */
  const onScreen = () => {
    const { halves, front, switching } = state.current;
    return halves ? sides.map((side) => halves[side]).filter(Boolean) : front && !switching ? [front] : [];
  };
  const rest = () => {
    const on = onScreen();
    for (const [id, node] of nodes) if (!on.includes(id)) node.style.visibility = 'hidden';
  };
  const settle = () => {
    rest();
    if (!freeSide(state.current.halves)) windows.covered();
  };
  phone.open = (id, asked, from) => {
    turn.current++;
    setPanel(null);
    if (get().learn && !asked?.quick) set(({ uses }) => ({ uses: learned(uses, id, Date.now()) }));
    const { front: now, switching: cards, halves, room } = state.current;
    const { side, ...more } = asked || {};
    const pair = !side && pairOf(get().pairs, id);
    const here = !cards && !side && sideOf(halves, id);
    // It takes the half that is free, the one that was asked for, or comes with its pair.
    const next = here
      ? halves
      : side && room
        ? inHalf(null, id, side)
        : !cards && freeSide(halves)
          ? inHalf(halves, id, freeSide(halves))
          : pair
            ? { left: pair[0], right: pair[1], paired: true }
            : null;
    const both = next ? sides.map((side) => next[side]).filter(Boolean) : [id];
    setOpen((before) => {
      const old = before.find((app) => app.id === id);
      const url = asked?.url ? new URL('../../' + asked.url, location.href).href : undefined;
      const mine = { ...old, id, ...(Object.keys(more).length && { asked: more }), ...(url && { url }) };
      const others = both
        .filter((one) => one !== id)
        .map((one) => before.find((app) => app.id === one) || { id: one });
      return [...before.filter((app) => !both.includes(app.id)), ...others, mine].slice(
        -Math.max(both.length, get().keep),
      );
    });
    setSplit(next);
    setFront(id);
    if (here || (now === id && !cards && !next)) return;
    starting.current = { id, from, quick: !!asked?.quick, beside: !!freeSide(next) && room };
    // The other one of a pair comes with it. In a split it is there already.
    if (room) starting.current.along = both.filter((one) => one !== id && !sideOf(halves, one));
    setSwitching(false);
  };
  useLayoutEffect(() => {
    if (!starting.current || starting.current.id !== front) return;
    const { id, from, quick, beside, along = [] } = starting.current;
    starting.current = null;
    const mine = turn.current;
    const how = { from: from || undefined, quick, beside };
    for (const one of along) windows.open(one, how);
    windows.open(id, how).then(() => mine === turn.current && settle());
  }, [front, open, split]);
  // The status bar is over the app on the right.
  const lead = halves ? halves.right : front;
  useEffect(() => {
    fronted = lead && nodes.get(lead)?.querySelector('iframe');
    showStatus();
    page.dataset.shows = switching ? 'switcher' : lead ? (apps[lead].dark ? 'dark' : 'app') : 'home';
    page.toggleAttribute('data-split', !!halves);
  }, [lead, switching, open, !halves]);
  useEffect(() => {
    if (front) document.activeElement?.blur?.();
  }, [front, switching, open]);
  // The phone folds, or turns upright: one app has the screen, and later both again.
  const before = useRef(room);
  useLayoutEffect(() => {
    if (before.current === room) return;
    before.current = room;
    if (!split || switching) return;
    turn.current++;
    for (const id of onScreen()) windows.place(id, whole(nodes.get(id)));
    for (const id of onScreen()) nodes.get(id).style.visibility = 'visible';
    windows.back(!free, false);
    settle();
  }, [room]);
  // An app has its controls at the outer edge of its half.
  useLayoutEffect(() => {
    for (const [id, node] of nodes)
      for (const frame of node.querySelectorAll('.ph-frame iframe')) {
        const side = sideOf(halves, id);
        if (!frame.appPathPhone || frame.appPathPhone.side === side) continue;
        frame.appPathPhone.side = side;
        try {
          frame.contentWindow.dispatchEvent(new frame.contentWindow.Event('resize'));
        } catch {
          // A page of another site lays itself out.
        }
      }
  }, [halves, open]);
  phone.canSplit = () => room;
  phone.touched = (id) => {
    if (state.current.front !== id && sideOf(state.current.halves, id)) setFront(id);
  };
  const boxes = () => {
    const all = {};
    for (const id of onScreen()) all[id] = nodes.get(id).getBoundingClientRect();
    return all;
  };
  /** An app goes to a half from where it is, and one that is there to the other half. */
  const toHalf = (id, side) => {
    const was = boxes();
    const next = inHalf(state.current.halves, id, side);
    const mine = ++turn.current;
    flushSync(() => {
      setSplit(next);
      setFront(id);
    });
    if (next.paired) set(({ pairs }) => ({ pairs: paired(pairs, next) }));
    windows.back(!freeSide(next));
    Promise.all(onScreen().map((one) => windows.land(one, was[one]))).then(
      () => mine === turn.current && settle(),
    );
  };
  phone.toHalf = (id = state.current.front, side = 'left') => {
    if (state.current.room && id) toHalf(id, side);
  };
  const join = () => {
    const { halves } = state.current;
    if (!halves || freeSide(halves) || halves.paired) return;
    setSplit({ ...halves, paired: true });
    set(({ pairs }) => ({ pairs: paired(pairs, halves) }));
  };
  /** The divider went to one side: what was there goes, and the other app has the screen. */
  const dismiss = (side) => {
    const { halves } = state.current;
    const stays = halves[otherSide(side)];
    const mine = ++turn.current;
    set(({ pairs }) => ({ pairs: unpaired(pairs, ...onScreen()) }));
    flushSync(() => {
      setSplit(null);
      setFront(stays);
    });
    if (!stays) return void rest();
    const node = nodes.get(stays);
    for (const one of nodes.values()) for (const animation of one.getAnimations()) animation.cancel();
    Object.assign(node.style, whole(node));
    if (!stillness())
      node.querySelector('.ph-inside').animate([{ filter: 'blur(12px)' }, { filter: 'blur(0px)' }], {
        duration: 240,
        easing: 'ease-out',
      });
    windows.back(true, false);
    if (mine === turn.current) settle();
  };

  /** `who` is the app of one half that leaves. Without it everything does. */
  const goHome = (velocity, who) => {
    const { front: id, switching: cards, halves } = state.current;
    setPanel(null);
    if (cards) {
      turn.current++;
      windows.back(false);
      setSwitching(false);
      setFront(null);
      for (const { id: app } of state.current.open)
        windows
          .glide(app, {
            transform: `translate(${innerWidth * 0.15}px, ${innerHeight}px) scale(.7)`,
            clipPath: whole().clipPath,
          })
          .then(() => {
            if (!state.current.front) rest();
          });
      return;
    }
    if (!id) return phone.firstPage();
    const mine = ++turn.current;
    const gone = who ? [who] : onScreen();
    const next = who ? outOfHalf(halves, who) : null;
    flushSync(() => {
      setGoes(Object.fromEntries(gone.map((one) => [one, sideOf(halves, one)])));
      setSplit(next);
      setFront(next ? next.left || next.right : null);
    });
    Promise.all(gone.map((one) => windows.close(one, { velocity }))).then(() => {
      setGoes({});
      if (mine === turn.current) rest();
    });
  };
  phone.home = () => goHome();
  // The cards of the open apps, with the one in the middle counted from the last.
  const middle = useRef(0);
  const spread = (options) => {
    const list = state.current.open;
    list.forEach(({ id }, i) => {
      const node = nodes.get(id);
      node.style.visibility = 'visible';
      windows.glide(id, asCard(i - (list.length - 1) + middle.current, ...size()), options);
    });
  };
  phone.switcher = () => {
    if (!state.current.open.length) return;
    turn.current++;
    setPanel(null);
    middle.current = 0;
    // Two halves are two cards. A pair comes back as one from either of them.
    const was = state.current.halves ? boxes() : {};
    if (state.current.halves) flushSync(() => setSplit(null));
    for (const [id, box] of Object.entries(was)) windows.place(id, overIcon(box, ...size()));
    // One that is not in front comes in from the side.
    const list = state.current.open;
    list.forEach(({ id }, i) => {
      if (id !== state.current.front && !was[id]) windows.place(id, asCard(i - list.length + 0.4, ...size()));
      nodes.get(id).querySelector('.ph-cover').style.opacity = 0;
    });
    windows.back(true);
    setSwitching(true);
    spread();
  };
  phone.quit = (id) => {
    const { open: list, front: now } = state.current;
    const done = () => {
      once.forEach((_, key) => key.startsWith(id) && once.delete(key));
      setOpen((before) => before.filter((app) => app.id !== id));
    };
    if (state.current.switching) {
      const [width, height] = size();
      const { transform } = getComputedStyle(nodes.get(id));
      windows
        .glide(id, {
          transform: `translate(${new DOMMatrix(transform).e}px, ${-height}px) scale(.7)`,
          clipPath: asCard(0, width, height).clipPath,
        })
        .then(done);
      if (list.length === 1) goHome();
      return;
    }
    if (now === id) goHome();
    done();
  };
  // After one card has gone the others move together.
  useEffect(() => {
    if (!switching) return;
    middle.current = Math.max(0, Math.min(open.length - 1, middle.current));
    spread();
  }, [open.length]);

  phone.search = () => setPanel('search');
  const stop = () => {
    turn.current++;
    windows.back(false, false);
    once.clear();
    setOpen([]);
    setFront(null);
    setSplit(null);
    setSwitching(false);
    setGallery(null);
    setAdjusting(null);
    setLight(false);
  };
  phone.gallery = (asked = {}) => setGallery({ ...asked, key: Date.now() });
  // All of them, a new one, or the editor of the lock screen or the home screen.
  phone.wallpapers = (view = 'all') => setPosters({ view, key: Date.now() });
  phone.adjust = (id, node) => setAdjusting({ id, node });
  phone.notice = (app, { title = '', body = '', link, pressed }) => {
    const notice = { id: crypto.randomUUID(), app, title, body, link, time: Date.now() };
    const seen = get().quiet;
    if (!seen) phone.wake?.();
    set(({ notices: old }) => ({ notices: [notice, ...old].slice(0, 30) }));
    acts.current.set(notice.id, pressed);
    if (seen) return;
    device().notify({
      title: title || nameOf(app),
      body,
      icon: document.querySelector(`[data-app="${app}"] .ap-icon`)?.cloneNode(true),
      pressed() {
        set((old) => ({ notices: old.notices.filter(({ id }) => id !== notice.id) }));
        phone.follow(notice);
      },
    });
  };
  const acts = useRef(new Map());
  phone.follow = (notice) => {
    phone.open(
      notice.app,
      notice.app === 'clock' ? { tab: notice.title === 'Alarm' ? 'alarms' : 'timer' } : undefined,
    );
    acts.current.get(notice.id)?.();
  };

  // The strip at the bottom: up for home, up and rest for the open apps, along for the
  // app before. A tap goes to what is under it.
  const pull = useRef(null);
  /** The strip under the app `who`, or under both of a pair. */
  const strip = (who) => {
    const moves = who ? [who] : halves ? onScreen() : [front];
    const end = (event) => {
      const drag = pull.current;
      pull.current = null;
      clearTimeout(drag?.timer);
      setDrop(null);
      if (event.pointerId !== drag?.id) return;
      if (!drag.on) return gestures ? tapBelow(event) : goHome(0, who);
      if (drag.half && event.type !== 'pointercancel') return toHalf(moves[0], drag.half);
      if (drag.aside) return stay(moves);
      // A finger that rested before it left has no speed.
      const velocity = event.timeStamp - drag.lastTime > 90 ? 0 : drag.velocity;
      const what =
        event.type === 'pointercancel'
          ? 'back'
          : letGo({
              up: drag.fromY - event.clientY,
              across: event.clientX - drag.fromX,
              velocity,
              height: innerHeight,
              apps: halves ? 1 : open.length,
            });
      if (what === 'home') return goHome(velocity, who);
      if (what === 'switcher') return phone.switcher();
      if (what === 'back') return stay(moves);
      beside(what);
    };
    return {
      onPointerDown(event) {
        if (!event.isPrimary || event.button || !front || switching) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        pull.current = {
          id: event.pointerId,
          fromX: event.clientX,
          fromY: event.clientY,
          lastY: event.clientY,
          lastTime: event.timeStamp,
          velocity: 0,
        };
      },
      onPointerMove(event) {
        const drag = pull.current;
        if (event.pointerId !== drag?.id) return;
        sampleDrag(drag, event.clientY, event.timeStamp);
        Object.assign(drag, { x: event.clientX, y: event.clientY });
        if (!drag.on && Math.hypot(drag.x - drag.fromX, drag.y - drag.fromY) < 7) return;
        if (!drag.on) {
          if (!get().gestures) return;
          drag.on = true;
          turn.current++;
        }
        for (const id of moves) {
          const node = nodes.get(id);
          const alone = moves.length === 1;
          const at = alone ? 0 : node.offsetLeft;
          windows.place(id, pulled(drag, alone ? node.offsetWidth : innerWidth, innerHeight, at));
        }
        // Once it has rested in the middle it can go to a half.
        if (!room || moves.length > 1) return;
        if (!drag.held) {
          clearTimeout(drag.timer);
          if (drag.fromY - drag.y > innerHeight * 0.15)
            drag.timer = setTimeout(() => Object.assign(drag, { held: true, heldX: drag.x }), 200);
          return;
        }
        if (Math.abs(drag.x - drag.heldX) > 40) drag.aside = true;
        const half = drag.aside ? sideAt(drag.x, innerWidth) : undefined;
        if (drag.aside && (half !== drag.half || !drag.shows)) setDrop({ side: half });
        drag.shows ||= drag.aside;
        drag.half = half;
      },
      onPointerUp: end,
      onPointerCancel: end,
      onClick(event) {
        // A pointer has done its work already. This is a key or a screen reader.
        if (event.detail) return;
        if (event.shiftKey) phone.switcher();
        else goHome(0, who);
      },
      onKeyDown(event) {
        const side = { ArrowLeft: 'left', ArrowRight: 'right' }[event.key];
        if (!side || !room || moves.length > 1) return;
        event.preventDefault();
        toHalf(moves[0], side);
      },
    };
  };
  const stay = (ids = [front]) => {
    const mine = turn.current;
    if (free) windows.back(false);
    Promise.all(ids.map((id) => windows.glide(id, whole(nodes.get(id))))).then(
      (how) => !how.includes('stopped') && mine === turn.current && settle(),
    );
  };
  function beside(way) {
    const list = open.map(({ id }) => id);
    const next = way === 'before' ? list.at(-2) : list[0];
    if (!next || next === front) return stay();
    const mine = ++turn.current;
    const [width] = size();
    const side = way === 'before' ? -1 : 1;
    const aside = (x) => ({ ...whole(), transform: `translate(${x}px, 0px) scale(1)` });
    nodes.get(next).style.visibility = 'visible';
    nodes.get(next).querySelector('.ph-cover').style.opacity = 0;
    windows.place(next, aside(side * width));
    windows.glide(next, whole());
    windows.glide(front, aside(-side * width)).then(() => mine === turn.current && settle());
    setFront(next);
    // The one that you left stays next to it, so the same swipe goes back.
    setOpen((before) => [
      ...before.filter(({ id }) => id !== next && id !== front),
      ...before.filter(({ id }) => id === front),
      ...before.filter(({ id }) => id === next),
    ]);
  }
  function tapBelow({ clientX, clientY }) {
    const id = onScreen().find((one) => {
      const { left, right } = nodes.get(one).getBoundingClientRect();
      return clientX >= left && clientX < right;
    });
    const frame = nodes.get(id)?.querySelector('iframe');
    try {
      const { left } = frame.getBoundingClientRect();
      frame.contentDocument?.elementFromPoint(clientX - left, clientY)?.click();
    } catch {
      // Another site's page takes no taps from here.
    }
  }

  // The same strip leaves the search. It lies over the keyboard, as on an iPhone.
  const found = useRef(null);
  const leaving = useRef(null);
  const show = (up) => {
    const { style } = found.current || {};
    if (style)
      Object.assign(style, { opacity: 1 - Math.min(0.8, up / 320), scale: 1 - Math.min(0.08, up / 4000) });
  };
  const onSearch = {
    onPointerDown(event) {
      if (!event.isPrimary || event.button) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      leaving.current = {
        id: event.pointerId,
        from: event.clientY,
        lastY: event.clientY,
        lastTime: event.timeStamp,
        velocity: 0,
      };
    },
    onPointerMove(event) {
      const drag = leaving.current;
      if (event.pointerId !== drag?.id || !gestures) return;
      sampleDrag(drag, event.clientY, event.timeStamp);
      drag.on ||= drag.from - event.clientY > 7;
      if (drag.on) show(Math.max(0, drag.from - event.clientY));
    },
    onPointerUp(event) {
      const drag = leaving.current;
      leaving.current = null;
      if (event.pointerId !== drag?.id) return;
      const up = drag.from - event.clientY;
      const velocity = event.timeStamp - drag.lastTime > 90 ? 0 : drag.velocity;
      const what = letGo({ up, across: 0, velocity, height: innerHeight, apps: 1 });
      if (gestures ? drag.on && what !== 'back' : event.type === 'pointerup') return setPanel(null);
      show(0);
    },
    onPointerCancel() {
      leaving.current = null;
      show(0);
    },
    // The field keeps its focus, and with it the keyboard.
    onMouseDown: (event) => event.preventDefault(),
  };

  // Cards follow the finger, and one that is thrown up closes.
  const cards = useRef(null);
  const onCards = {
    onPointerDown(event) {
      if (!event.isPrimary) return;
      const card = event.target.closest('.ph-window');
      event.currentTarget.setPointerCapture(event.pointerId);
      cards.current = {
        id: event.pointerId,
        app: card?.dataset.app,
        x: event.clientX,
        y: event.clientY,
        lastY: event.clientY,
        lastTime: event.timeStamp,
        velocity: 0,
        start: middle.current,
        along: { lastY: -event.clientX, lastTime: event.timeStamp, velocity: 0 },
      };
    },
    onPointerMove(event) {
      const drag = cards.current;
      if (event.pointerId !== drag?.id) return;
      const [dx, dy] = [event.clientX - drag.x, event.clientY - drag.y];
      if (!drag.way && Math.hypot(dx, dy) > 8)
        drag.way = Math.abs(dx) > Math.abs(dy) || !drag.app ? 'along' : 'up';
      sampleDrag(drag, event.clientY, event.timeStamp);
      sampleDrag(drag.along, -event.clientX, event.timeStamp);
      if (drag.way === 'along') {
        const last = open.length - 1;
        const wanted = drag.start + dx / (innerWidth * (get().cards / 100 + 0.06));
        middle.current = wanted < 0 ? wanted / 3 : wanted > last ? last + (wanted - last) / 3 : wanted;
        open.forEach(({ id }, i) => windows.place(id, asCard(i - last + middle.current, ...size())));
      } else if (drag.way === 'up') {
        const at = open.findIndex(({ id }) => id === drag.app) - (open.length - 1) + middle.current;
        const card = asCard(at, ...size());
        windows.place(drag.app, {
          ...card,
          transform: `translateY(${dy < 0 ? dy : dy / 4}px) ${card.transform}`,
        });
      }
    },
    onPointerUp(event) {
      const drag = cards.current;
      cards.current = null;
      if (event.pointerId !== drag?.id) return;
      if (!drag.way) return drag.app ? phone.open(drag.app, undefined, 'card') : goHome();
      if (drag.way === 'up') {
        if (drag.y - event.clientY > innerHeight * 0.18 || drag.velocity > 0.5) return phone.quit(drag.app);
        return spread();
      }
      const thrown = Math.max(-1, Math.min(1, drag.along.velocity)) * 0.8;
      middle.current = Math.max(0, Math.min(open.length - 1, Math.round(middle.current + thrown)));
      spread();
    },
    onPointerCancel() {
      cards.current = null;
      spread();
    },
  };

  // The strip at the top: notices from the left, Control Centre from the right.
  const top = useRef(null);
  const onTop = {
    onPointerDown(event) {
      top.current = { x: event.clientX, y: event.clientY };
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove(event) {
      if (!top.current || event.clientY - top.current.y < 18) return;
      setPanel(top.current.x > innerWidth * 0.62 ? 'centre' : 'notices');
      top.current = null;
    },
    onPointerUp: () => (top.current = null),
  };

  useEffect(() => {
    // Settings of the phone reach every app that is open.
    const stop = device().settings.subscribe((settings) => {
      for (const node of nodes.values())
        for (const frame of node.querySelectorAll('iframe'))
          try {
            frame.contentWindow.AppPathDevice?.settings.set(settings);
          } catch {
            // Another site's page has settings of its own.
          }
    });
    startAlarms();
    const [view, part] = (
      new URLSearchParams(location.search).get('show') || (get().lock ? 'lock' : 'home')
    ).split(':');
    if (apps[view])
      phone.open(view, { quick: true, ...(part && { [view === 'settings' ? 'page' : 'tab']: part }) });
    else if (view === 'switcher') {
      for (const id of ['notes', 'photos', 'clock']) phone.open(id, { quick: true });
      setTimeout(phone.switcher, 300);
    } else if (['lock', 'search', 'centre', 'notices'].includes(view)) setPanel(view);
    else if (view === 'split') window.appPathPhone.split('photos', 'notes');
    else if (view === 'asleep') phone.sleep();
    else if (view === 'power') phone.powerOff();
    else if (view === 'edit') phone.edit();
    else if (view === 'customize') phone.customize();
    else if (view === 'wallpapers') {
      if (!part || part === 'all') setPanel('lock');
      phone.wallpapers(part);
    } else if (view === 'library') phone.library();
    else if (view === 'widgets') phone.gallery({ kind: part && 'tcger:' + part });
    const ready = () => (page.dataset.phone = 'ready');
    if (apps[view]?.url) addEventListener('ph-loaded', ready, { once: true });
    else setTimeout(ready, view === 'switcher' ? 900 : 350);
    const keys = (event) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (state.current.switching) goHome();
    };
    addEventListener('keydown', keys);
    return () => {
      stop();
      removeEventListener('keydown', keys);
    };
  }, []);

  // After a flick Chrome takes the next tap for the one that stops the page, and drops
  // it. Nothing scrolls under these, so their moves are kept from the browser.
  useEffect(() => {
    const keep = (event) => {
      if (
        event.cancelable &&
        event.target.closest?.(
          '.ph-strip-home, .ph-top, .ph-home, .ph-windows[data-switching], .ph-centre, .ph-lock',
        )
      )
        if (!event.target.closest('input, .ph-notices, .ph-applib')) event.preventDefault();
    };
    addEventListener('touchmove', keep, { passive: false });
    return () => removeEventListener('touchmove', keep);
  }, []);

  const shut = () => setPanel(null);
  const paper = useMemo(() => <Wallpaper place="home" />, []);
  const lockPaper = useMemo(() => <Wallpaper place="lock" />, []);
  return (
    <div
      className="ph-phone"
      data-panel={panel || undefined}
      data-light={light || undefined}
      data-dim={dim || undefined}
    >
      {paper}
      <Home
        ref={home}
        open={phone.open}
        search={() => setPanel('search')}
        notices={notices}
        running={open.map(({ id }) => id)}
        away={switching || !!panel || (halves ? !free : !!front)}
        half={halves ? free : undefined}
      />
      {drop && <Zones over={drop.side} />}
      <div
        className="ph-windows"
        data-switching={switching || undefined}
        inert={!!panel}
        {...(switching && onCards)}
      >
        {open.map(({ id, asked, url }) => {
          const { View, url: own } = apps[id];
          const side = sideOf(halves, id);
          const shown = !switching && (halves ? !!side : front === id);
          return (
            <section
              key={id}
              ref={(node) => (node ? nodes.set(id, node) : nodes.delete(id))}
              className="ph-window"
              data-app={id}
              data-half={side || goes[id]}
              data-dark={apps[id].dark}
              // Its glass and its controls are dark too, whatever the phone is.
              data-appearance={apps[id].dark && 'dark'}
              role={switching ? 'button' : undefined}
              tabIndex={switching ? 0 : undefined}
              aria-label={switching ? `${nameOf(id)}. Enter opens it, Delete closes it` : nameOf(id)}
              aria-hidden={(!shown && !switching) || undefined}
              onPointerDownCapture={() => phone.touched(id)}
              onKeyDown={(event) => {
                if (!switching) return;
                if (['Enter', ' '].includes(event.key)) phone.open(id, undefined, 'card');
                if (['Delete', 'Backspace'].includes(event.key)) phone.quit(id);
              }}
            >
              <div className="ph-inside" inert={!shown}>
                {View ? (
                  <View asked={asked} front={shown} />
                ) : (
                  <Framed
                    id={id}
                    url={url || own}
                    asked={asked}
                    loaded={() => dispatchEvent(new Event('ph-loaded'))}
                  />
                )}
              </div>
              <div className="ph-cover" aria-hidden="true">
                <AppIcon id={id} />
              </div>
              {switching && (
                <span className="ph-card-name" aria-hidden="true">
                  <AppIcon id={id} />
                  {apps[id].name}
                </span>
              )}
            </section>
          );
        })}
      </div>
      {panel === 'search' && <Search close={shut} box={found} />}
      {panel === 'search' &&
        createPortal(
          <button
            type="button"
            className="ph-strip-home ph-strip-search"
            aria-label="Home Screen"
            {...onSearch}
            onClick={(event) => !event.detail && shut()}
          />,
          document.body,
        )}
      {panel === 'notices' && <NoticeCentre gone={shut} wallpaper={lockPaper} />}
      {panel === 'lock' && <Lock gone={shut} wallpaper={lockPaper} light={light} setLight={setLight} />}
      {panel === 'centre' && (
        <ControlCentre
          gone={shut}
          light={light}
          setLight={setLight}
          lock={() => setTimeout(() => setPanel('lock'), 260)}
        />
      )}
      {posters && <Posters key={posters.key} asked={posters.view} shut={() => setPosters(null)} />}
      {gallery && (
        <Gallery
          key={gallery.key}
          asked={gallery}
          shut={() => setGallery((now) => (now === gallery ? null : now))}
          added={async ({ place, kind, family, flight, stack }) => {
            const first = home.current.querySelector('[data-now] [data-item]')?.dataset.item;
            const id = addWidget(kind, family, { before: first, stack });
            if (stack) return;
            // The editor of the lock screen stays open for its own widgets.
            if (place === 'Lock Screen' && posters) return;
            if (place !== 'Home Screen') return setPanel(place === 'Lock Screen' ? 'lock' : 'centre');
            const inFront = front || switching || panel;
            if (panel) shut();
            else if (front || switching) goHome();
            phone.showItem(id);
            // iOS goes on with the home screen in change, unless something else was open.
            if (!inFront) phone.edit();
            await new Promise((done) => setTimeout(done, 40));
            flight?.land(home.current.querySelector(`[data-now] [data-item="${id}"] .ph-widget`));
          }}
        />
      )}
      {adjusting && <Adjust {...adjusting} shut={() => setAdjusting(null)} />}
      <Hardware
        state={power}
        setState={setPower}
        lock={() => setPanel('lock')}
        stop={stop}
        front={panel || switching ? null : front}
        light={light}
        setLight={setLight}
      />
      {!panel && <div className="ph-top" aria-hidden="true" {...onTop} />}
      {halves && !panel && !switching && (
        <Divider
          halves={halves}
          nodes={nodes}
          join={join}
          dismiss={dismiss}
          touched={() => turn.current++}
          back={settle}
        />
      )}
      {(front || switching) && !panel && (!halves || halves.paired) && (
        <button
          type="button"
          className="ph-strip-home"
          data-bar={!!halves || undefined}
          data-dark={apps[front]?.dark}
          aria-label={switching ? 'Home Screen' : 'Home Screen. Hold Shift for the open apps'}
          {...strip()}
        />
      )}
      {halves &&
        !halves.paired &&
        !panel &&
        sides.map(
          (side) =>
            halves[side] && (
              <button
                key={side}
                type="button"
                className="ph-strip-home"
                data-bar
                data-half={side}
                data-dark={apps[halves[side]].dark}
                aria-label={`Home Screen, ${nameOf(halves[side])}. The arrow keys move it to the other half`}
                {...strip(halves[side])}
              />
            ),
        )}
    </div>
  );
}

usual = { ...device().settings.get() };
for (const key of Object.keys(usual))
  if (new URLSearchParams(location.search).has('ap-' + key)) usual[key] = undefined;
device()
  .initialize('phone')
  .then(() => createRoot(document.getElementById('phone')).render(<Phone />));
window.appPathPhone = {
  home: () => phone.home(),
  open: (id, asked) => phone.open(id, asked),
  switcher: () => phone.switcher(),
  library: () => phone.library(),
  // The case round the phone presses these: button('side', 'down'), then 'up'.
  button: (name, how, by) => phone.button?.(name, how, by),
  get buttons() {
    return phone.buttons || [];
  },
  /** One app for each half, on the open iPhone Duo. */
  split: (left, right) => {
    phone.open(left, { side: 'left', quick: true });
    if (right) setTimeout(() => phone.open(right, { quick: true }), 60);
  },
  apps: Object.fromEntries(Object.entries(apps).map(([id, { name }]) => [id, name])),
  change,
  widgets: forTests,
};
