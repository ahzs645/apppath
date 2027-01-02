// iPhones in points, by the numbers that Apple's own Simulator reports. `top`
// and `bottom` are the safe area, `turned` the same for the phone on its side.
const phone = (year, name, size, rest) => ({ year, name, size, scale: 3, ...rest });
const island = (year, name, size, engine, { top = 59, corner = 55, status = 54 } = {}) =>
  phone(year, name, size, {
    corner,
    top,
    bottom: 34,
    status,
    cutout: 'island',
    turned: { top: 0, side: top, bottom: 20 },
    engine,
  });
const notch = (year, name) =>
  phone(year, name, [390, 844], {
    corner: 47.33,
    top: 47,
    bottom: 34,
    status: 47,
    cutout: 'notch',
    turned: { top: 0, side: 47, bottom: 21 },
    engine: 'iphone-16e',
  });
const wide = { top: 62, corner: 62 };

export const devices = {
  // Closed it shows its cover screen, opened the one inside. The sizes and the
  // corners are the Simulator's. The insets are measured on a recording of iOS
  // 27.1, except the inside screen held upright, which is an estimate.
  duo: {
    year: 'iPhone Duo',
    name: 'iPhone Duo',
    scale: 3,
    corner: 55,
    engine: 'iphone-duo',
    screens: {
      cover: {
        size: [466, 678],
        // From the top left, clockwise. The hinge is on the left.
        corners: [8, 59, 59, 8],
        cutout: 'camera',
        upright: { top: 20, bottom: 34, right: 77, rail: true },
        turned: { top: 20, bottom: 20, right: 77, rail: true },
      },
      inner: {
        size: [951, 669],
        corners: [55, 55, 55, 55],
        cutout: 'hidden',
        upright: { top: 20, bottom: 34, right: 77, rail: true },
        turned: { top: 44, bottom: 34 },
      },
    },
  },
  // Its insets are taken from the 17 Pro, which has the same screen.
  '18-pro': island('iPhone 18', 'iPhone 18 Pro', [402, 874], 'iphone-17-pro', wide),
  '18-pro-max': island('iPhone 18', 'iPhone 18 Pro Max', [440, 956], 'iphone-17-pro-max', wide),
  '17e': notch('iPhone 17', 'iPhone 17e'),
  17: island('iPhone 17', 'iPhone 17', [402, 874], 'iphone-17-pro', wide),
  '17-pro': island('iPhone 17', 'iPhone 17 Pro', [402, 874], 'iphone-17-pro', wide),
  '17-pro-max': island('iPhone 17', 'iPhone 17 Pro Max', [440, 956], 'iphone-17-pro-max', wide),
  air: island('iPhone 17', 'iPhone Air', [420, 912], 'iphone-air', { top: 68, corner: 62 }),
  '16e': notch('iPhone 16', 'iPhone 16e'),
  16: island('iPhone 16', 'iPhone 16', [393, 852], 'iphone-15'),
  '16-plus': island('iPhone 16', 'iPhone 16 Plus', [430, 932], 'iphone-15-plus'),
  '16-pro': island('iPhone 16', 'iPhone 16 Pro', [402, 874], 'iphone-17-pro', wide),
  '16-pro-max': island('iPhone 16', 'iPhone 16 Pro Max', [440, 956], 'iphone-17-pro-max', wide),
  15: island('iPhone 15', 'iPhone 15', [393, 852], 'iphone-15'),
  '15-plus': island('iPhone 15', 'iPhone 15 Plus', [430, 932], 'iphone-15-plus'),
  '15-pro': island('iPhone 15', 'iPhone 15 Pro', [393, 852], 'iphone-15'),
  '15-pro-max': island('iPhone 15', 'iPhone 15 Pro Max', [430, 932], 'iphone-15-plus'),
  14: notch('iPhone 14', 'iPhone 14'),
  '14-pro': island('iPhone 14', 'iPhone 14 Pro', [393, 852], 'iphone-15'),
  se: phone('iPhone SE', 'iPhone SE (3rd generation)', [375, 667], {
    scale: 2,
    corner: 0,
    top: 20,
    bottom: 0,
    status: 20,
    cutout: 'none',
    turned: { top: 0, side: 0, bottom: 0 },
    engine: 'iphone-se-3',
  }),
};
// In the order of a list, newest first.
export const families = [
  'iPhone Duo',
  'iPhone 18',
  'iPhone 17',
  'iPhone 16',
  'iPhone 15',
  'iPhone 14',
  'iPhone SE',
].map((year) => [year, Object.keys(devices).filter((id) => devices[id].year === year)]);
export const usualDevice = '17-pro';
// Common sizes of Android phones, not particular ones.
const android = (name, size, rest) =>
  phone('Android', name, size, {
    maker: 'android',
    corner: 40,
    top: 40,
    bottom: 24,
    status: 40,
    cutout: 'camera',
    // Its camera is on one side only.
    turned: { top: 28, side: 40, right: 0, bottom: 24 },
    ...rest,
  });
