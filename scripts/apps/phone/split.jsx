// What Split View draws: the black gap with its handle, and the two halves that light up
// under an app on a finger. split.js has the rules.
import React, { useRef, useSyncExternalStore } from 'react';
import { stillness } from '../system/sheet.js';
import { nameOf } from './apps.jsx';
import { device } from './link.js';
import { canSplit, freeSide, sides } from './split.js';

const subscribe = (changed) => {
  addEventListener('resize', changed);
  const stop = device().settings.subscribe(changed);
  return () => {
    removeEventListener('resize', changed);
    stop();
  };
};
/** Whether two apps have room next to each other. It changes as the phone folds and turns. */
export const useRoomForTwo = () =>
  useSyncExternalStore(subscribe, () => canSplit(device().settings.get().device, innerWidth, innerHeight));

// Only what is in a window blurs. Its ground has no soft edge.
const insideOf = (node) => node.querySelector('.ph-inside');

export const Zones = ({ over }) => (
  <div className="ph-zones" aria-hidden="true">
    {sides.map((side) => (
      <i key={side} data-over={side === over || undefined} />
    ))}
  </div>
);

/**
 * The gap between the halves. A tap on its handle keeps the two apps as a pair. Pulled to one
 * side it takes the app there away, and the other one grows with it.
 */
export function Divider({ halves, nodes, join, dismiss, touched, back }) {
  const box = useRef(null);
  const drag = useRef(null);
  const free = freeSide(halves);
  const names = sides.map((side) => halves[side] && nameOf(halves[side]));
  const parts = () => sides.map((side) => nodes.get(halves[side]));
  /** How everything stands with the gap `by` points from the middle. */
  const poses = (by) => {
    const [left, right] = parts();
    const grows = (node, more) => ({ scale: (node.offsetWidth + more) / node.offsetWidth });
    const soft = `blur(${Math.min(12, Math.abs(by) / 9)}px)`;
    return [
      [box.current, { transform: `translateX(${by}px)` }],
      left && [
        left,
        by > 0
          ? { transform: `scaleX(${grows(left, by).scale})` }
          : { transform: 'none', clipPath: `inset(0px ${-by}px 0px 0px)` },
      ],
      right && [
        right,
        by < 0
          ? { transform: `translateX(${by}px) scaleX(${grows(right, -by).scale})` }
          : { transform: 'none', clipPath: `inset(0px 0px 0px ${by}px)` },
      ],
      left && [insideOf(left), { filter: by > 0 ? soft : 'none' }],
      right && [insideOf(right), { filter: by < 0 ? soft : 'none' }],
    ].filter(Boolean);
  };
  const clear = () => {
    for (const node of [box.current, ...parts(), ...parts().map((node) => node && insideOf(node))])
      if (node) Object.assign(node.style, { transform: '', filter: '', clipPath: '' });
  };
  const goTo = async (by) => {
    if (stillness()) return;
    const options = { duration: 240, easing: 'cubic-bezier(.3,0,.2,1)', fill: 'forwards' };
    const all = poses(by).map(([node, end]) => node.animate([{}, end], options));
    await Promise.allSettled(all.map(({ finished }) => finished));
    return () => all.forEach((one) => one.cancel());
  };
  const away = async (side) => {
    touched();
    const half = innerWidth / 2;
    const done = await goTo(side === 'left' ? -half : half);
    clear();
    done?.();
    dismiss(side);
  };
  const end = async (event) => {
    const from = drag.current;
    drag.current = null;
    if (!from) return;
    if (!from.on) return event.type === 'pointerup' && join();
    const by = event.clientX - from.x;
    if (event.type === 'pointerup' && Math.abs(by) > innerWidth * 0.2) return away(by < 0 ? 'left' : 'right');
    const done = await goTo(0);
    clear();
    done?.();
    back();
  };
  return (
    <div ref={box} className="ph-divider" data-paired={halves.paired || undefined}>
      <button
        type="button"
        aria-label={
          free
            ? 'Divider. The arrow keys end Split View'
            : `${halves.paired ? 'A pair' : 'Keep as a pair'}: ${names.join(' and ')}. The arrow keys close the app on that side`
        }
        aria-pressed={free ? undefined : !!halves.paired}
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { x: event.clientX };
        }}
        onPointerMove={(event) => {
          const from = drag.current;
          const by = from && event.clientX - from.x;
          if (!from || (!from.on && Math.abs(by) < 6)) return;
          if (!from.on) touched();
          from.on = true;
          for (const [node, pose] of poses(by)) Object.assign(node.style, pose);
        }}
        onPointerUp={end}
        onPointerCancel={end}
        onClick={(event) => event.detail || join()}
        onKeyDown={(event) => {
          const side = { ArrowLeft: 'left', ArrowRight: 'right' }[event.key];
          if (!side) return;
          event.preventDefault();
          away(side);
        }}
      />
    </div>
  );
}
