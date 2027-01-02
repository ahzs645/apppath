// What the phone's own buttons do on the screen: the volume, sleep and wake, turning it off
// and on, screenshots and the Action button. The viewer draws the buttons round the phone
// and presses them through `appPathPhone.button`. See buttons.js for what a press means.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { drawScreen } from '../board/capture.js';
import { profiles } from '../controls/motion.js';
import { easingOf, stillness } from '../system/sheet.js';
import { addPhoto, toBlob } from '../system/photos.js';
import { buttonsOf } from '../views/devices.js';
import { createButtons } from './buttons.js';
import { Symbol } from './icons.jsx';
import { device, phone } from './link.js';
import { useSettings } from './apps/settings.jsx';
import { phoneOptions } from './options.js';
import { loudest, setVolume } from './sound.js';
import { get, set, useStore } from './state.js';

// These keep their lock screen, darker, while they sleep.
const staysOn = (id) => /^(?:duo|18|17(?!e)|air|16-pro|15-pro|14-pro)/.test(id);

/** Something that comes, stays for a moment and leaves. `shown` is null once it has left. */
function useMoment(time) {
  const [shown, setShown] = useState(null);
  const timer = useRef(0);
  const show = (what) => {
    clearTimeout(timer.current);
    setShown({ ...what, key: Date.now() });
    timer.current = setTimeout(() => {
      setShown((now) => now && { ...now, leaves: true });
      timer.current = setTimeout(() => setShown(null), 300);
    }, time);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  return [shown, show];
}

function PowerSlider({ cancel, off }) {
  const drag = useRef(null);
  const [by, slide] = useState(0);
  const track = useRef(null);
  const end = (event) => {
    if (!drag.current) return;
    drag.current = null;
    if (event.type === 'pointerup' && by > 0.8) return off();
    slide(0);
  };
  useEffect(() => {
    const before = document.activeElement;
    track.current.parentNode.focus({ preventScroll: true });
    return () => before?.focus?.({ preventScroll: true });
  }, []);
  return (
    <div
      className="ph-power"
      data-hud
      data-appearance="dark"
      role="dialog"
      aria-modal="true"
      aria-label="Turn off the phone"
      tabIndex={-1}
      onKeyDown={({ key }) => key === 'Escape' && cancel()}
    >
      <div
        ref={track}
        className="ph-power-track"
        data-dragging={!!drag.current || undefined}
        style={{ '--by': by }}
      >
        <span aria-hidden="true">slide to power off</span>
        <button
          type="button"
          aria-label="Slide to power off"
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = {
              x: event.clientX,
              wide: track.current.clientWidth - event.currentTarget.offsetWidth - 10,
            };
          }}
          onPointerMove={(event) =>
            drag.current &&
            slide(Math.max(0, Math.min(1, (event.clientX - drag.current.x) / drag.current.wide)))
          }
          onPointerUp={end}
          onPointerCancel={end}
          onClick={(event) => !event.detail && off()}
        >
          <Symbol name="power" size={28} width={2.4} />
        </button>
      </div>
      <button type="button" className="ph-power-cancel" onClick={cancel}>
        <i>
          <Symbol name="close" size={26} />
        </i>
        Cancel
      </button>
    </div>
  );
}

/** The picture that a screenshot leaves at the corner. A tap opens it, a push sends it away. */
function Thumb({ shot, leaves, open, gone }) {
  const box = useRef(null);
  const from = useRef(null);
  useEffect(() => {
    if (stillness()) return;
    const { width } = box.current.getBoundingClientRect();
    const scale = innerWidth / width;
    box.current.animate([{ transform: `translate(-16px, 16px) scale(${scale})` }, { transform: 'none' }], {
      duration: profiles.push.duration,
      easing: easingOf(profiles.push),
    });
  }, []);
  return (
    <button
      ref={box}
      type="button"
      className="ph-thumb"
      data-hud
      data-leaves={leaves || undefined}
      aria-label="The screenshot. Opens in Photos"
      style={{ '--tall': innerHeight / innerWidth, backgroundImage: `url("${shot}")` }}
      onPointerDown={(event) => (from.current = event.clientX)}
      onPointerUp={(event) => {
        if (from.current - event.clientX > 20) gone();
        else open();
      }}
      onClick={(event) => !event.detail && open()}
    />
  );
}

