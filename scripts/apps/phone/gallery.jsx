// The gallery of widgets. Its list shows every widget with its picture. One of them opens
// a second sheet with all sizes side by side, and what is added flies to its place.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { profiles } from '../controls/motion.js';
import { easingOf, openSheet, stillness } from '../system/sheet.js';
import { apps, nameOf } from './apps.jsx';
import { AppIcon, Symbol } from './icons.jsx';
import { freshId, restacked } from './items.js';
import { matching, plain } from './find.js';
import { get, set } from './state.js';
import { ControlFace, Face, families, isHome, useWidgets } from './widgets.jsx';

/** A sheet of the system with parts of the phone in it. `shut` comes once it has gone. */
function Sheet({ label, look, shut, children }) {
  const sheet = useRef(null);
  const [body, setBody] = useState(null);
  useEffect(() => {
    const it = (sheet.current = openSheet({ label, onClose: () => setTimeout(shut, 350) }));
    it.dialog.classList.add('ph-gallery');
    it.dialog.dataset.look = look;
    it.body.classList.add('ph-sheet');
    setBody(it.body);
    return () => it.close();
  }, []);
  return (
    body &&
    createPortal(
      children(() => sheet.current.close()),
      body,
    )
  );
}

/** Puts a widget where its family belongs, and answers with its id. */
export function addWidget(kind, family, { before, stack } = {}) {
  const id = freshId();
  if (!family) set(({ controls }) => ({ controls: [...controls.filter((one) => one !== kind), kind] }));
  else if (stack)
    set(({ home }) => ({
      home: restacked(home, stack, [
        ...home.find((item) => item.id === stack).stack,
        { id, kind, chosen: {} },
      ]),
    }));
  else if (isHome(family))
    set(({ home }) => {
      const at = Math.max(
        0,
        home.findIndex((item) => item.id === before),
      );
      return { widgets: true, home: home.toSpliced(at, 0, { id, kind, size: family, chosen: {} }) };
    });
  else set(({ lockWidgets }) => ({ lockWidgets: [...lockWidgets, { id, kind, size: family, chosen: {} }] }));
  return id;
}
const room = { accessoryCircular: 1, accessoryRectangular: 2, accessoryInline: 4 };
const roomLeft = () => get().lockWidgets.reduce((left, { size }) => left - (room[size] || 1), 4);
const place = (family) => (!family ? 'Control Centre' : isHome(family) ? 'Home Screen' : 'Lock Screen');

/**
 * A copy of the widget in the gallery. It lifts off the sheet, waits for its place on the
 * home screen and lands there.
 */
export function liftOff(node) {
  const { left, top, width, height } = node.getBoundingClientRect();
  const copy = node.cloneNode(true);
  copy.removeAttribute('style');
  const box = Object.assign(document.createElement('div'), {
    className: 'ph-flight ph-sheet',
    popover: 'manual',
  });
  box.inert = true;
  Object.assign(box.style, {
    left: left + 'px',
    top: top + 'px',
    width: width + 'px',
    height: height + 'px',
  });
  box.append(copy);
  document.body.append(box);
  box.showPopover();
  const gone = () => box.remove();
  if (stillness()) {
    gone();
    return { lifted: Promise.resolve(), land: async () => {} };
  }
  const up = 'translate(0px, -34px) scale(1.08)';
  box.style.transform = up;
  const lifted = box
    .animate([{ transform: 'none' }, { transform: up }], { duration: 150, easing: 'ease-out' })
    .finished.catch(() => {});
  return {
    lifted,
    async land(target) {
      // It has no place if the phone shows something else by now.
      if (!target?.isConnected) return gone();
      const to = target.getBoundingClientRect();
      const place = target.closest('.ph-place');
      target.style.visibility = 'hidden';
      place?.setAttribute('data-landing', '');
      const end = `translate(${to.left - left}px, ${to.top - top}px) scale(${to.width / width}, ${to.height / height})`;
      await box
        .animate(
          [
            {
              transformOrigin: '0 0',
              transform: `translate(${-width * 0.04}px, ${-34 - height * 0.04}px) scale(1.08)`,
            },
            { transformOrigin: '0 0', transform: end },
          ],
          {
            duration: profiles.push.duration * 1.5,
            easing: easingOf({
              ...profiles.push,
              omega: profiles.push.omega / 1.5,
              duration: profiles.push.duration * 1.5,
            }),
            fill: 'forwards',
          },
        )
        .finished.catch(() => {});
      target.style.visibility = '';
      place?.removeAttribute('data-landing');
      gone();
    },
  };
}

