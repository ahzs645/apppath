// Where the phone says it is. The app asks through the browser's geolocation or
// through Expo's, which AppPath answers with the same place.
import { placeAfter, placeOf } from '../views/devices.js';

const position = ({ latitude, longitude, heading = null, speed = null }, accuracy) => ({
  coords: { latitude, longitude, accuracy, altitude: null, altitudeAccuracy: null, heading, speed },
  timestamp: Date.now(),
});
const refused = {
  code: 1,
  message: 'User denied Geolocation',
  PERMISSION_DENIED: 1,
  POSITION_UNAVAILABLE: 2,
  TIMEOUT: 3,
};

/** `state` gives the phone's settings as they are now. */
export function installLocation(view, choice, state = () => ({})) {
  const native = view.navigator.geolocation;
  let place = placeOf(choice);
  // How far along its line a moving place is, in seconds at its usual speed.
  let gone = 0;
  let seen = Date.now();
  const along = () => {
    gone += ((Date.now() - seen) / 1000) * ((state().pace ?? 100) / 100);
    seen = Date.now();
    return gone;
  };
  // The whole phone asks somebody first. See system/install.js.
  let guard;
  const watches = new Map();
  // The status bar shows an arrow while an app follows the phone's place.
  const mark = () =>
    view.document?.documentElement.toggleAttribute('data-locating', !!place && watches.size > 0);
  const now = () => {
    const there = place && placeAfter(choice, along());
    return there ? { ...there, speed: (there.speed * (state().pace ?? 100)) / 100 } : place;
  };
  let last = 0;
  const tell = (found, failed) => {
    const there = now();
    if (there) found(position(there, state().accuracy ?? 8));
    else failed?.(refused);
  };
  // Answers come later, as they do from a real one.
  const answer = (found, failed) => view.setTimeout(() => tell(found, failed), 60);
  const allowed = async () => !guard || place === null || guard();
  const own = {
    async getCurrentPosition(found, failed, options) {
      if (!(await allowed())) return failed?.(refused);
      if (place === undefined) return native.getCurrentPosition(found, failed, options);
      answer(found, failed);
    },
    watchPosition(found, failed, options) {
      const id = ++last;
      watches.set(id, {});
      allowed().then((yes) => {
        // It can be cleared before somebody answers the question.
        if (!watches.has(id)) return;
        if (!yes) return failed?.(refused);
        if (place === undefined) watches.set(id, { real: native.watchPosition(found, failed, options) });
        else {
          watches.set(id, { found, failed });
          answer(found, failed);
        }
        mark();
        move();
      });
      return id;
    },
    clearWatch(id) {
      const watch = watches.get(id);
      watches.delete(id);
      mark();
      move();
      if (watch?.real !== undefined) native.clearWatch(watch.real);
    },
  };
  // A place that moves is told again every second, for as long as somebody follows it.
  let timer;
  function move() {
    const moves = place && placeAfter(choice, 0) && watches.size;
    if (!moves) timer = void view.clearInterval(timer);
    else
      timer ??= view.setInterval(() => {
        for (const { found, failed } of [...watches.values()]) if (found) tell(found, failed);
      }, 1000);
  }
  Object.defineProperty(view.navigator, 'geolocation', {
    configurable: true,
    get: () => (place === undefined && !guard ? native : own),
  });
  return {
    get: now,
    guard: (next) => (guard = next),
    set(next) {
      if (next === choice) return;
      choice = next;
      place = placeOf(choice);
      gone = 0;
      seen = Date.now();
      mark();
      move();
      if (place !== undefined)
        for (const { found, failed } of watches.values()) if (found) answer(found, failed);
    },
  };
}
