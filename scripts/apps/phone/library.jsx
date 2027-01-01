// The App Library, after the last page of the home screen: every app by its kind, also those
// without an icon, and a list of all of them under its search field. The measures are from
// iOS 27.2 in the Simulator. See WIDGETS.md.
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { profiles } from '../controls/motion.js';
import { easingOf, stillness } from '../system/sheet.js';
import { apps } from './apps.jsx';
import { matching, plain } from './find.js';
import { AppButton } from './home.jsx';
import { AppIcon, Symbol } from './icons.jsx';
import { useHold } from './hold.js';

const all = Object.values(apps).sort((a, b) => a.name.localeCompare(b.name));
const usual = ['pgmaps', 'tcger', 'camera', 'settings'];
/** Four apps to offer: the ones that you are likely to want now, and then the usual ones. */
export const suggested = (likely) => [...new Set([...likely, ...usual])].filter((id) => apps[id]).slice(0, 4);
const groups = [...new Set(all.map(({ group }) => group))].sort();
/** The groups, each with the app first that you are most likely to want. */
const podsOf = (likely) => {
  const at = (id) => (likely.includes(id) ? likely.indexOf(id) : likely.length);
  return groups.map((group) => [
    group,
    all
      .filter((app) => app.group === group)
      .map(({ id }) => id)
      .sort((a, b) => at(a) - at(b)),
  ]);
};
const letters = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ#'];

export function Library({ open, now, style, menuOf, likely, suggests }) {
  const [asked, ask] = useState(false);
  const [text, setText] = useState('');
  const [group, setGroup] = useState(null);
  const field = useRef(null);
  const list = useRef(null);
  const pods = useMemo(() => podsOf(likely), [likely.join()]);
  const found = useMemo(
    () =>
      text.trim()
        ? matching(
            all.map(({ id, name, words }) => ({ id, title: name, key: plain(name + ' ' + words) })),
            text,
            all.length,
          ).map(({ id }) => id)
        : all.map(({ id }) => id),
    [text],
  );
  const leave = () => {
    ask(false);
    setText('');
    field.current.blur();
  };
  // It is as it was when you come back, without its search.
  useEffect(() => {
    if (now) return;
    setGroup(null);
    if (asked) leave();
  }, [now]);
  const start = (id, asks, from) => {
    open(id, asks, from);
    if (asked) leave();
  };
  const icon = (id, bare) => <AppButton key={id} id={id} open={start} menu={menuOf(id)} bare={bare} />;
  const pod = (title, ids) => (
    <section key={title} className="ph-pod" aria-label={title}>
      <div data-ios-material="regular" data-ios-surface="bare">
        {ids.slice(0, ids.length > 4 ? 3 : 4).map((id) => icon(id, true))}
        {ids.length > 4 && (
          <button
            type="button"
            className="ph-pod-more"
            aria-label={`All apps in ${title}`}
            onClick={({ currentTarget }) =>
              setGroup({ title, ids, from: currentTarget.getBoundingClientRect() })
            }
          >
            {ids.slice(3, 7).map((id) => (
              <span key={id} className="ph-face">
                <AppIcon id={id} />
              </span>
            ))}
          </button>
        )}
      </div>
      <span className="ph-label">{title}</span>
    </section>
  );
  const jump = ({ target, clientY, buttons, type }) => {
    if (type === 'pointermove' && !buttons) return;
    const { top, height } = target.closest('.ph-letters').getBoundingClientRect();
    const at = Math.max(0, Math.min(26, Math.floor(((clientY - top) / height) * 27)));
    const next = all.findIndex(({ name }) => name[0].toUpperCase() >= letters[at]);
    list.current.children[at === 26 || next < 0 ? all.length - 1 : next].scrollIntoView({ block: 'start' });
  };
  return (
    <div
      className="ph-applib"
      data-now={now || undefined}
      data-asked={asked || undefined}
      data-open={!!group || undefined}
      role="region"
      aria-label="App Library"
      inert={!now}
      style={style}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !(asked || group)) return;
        event.preventDefault();
        if (asked) leave();
        else setGroup(null);
      }}
    >
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          if (text.trim() && found.length) start(found[0]);
        }}
      >
        <div
          className="ph-applib-field"
          data-appearance="dark"
          data-ios-material="regular"
          data-ios-surface="bare"
        >
          <span aria-hidden="true">
            <Symbol name="search" size={23} width={1.9} />
            {!text && 'App Library'}
          </span>
          <input
            ref={field}
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            aria-label="Search the App Library"
            value={text}
            onChange={({ target }) => setText(target.value)}
            onFocus={() => {
              ask(true);
              // On a computer the page draws the keyboard. A phone brings its own.
              window.appPathKeyboard?.show(field.current);
            }}
          />
          {text && (
            <button
              type="button"
              aria-label="Clear"
              // The field keeps its focus, and with it the keyboard.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => (setText(''), field.current.focus())}
            >
              <Symbol name="close" size={12} width={3} />
            </button>
          )}
        </div>
        <button type="button" className="ph-applib-cancel" inert={!asked} onClick={leave}>
          Cancel
        </button>
      </form>
      <div className="ph-pods" inert={asked || !!group}>
        {suggests && pod('Suggestions', suggested(likely))}
        {pods.map(([title, ids]) => pod(title, ids))}
      </div>
      {asked && (
        // A finger here moves the list, and not the pages.
        <div className="ph-applib-found" onPointerDown={(event) => event.stopPropagation()}>
          <div ref={list} className="ph-applib-list">
            {found.map((id) => (
              <ListRow key={id} id={id} open={start} menu={menuOf(id)} />
            ))}
          </div>
          {!found.length && (
            <div className="ph-applib-none" role="status">
              <Symbol name="search" size={62} width={1.7} />
              <b>No Results for “{text.trim()}”</b>
              Check the spelling or try a new search.
            </div>
          )}
          {!text.trim() && (
            <div className="ph-letters" aria-hidden="true" onPointerDown={jump} onPointerMove={jump}>
              {letters.map((letter) => (
                <span key={letter}>{letter}</span>
              ))}
            </div>
          )}
        </div>
      )}
      {group && <Group {...group} shut={() => setGroup(null)} icon={icon} />}
    </div>
  );
}

