// The buttons of a TV remote, from the page, a keyboard and a game controller. Each press
// is a name that react-native-tvos uses for the same button.
export const buttons = {
  up: ['ArrowUp'],
  down: ['ArrowDown'],
  left: ['ArrowLeft'],
  right: ['ArrowRight'],
  select: ['Enter', 'NumpadEnter'],
  menu: ['Escape', 'Backspace'],
  playPause: ['Space', 'KeyP'],
  home: ['KeyH', 'Home'],
};
const ofKey = Object.fromEntries(
  Object.entries(buttons).flatMap(([name, keys]) => keys.map((key) => [key, name])),
);
// The standard layout of a game controller.
const pad = {
  0: 'select',
  1: 'menu',
  3: 'playPause',
  9: 'home',
  12: 'up',
  13: 'down',
  14: 'left',
  15: 'right',
};
const arrows = new Set(['up', 'down', 'left', 'right']);
const hold = 500;

/**
 * Calls `press` with the name of each button. Holding Select is `longSelect`. `type` takes a
 * letter first, and says whether a field wanted it.
 */
export function createRemote(press, type = () => false) {
  const held = new Map();
  function down(name) {
    if (held.has(name)) return;
    if (name === 'select') {
      held.set(
        name,
        setTimeout(() => (held.set(name, 'long'), press('longSelect')), hold),
      );
      return;
    }
    press(name);
    // An arrow that is held goes on.
    held.set(
      name,
      arrows.has(name) &&
        setTimeout(function again() {
          press(name);
          held.set(name, setTimeout(again, 110));
        }, 400),
    );
  }
  function up(name) {
    const was = held.get(name);
    if (was === undefined) return;
    held.delete(name);
    clearTimeout(was);
    if (name === 'select' && was !== 'long') press('select');
  }
  function listen(view) {
    // Before the page: a button that has the focus would answer Enter itself.
    const early = { capture: true };
    const take = (event) => (event.preventDefault(), event.stopImmediatePropagation());
    view.addEventListener(
      'keydown',
      (event) => {
        const name = ofKey[event.code];
        if (event.metaKey || event.ctrlKey || event.altKey) return;
        if (event.target?.matches?.('input, textarea, select') || event.target?.closest?.('[popover]'))
          return;
        // The open panel is closed first.
        if (name === 'menu' && event.code === 'Escape' && view.document.querySelector(':popover-open'))
          return;
        if ((event.key.length === 1 || event.key === 'Backspace') && type(event.key)) return take(event);
        if (!name) return;
        take(event);
        if (!event.repeat) down(name);
      },
      early,
    );
    view.addEventListener(
      'keyup',
      (event) => {
        const name = ofKey[event.code];
        if (!held.has(name)) return;
        take(event);
        up(name);
      },
      early,
    );
    // A key that comes up in another window is not heard here.
    view.addEventListener('blur', () => {
      for (const timer of held.values()) clearTimeout(timer);
      held.clear();
    });
  }
  const now = new Set();
  function read() {
    if (!connected) return;
    for (const [i, name] of Object.entries(pad)) {
      const on = navigator.getGamepads().some((one) => one?.buttons[i]?.pressed);
      if (on !== now.has(name)) on ? (now.add(name), down(name)) : (now.delete(name), up(name));
    }
    requestAnimationFrame(read);
  }
  let connected = false;
  addEventListener('gamepadconnected', () => connected || ((connected = true), read()));
  addEventListener('gamepaddisconnected', () => (connected = navigator.getGamepads().some(Boolean)));
  return { down, up, listen };
}
