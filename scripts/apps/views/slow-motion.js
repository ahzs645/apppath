// Slow Animations, as the iOS Simulator has it: the app moves at a tenth of its
// speed, so that you can see what a movement does.
//
// Pages move in three ways, and all three slow down together: CSS and Web
// Animations through their rate, scripts through the times they read and the
// frames they get, and short waits, because apps take a view away "after 300 ms"
// when its movement should be over. `new Date()` stays right, so that the time
// on a screen is not wrong. Long waits stay too.
export const pace = 0.1;
const longest = 1000;

export function installSlowMotion(view) {
  const { document, performance } = view;
  const real = {
    now: performance.now.bind(performance),
    date: view.Date.now.bind(view.Date),
    frame: view.requestAnimationFrame.bind(view),
    timeout: view.setTimeout.bind(view),
  };
  let on = false,
    patched = false,
    since = 0,
    behind = 0,
    watching;
  // How far the app's clock is behind. It never jumps, so nothing skips.
  const lag = (time = real.now()) => behind + (on ? Math.max(0, time - since) * (1 - pace) : 0);
  const usual = new Map();
  const slowDown = () => {
    watching = undefined;
    if (!on) return;
    for (const animation of document.getAnimations()) {
      if (usual.has(animation)) continue;
      usual.set(animation, animation.playbackRate);
      animation.playbackRate *= pace;
    }
    for (const animation of usual.keys())
      if (animation.playState === 'finished' || animation.playState === 'idle') usual.delete(animation);
    watching = real.frame(slowDown);
  };
  // Only once it is used, so that an app at its usual speed has the browser's own.
  function patch() {
    patched = true;
    performance.now = () => {
      const time = real.now();
      return time - lag(time);
    };
    view.Date.now = () => real.date() - Math.round(lag());
    view.requestAnimationFrame = (step) => real.frame((time) => step(time - lag(time)));
    view.setTimeout = (step, wait = 0, ...rest) =>
      real.timeout(step, on && wait > 0 && wait <= longest ? wait / pace : wait, ...rest);
  }
  return {
    get on() {
      return on;
    },
    set(next) {
      if (next === on) return;
      if (!patched) patch();
      const time = real.now();
      behind = lag(time);
      since = time;
      on = next;
      if (on) watching ??= real.frame(slowDown);
      else {
        for (const [animation, rate] of usual) animation.playbackRate = rate;
        usual.clear();
      }
    },
  };
}
