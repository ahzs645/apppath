// A stack: widgets of one size in one place. A swipe up or down shows the next.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { stillness } from '../system/sheet.js';
import { nameOf } from './apps.jsx';
import { useHold } from './hold.js';
import { changed, restacked } from './items.js';
import { Sign } from './menu.jsx';
import { bestFace, learned } from './smart.js';
import { get, set, useStore } from './state.js';
import { Symbol } from './icons.jsx';
import { appOf, homeWidgets, Widget, widgetOf } from './widgets.jsx';
import { phone } from './link.js';

const minute = 60000;
/** The widgets of a stack, with one of an app that you are likely to want if none is its. */
export function facesOf({ stack, size, suggest }, likely) {
  if (!suggest) return stack;
  for (const app of likely) {
    if (stack.some(({ kind }) => appOf(kind) === app)) continue;
    const extra = homeWidgets(app).find(({ families }) => families.includes(size));
    if (extra) return [...stack, { id: 'suggested', kind: extra.kind, chosen: {} }];
  }
  return stack;
}
/** A turn by a person. The stack then stays for a while, and the phone learns from it. */
export function turnByHand(item, faces, by) {
  const at = Math.min(item.at || 0, faces.length - 1);
  const to = Math.max(0, Math.min(faces.length - 1, at + by));
  if (to === at) return;
  const hand = Date.now();
  set(({ home, uses, learn }) => ({
    home: changed(home, item.id, { at: to, hand }),
    uses: learn ? learned(uses, appOf(faces[to].kind), hand, 0.5) : uses,
  }));
}

export function Stack({ item, likely, time, away, editing, hold, press }) {
  const faces = facesOf(item, likely);
  const at = Math.min(item.at || 0, faces.length - 1);
  const [lit, light] = useState(false);
  const show = (next) => set(({ home }) => ({ home: changed(home, item.id, { at: next }) }));
  const live = useRef();
  live.current = { faces, at, show };
  // The dots show for a moment after each change.
  useEffect(() => {
    light(true);
    const timer = setTimeout(() => light(false), 1400);
    return () => clearTimeout(timer);
  }, [at]);
  // Smart Rotate: what you use at this time of the day, and what is new.
  const best = () => {
    const state = get();
    const known = live.current.faces.map(({ kind }) => appOf(kind));
    return bestFace(known, live.current.at, { ...state, uses: state.learn ? state.uses : [] }, Date.now());
  };
  const turns = item.rotate && !away && !editing;
  useEffect(() => {
    if (!turns) return;
    const used = get().uses.at(-1)?.[1] || 0;
    if (Date.now() - (item.hand || 0) < 10 * minute && used <= item.hand) return;
    const to = best() ?? at;
    if (to !== at) show(to);
  }, [turns, time]);
  // Without a reason for one of them they take turns.
  useEffect(() => {
    if (!turns) return;
    const timer = setInterval(() => {
      const { faces: all, at: now, show: go } = live.current;
      if (best() === undefined) go((now + 1) % all.length);
    }, 15 * minute);
    return () => clearInterval(timer);
  }, [turns]);
  return (
    <div
      className="ph-stack ph-widget-size"
      data-family={item.size}
      data-stack={item.id}
      data-count={faces.length}
      data-at={at}
      role="group"
      aria-roledescription="stack"
      aria-label={`Stack, ${at + 1} of ${faces.length}`}
      onKeyDown={(event) => {
        const by = { ArrowDown: 1, ArrowUp: -1 }[event.key];
        if (editing || !by || !faces[at + by]) return;
        event.preventDefault();
        turnByHand(item, faces, by);
      }}
    >
      <div className="ph-stack-faces ph-clip">
        <div className="ph-stack-strip" style={{ transform: `translateY(${-at * 100}%)` }}>
          {faces.map((widget, i) => (
            <div key={widget.id} inert={i !== at}>
              <Widget
                kind={widget.kind}
                family={item.size}
                chosen={widget.chosen}
                hold={hold}
                press={press}
                skinned
              />
            </div>
          ))}
        </div>
      </div>
      <span className="ph-stack-dots" data-lit={lit || undefined} aria-hidden="true">
        {faces.map(({ id }, i) => (
          <i key={id} data-now={i === at || undefined} />
        ))}
      </span>
    </div>
  );
}

