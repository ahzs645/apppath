// The menu that a long touch shows: what you hold lifts, the rest darkens, and the rows
// grow out of it. The sizes are next to your finger and what removes it is farthest away.
// The measures are from iOS 27.2 in the Simulator. See WIDGETS.md.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { profiles } from '../controls/motion.js';
import { easingOf, stillness } from '../system/sheet.js';

const row = 42;
const gap = 16.5;
// The signs of the rows, drawn for AppPath in the manner of the system's.
const box = (width, height, lines) => (
  <>
    <rect x={14 - width / 2} y={14 - height / 2} width={width} height={height} rx="3.800" />
    <rect
      x={16.6 - width / 2}
      y={16.6 - height / 2}
      width="5"
      height="4.400"
      rx="1.400"
      fill="currentColor"
      stroke="none"
    />
    {lines.map(([y, short]) => (
      <path key={y} d={`M${17.2 - width / 2} ${y}H${10.8 + width / 2 - (short || 0)}`} strokeWidth="1.250" />
    ))}
  </>
);
const signs = {
  app: (
    <>
      <rect x="5.800" y="5.800" width="7" height="7" rx="2" fill="currentColor" />
      <rect x="15.200" y="5.800" width="7" height="7" rx="2" />
      <rect x="5.800" y="15.200" width="7" height="7" rx="2" />
      <rect x="15.200" y="15.200" width="7" height="7" rx="2" />
    </>
  ),
  systemSmall: box(16.6, 16.6, [[18.8]]),
  systemMedium: box(27, 16.6, [[18.8]]),
  systemLarge: box(22.4, 21, [[16.3], [18.8], [21.2, 7]]),
  systemExtraLargePortrait: box(20.4, 24.4, [[17.6], [20.1], [22.6, 6]]),
  accessoryCircular: <circle cx="14" cy="14" r="8.500" />,
  accessoryRectangular: box(27, 13, [[16.8]]),
  accessoryInline: <path d="M4 14h20" />,
  remove: (
    <>
      <circle cx="14" cy="14" r="8" />
      <path d="M10.200 14h7.600" />
    </>
  ),
  info: (
    <>
      <circle cx="14" cy="14" r="8" />
      <path d="M12.400 12.800h1.800v4.600m-2 0h4" strokeWidth="1.300" />
      <circle cx="13.900" cy="10.200" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  stack: (
    <>
      <rect x="6" y="11" width="16" height="12" rx="2.600" />
      <path d="M8 8.200h12M10 5.600h8" />
    </>
  ),
  home: (
    <>
      <rect x="9" y="5.800" width="10" height="16.400" rx="2.200" />
      <path
        d="M11.400 9h.01M14 9h.01M16.600 9h.01M11.400 11.600h.01M14 11.600h.01M16.600 11.600h.01M11.400 14.200h.01M14 14.200h.01M11.400 19.300h.01M14 19.300h.01M16.600 19.300h.01"
        strokeWidth="1.700"
      />
    </>
  ),
  addWidget: (
    <>
      <path d="M15 6.500H8.400A2.400 2.400 0 0 0 6 8.900v10.700A2.400 2.400 0 0 0 8.400 22h10.700a2.400 2.400 0 0 0 2.400-2.400V13M9 19h9.500" />
      <path d="M18 6.500h6M21 3.500v6" />
      <rect x="8.800" y="9.300" width="5" height="4.400" rx="1.300" fill="currentColor" stroke="none" />
    </>
  ),
  customize: (
    <>
      <path d="M11 22h7a2.200 2.200 0 0 0 2.200-2.200V8a2.200 2.200 0 0 0-2.200-2.200h-5.600A2.200 2.200 0 0 0 10.200 8v5" />
      <path d="M13.200 9.200h.01M16.600 9.200h.01M16.600 12.400h.01" strokeWidth="1.700" />
      <path d="m15.500 13.500-5.700 5.700m-1 .700q-1.800 0-1.800 1.400T5.600 23q3.800.600 4.400-1.900Z" />
    </>
  ),
  wallpaper: (
    <>
      {[0, 60, 120, 180, 240, 300].map((turn) => (
        <ellipse key={turn} cx="14" cy="9" rx="2.700" ry="3.600" transform={`rotate(${turn} 14 14)`} />
      ))}
      <circle cx="14" cy="14" r="1.700" />
    </>
  ),
  pages: (
    <>
      <path d="M9.500 21H8.200A2.200 2.200 0 0 1 6 18.800V8a2.200 2.200 0 0 1 2.200-2.200h5.600A2.200 2.200 0 0 1 16 7.600" />
      <rect x="11.500" y="9.500" width="10" height="13" rx="2.200" />
      <path d="M14.300 12.700h.01M18.600 12.700h.01M14.300 15.800h.01" strokeWidth="1.700" />
    </>
  ),
  addHome: (
    <>
      <rect x="6.500" y="6.500" width="15" height="15" rx="4" />
      <path d="M14 10.700v6.600M10.700 14h6.600" />
    </>
  ),
  add: <path d="M14 7v14M7 14h14" />,
  search: (
    <path d="M12.700 6.500a6.200 6.200 0 1 0 0 12.400 6.200 6.200 0 0 0 0-12.400Zm4.600 10.800 4.700 4.700" />
  ),
  camera: (
    <>
      <path d="M5.500 11q0-2 2-2h2.300L11.300 7h5.400l1.500 2h2.300q2 0 2 2v7.500q0 2-2 2h-13q-2 0-2-2Z" />
      <circle cx="14" cy="14.500" r="3.400" />
    </>
  ),
  picture: <path d="M6 8h16v12H6Zm0 9 4.500-4 3.500 3.300 2.800-2.500L22 17.500M17.500 11.200h.100" />,
  clock: (
    <>
      <circle cx="14" cy="14" r="8" />
      <path d="M14 9.300V14l3 1.800" />
    </>
  ),
  timer: (
    <>
      <circle cx="14" cy="15" r="7" />
      <path d="M14 11.500V15M12 5.500h4" />
    </>
  ),
  split: (
    <>
      <rect x="4" y="7" width="20" height="14" rx="3.200" />
      <path d="M14 7v14" />
      <rect x="6.300" y="9.300" width="5.400" height="9.400" rx="1.300" fill="currentColor" stroke="none" />
    </>
  ),
  pencil: <path d="m8 20 1-3.800L18.600 6.600l2.800 2.800L11.800 19 8 20Zm8.600-11.400 2.800 2.800" />,
  write: (
    <path d="M20 14v5.500q0 1.500-1.500 1.500h-10Q7 21 7 19.500v-10Q7 8 8.500 8H14M12 16l.800-3L20 5.800l2.200 2.200-7.200 7.200Z" />
  ),
  sun: (
    <path d="M14 10.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7ZM14 5.500v1.700m0 13.600v1.700M5.500 14h1.700m13.600 0h1.700M8 8l1.200 1.200m9.600 9.600L20 20M20 8l-1.200 1.200m-9.600 9.600L8 20" />
  ),
  place: <path d="M21 7 7 13l6.200 1.800L15 21Z" />,
};
export const Sign = ({ name, size = 28 }) => (
  <svg
    className="ph-sign"
    viewBox="0 0 28 28"
    width={size}
    height={size}
    fill="none"
    stroke="currentColor"
    strokeWidth="1.450"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {signs[name]}
  </svg>
);

const safeTop = () =>
  parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ap-top')) || 20;
/** Where the thing and its menu go, so that both are on the screen. */
function placed(face, tall) {
  const { left, top, width, height } = face;
  const [wide, high] = [innerWidth, innerHeight];
  const [ceiling, floor] = [Math.max(14, safeTop()), high - 34];
  const fits = Math.min(1.15, (wide - 28) / width);
  const scale = Math.max(0.4, Math.min(fits, (floor - ceiling - tall - gap) / height));
  const [w, h] = [width * scale, height * scale];
  const middle = [left + width / 2, top + height / 2];
  let y = middle[1] - h / 2;
  const [over, under] = [y - gap - ceiling, floor - (y + h + gap)];
  const below = under >= tall ? middle[1] < high * 0.58 || over < tall : over < tall && under > over;
  y = below ? Math.min(y, floor - tall - gap - h) : Math.max(y, ceiling + tall + gap);
  y = Math.max(ceiling - 2, Math.min(y, floor - h));
  const x = Math.max(14, Math.min(wide - 14 - w, middle[0] - w / 2));
  const atRight = x + 250 > wide - 14;
  return {
    face: { left, top, width, height },
    move: `translate(${x + w / 2 - middle[0]}px, ${y + h / 2 - middle[1]}px) scale(${scale})`,
    below,
    menu: {
      ...(atRight ? { right: wide - x - w } : { left: x }),
      ...(below ? { top: y + h + gap } : { bottom: high - y + gap }),
      transformOrigin: `${atRight ? 'right' : 'left'} ${below ? 'top' : 'bottom'}`,
    },
  };
}

/**
 * The menu of what `node` shows. An item is [title, act, { sign, danger }], the nearest to
 * the finger first. `sizes` are [family, name, act, chosen], in one row. Without a node
 * it is a menu under a button, at `at`.
 */
export function HoldMenu({ node, name, items, sizes: given = [], close, at }) {
  // One size is no choice.
  const sizes = given.length > 1 ? given : [];
  const face = node?.querySelector('.ph-face') || node;
  const [place] = useState(() => {
    const tall = 20 + items.length * row + (sizes.length ? 54 : 0);
    return face ? placed(face.getBoundingClientRect(), tall) : { menu: at, below: true };
  });
  const [gone, setGone] = useState(false);
  const layer = useRef(null);
  const menu = useRef(null);
  const copy = useRef(null);
  const ended = useRef(false);

  useLayoutEffect(() => {
    if (face) {
      const twin = face.cloneNode(true);
      twin.inert = true;
      copy.current.append(twin);
      face.style.visibility = 'hidden';
    }
    menu.current.focus({ preventScroll: true });
    if (!stillness()) {
      const { duration } = profiles.popover;
      const easing = easingOf(profiles.popover);
      copy.current?.animate([{ transform: 'none' }, {}], { duration, easing });
      menu.current.animate([{ scale: '.25', filter: 'blur(8px)' }, { filter: 'blur(0)' }], {
        duration,
        easing,
      });
      menu.current.animate([{ opacity: 0 }, {}], { duration: 120 });
    }
    return () => face && (face.style.visibility = '');
  }, []);
  /** What was chosen happens at once, while the menu goes back into its thing. */
  const shut = (act, stays = true) => {
    if (ended.current) return;
    ended.current = true;
    setGone(true);
    if (!stays && face) {
      face.style.visibility = '';
      copy.current.style.visibility = 'hidden';
    }
    act?.();
    if (stillness()) return close();
    const options = { duration: 210, easing: 'cubic-bezier(.3,0,.2,1)', fill: 'forwards' };
    copy.current?.animate([{}, { transform: 'none' }], options);
    menu.current.animate([{}, { scale: '.25', opacity: 0, filter: 'blur(8px)' }], options);
    layer.current.animate([{}, { backgroundColor: 'rgb(0 0 0 / 0%)' }], options).finished.then(close, close);
  };
  const keys = (event) => {
    const { key } = event;
    if (key === 'Escape') return (event.preventDefault(), event.stopPropagation(), shut());
    const by = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1, Tab: event.shiftKey ? -1 : 1 }[key];
    if (!by) return;
    event.preventDefault();
    event.stopPropagation();
    const all = [...menu.current.querySelectorAll('button')];
    const from = all.indexOf(document.activeElement);
    all.at(from < 0 ? (by > 0 ? 0 : -1) : (from + by) % all.length).focus();
  };
  useEffect(() => {
    // The one who closes it from outside, such as a finger that begins to drag.
    layer.current.shut = shut;
  });

  const rows = items.map(([title, act, { sign, danger } = {}]) => (
    <button key={title} type="button" role="menuitem" data-danger={danger} onClick={() => shut(act)}>
      <i>{sign && <Sign name={sign} />}</i>
      {title}
    </button>
  ));
  const line = !!sizes.length && (
    <div key="sizes" className="ph-menu-sizes" role="group" aria-label="Size">
      {sizes.map(([family, title, act, on]) => (
        <button
          key={family}
          type="button"
          role="menuitemradio"
          aria-checked={on}
          aria-label={title}
          onClick={() => (on ? shut() : shut(act, false))}
        >
          <Sign name={family} />
        </button>
      ))}
    </div>
  );
  const all = [line, ...rows].filter(Boolean);
  return (
    <div
      ref={layer}
      className="ph-menu-layer"
      data-plain={!face || undefined}
      aria-hidden={gone || undefined}
      inert={gone}
      // Not as soon as the finger is down: its click would press what lies under the menu.
      onClick={(event) => event.target === event.currentTarget && shut()}
      onContextMenu={(event) => event.preventDefault()}
      onKeyDown={keys}
    >
      {face && (
        <div
          ref={copy}
          className="ph-lifted"
          style={{ ...place.face, transform: place.move, borderRadius: getComputedStyle(face).borderRadius }}
          aria-hidden="true"
        />
      )}
      <div
        ref={menu}
        className="ph-menu"
        role="menu"
        tabIndex={-1}
        aria-label={name}
        data-ios-material="regular"
        data-ios-surface="bare"
        data-up={!place.below || undefined}
        style={place.menu}
      >
        {place.below ? all : all.reverse()}
      </div>
    </div>
  );
}
