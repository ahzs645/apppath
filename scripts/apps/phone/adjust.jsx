// Edit Widget: the widget turns over, and its choices are on the back.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { spring, settlingTime } from '../controls/springs.js';
import { easingOf, stillness } from '../system/sheet.js';
import { nameOf } from './apps.jsx';
import { AppIcon, Symbol } from './icons.jsx';
import { changedWidget, widgetsIn } from './items.js';
import { Switch } from './kit.jsx';
import { get, set, useStore } from './state.js';
import { widgetOf } from './widgets.jsx';

// iOS 27.2 turns it in a little under half a second, and the card does not overshoot.
const over = spring({ response: 0.42, dampingFraction: 0.95 });
const turning = { duration: settlingTime(over, 0.005), ...over };

/** What was chosen for a widget, in the home screen, a stack or the lock screen. */
const findWidget = ({ home, lockWidgets }, id) =>
  [...home.flatMap(widgetsIn), ...lockWidgets].find((one) => one.id === id);
const putChosen = (id, chosen) =>
  set(({ home, lockWidgets }) => ({
    home: changedWidget(home, id, { chosen }),
    lockWidgets: changedWidget(lockWidgets, id, { chosen }),
  }));

const isSwitch = (rows) => rows?.length === 2 && rows.every(([value]) => /^(true|false)$/.test(value));

/** `node` is what shows the widget now. The card grows out of it. */
export function Adjust({ id, node, shut }) {
  const store = useStore();
  const item = findWidget(store, id);
  const [widget] = useState(() => widgetOf(item.kind));
  const [lists, read] = useState({});
  const [asking, ask] = useState(null);
  const layer = useRef(null);
  const card = useRef(null);
  const front = useRef(null);
  const ended = useRef(false);
  const chosen = item?.chosen || {};
  useEffect(() => {
    for (const { name, choices } of widget.parameters)
      Promise.resolve(choices(get())).then(
        (rows) => read((old) => ({ ...old, [name]: rows })),
        (error) => read((old) => ({ ...old, [name]: error.message })),
      );
  }, []);
  const choose = (name, value) => putChosen(id, { ...(findWidget(get(), id)?.chosen || {}), [name]: value });

  // From the widget's place, seen from the front, to the middle, seen from behind.
  const from = () => {
    const [a, b] = [node.getBoundingClientRect(), card.current.parentNode.getBoundingClientRect()];
    const move = [a.left + a.width / 2 - b.left - b.width / 2, a.top + a.height / 2 - b.top - b.height / 2];
    return `translate(${move[0]}px, ${move[1]}px) rotateY(0deg) scale(${a.width / b.width}, ${a.height / b.height})`;
  };
  const turn = (frames, options) =>
    card.current.animate(frames, {
      duration: turning.duration,
      easing: easingOf(turning),
      fill: 'both',
      ...options,
    });
  const there = 'translate(0px, 0px) rotateY(180deg) scale(1, 1)';
  useLayoutEffect(() => {
    card.current.querySelector('[data-back]').focus({ preventScroll: true });
    if (!node?.isConnected || stillness()) return;
    const { offsetWidth: width, offsetHeight: height } = node;
    const face = node.cloneNode(true);
    const { offsetWidth: size } = card.current;
    Object.assign(front.current.style, { width: width + 'px', height: height + 'px' });
    front.current.style.transform = `scale(${size / width}, ${size / height})`;
    face.style.visibility = '';
    front.current.replaceChildren(face);
    node.style.visibility = 'hidden';
    turn([{ transform: from() }, { transform: there }]);
    layer.current.animate([{ '--over': 0 }, { '--over': 1 }], { duration: 300 });
    return () => (node.style.visibility = '');
  }, []);
  const close = () => {
    if (ended.current) return;
    ended.current = true;
    layer.current.inert = true;
    layer.current.dataset.gone = '';
    if (!node?.isConnected || stillness()) return shut();
    turn([{ transform: there }, { transform: from() }], { duration: turning.duration * 0.85 }).finished.then(
      shut,
      shut,
    );
  };
  const valueOf = ({ name, usual }) => chosen[name] ?? usual ?? '';
  const wordsOf = (parameter) => {
    const rows = lists[parameter.name];
    if (!Array.isArray(rows)) return rows || 'Reading the choices…';
    return rows.find(([value]) => value === valueOf(parameter))?.[1] || rows[0]?.[1] || '';
  };
  return (
    <div
      ref={layer}
      className="ph-over ph-adjust"
      role="dialog"
      aria-modal="true"
      aria-label={widget.name}
      onClick={(event) => event.target === event.currentTarget && (asking ? ask(null) : close())}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        if (asking) ask(null);
        else close();
      }}
    >
      <div className="ph-turn">
        <div ref={card} className="ph-card" style={{ transform: there }}>
          <div className="ph-card-front" aria-hidden="true">
            <div ref={front} inert />
          </div>
          <div className="ph-card-back" data-back tabIndex={-1}>
            <header>
              <i>
                <AppIcon id={widget.app} />
              </i>
              <span>
                <b>{widget.name}</b>
                {nameOf(widget.app)}
              </span>
            </header>
            <p>{widget.description}</p>
            <div className="ph-card-rows">
              {widget.parameters.map((parameter) => {
                const { name, title } = parameter;
                const rows = lists[name];
                if (isSwitch(rows))
                  return (
                    <Switch
                      key={name}
                      title={title}
                      value={valueOf(parameter) === 'true'}
                      set={(on) => choose(name, String(on))}
                    />
                  );
                return (
                  <button
                    key={name}
                    type="button"
                    className="ph-card-row"
                    aria-haspopup="listbox"
                    aria-expanded={asking === name}
                    disabled={!Array.isArray(rows)}
                    onClick={() => ask(asking === name ? null : name)}
                  >
                    {title}
                    <span>{wordsOf(parameter)}</span>
                  </button>
                );
              })}
            </div>
            {asking && (
              <div
                className="ph-card-list"
                role="listbox"
                aria-label={widget.parameters.find(({ name }) => name === asking).title}
                data-ios-material="regular"
              >
                {lists[asking].map(([value, words]) => {
                  const on = value === valueOf(widget.parameters.find(({ name }) => name === asking));
                  return (
                    <button
                      key={value}
                      type="button"
                      role="option"
                      aria-selected={on}
                      onClick={() => {
                        choose(asking, value);
                        ask(null);
                      }}
                    >
                      <i>{on && <Symbol name="done" size={18} width={2.6} />}</i>
                      {words}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