const Preview = ({ widget, family }) =>
  family ? (
    <span className="ph-widget" data-kind={widget.kind} data-family={family} aria-hidden="true">
      <Face key={widget.kind + family} kind={widget.kind} family={family} sample />
    </span>
  ) : (
    <span className="ph-control-tile" aria-hidden="true">
      <ControlFace widget={widget} />
    </span>
  );

/** All sizes of all widgets of one app, side by side. They tilt as they pass the middle. */
function Detail({ app, slides, start, add, close }) {
  const [at, setAt] = useState(start);
  const strip = useRef(null);
  const { widget, family } = slides[at];
  const full = family && !isHome(family) && roomLeft() < room[family];
  const there = !family && get().controls.includes(widget.kind);
  const tilt = () => {
    const box = strip.current;
    if (!box) return;
    const middle = box.scrollLeft + box.clientWidth / 2;
    let nearest = 0;
    let least = Infinity;
    [...box.children].forEach((slide, i) => {
      const off = (slide.offsetLeft + slide.offsetWidth / 2 - middle) / slide.offsetWidth;
      slide.style.setProperty('--off', Math.max(-1, Math.min(1, off)).toFixed(3));
      if (Math.abs(off) < least) [nearest, least] = [i, Math.abs(off)];
    });
    setAt(nearest);
  };
  const go = (to, behavior = stillness() ? 'instant' : 'smooth') => {
    const slide = strip.current.children[to];
    strip.current.scrollTo({
      left: slide.offsetLeft + slide.offsetWidth / 2 - strip.current.clientWidth / 2,
      behavior,
    });
  };
  useLayoutEffect(() => {
    go(start, 'instant');
    tilt();
  }, []);
  return (
    <div className="ph-detail" style={{ '--app': apps[app].tint }}>
      <header>
        <i>
          <AppIcon id={app} />
        </i>
        <b>{nameOf(app)}</b>
        <button type="button" aria-label="Close" onClick={close}>
          <Symbol name="close" size={26} width={1.8} />
        </button>
      </header>
      <div aria-live="polite">
        <h3>{widget.name}</h3>
        <p>{widget.description}</p>
      </div>
      <div
        ref={strip}
        className="ph-slides"
        tabIndex={0}
        role="group"
        aria-label="Sizes"
        onScroll={tilt}
        onKeyDown={(event) => {
          const by = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
          if (!by || !slides[at + by]) return;
          event.preventDefault();
          go(at + by);
        }}
      >
        {slides.map(({ widget: one, family: size }, i) => (
          <div
            key={one.kind + size}
            data-place={place(size)}
            data-family={size}
            onClick={() => i !== at && go(i)}
          >
            <div>{Math.abs(i - at) < 2 && <Preview widget={one} family={size} />}</div>
          </div>
        ))}
      </div>
      <nav className="ph-slide-dots" aria-label="Widgets">
        {slides.map(({ widget: one, family: size }, i) => (
          <button
            key={i}
            type="button"
            aria-label={`${one.name}, ${size ? families[size].name : 'control'}`}
            aria-current={i === at || undefined}
            onClick={() => go(i)}
          />
        ))}
      </nav>
      <button
        type="button"
        className="ph-add"
        disabled={full || there}
        onClick={() => add(widget.kind, family, strip.current.children[at].querySelector('.ph-widget'))}
      >
        {!full && !there && (
          <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
            <circle cx="10" cy="10" r="9" fill="#fff" />
            <path
              d="M10 5.800v8.400M5.800 10h8.400"
              stroke="var(--app)"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
        )}
        {there
          ? 'In Control Centre already'
          : full
            ? 'The Lock Screen is full'
            : family
              ? 'Add Widget'
              : 'Add Control'}
      </button>
      {app === 'tcger' && <p>Drawn from TCGer’s own Swift code, with sample data.</p>}
    </div>
  );
}