const said = {
  silent: () => ['bellOff', 'Silent', 'On', '#ff453a'],
  ring: () => ['bell', 'Silent', 'Off', '#fff'],
  torch: () => ['light', 'Torch', 'On', '#0a84ff'],
  dark: () => ['light', 'Torch', 'Off', '#fff'],
  hint: () => ['hand', 'Hold for', actionNames[get().action], '#fff'],
};
const actionNames = phoneOptions.action.labels;
/** The buttons as a menu on the screen, for a phone without a case round it. */
function OnScreen({ has, buttons, power }) {
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState({ side: 'right', y: 0.55 });
  const drag = useRef(null);
  const box = useRef(null);
  const press = (...names) => {
    setOpen(false);
    // It is away before a screenshot.
    setTimeout(() => {
      for (const name of names) buttons.press(name);
      for (const name of [...names].reverse()) buttons.release(name);
    }, 60);
  };
  const acts = [
    ['Lock', 'lock', () => press('side')],
    ['Screenshot', 'picture', () => press('side', 'up')],
    ['Volume Up', 'louder', () => (buttons.press('up'), buttons.release('up'))],
    ['Volume Down', 'quieter', () => (buttons.press('down'), buttons.release('down'))],
    ...(has.includes('camera') ? [['Camera', 'camera', () => press('camera')]] : []),
    ['Silent Mode', 'bellOff', () => (setOpen(false), phone.silent())],
    ['Open Apps', 'apps', () => (setOpen(false), phone.switcher())],
    ['Home', 'home', () => (setOpen(false), phone.home())],
    ['Power Off', 'power', () => (setOpen(false), power())],
  ];
  useEffect(() => {
    if (!open) return;
    const key = (event) => event.key === 'Escape' && setOpen(false);
    const away = (event) => box.current?.contains(event.target) || setOpen(false);
    addEventListener('keydown', key);
    addEventListener('pointerdown', away, true);
    addEventListener('blur', away);
    return () => {
      removeEventListener('keydown', key);
      removeEventListener('pointerdown', away, true);
      removeEventListener('blur', away);
    };
  }, [open]);
  const style = { [at.side]: 8, top: `${at.y * 100}%` };
  return (
    <div
      ref={box}
      className="ph-assist"
      data-hud
      data-open={open || undefined}
      style={open ? undefined : style}
    >
      {open ? (
        <div className="ph-assist-menu" role="menu" aria-label="Buttons of the phone">
          {acts.map(([name, sign, act]) => (
            <button key={name} type="button" role="menuitem" onClick={act}>
              <Symbol name={sign} size={28} />
              {name}
            </button>
          ))}
        </div>
      ) : (
        <button
          type="button"
          className="ph-assist-dot"
          aria-label="Buttons of the phone"
          aria-haspopup="menu"
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = { x: event.clientX, y: event.clientY };
          }}
          onPointerMove={({ clientX, clientY }) => {
            const from = drag.current;
            if (!from || (!from.on && Math.hypot(clientX - from.x, clientY - from.y) < 8)) return;
            from.on = true;
            setAt({
              side: clientX < innerWidth / 2 ? 'left' : 'right',
              y: Math.max(0.08, Math.min(0.85, clientY / innerHeight - 0.03)),
            });
          }}
          onPointerCancel={() => (drag.current = null)}
          onClick={() => {
            const moved = drag.current?.on;
            drag.current = null;
            if (!moved) setOpen(true);
          }}
        />
      )}
    </div>
  );
}

const Start = ({ leaves }) => (
  <div className="ph-start" data-leaves={leaves || undefined} role="status" aria-label="The phone starts">
    <svg viewBox="0 0 36 36" width="92" height="92" aria-hidden="true">
      <path d="M10 23V13a4 4 0 1 1 8 0v10a4 4 0 1 0 8 0V13" stroke="#9ceec4" strokeWidth="3" fill="none" />
      <g fill="white">
        <circle cx="10" cy="24" r="3" />
        <circle cx="26" cy="12" r="3" />
      </g>
    </svg>
    <i>
      <b />
    </i>
  </div>
);

/**
 * `state` is on, asleep, off or starts. `lock` shows the lock screen, `stop` closes every
 * app, `front` is the app in front, and `light` the torch.
 */
