// A long touch, or the menu key of a mouse or a keyboard.
import { useRef } from 'react';
import { get } from './state.js';

/** Handlers for a button. `held(event)` tells whether a click only ends the long touch. */
export function useHold(act) {
  const timer = useRef(0);
  const from = useRef(null);
  const done = useRef(false);
  const pressed = useRef(false);
  const stop = () => clearTimeout(timer.current);
  const leave = () => {
    pressed.current = false;
    stop();
  };
  const now = (node) => {
    stop();
    done.current = true;
    act(node);
  };
  const events = {
    onPointerDown(event) {
      done.current = false;
      pressed.current = true;
      if (event.button) return;
      from.current = [event.clientX, event.clientY];
      const node = event.currentTarget;
      stop();
      if (act) timer.current = setTimeout(() => now(node), get().hold);
    },
    onPointerMove(event) {
      if (from.current && Math.hypot(event.clientX - from.current[0], event.clientY - from.current[1]) > 8)
        stop();
    },
    onPointerUp: leave,
    onPointerCancel: leave,
    onContextMenu(event) {
      event.preventDefault();
      // Some phones send this too when a finger stays.
      if (act && !(pressed.current && done.current)) now(event.currentTarget);
    },
  };
  // Not one of the handlers, so React does not see it.
  Object.defineProperty(events, 'held', { value: (event) => done.current && !!event.detail });
  return events;
}
