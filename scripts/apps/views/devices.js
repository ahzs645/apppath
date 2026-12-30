// iPhones by the numbers that Apple's own Simulator reports for iOS 26, in
// points. `side`, `low` and `high` are the safe area of the phone on its side.
export const devices = {
  se: {
    name: 'iPhone SE',
    size: [375, 667],
    corner: 0,
    top: 20,
    bottom: 0,
    status: 20,
    cutout: 'none',
    turned: { top: 0, side: 0, bottom: 0 },
    engine: 'iphone-se-3',
  },
  '16e': {
    name: 'iPhone 16e',
    size: [390, 844],
    corner: 47.33,
    top: 47,
    bottom: 34,
    status: 47,
    cutout: 'notch',
    turned: { top: 0, side: 47, bottom: 21 },
    engine: 'iphone-16e',
  },
  '17-pro': {
    name: 'iPhone 17 Pro',
    size: [402, 874],
    corner: 62,
    top: 62,
    bottom: 34,
    status: 54,
    cutout: 'island',
    turned: { top: 0, side: 62, bottom: 20 },
    engine: 'iphone-17-pro',
  },
  air: {
    name: 'iPhone Air',
    size: [420, 912],
    corner: 62,
    top: 68,
    bottom: 34,
    status: 54,
    cutout: 'island',
    turned: { top: 0, side: 68, bottom: 20 },
    engine: 'iphone-air',
  },
  '17-pro-max': {
    name: 'iPhone 17 Pro Max',
    size: [440, 956],
    corner: 62,
    top: 62,
    bottom: 34,
    status: 54,
    cutout: 'island',
    turned: { top: 0, side: 62, bottom: 20 },
    engine: 'iphone-17-pro-max',
  },
};
export const usualDevice = '17-pro';
export const deviceOf = (id) => devices[id] || devices[usualDevice];

export function safeArea(device, landscape) {
  const { top, bottom, turned } = device;
  return landscape
    ? { top: turned.top, bottom: turned.bottom, left: turned.side, right: turned.side }
    : { top, bottom, left: 0, right: 0 };
}

// iPhone's language setting. An app that is not translated keeps its words and
// writes its dates and numbers in the chosen way. The last one turns the
// layout around without another language, as Xcode's pseudolanguage does.
export const locales = {
  'en-US': 'English (US)',
  'en-GB': 'English (UK)',
  'fr-FR': 'French',
  'de-DE': 'German',
  'es-ES': 'Spanish',
  'it-IT': 'Italian',
  'pt-BR': 'Portuguese (Brazil)',
  'ja-JP': 'Japanese',
  ar: 'Arabic',
  'he-IL': 'Hebrew',
  rtl: 'Right to left, in English',
};
export const rightToLeft = (locale) => /^(?:ar|he|rtl)\b/.test(locale);
export const languageOf = (locale) => (locale === 'rtl' ? 'en-US' : locale);

// The clock of a picture test starts here each time and then runs on.
export const testTime = '2026-06-09T09:41:00';
