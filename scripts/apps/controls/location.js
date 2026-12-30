// Where the phone says it is. The app asks through the browser's geolocation or
// through Expo's, which AppPath answers with the same place.
import { placeOf } from '../views/devices.js';

const position = ({ latitude, longitude }) => ({
  coords: {
    latitude,
    longitude,
    accuracy: 8,
    altitude: null,
    altitudeAccuracy: null,
    heading: null,
    speed: null,
  },
  timestamp: Date.now(),
});
const refused = {
  code: 1,
  message: 'User denied Geolocation',
  PERMISSION_DENIED: 1,
  POSITION_UNAVAILABLE: 2,
  TIMEOUT: 3,
};

export function installLocation(view, choice) {
  const native = view.navigator.geolocation;
  let place = placeOf(choice);
  const watches = new Map();
  // The status bar shows an arrow while an app follows the phone's place.
  const mark = () =>
    view.document?.documentElement.toggleAttribute('data-locating', !!place && watches.size > 0);
  let last = 0;
  // Answers come later, as they do from a real one.
  const answer = (found, failed) =>
    view.setTimeout(() => (place ? found(position(place)) : failed?.(refused)), 60);
  const own = {
    getCurrentPosition(found, failed, options) {
      if (place === undefined) return native.getCurrentPosition(found, failed, options);
      answer(found, failed);
    },
    watchPosition(found, failed, options) {
      const id = ++last;
      if (place === undefined) watches.set(id, { real: native.watchPosition(found, failed, options) });
      else {
        watches.set(id, { found, failed });
        answer(found, failed);
      }
      mark();
      return id;
    },
    clearWatch(id) {
      const watch = watches.get(id);
      watches.delete(id);
      mark();
      if (watch?.real !== undefined) native.clearWatch(watch.real);
    },
  };
  Object.defineProperty(view.navigator, 'geolocation', {
    configurable: true,
    get: () => (place === undefined ? native : own),
  });
  return {
    get: () => place,
    set(next) {
      if (next === choice) return;
      choice = next;
      place = placeOf(choice);
      mark();
      if (place !== undefined)
        for (const { found, failed } of watches.values()) if (found) answer(found, failed);
    },
  };
}
