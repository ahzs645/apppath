// Customize and Edit Pages, from the brush of the home screen.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { stillness } from '../system/sheet.js';
import { Symbol } from './icons.jsx';
import { Sign } from './menu.jsx';
import { set, useStore } from './state.js';
import { caseColours } from './options.js';
import { lookOfHex } from './wallpaper.jsx';

const modes = {
  dark: [
    ['always', 'Always'],
    ['auto', 'Auto'],
  ],
  clear: [
    ['light', 'Light'],
    ['dark', 'Dark'],
    ['auto', 'Auto'],
  ],
};
modes.tinted = modes.clear;
/** What the home screen draws: a style, and whether its glass is the dark one. */
export function skinOf({ style, mode }, dark) {
  if (style === 'default') return {};
  if (style === 'dark') return mode === 'auto' && !dark ? {} : { skin: 'dark', dark: true };
  return { skin: style, dark: mode === 'auto' ? dark : mode === 'dark' };
}
const styles = [
  ['default', 'Default'],
  ['dark', 'Dark'],
  ['clear', 'Clear'],
  ['tinted', 'Tinted'],
];

export function Customize({ shut }) {
  const { look, dim, large, case: shell } = useStore();
  const [gone, setGone] = useState(false);
  const box = useRef(null);
  const close = () => {
    if (gone) return;
    setGone(true);
    setTimeout(shut, stillness() ? 0 : 260);
  };
  useEffect(() => box.current.focus({ preventScroll: true }), []);
  const put = (next) => set((state) => ({ look: { ...state.look, ...next } }));
  const slider = (key, title, most) => (
    <input
      type="range"
      aria-label={title}
      data-key={key}
      min="0"
      max={most}
      value={look[key]}
      style={{ '--hue': look.hue, '--strength': look.strength + '%' }}
      onChange={({ target }) => put({ [key]: Number(target.value), from: undefined })}
    />
  );
  return (
    <div
      className="ph-over ph-look"
      data-gone={gone || undefined}
      inert={gone}
      onClick={(event) => event.target === event.currentTarget && close()}
      onKeyDown={(event) => event.key === 'Escape' && (event.preventDefault(), close())}
    >
      <div
        ref={box}
        className="ph-look-panel"
        role="dialog"
        aria-label="Customize"
        tabIndex={-1}
        data-appearance="dark"
        data-ios-material="regular"
        data-ios-surface="bare"
      >
        <header>
          <button
            type="button"
            aria-label="Dim wallpaper"
            aria-pressed={dim}
            onClick={() => set({ dim: !dim })}
          >
            <Symbol name="sun" size={20} />
          </button>
          <h2>Customize</h2>
          <button
            type="button"
            aria-label="Large app icons"
            aria-pressed={large}
            onClick={() => set({ large: !large })}
          >
            <Symbol name="apps" size={20} />
          </button>
        </header>
        <div className="ph-look-styles" role="radiogroup" aria-label="Icons and widgets">
          {styles.map(([id, title]) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={look.style === id}
              data-style={id}
              onClick={() => put({ style: id, mode: id === 'dark' ? 'always' : 'light' })}
            >
              <i style={{ '--hue': look.hue, '--strength': look.strength + '%' }}>
                <svg viewBox="0 0 62 62" aria-hidden="true">
                  <path d="M31 0v62M0 31h62M0 0l62 62M62 0 0 62M9 9h44v44H9Z" />
                  <circle cx="31" cy="31" r="22" />
                  <circle cx="31" cy="31" r="12" />
                </svg>
              </i>
              <span>{title}</span>
            </button>
          ))}
        </div>
        {look.style === 'tinted' && (
          <div className="ph-look-colour">
            {slider('hue', 'Colour', 360)}
            {slider('strength', 'Strength', 100)}
            <div className="ph-look-from">
              <button
                type="button"
                aria-label="Use case colour"
                aria-pressed={look.from === 'case'}
                style={{ '--from': caseColours[shell] }}
                onClick={() => put({ from: 'case' })}
              >
                <i>
                  <svg viewBox="0 0 28 28" width="28" height="28" aria-hidden="true">
                    <path
                      fill="currentColor"
                      fillRule="evenodd"
                      d="M10.800 5.500h6.400q2.300 0 2.300 2.300v12.400q0 2.300-2.300 2.300h-6.400q-2.300 0-2.300-2.300V7.800q0-2.300 2.300-2.300Zm.200 1.700q-.900 0-.900.900v2.200q0 .900.900.900h2.200q.900 0 .900-.900V8.100q0-.900-.900-.900Z"
                    />
                  </svg>
                </i>
              </button>
              <button
                type="button"
                aria-label="Use wallpaper colour"
                aria-pressed={look.from === 'wallpaper'}
                onClick={() => put({ from: 'wallpaper' })}
              >
                <i>
                  <Sign name="wallpaper" />
                </i>
              </button>
              {window.EyeDropper && (
                <button
                  type="button"
                  aria-label="Use eyedropper"
                  aria-pressed={look.from === 'pipette'}
                  onClick={() =>
                    new window.EyeDropper().open().then(
                      ({ sRGBHex }) => put({ ...lookOfHex(sRGBHex), from: 'pipette' }),
                      () => {},
                    )
                  }
                >
                  <i>
                    <Symbol name="pipette" size={22} width={1.8} />
                  </i>
                </button>
              )}
            </div>
          </div>
        )}
        {modes[look.style] && (
          <div className="ph-look-modes" role="radiogroup" aria-label="When">
            {modes[look.style].map(([id, title]) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={look.mode === id}
                onClick={() => put({ mode: id })}
              >
                {title}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** Edit Pages. A page without its tick keeps its things, and is not on the home screen. */
export function EditPages({ pages, hidden, draw, hide, shut }) {
  const box = useRef(null);
  const [gone, setGone] = useState(false);
  const close = () => {
    if (gone) return;
    setGone(true);
    setTimeout(shut, stillness() ? 0 : 220);
  };
  useLayoutEffect(() => box.current.focus({ preventScroll: true }), []);
  const all = [...pages.map((list) => [list, true]), ...hidden.map((list) => [list, false])];
  return (
    <div
      ref={box}
      className="ph-over ph-page-list"
      role="dialog"
      aria-modal="true"
      aria-label="Edit Pages"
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
          aria-label="Done"
          onClick={close}
        >
          <Symbol name="done" size={20} width={2.6} />
        </button>
      </div>
      <div className="ph-page-cards">
        {all.map(([list, on], at) => (
          <div key={list[0]?.item.id || at} className="ph-page-card" data-on={on || undefined}>
            <div inert>
              <div className="ph-grid">{draw(list)}</div>
            </div>
            <button
              type="button"
              role="checkbox"
              aria-checked={on}
              aria-label={`Show page ${at + 1}`}
              // One page has to stay.
              disabled={on && pages.length === 1}
              onClick={() => hide(list, on)}
            >
              {on && <Symbol name="done" size={20} width={2.6} />}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
