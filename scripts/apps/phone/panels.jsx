// What comes down from the top: Control Centre and the notices, and the lock screen.
import React, { useEffect, useRef, useState } from 'react';
import { profiles, sampleDrag } from '../controls/motion.js';
import { places } from '../views/devices.js';
import { textSizes } from '../views/settings.js';
import { easingOf, stillness } from '../system/sheet.js';
import { nameOf } from './apps.jsx';
import { useSettings } from './apps/settings.jsx';
import { useHold } from './hold.js';
import { HoldMenu } from './menu.jsx';
import { AppIcon, Symbol } from './icons.jsx';
import { useNow } from './kit.jsx';
import { loudest, setVolume } from './sound.js';
import { get, set, useStore } from './state.js';
import { change, device, phone } from './link.js';
import { paperOf } from './paper.js';
import { LockClock, useWallpaperHold } from './posters.jsx';
import { ControlFace, isKind, pressControl, useWidgets, Widget, widgetOf } from './widgets.jsx';

/** A layer that a finger pushes back up. `gone` is called when it has left. */
function useDrop(gone, { slides } = {}) {
  const box = useRef(null);
  const drag = useRef(null);
  const leaving = useRef(false);
  const shift = (y) => {
    box.current.style.translate = slides ? `0 ${Math.min(0, y)}px` : '';
    if (!slides) box.current.style.opacity = Math.max(0.2, 1 + Math.min(0, y) / 260);
  };
  const away = slides ? { translate: '0 -100%' } : { opacity: 0, scale: '1.04' };
  const here = slides ? { translate: '0 0' } : { opacity: 1, scale: '1' };
  const move = (from, to, profile) =>
    box.current.animate(
      stillness() ? [{ opacity: from === away ? 0 : 1 }, { opacity: to === away ? 0 : 1 }] : [from, to],
      {
        duration: stillness() ? 140 : profile.duration,
        easing: easingOf(profile),
        fill: 'both',
      },
    );
  const close = () => {
    if (leaving.current) return;
    leaving.current = true;
    const { translate, opacity } = box.current.style;
    const from = slides ? { translate: translate || '0 0' } : { opacity: opacity || 1, scale: '1' };
    move(from, away, profiles.dismiss).finished.then(gone, gone);
  };
  useEffect(() => {
    move(away, here, profiles.panel).finished.then(
      (animation) => animation.cancel(),
      () => {},
    );
  }, []);
  return {
    box,
    close,
    events: {
      onPointerDown(event) {
        if (!event.isPrimary || event.target.closest('input')) return;
        drag.current = {
          id: event.pointerId,
          y: event.clientY,
          lastY: event.clientY,
          lastTime: event.timeStamp,
          velocity: 0,
        };
      },
      onPointerMove(event) {
        const now = drag.current;
        if (now?.id !== event.pointerId) return;
        const by = event.clientY - now.y;
        if (!now.on && by > -8) return;
        if (!now.on) {
          now.on = true;
          event.currentTarget.setPointerCapture(event.pointerId);
        }
        sampleDrag(now, event.clientY, event.timeStamp);
        shift(by);
      },
      onPointerUp(event) {
        const now = drag.current;
        drag.current = null;
        if (!now?.on) return;
        const by = event.clientY - now.y;
        if (by < -innerHeight * 0.22 || (by < -20 && now.velocity > 0.45)) return close();
        const from = slides
          ? { translate: `0 ${Math.min(0, by)}px` }
          : { opacity: box.current.style.opacity };
        box.current.style.translate = box.current.style.opacity = '';
        move(from, here, profiles.panel).finished.then(
          (animation) => animation.cancel(),
          () => {},
        );
      },
      onPointerCancel() {
        drag.current = null;
        box.current.style.translate = box.current.style.opacity = '';
      },
    },
  };
}

