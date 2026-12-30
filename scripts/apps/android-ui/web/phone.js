// The phone around TCGer's Android app: its bars, its settings and what the
// viewer asks of it.
import { reportFeedback } from '../views/feedback.js';
import { still } from '../views/still.js';
import { keepCanvas } from '../board/keep-canvas.js';
import { installSlowMotion } from '../views/slow-motion.js';

keepCanvas(window);
const slowMotion = installSlowMotion(window);

const root = document.documentElement;
const status = document.querySelector('#status');
const clock = document.querySelector('time');
const query = new URLSearchParams(location.search);
const sideways = matchMedia('(orientation: landscape)');
// Android has seven steps from 85% to 200%.
const scales = { XS: 0.85, S: 0.85, M: 1, L: 1, XL: 1.15, XXL: 1.3, XXXL: 1.5, AXM: 1.8 };
const scaleOf = (text) => scales[text] || (text?.startsWith('AX') ? 2 : 1);
const themes = { light: 'light', dark: 'dark' };

let app,
  settings = {
    scheme: query.get('ap-scheme') || 'auto',
    text: query.get('ap-text') || 'L',
    clock: query.get('ap-clock') || 'real',
    slowmo: query.get('ap-slowmo') === '1',
  };
if (matchMedia('(pointer: coarse) and (max-width: 600px)').matches && window === window.top)
  root.dataset.alone = '';
const safe = () => ('alone' in root.dataset ? [0, 0] : [sideways.matches ? 28 : 40, 24]);
const tellTime = () => {
  const now = new Date();
  clock.textContent =
    settings.clock === 'test' ? '9:41' : now.getHours() + ':' + String(now.getMinutes()).padStart(2, '0');
};
function show() {
  root.style.colorScheme = themes[settings.scheme] || 'light dark';
  tellTime();
  if (!app) return;
  app.setTheme(themes[settings.scheme] || 'system');
  app.setFontScale(scaleOf(settings.text));
  app.setSafeArea(...safe());
}
sideways.addEventListener('change', show);
setInterval(tellTime, 5000);
window.AppPathDevice = {
  settings: {
    set(next) {
      const { scheme, text, clock, slowmo } = next;
      settings = { ...settings, scheme, text, clock, slowmo };
      slowMotion.set(slowmo);
      show();
    },
  },
};
show();
reportFeedback();
// The app opens at its usual speed. It is slow from the first touch.
addEventListener('pointerdown', () => slowMotion.set(settings.slowmo), { capture: true, once: true });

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
const [top, bottom] = safe();
globalThis.tcgerAndroid = {
  theme: themes[settings.scheme] || 'system',
  fontScale: scaleOf(settings.text),
  screen: wanted === 'home' ? '' : wanted,
  safeTop: top,
  safeBottom: bottom,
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
