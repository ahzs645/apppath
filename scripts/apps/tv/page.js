// A TV with its remote, or a watch with its crown, and an app on it.
//   ?on=tv | watch   ?device=watch-46   ?scheme=dark | light   ?app=/address of a project
//   ?source=/address of Swift files   ?view=TrailView
import { createRemote } from './remote.js';
import { screens } from './screens.js';
import { openSwift } from './swift.js';

const query = new URLSearchParams(location.search);
const $ = (selector) => document.querySelector(selector);
const page = document.documentElement;
const app = query.get('app');
const on = query.get('on') === 'watch' && !app ? 'watch' : 'tv';
const named = query.get('device');
const id =
  named?.startsWith(on === 'tv' ? 'apple-tv' : 'watch') && screens[named]
    ? named
    : on === 'tv'
      ? 'apple-tv'
      : 'watch-46';
const device = screens[id];
page.dataset.on = on;
page.style.setProperty('--corner', device.corner + 'px');
for (const link of document.querySelectorAll('nav a')) {
  if (link.dataset.on === on) link.setAttribute('aria-current', 'page');
  const next = new URLSearchParams(query);
  next.set('on', link.dataset.on);
  next.delete('device');
  link.search = next;
}
// A React Native TV app has no watch.
document.querySelector('nav').hidden = !!app;

const stage = $('#stage');
const glass = $('#glass');
const [width, height] = device.size;
Object.assign(glass.style, { width: width + 'px', height: height + 'px' });
function fit() {
  const { clientWidth, clientHeight } = stage;
  const most = on === 'tv' ? 1 : 2;
  const scale = Math.min(
    most,
    (clientWidth - device.around) / width,
    (clientHeight - device.around) / height,
  );
  stage.style.setProperty('--scale', Math.max(0.1, scale));
  stage.style.setProperty('--width', width * scale + 'px');
  stage.style.setProperty('--height', height * scale + 'px');
}
new ResizeObserver(fit).observe(stage);
fit();

const status = $('#status');
const say = (text, wrong) => {
  status.textContent = text;
  status.toggleAttribute('data-wrong', !!wrong);
};

/** A React Native project in a frame. Its own page has the focus and hears the remote. */
async function openProject() {
  const frame = document.createElement('iframe');
  frame.title = 'TV app';
  Object.assign(frame, { width, height, src: app });
  glass.append(frame);
  await new Promise((done) => frame.addEventListener('load', done, { once: true }));
  remote.listen(frame.contentWindow);
  frame.addEventListener('load', () => remote.listen(frame.contentWindow));
  return { press: (name) => frame.contentWindow.appPathTV?.press(name) };
}

let shown;
const presses = [];
const remote = createRemote((name) => {
  presses.push(name);
  page.dataset.pressed = name;
  shown?.press(name);
});
window.appPathTV = {
  presses,
  press: (name) => (remote.down(name), remote.up(name)),
  state: () => shown?.state?.(),
};
remote.listen(window);
for (const button of document.querySelectorAll('[data-press]')) {
  const name = button.dataset.press;
  button.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    remote.down(name);
  });
  for (const kind of ['pointerup', 'pointercancel']) button.addEventListener(kind, () => remote.up(name));
  // A screen reader presses without a pointer.
  button.addEventListener('click', (event) => event.detail === 0 && (remote.down(name), remote.up(name)));
}

const choose = $('#device');
for (const [key, { name }] of Object.entries(screens))
  if (key.startsWith(on === 'tv' ? 'apple' : 'watch')) choose.append(new Option(name, key));
choose.value = id;
choose.hidden = choose.options.length < 2;
const go = (name, value) => {
  query.set(name, value);
  location.search = query;
};
choose.addEventListener('change', () => go('device', choose.value));
const scheme = query.get('scheme') === 'light' ? 'light' : 'dark';
const light = $('#light');
// A watch is always dark.
light.hidden = on === 'watch' || !!app;
light.textContent = scheme === 'dark' ? 'Light' : 'Dark';
light.addEventListener('click', () => go('scheme', scheme === 'dark' ? 'light' : 'dark'));

// A TV can hide the edges of a picture. What matters stays inside this line.
$('#safe').addEventListener('click', ({ currentTarget: button }) => {
  const shows = button.getAttribute('aria-pressed') !== 'true';
  button.setAttribute('aria-pressed', shows);
  $('#edge').hidden = !shows;
});

// `npm run tv` says when a Swift file changed.
if (query.has('source')) new EventSource('/swift/changes').onmessage = () => location.reload();

try {
  shown = await (app
    ? openProject()
    : openSwift({
        glass,
        on,
        id,
        device,
        scheme: on === 'watch' ? 'dark' : scheme,
        crown: $('#crown'),
        address: query.get('source'),
        view: query.get('view'),
      }));
  say(shown.warning ?? '', shown.warning);
  page.dataset.screen = 'ready';
} catch (error) {
  say(error.message, true);
  console.error(error);
}
