// A small map that sets where the phone is. Tap it or drag the pin. MapLibre and
// the map load only once this part of the panel is on the screen.
import { placeOf } from './devices.js';

const style = 'https://tiles.openfreemap.org/styles/positron';
const home = [-122.7494, 53.9169];

const library = (tag, attributes) =>
  new Promise((done, failed) => {
    const el = Object.assign(document.createElement(tag), attributes, { onload: done, onerror: failed });
    document.head.append(el);
  });
let loaded;
const load = () =>
  (loaded ||= Promise.all([
    library('link', { rel: 'stylesheet', href: './lab/mobile/maplibre-gl.css' }),
    library('script', { src: './lab/mobile/maplibre-gl.js' }),
  ])).catch((error) => {
    loaded = undefined;
    throw error;
  });

// `choose` takes a place as "latitude,longitude".
export function createPlaceMap(box, note, choose) {
  let map, pin, choice, timer;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const text = ({ lat, lng }) => {
    const turn = ((((lng + 180) % 360) + 360) % 360) - 180;
    return lat.toFixed(5) + ',' + turn.toFixed(5);
  };
  const point = () => {
    const place = choice && placeOf(choice);
    return place && [place.longitude, place.latitude];
  };
  // Shows the place, and brings it into view unless it is there already.
  function show(move = true) {
    if (!map) return;
    const at = point();
    if (!at) return pin.remove();
    pin.setLngLat(at).addTo(map);
    if (move && !map.getBounds().contains(at)) map.jumpTo({ center: at, zoom: Math.max(map.getZoom(), 11) });
  }
  async function start() {
    try {
      await load();
    } catch {
      note.textContent = 'The map could not be loaded. Write the place as numbers instead.';
      return;
    }
    if (map) return;
    const { maplibregl } = window;
    map = new maplibregl.Map({
      container: box,
      style,
      center: point() || home,
      zoom: 11,
      attributionControl: { compact: false },
      dragRotate: false,
      pitchWithRotate: false,
      fadeDuration: calm.matches ? 0 : 200,
    });
    map.touchZoomRotate.disableRotation();
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    pin = new maplibregl.Marker({ draggable: true, color: '#0a84ff' });
    pin.getElement().setAttribute('aria-label', 'Where the phone is');
    map.on('click', ({ lngLat }) => choose(text(lngLat)));
    // The app hears of the way there too, a few times a second.
    pin.on('drag', () => {
      timer ||= setTimeout(() => {
        timer = undefined;
        choose(text(pin.getLngLat()));
      }, 250);
    });
    pin.on('dragend', () => {
      clearTimeout(timer);
      timer = undefined;
      choose(text(pin.getLngLat()));
    });
    map.on('error', () => {
      if (!map.isStyleLoaded())
        note.textContent = 'The map needs a connection. You can write the place as numbers.';
    });
    map.once('load', () => (note.textContent = 'Tap the map or drag the pin to move the phone.'));
    box.dataset.ready = '';
    show();
  }
  new IntersectionObserver((seen, watcher) => {
    if (!seen.some(({ isIntersecting }) => isIntersecting)) return;
    watcher.disconnect();
    start();
  }).observe(box);
  return {
    set(next) {
      if (next === choice) return;
      choice = next;
      show(!timer);
    },
  };
}
