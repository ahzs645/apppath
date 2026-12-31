// Face ID, by a setting: it knows you, it does not, or it was never set up.
import { addStyle, make, stillness } from './sheet.js';
import { playHaptic } from '../controls/haptics.js';

const looking =
  'M18 26v-6q0-4 4-4h5M46 26v-6q0-4-4-4h-5M18 40v6q0 4 4 4h5M46 40v6q0 4-4 4h-5M26 29v3M38 29v3M32 29v6h-2M27 40q5 4 10 0';
const known = 'm20 33 8 8 16-17';
const unknown = 'm23 24 18 18M41 24 23 42';
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

export async function lookAtFace(knows) {
  addStyle();
  const calm = stillness();
  const box = make('div', { class: 'ap-face', role: 'status', 'aria-label': 'Face ID is looking' });
  box.innerHTML = `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="${looking}"/></svg>`;
  document.body.append(box);
  const small = { width: '126px', height: '37px', marginLeft: '-63px', borderRadius: '30px' };
  const large = { width: '150px', height: '150px', marginLeft: '-75px', borderRadius: '44px' };
  const grow = box.animate([small, large], {
    duration: calm ? 1 : 360,
    easing: 'cubic-bezier(.2,1.2,.3,1)',
    fill: 'both',
  });
  await wait(calm ? 350 : 950);
  box.dataset.state = knows ? 'yes' : 'no';
  box.setAttribute('aria-label', knows ? 'Face ID knows you' : 'Face ID does not know you');
  box.querySelector('path').setAttribute('d', knows ? known : unknown);
  playHaptic(knows ? 'success' : 'error');
  await wait(calm ? 300 : 520);
  grow.reverse();
  grow.finished.then(
    () => box.remove(),
    () => box.remove(),
  );
  return knows;
}