// Its camera is in the status bar, whichever way it is held.
const wideAndroid = (name, size, corner) =>
  android(name, size, { corner, turned: { top: 40, side: 0, bottom: 24 } });
export const androids = {
  android: android('Android phone', [412, 915]),
  'android-small': android('Small Android phone', [360, 740], { corner: 28 }),
  'android-tall': android('Tall Android phone', [384, 960]),
  'android-short': android('Short Android phone', [360, 640], { corner: 20 }),
  'android-large': android('Large Android phone', [448, 997], { corner: 44 }),
  'android-cover': android('Foldable, closed', [369, 905], { corner: 24 }),
  'android-inner': wideAndroid('Foldable, open', [852, 883], 28),
  'android-tablet': wideAndroid('Android tablet', [800, 1280], 20),
};
export const usualAndroid = 'android';
const all = { ...devices, ...androids };
export const deviceOf = (id) => (Object.hasOwn(all, id) ? all[id] : all[usualDevice]);
export const isAndroid = (id) => Object.hasOwn(androids, id);

/** The buttons that a device has, by its name here. */
export function buttonsOf(id) {
  if (id === 'se') return ['side', 'up', 'down', 'silent'];
  if (id === 'duo') return ['side', 'up', 'down', 'camera'];
  const action = /^(?:15-pro|16|17|18|air)/.test(id);
  const camera = /^(?:16|17|18|air)/.test(id) && !/e$/.test(id);
  return ['side', 'up', 'down', action ? 'action' : 'silent', ...(camera ? ['camera'] : [])];
}

// The screen that a page of this size is on. An app on a phone that folds sees
// only its new size, as it does on the real one.
export function screenOf(device, width, height) {
  if (!device.screens) return { cutout: device.cutout, landscape: width > height };
  const cover = Math.max(width, height) < 800;
  const { size, cutout, upright, turned } = device.screens[cover ? 'cover' : 'inner'];
  const isTurned = width > height !== size[0] > size[1];
  const { rail = false, right = 0, top, bottom } = isTurned ? turned : upright;
  return { cutout, rail, turned: isTurned, safe: { top, bottom, left: 0, right }, landscape: false };
}

export function safeArea(device, width, height) {
  const screen = screenOf(device, width, height);
  if (screen.safe) return screen.safe;
  const { top, bottom, turned } = device;
  return screen.landscape
    ? { top: turned.top, bottom: turned.bottom, left: turned.side, right: turned.right ?? turned.side }
    : { top, bottom, left: 0, right: 0 };
}

// iPhone's language setting. An app that is not translated keeps its words and
// writes its dates and numbers in the chosen way. The last one turns the
// layout around without another language, as Xcode's pseudolanguage does.
export const locales = {
  'en-US': 'English (US)',
  'en-GB': 'English (UK)',
  'en-CA': 'English (Canada)',
  'en-AU': 'English (Australia)',
  ar: 'Arabic',
  'zh-Hans-CN': 'Chinese (Simplified)',
  'zh-Hant-TW': 'Chinese (Traditional)',
  'cs-CZ': 'Czech',
  'da-DK': 'Danish',
  'nl-NL': 'Dutch',
  'fi-FI': 'Finnish',
  'fr-FR': 'French',
  'fr-CA': 'French (Canada)',
  'de-DE': 'German',
  'el-GR': 'Greek',
  'he-IL': 'Hebrew',
  'hi-IN': 'Hindi',
  'hu-HU': 'Hungarian',
  'id-ID': 'Indonesian',
  'it-IT': 'Italian',
  'ja-JP': 'Japanese',
  'ko-KR': 'Korean',
  'nb-NO': 'Norwegian',
  'pl-PL': 'Polish',
  'pt-BR': 'Portuguese (Brazil)',
  'pt-PT': 'Portuguese (Portugal)',
  'ro-RO': 'Romanian',
  'ru-RU': 'Russian',
  'es-ES': 'Spanish',
  'es-MX': 'Spanish (Mexico)',
  'sv-SE': 'Swedish',
  'th-TH': 'Thai',
  'tr-TR': 'Turkish',
  'uk-UA': 'Ukrainian',
  'vi-VN': 'Vietnamese',
  rtl: 'Right to left, in English',
};
export const rightToLeft = (locale) => /^(?:ar|he|rtl)\b/.test(locale);
export const languageOf = (locale) => (locale === 'rtl' ? 'en-US' : locale);