const Tile = ({ name, icon, on, act, small, colour }) => (
  <button
    type="button"
    className="ph-tile"
    data-on={on}
    aria-pressed={on}
    aria-label={small ? name : undefined}
    style={{ '--on': colour }}
    onClick={act}
  >
    <Symbol name={icon} size={24} />
    {!small && <span>{name}</span>}
  </button>
);
/** A tall slider that you push up and down. The arrow keys work too. */
function Tall({ label, icon, value, steps, put, words }) {
  const box = useRef(null);
  const at = (event) => {
    const { bottom, height } = box.current.getBoundingClientRect();
    const next = Math.round(Math.max(0, Math.min(1, (bottom - event.clientY) / height)) * steps);
    if (next !== value) put(next);
  };
  return (
    <div
      ref={box}
      className="ph-tall"
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-orientation="vertical"
      aria-valuemin={0}
      aria-valuemax={steps}
      aria-valuenow={value}
      aria-valuetext={words}
      style={{ '--level': value / steps }}
      onPointerDown={(event) => {
        event.stopPropagation();
        event.currentTarget.setPointerCapture(event.pointerId);
        at(event);
      }}
      onPointerMove={(event) => event.currentTarget.hasPointerCapture(event.pointerId) && at(event)}
      onKeyDown={({ key }) => {
        const by = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[key];
        if (by) put(Math.max(0, Math.min(steps, value + by)));
      }}
    >
      <Symbol name={icon} size={26} />
    </div>
  );
}
/** A control of an app. Holding it takes it away. */
function Control({ kind, press, menu }) {
  const widget = widgetOf(kind);
  const hold = useHold((node) => menu(kind, node));
  return (
    <button
      type="button"
      className="ph-tile"
      aria-label={widget?.name || 'A control of TCGer'}
      {...hold}
      onClick={(event) => !hold.held(event) && widget && press(widget)}
    >
      {widget ? <ControlFace widget={widget} /> : <AppIcon id="tcger" />}
    </button>
  );
}
function Controls({ close }) {
  const { controls } = useStore();
  const [menu, setMenu] = useState(null);
  // Their names and symbols are in TCGer's source.
  useWidgets();
  return (
    <>
      {controls.map((kind) => (
        <Control
          key={kind}
          kind={kind}
          press={(widget) => {
            close();
            pressControl(widget);
          }}
          menu={(_, node) =>
            setMenu({
              node,
              name: widgetOf(kind)?.name || 'Control',
              items: [
                [
                  'Remove Control',
                  () => set((state) => ({ controls: state.controls.filter((one) => one !== kind) })),
                  { sign: 'remove', danger: true },
                ],
              ],
            })
          }
        />
      ))}
      {menu && <HoldMenu {...menu} close={() => setMenu(null)} />}
    </>
  );
}
export function ControlCentre({ gone, light, setLight, lock }) {
  const { box, close, events } = useDrop(gone);
  const settings = useSettings();
  const { quiet, controls, silent, bright, volume } = useStore();
  const dark =
    settings.scheme === 'dark' ||
    (settings.scheme === 'auto' && document.documentElement.dataset.appearance === 'dark');
  const at = textSizes.findIndex(([id]) => id === settings.text);
  const place =
    settings.location === 'off'
      ? 'Location off'
      : places[settings.location]?.[0] ||
        (settings.location === 'browser' ? 'This computer' : settings.location);
  const go = (id, asked) => {
    close();
    phone.open(id, asked);
  };
  return (
    <div
      ref={box}
      className="ph-centre"
      role="dialog"
      aria-label="Control Centre"
      tabIndex={-1}
      {...events}
      onClick={(event) => event.target === event.currentTarget && close()}
      onKeyDown={({ key }) => key === 'Escape' && close()}
    >
      <div className="ph-centre-top">
        <button type="button" className="ph-round" aria-label="Close Control Centre" onClick={close}>
          <Symbol name="close" />
        </button>
        <button
          type="button"
          className="ph-round"
          aria-label="Add a control"
          onClick={() => phone.gallery({ place: 'Control Centre' })}
        >
          <Symbol name="add" />
        </button>
        <button
          type="button"
          className="ph-round"
          aria-label="Lock the phone"
          onClick={() => (close(), lock())}
        >
          <Symbol name="lock" />
        </button>
      </div>
      <div className="ph-tiles">
        <div className="ph-tile-group">
          <Tile
            small
            name="No connection"
            icon="plane"
            colour="#ff9500"
            on={settings.offline}
            act={() => change({ offline: !settings.offline })}
          />
          <Tile
            small
            name="Slow connection"
            icon="cloud"
            colour="#0a84ff"
            on={settings.slow}
            act={() => change({ slow: !settings.slow })}
          />
          <Tile
            small
            name="Reduce Motion"
            icon="still"
            colour="#34c759"
            on={settings.motion === 'reduce'}
            act={() => change({ motion: settings.motion === 'reduce' ? 'auto' : 'reduce' })}
          />
          <Tile
            small
            name="Slow Animations"
            icon="turtle"
            colour="#5856d6"
            on={settings.slowmo}
            act={() => change({ slowmo: !settings.slowmo })}
          />
        </div>
        <button
          type="button"
          className="ph-tile ph-place"
          onClick={() => go('settings', { page: 'location' })}
        >
          <Symbol name="place" size={24} />
          <span>
            {place}
            <small>Location</small>
          </span>
        </button>
        <Tall
          label="Brightness"
          icon="sun"
          value={Math.round(bright / 5)}
          steps={20}
          words={bright + ' percent'}
          put={(next) => set({ bright: next * 5 })}
        />
        <Tall
          label="Volume"
          icon={volume ? 'louder' : 'mute'}
          value={volume}
          steps={loudest}
          words={Math.round((volume / loudest) * 100) + ' percent'}
          put={setVolume}
        />
        <Tall
          label="Text size"
          icon="text"
          value={at}
          steps={textSizes.length - 1}
          words={textSizes[at][1]}
          put={(next) => change({ text: textSizes[next][0] })}
        />
        <Tall
          label="Tint of the glass"
          icon="drop"
          value={settings.glass === 'tinted' ? Math.round(settings.tint / 10) : 0}
          steps={10}
          words={settings.glass === 'tinted' ? settings.tint + ' percent' : 'Clear'}
          put={(next) => change(next ? { glass: 'tinted', tint: next * 10 } : { glass: 'clear' })}
        />
        <Tile
          name="Dark Mode"
          icon="moon"
          colour="#fff"
          on={dark}
          act={() => change({ scheme: dark ? 'light' : 'dark' })}
        />
        <Tile name="Do Not Disturb" icon="bell" colour="#fff" on={quiet} act={() => set({ quiet: !quiet })} />
        <Tile
          small
          name="Silent Mode"
          icon="bellOff"
          colour="#ff453a"
          on={silent}
          act={() => set({ silent: !silent })}
        />
        <Tile small name="Torch" icon="light" colour="#fff" on={light} act={() => setLight(!light)} />
        <Tile small name="Camera" icon="camera" act={() => go('camera')} />
        <Tile small name="Timer" icon="timer" act={() => go('clock', { tab: 'timer' })} />
        <Tile
          small
          name="Accessibility"
          icon="person"
          act={() => go('settings', { page: 'accessibility' })}
        />
        {!!controls.length && <Controls close={close} />}
      </div>
    </div>
  );
}