export function Hardware({ state, setState, lock, stop, front, light, setLight }) {
  const { volume, bright, assist, always } = useStore();
  const { device: model } = useSettings();
  const has = useMemo(() => buttonsOf(model), [model]);
  const [slider, setSlider] = useState(false);
  const [level, showLevel] = useMoment(1500);
  const [note, showNote] = useMoment(1900);
  const [thumb, showThumb] = useMoment(5000);
  const [flash, setFlash] = useState(0);
  const now = useRef({});
  now.current = { state, front, light, slider };

  const wake = () => {
    if (now.current.state === 'asleep') setState('on');
  };
  const sleep = () => {
    setSlider(false);
    lock();
    setState('asleep');
  };
  const off = () => {
    setSlider(false);
    stop();
    setState('off');
  };
  const start = () => {
    setState('starts');
    setTimeout(() => {
      lock();
      setState('on');
    }, 2600);
  };
  const silent = () => {
    const on = !get().silent;
    set({ silent: on });
    wake();
    showNote({ what: on ? 'silent' : 'ring' });
  };
  const torch = () => {
    const on = !now.current.light;
    setLight(on);
    showNote({ what: on ? 'torch' : 'dark' });
  };
  const camera = () => {
    wake();
    if (now.current.front === 'camera') phone.camera?.photo();
    else phone.open('camera');
  };
  const busy = useRef(false);
  async function shot() {
    if (busy.current || ['off', 'starts'].includes(now.current.state)) return;
    busy.current = true;
    setFlash(Date.now());
    try {
      const canvas = await drawScreen({ contentWindow: window }, Math.min(3, Math.max(2, devicePixelRatio)));
      const blob = await toBlob(canvas, undefined, 'image/png');
      showThumb({ shot: URL.createObjectURL(blob) });
      await addPhoto(blob, { width: canvas.width, height: canvas.height, name: 'Screenshot' });
    } finally {
      busy.current = false;
    }
  }
  const acts = {
    off: () => now.current.state === 'off',
    inCamera: () => now.current.state === 'on' && now.current.front === 'camera' && !now.current.slider,
    side() {
      if (now.current.slider) setSlider(false);
      if (now.current.state === 'asleep') wake();
      else if (now.current.state === 'on') sleep();
    },
    slider() {
      if (now.current.state === 'starts') return;
      wake();
      setSlider(true);
    },
    start,
    shot,
    volume(by) {
      setVolume(get().volume + by);
      if (now.current.state !== 'asleep') showLevel({});
    },
    photo: () => phone.camera?.photo(),
    video: (on) => phone.camera?.video(on),
    zoom: (by) => phone.camera?.zoom(2 ** (by / 110)),
    camera,
    silent,
    hint: () => showNote({ what: 'hint' }),
    action: () => ({ silent, torch, camera, shot, search: () => (wake(), phone.search()) })[get().action]?.(),
  };
  // The buttons keep what is held between two pictures.
  const live = useRef(acts);
  live.current = acts;
  const buttons = useMemo(
    () =>
      createButtons(
        Object.fromEntries(
          Object.keys(acts).map((name) => [name, (...values) => live.current[name](...values)]),
        ),
      ),
    [],
  );
  useEffect(() => {
    Object.assign(phone, { wake, sleep, silent, powerOff: () => setSlider(true) });
    phone.button = (name, how, by) => {
      if (name !== 'side' && !has.includes(name)) return;
      if (how === 'slide') buttons.slide(name, by);
      else buttons[how === 'down' ? 'press' : 'release'](name);
    };
    phone.buttons = has;
  });
  // What the phone shows while it sleeps is up to its screen.
  const dims = state === 'asleep' && always && staysOn(model);
  useEffect(() => {
    const { dataset } = document.documentElement;
    if (state === 'on') delete dataset.power;
    else dataset.power = dims ? 'dims' : state;
    // The case round the phone can show that it is off.
    dispatchEvent(new CustomEvent('ph-power', { detail: state }));
  }, [state, dims]);
  useEffect(() => {
    document.documentElement.toggleAttribute('data-silent', get().silent);
  });
  const [sign, what, how, colour] = (note && said[note.what]()) || [];
  const quiet = state === 'off' || state === 'starts';
  return createPortal(
    <div className="ph-hardware ph-phone">
      <div className="ph-veil" data-hud style={{ opacity: (1 - bright / 100) * 0.78 }} />
      {level && !quiet && (
        <div
          className="ph-volume"
          data-hud
          data-leaves={level.leaves}
          data-ios-material="regular"
          data-ios-surface="bare"
          data-appearance="dark"
          role="status"
          aria-label={`Volume ${Math.round((volume / loudest) * 100)}%`}
          style={{ '--level': volume / loudest }}
        >
          <i />
          <Symbol name={volume ? 'louder' : 'mute'} size={22} />
        </div>
      )}
      {note && !quiet && (
        <div key={note.key} className="ph-said" data-leaves={note.leaves} role="status">
          <span style={{ color: colour }}>
            <Symbol name={sign} size={22} />
          </span>
          <b>{what}</b>
          <span style={{ color: colour }}>{how}</span>
        </div>
      )}
      {slider && <PowerSlider cancel={() => setSlider(false)} off={off} />}
      {state === 'asleep' && (
        <button
          type="button"
          className="ph-sleep"
          data-dims={dims || undefined}
          aria-label="Wake the phone"
          onClick={wake}
        />
      )}
      {state === 'off' && (
        <button type="button" className="ph-sleep" aria-label="Start the phone" onClick={start}>
          <span>The phone is off. Hold its side button, or press here, to start it.</span>
        </button>
      )}
      {state === 'starts' && <Start />}
      {assist && state === 'on' && !slider && (
        <OnScreen has={has} buttons={buttons} power={() => setSlider(true)} />
      )}
      {!!flash && <div key={flash} className="ph-flash" data-hud onAnimationEnd={() => setFlash(0)} />}
      {thumb && (
        <Thumb
          key={thumb.shot}
          shot={thumb.shot}
          leaves={thumb.leaves}
          open={() => phone.open('photos', { newest: true })}
          gone={() => showThumb({ ...thumb, leaves: true })}
        />
      )}
    </div>,
    document.body,
  );
}
