// The search of the home screen: apps, settings, notes, and every screen of PGMaps
// and TCGer that the viewer lists.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { apps } from './apps.jsx';
import { pages } from './apps/settings.jsx';
import { matching, plain } from './find.js';
import { AppButton } from './home.jsx';
import { AppIcon, Symbol } from './icons.jsx';
import { suggested } from './library.jsx';
import { HoldMenu } from './menu.jsx';
import { likelyOnes } from './smart.js';
import { set, useStore } from './state.js';
import { phone } from './link.js';

let views;
const loadViews = () =>
  (views ||= fetch('../views/catalogue.json')
    .then((response) => response.json())
    .then((rows) =>
      rows
        .filter(({ app, id }) => ['PGMaps', 'TCGer'].includes(app) && !id.startsWith('instant-'))
        .map((row) => ({ ...row, key: plain([row.title, row.group, row.story].filter(Boolean).join(' ')) })),
    )
    .catch(() => {
      views = undefined;
      return [];
    }));

export function Search({ close, box }) {
  const [text, setText] = useState('');
  const [screens, setScreens] = useState([]);
  const field = useRef(null);
  const { notes, suggest, screens: deep, removed, learn, uses } = useStore();
  const [offer] = useState(() => suggested(learn ? likelyOnes(uses, Date.now()) : []));
  const [menu, setMenu] = useState(null);
  useEffect(() => {
    field.current.focus({ preventScroll: true });
    // On a computer the page draws the keyboard. A phone brings its own.
    window.appPathKeyboard?.show(field.current);
    if (deep) loadViews().then(setScreens);
  }, []);
  const found = useMemo(() => {
    const rows = (list) => list.map((row) => ({ ...row, key: plain(row.key) }));
    return {
      apps: matching(
        rows(
          Object.values(apps).map(({ id, name, words }) => ({ id, title: name, key: name + ' ' + words })),
        ),
        text,
        4,
      ),
      settings: matching(
        rows(
          Object.entries(pages).map(([id, { title, words, icon, colour }]) => ({
            id,
            title,
            icon,
            colour,
            key: title + ' ' + words,
          })),
        ),
        text,
        3,
      ),
      notes: matching(
        rows(
          notes.map(({ id, text: note }) => ({
            id,
            title: note.trim().split('\n')[0] || 'New Note',
            key: note,
          })),
        ),
        text,
        3,
      ),
      screens: matching(screens, text, 8),
    };
  }, [text, screens, notes]);
  const go = (id, asked) => {
    close();
    phone.open(id, asked);
  };
  const first = () => {
    const {
      apps: [app],
      settings: [setting],
      screens: [screen],
    } = found;
    if (app) go(app.id);
    else if (setting) go('settings', { page: setting.id });
    else if (screen) go(screen.app.toLowerCase(), { url: screen.url });
  };
  const nothing = text && Object.values(found).every((rows) => !rows.length);
  return (
    <div
      ref={box}
      className="ph-search"
      role="dialog"
      aria-label="Search"
      onKeyDown={({ key }) => key === 'Escape' && close()}
      onClick={(event) => event.target === event.currentTarget && close()}
    >
      <div className="ph-found" onClick={(event) => event.target === event.currentTarget && close()}>
        {((!text && suggest) || !!found.apps.length) && (
          <section>
            <h2>{text ? 'Apps' : 'Suggestions'}</h2>
            <div className="ph-found-apps">
              {(text ? found.apps.map(({ id }) => id) : offer).map((id) => (
                <AppButton
                  key={id}
                  id={id}
                  open={() => go(id)}
                  menu={
                    removed.includes(id) &&
                    ((app, node) =>
                      setMenu({
                        node,
                        name: apps[app].name,
                        items: [
                          [
                            'Add to Home Screen',
                            () => set((state) => ({ removed: state.removed.filter((one) => one !== app) })),
                            { sign: 'addHome' },
                          ],
                        ],
                      }))
                  }
                />
              ))}
            </div>
          </section>
        )}
        {!!found.settings.length && (
          <section>
            <h2>Settings</h2>
            {found.settings.map(({ id, title, icon, colour }) => (
              <button type="button" key={id} onClick={() => go('settings', { page: id })}>
                <i style={{ background: colour }}>
                  <Symbol name={icon} size={18} />
                </i>
                {title}
              </button>
            ))}
          </section>
        )}
        {!!found.notes.length && (
          <section>
            <h2>Notes</h2>
            {found.notes.map(({ id, title }) => (
              <button type="button" key={id} onClick={() => go('notes', { note: id })}>
                <i>
                  <AppIcon id="notes" />
                </i>
                {title}
              </button>
            ))}
          </section>
        )}
        {!!found.screens.length && (
          <section>
            <h2>Screens</h2>
            {found.screens.map(({ id, title, app, group, story, url }) => (
              <button type="button" key={id} onClick={() => go(app.toLowerCase(), { url })}>
                <i>
                  <AppIcon id={app.toLowerCase()} />
                </i>
                <span>
                  {title}
                  <small>{story || group}</small>
                </span>
              </button>
            ))}
          </section>
        )}
        {nothing && <p role="status">Nothing on this phone has “{text}”.</p>}
      </div>
      <form
        className="ph-field"
        data-appearance="dark"
        data-ios-material="regular"
        onSubmit={(event) => {
          event.preventDefault();
          first();
        }}
      >
        <Symbol name="search" size={20} />
        <input
          ref={field}
          type="search"
          enterKeyHint="search"
          aria-label="Search the phone"
          placeholder="Search"
          value={text}
          onChange={({ target }) => setText(target.value)}
        />
        <button type="button" aria-label="Close search" onClick={close}>
          <Symbol name="close" size={18} />
        </button>
      </form>
      {menu && <HoldMenu {...menu} close={() => setMenu(null)} />}
    </div>
  );
}
