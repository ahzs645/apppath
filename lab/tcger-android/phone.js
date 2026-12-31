// The phone around TCGer's Android app: its bars, its settings and what the
// viewer asks of it.
import { createSettings } from '../controls/settings.js';
import { keepCanvas } from '../board/keep-canvas.js';
import { deviceOf, isAndroid, rightToLeft, languageOf, safeArea, usualAndroid } from '../views/devices.js';
import { reportFeedback } from '../views/feedback.js';
import { still } from '../views/still.js';
import { notify } from './notice.js';
import { look } from './look.js';

keepCanvas(window, window !== window.top);
// Before the app, so that it finds the phone's language, clock and time zone.
const settings = createSettings(window);

const root = document.documentElement;
const status = document.querySelector('#status');
const clock = document.querySelector('time');
const query = new URLSearchParams(location.search);
// Android has seven steps from 85% to 200%.
const scales = { XS: 0.85, S: 0.85, M: 1, L: 1, XL: 1.15, XXL: 1.3, XXXL: 1.5, AXM: 1.8 };
const scaleOf = (text) => scales[text] || (text?.startsWith('AX') ? 2 : 1);
const themes = { light: 'light', dark: 'dark' };

let app;
if (matchMedia('(pointer: coarse) and (max-width: 600px)').matches && window === window.top)
  root.dataset.alone = '';
function area() {
  if ('alone' in root.dataset) return { top: 0, bottom: 0, left: 0 };
  const { device } = settings.get();
  return safeArea(deviceOf(isAndroid(device) ? device : usualAndroid), innerWidth, innerHeight);
}
function tellTime() {
  const now = new Date();
  clock.textContent = now.getHours() + ':' + String(now.getMinutes()).padStart(2, '0');
}
function show() {
  const { scheme, text, motion, borders } = settings.get();
  const { top, bottom, left } = area();
  root.style.colorScheme = themes[scheme] || 'light dark';
  root.style.setProperty('--top', top + 'px');
  root.style.setProperty('--left', left + 'px');
  tellTime();
  if (!app) return;
  app.setTheme(themes[scheme] || 'system');
  app.setFontScale(scaleOf(text));
  app.setSafeArea(top, bottom);
  app.setReduceMotion(motion === 'reduce');
  app.showLayoutBounds(borders);
}
// A dialog that opens later has not heard of the borders yet.
setInterval(() => app && settings.get().borders && app.showLayoutBounds(true), 300);
addEventListener('resize', show);
settings.subscribe(show);
setInterval(tellTime, 5000);
const openLink = (link) => app?.openLink(link);
window.AppPathDevice = {
  settings,
  openLink,
  notify: (notice) => notify({ seconds: settings.get().banner, ...notice, open: openLink }),
  /** The texts, the touch targets and the composables on the screen. See src/preview/Inspect.kt. */
  look: () => app && look(app, area().left),
};
show();
reportFeedback();

// The preview has no network. What the app asks for still goes into the list.
window.appPathAsked = (url, method, headers, body) =>
  settings.network.note({
    url,
    method,
    type: 'OkHttp',
    asked: Object.fromEntries(
      headers
        .split('\n')
        .filter(Boolean)
        .map((line) => [line.slice(0, line.indexOf(':')).toLowerCase(), line.slice(line.indexOf(':') + 2)]),
    ),
    ...(body && { sent: body.slice(0, 20000), sentLength: body.length }),
    ms: 0,
    failed: 'no network',
  });

// The programs are sent compressed. Some hosts name that in a header, and the
// browser has then unpacked them already.
const fetched = window.fetch;
window.fetch = async (input, init) => {
  const url = new URL(input?.url || input, location.href);
  if (!url.pathname.endsWith('.wasm') || url.origin !== location.origin) return fetched(input, init);
  const response = await fetched(url.pathname + '.gz', init);
  if (!response.ok) return response;
  const plain = /\bgzip\b/i.test(response.headers.get('Content-Encoding') || '');
  return new Response(plain ? response.body : response.body.pipeThrough(new DecompressionStream('gzip')), {
    headers: { 'Content-Type': 'application/wasm' },
  });
};

const wanted = query.get('view') || 'home';
const { scheme, text, motion, locale } = settings.get();
globalThis.tcgerAndroid = {
  theme: themes[scheme] || 'system',
  fontScale: scaleOf(text),
  screen: wanted === 'home' ? '' : wanted,
  safeTop: area().top,
  safeBottom: area().bottom,
  reduceMotion: motion === 'reduce',
  locale: locale === 'auto' ? navigator.language : languageOf(locale),
  rightToLeft: rightToLeft(locale),
};
// The app names each screen that it opens. It starts on Home and goes on.
addEventListener('tcger-android', ({ detail: { name, value } }) => {
  if (name !== 'screen') return;
  root.dataset.screen = value;
  if (value.split(/[/?]/)[0] !== wanted.split('/')[0] || root.dataset.android) return;
  status.remove();
  // The screen comes in with a movement.
  still({ contentDocument: document, isConnected: true }, { most: 500 }).then(
    () => (root.dataset.android = 'ready'),
  );
});
try {
  app = await import('./app.mjs');
  show();
} catch (error) {
  status.dataset.error = 'true';
  status.textContent = 'Could not start TCGer. Reload to try again, or use a newer browser.';
  console.error(error);
}