const ago = (time) => {
  const minutes = Math.floor((Date.now() - time) / 60000);
  return minutes < 1
    ? 'now'
    : minutes < 60
      ? minutes + ' min'
      : minutes < 1440
        ? Math.floor(minutes / 60) + ' h'
        : new Date(time).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};
function Notices({ open }) {
  const { notices } = useStore();
  if (!notices.length) return null;
  const drop = (id) => set((state) => ({ notices: state.notices.filter((notice) => notice.id !== id) }));
  return (
    <section className="ph-notices" aria-label="Notices">
      <header>
        <h2>Notices</h2>
        <button type="button" onClick={() => set({ notices: [] })}>
          Clear
        </button>
      </header>
      {notices.map((notice) => (
        <div key={notice.id}>
          <button
            type="button"
            onClick={() => {
              drop(notice.id);
              open(notice);
            }}
          >
            <i>
              <AppIcon id={notice.app} />
            </i>
            <b>{notice.title || nameOf(notice.app)}</b>
            <time>{ago(notice.time)}</time>
            <span>{notice.body}</span>
          </button>
          <button
            type="button"
            aria-label={'Remove ' + (notice.title || 'the notice')}
            onClick={() => drop(notice.id)}
          >
            <Symbol name="close" size={15} />
          </button>
        </div>
      ))}
    </section>
  );
}
/** The widgets under the time. Holding one, or the button, changes them. */
function LockWidgets({ enter }) {
  const { lockWidgets } = useStore();
  const [menu, setMenu] = useState(null);
  const shown = lockWidgets.filter(({ kind }) => isKind(kind));
  return (
    <div className="ph-lock-widgets" role="group" aria-label="Widgets">
      {shown.map((item) => (
        <LockWidget
          key={item.id}
          item={item}
          enter={enter}
          menu={(node) =>
            setMenu({
              node,
              name: widgetOf(item.kind)?.name || 'Widget',
              items: [
                ...(widgetOf(item.kind)?.parameters?.length
                  ? [['Edit Widget', () => phone.adjust(item.id, node), { sign: 'info' }]]
                  : []),
                ['Add Widget', () => phone.gallery({ place: 'Lock Screen' }), { sign: 'addWidget' }],
                [
                  'Remove Widget',
                  () =>
                    set((state) => ({ lockWidgets: state.lockWidgets.filter(({ id }) => id !== item.id) })),
                  { sign: 'remove', danger: true },
                ],
              ],
            })
          }
        />
      ))}
      {!shown.length && (
        <button type="button" className="ph-lock-add" onClick={() => phone.gallery({ place: 'Lock Screen' })}>
          <Symbol name="add" size={16} width={2.4} />
          Add Widgets
        </button>
      )}
      {menu && <HoldMenu {...menu} close={() => setMenu(null)} />}
    </div>
  );
}
function LockWidget({ item, enter, menu }) {
  const hold = useHold(menu);
  return (
    <Widget
      kind={item.kind}
      family={item.size}
      chosen={item.chosen}
      hold={hold}
      press={(open) => enter(open)}
    />
  );
}
function Cover({ children, foot, drop, label, wallpaper }) {
  const now = useNow();
  const paper = paperOf(useStore());
  // Holding an empty place shows your wallpapers.
  const hold = useWallpaperHold();
  return (
    <div
      ref={drop.box}
      className="ph-lock"
      data-appearance="dark"
      role="dialog"
      aria-label={label}
      tabIndex={-1}
      {...drop.events}
    >
      <div className="ph-lock-paper" {...hold}>
        {wallpaper}
      </div>
      <LockClock paper={paper} now={now} />
      {children}
      {foot}
    </div>
  );
}
export function NoticeCentre({ gone, wallpaper }) {
  const drop = useDrop(gone, { slides: true });
  const { notices } = useStore();
  return (
    <Cover drop={drop} label="Notification Centre" wallpaper={wallpaper}>
      <Notices open={(notice) => (drop.close(), phone.follow(notice))} />
      {!notices.length && <p className="ph-lock-note">No notices</p>}
      <button type="button" className="ph-lock-open" onClick={drop.close}>
        Close
      </button>
    </Cover>
  );
}
/** Swiping up, or the button, looks at your face and opens the phone. */
export function Lock({ gone, wallpaper, light, setLight }) {
  const [said, say] = useState('');
  const after = useRef();
  const drop = useDrop(
    () => {
      gone();
      after.current?.();
    },
    { slides: true },
  );
  const enter = async (then) => {
    const { face } = device().system;
    if (get().unlock && face.ready() && !(await face.look()))
      return say('Face ID does not know you. Change that in Settings, Face ID.');
    after.current = then;
    drop.close();
  };
  const look = { ...drop, events: {} };
  const from = useRef(null);
  look.events = {
    onPointerDown: (event) => (from.current = event.clientY),
    onPointerUp: (event) => {
      if (from.current - event.clientY > 70) enter();
      from.current = null;
    },
  };
  return (
    <Cover
      drop={look}
      label="Lock Screen"
      wallpaper={wallpaper}
      foot={
        <footer>
          <button
            type="button"
            className="ph-round"
            aria-label="Torch"
            aria-pressed={light}
            data-ios-material="regular"
            onClick={() => setLight(!light)}
          >
            <Symbol name="light" size={24} />
          </button>
          <span>
            <button type="button" className="ph-lock-open" onClick={() => enter()}>
              Swipe up to open
            </button>
            <button type="button" className="ph-lock-papers" onClick={() => phone.wallpapers()}>
              Wallpapers
            </button>
          </span>
          <button
            type="button"
            className="ph-round"
            aria-label="Camera"
            data-ios-material="regular"
            onClick={() => enter(() => phone.open('camera'))}
          >
            <Symbol name="camera" size={24} />
          </button>
        </footer>
      }
    >
      <LockWidgets enter={enter} />
      <Notices open={(notice) => enter(() => phone.follow(notice))} />
      <p className="ph-lock-note" role="status">
        {said}
      </p>
    </Cover>
  );
}