function ListRow({ id, open, menu }) {
  const hold = useHold(menu ? (node) => menu(id, node) : undefined);
  return (
    <button
      type="button"
      data-app={id}
      {...hold}
      onClick={(event) =>
        hold.held(event) || open(id, undefined, event.currentTarget.querySelector('.ph-face'))
      }
    >
      <span className="ph-face" aria-hidden="true">
        <AppIcon id={id} />
      </span>
      <span>{apps[id].name}</span>
    </button>
  );
}

/** All apps of one kind, which grow out of the small ones. */
function Group({ title, ids, from, shut, icon }) {
  const box = useRef(null);
  useLayoutEffect(() => {
    box.current.querySelector('button').focus({ preventScroll: true });
    if (stillness()) return;
    const grid = box.current.querySelector('.ph-grid');
    const to = grid.getBoundingClientRect();
    const scale = from.width / to.width;
    const begin = `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${scale})`;
    grid.animate([{ transform: begin, opacity: 0 }, { opacity: 1, offset: 0.4 }, { transform: 'none' }], {
      duration: profiles.popover.duration,
      easing: easingOf(profiles.popover),
    });
  }, []);
  return (
    <div
      ref={box}
      className="ph-pod-open"
      role="dialog"
      aria-label={title}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => !event.target.closest('button') && shut()}
    >
      <h2>{title}</h2>
      <div className="ph-grid">
        {[...ids]
          .sort((a, b) => apps[a].name.localeCompare(apps[b].name))
          .map((id) => (
            <div key={id} className="ph-place">
              {icon(id)}
            </div>
          ))}
      </div>
    </div>
  );
}