// A place as its latitude and longitude, the way maps write it.
export function isSpot(text) {
  const [, latitude, longitude] = /^(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)$/.exec(text) || [];
  return Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180;
}

// Colours as people with each kind of colour blindness see them, and greys. The
// numbers are from Machado, Oliveira and Fernandes, 2009, for linear light.
export const colourFilters = {
  grey: ['Greyscale', [0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722]],
  protan: [
    'No red cones (protanopia)',
    [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  ],
  deutan: [
    'No green cones (deuteranopia)',
    [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
  ],
  tritan: [
    'No blue cones (tritanopia)',
    [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039],
  ],
};

// The clock of a picture test starts here each time and then runs on.
export const testTime = '2026-06-09T09:41:00';

export const timeZones = {
  'America/Vancouver': 'Vancouver, Prince George',
  'America/Edmonton': 'Calgary, Edmonton',
  'America/Toronto': 'Toronto',
  'America/St_Johns': 'St John’s',
  'America/New_York': 'New York',
  'America/Sao_Paulo': 'São Paulo',
  UTC: 'UTC',
  'Europe/London': 'London',
  'Europe/Paris': 'Paris',
  'Asia/Dubai': 'Dubai',
  'Asia/Kolkata': 'Mumbai, Delhi',
  'Asia/Kathmandu': 'Kathmandu',
  'Asia/Tokyo': 'Tokyo',
  'Australia/Sydney': 'Sydney',
  'Pacific/Auckland': 'Auckland',
};

// Where the phone says it is, as a name, a longitude and a latitude. Then its speed
// and the line that it follows, for one that moves.
export const places = {
  unbc: ['UNBC campus', -122.8136, 53.8925],
  downtown: ['Prince George, downtown', -122.7494, 53.9169],
  forests: ['Forests for the World', -122.8372, 53.9016],
  vancouver: ['Vancouver', -123.1207, 49.2827],
  london: ['London', -0.1276, 51.5072],
  // These move, in metres a second, round and round. The corners were put on a map
  // by hand, so they follow paths and roads only roughly.
  walk: [
    'Walking round UNBC',
    -122.8136,
    53.8925,
    1.4,
    [
      [-122.8136, 53.8925],
      [-122.8118, 53.8931],
      [-122.8102, 53.8922],
      [-122.8109, 53.8909],
      [-122.8131, 53.8906],
      [-122.8149, 53.8914],
    ],
  ],
  drive: [
    'Driving in Prince George',
    -122.7494,
    53.9169,
    14,
    [
      [-122.7494, 53.9169],
      [-122.7598, 53.9128],
      [-122.7702, 53.9087],
      [-122.7771, 53.9002],
      [-122.7664, 53.8958],
      [-122.7533, 53.9009],
      [-122.7441, 53.9093],
    ],
  ],
};
// Nothing means the place that the browser gives, and null that it is not allowed.
export function placeOf(choice) {
  if (choice === 'browser') return undefined;
  if (choice === 'off') return null;
  const [, longitude, latitude] = places[choice] || [choice, ...choice.split(',').map(Number).reverse()];
  return { latitude, longitude };
}

const rad = Math.PI / 180;
const metres = ([lng, lat], [lng2, lat2]) =>
  Math.hypot((lng2 - lng) * Math.cos(((lat + lat2) / 2) * rad), lat2 - lat) * 111320;
/** Where a phone that moves is after some seconds, or nothing for one that stays. */
export function placeAfter(choice, seconds) {
  const [, , , speed, line] = places[choice] || [];
  if (!line) return undefined;
  const legs = line.map((from, i) => [from, line[(i + 1) % line.length]]);
  let left = (seconds * speed) % legs.reduce((sum, leg) => sum + metres(...leg), 0);
  const [from, to] = legs.find((leg) => left <= metres(...leg) || void (left -= metres(...leg))) || legs[0];
  const share = left / metres(from, to);
  const east = (to[0] - from[0]) * Math.cos(from[1] * rad);
  return {
    longitude: from[0] + (to[0] - from[0]) * share,
    latitude: from[1] + (to[1] - from[1]) * share,
    heading: (Math.atan2(east, to[1] - from[1]) / rad + 360) % 360,
    speed,
  };
}