/**
 * `asked`: { place, kind, stack, size }. A place shows only what goes there, and a stack
 * only what has its size.
 */
export function Gallery({ asked = {}, shut, added }) {
  const { widgets, loading, error, again } = useWidgets();
  const [open, choose] = useState(asked.kind && { kind: asked.kind });
  const [text, write] = useState('');
  const leaving = useRef(false);
  const shown = (family) =>
    (!family || families[family]) &&
    (!asked.place || place(family) === asked.place) &&
    (!asked.size || family === asked.size);
  const sizesOf = ({ families: sizes }) => (sizes || [undefined]).filter(shown);
  const wanted = widgets.filter((widget) => sizesOf(widget).length);
  const found = text.trim()
    ? matching(
        wanted.map((widget) => ({
          widget,
          title: widget.name,
          key: plain([widget.name, widget.description, nameOf(widget.app)].join(' ')),
        })),
        text,
        99,
      ).map(({ widget }) => widget)
    : wanted;
  // Controls come after the widgets.
  const groups = Map.groupBy(
    [...found].sort((a, b) => !a.families - !b.families),
    ({ app }) => app,
  );
  // TCGer first: its widgets are the reason for this gallery.
  const order = [...groups.keys()].sort((a, b) => (b === 'tcger') - (a === 'tcger'));
  const chosen = open && widgets.find((widget) => widget.kind === open.kind);
  const slides =
    chosen &&
    wanted
      .filter(({ app }) => app === chosen.app)
      .flatMap((widget) => sizesOf(widget).map((family) => ({ widget, family })));
  return (
    <>
      <Sheet label="Add a Widget" look="list" shut={() => leaving.current || shut()}>
        {(close) => (
          <>
            <label className="ph-gallery-search" data-ios-material="regular">
              <Symbol name="search" size={22} />
              <input
                type="search"
                aria-label="Search Widgets"
                placeholder="Search Widgets"
                value={text}
                onChange={({ target }) => write(target.value)}
              />
            </label>
            <div className="ph-shelves">
              {(error || loading) && !text && (
                <section>
                  <h3>TCGer</h3>
                  <p role="status">{error || 'Reading TCGer’s widgets…'}</p>
                  {error && (
                    <button type="button" className="ph-again" onClick={again}>
                      Try again
                    </button>
                  )}
                </section>
              )}
              {!order.length && !loading && <p role="status">No widget has “{text}”.</p>}
              {order.map((app) => (
                <section key={app}>
                  <h3>
                    <i>
                      <AppIcon id={app} />
                    </i>
                    {nameOf(app)}
                  </h3>
                  {groups.get(app).map((widget) => {
                    const [lead] = sizesOf(widget);
                    return (
                      <button
                        key={widget.kind}
                        type="button"
                        className="ph-shelf"
                        onClick={() => choose({ kind: widget.kind })}
                      >
                        <span className="ph-thumb" data-place={place(lead)}>
                          <Preview widget={widget} family={lead} />
                        </span>
                        <span className="ph-about">
                          <b>{widget.name}</b>
                          {widget.description}
                          <small>
                            {widget.families
                              ? sizesOf(widget)
                                  .map((family) => families[family].name)
                                  .join(', ')
                              : 'Control Centre'}
                          </small>
                        </span>
                      </button>
                    );
                  })}
                </section>
              ))}
            </div>
            {chosen && (
              <Sheet
                key={open.kind}
                label={nameOf(chosen.app)}
                look="one"
                shut={() => (leaving.current ? shut() : choose(undefined))}
              >
                {(back) => (
                  <Detail
                    app={chosen.app}
                    slides={slides}
                    start={Math.max(
                      0,
                      slides.findIndex(({ widget }) => widget === chosen),
                    )}
                    close={back}
                    add={async (kind, family, node) => {
                      const flight = family && isHome(family) && !asked.stack && liftOff(node);
                      await flight?.lifted;
                      leaving.current = true;
                      back();
                      close();
                      added({ place: place(family), kind, family, flight, stack: asked.stack });
                    }}
                  />
                )}
              </Sheet>
            )}
          </>
        )}
      </Sheet>
    </>
  );
}
