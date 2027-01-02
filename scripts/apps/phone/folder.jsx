// A folder on the home screen: its tile with small icons, and the folder when it is open.
// The measures are from iOS 27.2 in the Simulator. See PHONE.md.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { profiles } from '../controls/motion.js';
import { easingOf, stillness } from '../system/sheet.js';
import { useHold } from './hold.js';
import { AppIcon, Symbol } from './icons.jsx';

export const saysFolder = ({ name, folder }) =>
  `${name} folder, ${folder.length} ${folder.length === 1 ? 'app' : 'apps'}`;

export function FolderButton({ item, open, menu, badge, bare, still }) {
  const hold = useHold(still || !menu ? undefined : (node) => menu(item, node));
  return (
    <button
      type="button"
      className="ph-app"
      data-holds={item.folder.join(' ')}
      aria-label={saysFolder(item) + (badge ? `, ${badge} ${badge === 1 ? 'notice' : 'notices'}` : '')}
      {...hold}
      onClick={(event) => hold.held(event) || open(item.id)}
    >
      <span
        className="ph-face ph-folder-face"
        data-appearance="dark"
        data-ios-material="regular"
        data-ios-surface="bare"
      >
        {item.folder.slice(0, 9).map((id) => (
          <i key={id} data-app={id}>
            <AppIcon id={id} />
          </i>
        ))}
      </span>
      {!!badge && <b>{badge}</b>}
      {!bare && <span className="ph-label">{item.name}</span>}
    </button>
  );
}

/**
 * An open folder. It grows out of its tile, which `tile` finds, and goes back into it once
 * it is `gone`. While the home screen is being changed its name is a field.
 */
export function OpenFolder({ item, tile, gone, naming, editing, rename, shut, ended, children }) {
  const box = useRef(null);
  const title = useRef(null);
  const field = useRef(null);
  const [name, setName] = useState(item.name);
  const last = useRef(name);
  last.current = name;
  const keep = () => {
    rename(last.current);
    if (!last.current.trim()) setName(item.name);
  };
  useLayoutEffect(() => {
    const from = tile()?.getBoundingClientRect();
    const to = box.current.getBoundingClientRect();
    const end = { duration: profiles.popover.duration, easing: easingOf(profiles.popover) };
    if (stillness() || !from) return void (gone && ended());
    const small = {
      transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`,
      opacity: 0,
    };
    if (!gone) {
      box.current.animate([small, { opacity: 1, offset: 0.35 }, { transform: 'none' }], end);
      title.current.animate([{ opacity: 0 }, {}], { duration: 260 });
      return;
    }
    const options = { duration: 230, easing: 'cubic-bezier(.3,0,.2,1)', fill: 'forwards' };
    title.current.animate([{}, { opacity: 0 }], { ...options, duration: 120 });
    box.current
      .animate([{ opacity: 1 }, { opacity: 1, offset: 0.55 }, small], options)
      .finished.then(ended, ended);
  }, [gone]);
  useEffect(() => {
    if (gone) return;
    if (naming) {
      field.current?.focus();
      field.current?.select();
      window.appPathKeyboard?.show(field.current);
    } else box.current.parentNode.focus({ preventScroll: true });
  }, []);
  // The name counts as well when the folder closes with the cursor still in it.
  useEffect(() => () => keep(), [editing, gone]);
  return (
    <div
      className="ph-folder"
      role="dialog"
      tabIndex={-1}
      aria-label={item.name}
      data-gone={gone || undefined}
      inert={gone}
      onClick={(event) => !event.target.closest('.ph-folder-box, .ph-folder-name') && shut()}
    >
      <div ref={title} className="ph-folder-name" data-appearance="dark">
        {editing ? (
          <form
            data-ios-material="regular"
            data-ios-surface="bare"
            onSubmit={(event) => {
              event.preventDefault();
              field.current.blur();
            }}
          >
            <input
              ref={field}
              aria-label="Folder Name"
              enterKeyHint="done"
              autoComplete="off"
              maxLength={40}
              value={name}
              onChange={({ target }) => setName(target.value)}
              onFocus={() => window.appPathKeyboard?.show(field.current)}
              onBlur={keep}
            />
            {name && (
              <button
                type="button"
                aria-label="Clear name"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => (setName(''), field.current.focus())}
              >
                <Symbol name="close" size={11} width={2.6} />
              </button>
            )}
          </form>
        ) : (
          <h2>{item.name}</h2>
        )}
      </div>
      <div
        ref={box}
        className="ph-folder-box"
        data-appearance="dark"
        data-ios-material="regular"
        data-ios-surface="bare"
      >
        {children}
      </div>
    </div>
  );
}
