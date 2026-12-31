import React, { useEffect, useRef, useState } from 'react';
import { presentAlert } from '../controls/alert.js';
import { photoURL } from '../system/photos.js';
import { apps, dockApps, homeApps } from './apps.jsx';
import { usePhotos } from './apps/photos.jsx';
import { AppIcon, Symbol } from './icons.jsx';
import { useNow } from './kit.jsx';
import { phone } from './link.js';
import { get, useStore } from './state.js';

/** The hands of a clock at this time, in degrees. */
export const hands = (now) => ({
  hour: (now.getHours() % 12) * 30 + now.getMinutes() / 2,
  minute: now.getMinutes() * 6 + now.getSeconds() / 10,
  second: now.getSeconds() * 6,
});
function ClockWidget() {
  const { hour, minute, second } = hands(useNow());
  return (
    <button
      type="button"
      className="ph-widget ph-clock"
      aria-label="Clock"
      onClick={(event) => phone.open('clock', {}, event.currentTarget)}
    >
      <svg viewBox="0 0 100 100" aria-hidden="true">
        {Array.from({ length: 12 }, (_, i) => {
          const turn = ((i + 1) * Math.PI) / 6;
          return (
            <text key={i} x={50 + 36 * Math.sin(turn)} y={50 - 36 * Math.cos(turn) + 3.6}>
              {i + 1}
            </text>
          );
        })}
        <path d="M50 50V29" strokeWidth="4.500" transform={`rotate(${hour} 50 50)`} />
        <path d="M50 50V16" strokeWidth="3" transform={`rotate(${minute} 50 50)`} />
        <path className="ph-second" d="M50 58V14" strokeWidth="1.200" transform={`rotate(${second} 50 50)`} />
        <circle cx="50" cy="50" r="2.600" />
      </svg>
    </button>
  );
}
function PhotoWidget() {
  const [photo] = usePhotos().filter(({ kind }) => kind === 'image');
  return (
    <button
      type="button"
      className="ph-widget"
      aria-label="The newest photo"
      onClick={(event) => phone.open('photos', { newest: true }, event.currentTarget)}
    >
      {photo && <img src={photoURL(photo)} alt="" />}
    </button>
  );
}

export function AppButton({ id, open, menu, badge, bare }) {
  const timer = useRef(0);
  const from = useRef(null);
  const held = useRef(false);
  const { name } = apps[id];
  const stop = () => clearTimeout(timer.current);
  return (
    <button
      type="button"
      className="ph-app"
      data-app={id}
      aria-label={badge ? `${name}, ${badge} ${badge === 1 ? 'notice' : 'notices'}` : name}
      onPointerDown={(event) => {
        held.current = false;
        from.current = [event.clientX, event.clientY];
        const node = event.currentTarget;
        stop();
        timer.current = setTimeout(() => {
          held.current = true;
          menu?.(id, node);
        }, get().hold);
      }}
      onPointerMove={(event) => {
        if (from.current && Math.hypot(event.clientX - from.current[0], event.clientY - from.current[1]) > 8)
          stop();
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onContextMenu={(event) => {
        event.preventDefault();
        stop();
        held.current = true;
        menu?.(id, event.currentTarget);
      }}
      onClick={(event) => {
        if (held.current && event.detail) return;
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

// What holding an icon offers.
const quick = {
  camera: [['Take Photo', () => phone.open('camera')]],
  clock: [
    ['Start Stopwatch', () => phone.open('clock', { tab: 'stopwatch' })],
    ['Set Timer', () => phone.open('clock', { tab: 'timer' })],
  ],
  photos: [['Newest Photo', () => phone.open('photos', { newest: true })]],
  settings: [
    ['Display', () => phone.open('settings', { page: 'display' })],
    ['Location', () => phone.open('settings', { page: 'location' })],
  ],
};
function QuickMenu({ id, node, close, running }) {
  const { left, top, bottom, width } = node.querySelector('.ph-face').getBoundingClientRect();
  const box = useRef(null);
  const items = [
    ...(quick[id] || []),
    ...(apps[id].uses ? [['Permissions', () => phone.open('settings', { page: 'app:' + id })]] : []),
    ...(running ? [['Close App', () => phone.quit(id)]] : []),
    [
      'Get Info',
      () =>
        presentAlert(
          apps[id].full || apps[id].name,
          apps[id].url
            ? 'It runs in a frame of its own, from its real code.'
            : 'It is a part of AppPath’s phone.',
        ),
    ],
  ];
  const below = top < innerHeight * 0.55;
  useEffect(() => box.current.querySelector('button').focus({ preventScroll: true }), []);
  return (
    <div
      className="ph-menu-layer"
      onPointerDown={(event) => event.target === event.currentTarget && close()}
      onKeyDown={({ key }) => key === 'Escape' && close()}
    >
      <div className="ph-lifted" style={{ left, top, width, height: width }} aria-hidden="true">
        <AppIcon id={id} />
      </div>
      <div
        ref={box}
        className="ph-menu"
        role="menu"
        aria-label={apps[id].name}
        data-ios-material="regular"
        style={{
          ...(left > innerWidth / 2 ? { right: innerWidth - left - width } : { left }),
          ...(below ? { top: bottom + 14 } : { bottom: innerHeight - top + 14 }),
          transformOrigin: `${left > innerWidth / 2 ? 'right' : 'left'} ${below ? 'top' : 'bottom'}`,
        }}
      >
        {items.map(([title, act]) => (
          <button
            key={title}
            type="button"
            role="menuitem"
            onClick={() => {
              close();
              act();
            }}
          >
            {title}
          </button>
        ))}
      </div>
    </div>
  );
}

export const Home = React.forwardRef(function Home({ open, search, notices, running, away }, ref) {
  const [menu, setMenu] = useState(null);
  const drag = useRef(null);
  const { widgets, labels, badges, pull } = useStore();
  const count = (id) => notices.filter((notice) => notice.app === id).length;
  const icon = (id, bare) => (
    <AppButton
      key={id}
      id={id}
      open={open}
      badge={badges ? count(id) : 0}
      bare={bare || !labels}
      menu={(app, node) => setMenu({ id: app, node })}
    />
  );
  return (
    <main
      ref={ref}
      className="ph-home"
      aria-label="Home Screen"
      inert={away}
      onPointerDown={(event) => (drag.current = event.isPrimary && { x: event.clientX, y: event.clientY })}
      onPointerMove={(event) => {
        const { x, y } = drag.current || {};
        if (pull && event.clientY - y > 46 && Math.abs(event.clientX - x) < 60 && !menu) {
          drag.current = null;
          search();
        }
      }}
      onPointerUp={() => (drag.current = null)}
    >
      <div className="ph-grid">
        {widgets &&
          [
            [ClockWidget, 'Clock'],
            [PhotoWidget, 'Photos'],
          ].map(([Widget, name]) => (
            <div key={name} className="ph-widget-place">
              <Widget />
              {labels && <span className="ph-label">{name}</span>}
            </div>
          ))}
        {homeApps.map((id) => icon(id))}
      </div>
      <button
        type="button"
        className="ph-pill"
        data-appearance="dark"
        data-ios-material="regular"
        onClick={search}
      >
        <Symbol name="search" size={13} width={2.6} />
        Search
      </button>
      <nav className="ph-dock" data-ios-material="bar" aria-label="Dock">
        {dockApps.map((id) => icon(id, true))}
      </nav>
      {menu && <QuickMenu {...menu} running={running.includes(menu.id)} close={() => setMenu(null)} />}
    </main>
  );
});