const pitch = 200;
/** Edit Stack: its widgets in a list, to move or remove, and how it turns by itself. */
export function EditStack({ id, shut }) {
  const { home } = useStore();
  const item = home.find((one) => one.id === id);
  const box = useRef(null);
  const drag = useRef(null);
  const [gone, setGone] = useState(false);
  const [taken, take] = useState(null);
  const close = () => {
    if (gone) return;
    setGone(true);
    setTimeout(shut, stillness() ? 0 : 260);
  };
  // With one widget left it is no stack any more.
  useEffect(() => {
    if (!item?.stack) close();
  }, [!item?.stack]);
  useLayoutEffect(() => box.current?.focus({ preventScroll: true }), []);
  const stack = item?.stack || [];
  const change = (next) => set((state) => ({ home: restacked(state.home, id, next) }));
  const put = (next) => set((state) => ({ home: changed(state.home, id, next) }));
  const move = (from, to) => {
    if (to < 0 || to >= stack.length || to === from) return;
    change(stack.toSpliced(from, 1).toSpliced(to, 0, stack[from]));
  };
  const events = (widget) => ({
    onPointerDown(event) {
      if (event.target.closest('.ph-minus') || !event.isPrimary) return;
      const { currentTarget: node, pointerId, clientY: y } = event;
      const timer = setTimeout(() => {
        node.setPointerCapture(pointerId);
        drag.current.on = true;
        take(widget.id);
      }, 260);
      drag.current = { y, timer, node };
    },
    onPointerMove(event) {
      const now = drag.current;
      if (!now) return;
      const by = event.clientY - now.y;
      if (!now.on) return void (Math.abs(by) > 8 && clearTimeout(now.timer));
      const from = get()
        .home.find((one) => one.id === id)
        .stack.findIndex((one) => one.id === widget.id);
      const steps = Math.round(by / pitch);
      if (steps) {
        move(from, Math.max(0, Math.min(stack.length - 1, from + steps)));
        now.y += steps * pitch;
      }
      now.node.style.translate = `0 ${event.clientY - now.y}px`;
    },
    onPointerUp() {
      clearTimeout(drag.current?.timer);
      if (drag.current) drag.current.node.style.translate = '';
      drag.current = null;
      take(null);
    },
    onPointerCancel: () => events(widget).onPointerUp(),
    onKeyDown(event) {
      const by = { ArrowDown: 1, ArrowUp: -1 }[event.key];
      if (!by) return;
      event.preventDefault();
      move(
        stack.findIndex((one) => one.id === widget.id),
        stack.findIndex((one) => one.id === widget.id) + by,
      );
    },
  });
  return (
    <div
      ref={box}
      className="ph-over ph-restack"
      role="dialog"
      aria-modal="true"
      aria-label="Edit Stack"
      tabIndex={-1}
      data-gone={gone || undefined}
      inert={gone}
      onClick={(event) => event.target === event.currentTarget && close()}
      onKeyDown={(event) => event.key === 'Escape' && (event.preventDefault(), close())}
    >
      <div className="ph-edit" data-appearance="dark">
        <button
          type="button"
          data-ios-material="regular"
          data-ios-surface="bare"
          aria-label="Add Widget"
          onClick={() => phone.gallery({ place: 'Home Screen', stack: id, size: item.size })}
        >
          <Sign name="add" />
        </button>
        <button
          type="button"
          data-ios-material="regular"
          data-ios-surface="bare"
          aria-label="Done"
          onClick={close}
        >
          <Symbol name="done" size={20} width={2.6} />
        </button>
      </div>
      <div
        className="ph-restack-list"
        data-ios-material="regular"
        data-ios-surface="bare"
        role="list"
        data-family={item?.size}
      >
        {stack.map((widget) => (
          <div
            key={widget.id}
            role="listitem"
            tabIndex={0}
            aria-label={`${widgetOf(widget.kind)?.name || nameOf(appOf(widget.kind))}. The arrow keys move it`}
            data-taken={taken === widget.id || undefined}
            {...events(widget)}
          >
            <span className="ph-restack-face">
              <span inert>
                <Widget kind={widget.kind} family={item.size} chosen={widget.chosen} skinned />
              </span>
              <button
                type="button"
                className="ph-minus"
                aria-label={'Remove ' + (widgetOf(widget.kind)?.name || 'the widget')}
                onClick={() => change(stack.filter((one) => one.id !== widget.id))}
              />
            </span>
            <span className="ph-label">{nameOf(appOf(widget.kind))}</span>
          </div>
        ))}
      </div>
      <div className="ph-restack-ways">
        {[
          [
            'rotate',
            'Smart Rotate',
            'M17 4.500 20 7.500l-3 3M20 7.500H9a5 5 0 0 0-5 5M7 19.500l-3-3 3-3M4 16.500h11a5 5 0 0 0 5-5',
          ],
          [
            'suggest',
            'Widget Suggestions',
            'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.500 10.900q.500.500.500 1.600h6q0-1.100.500-1.600A6 6 0 0 0 12 3Z',
          ],
        ].map(([key, title, path]) => (
          <button
            key={key}
            type="button"
            role="switch"
            aria-checked={!!item?.[key]}
            aria-label={title}
            onClick={() => put({ [key]: !item[key] })}
          >
            <i>
              <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">
                <path d={path} />
              </svg>
            </i>
            {title}
            <small>{item?.[key] ? 'On' : 'Off'}</small>
          </button>
        ))}
      </div>
    </div>
  );
}
