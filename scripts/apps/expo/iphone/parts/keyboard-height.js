// How high the phone's keyboard stands. AppPath's keyboard.js writes it on the page.
import { useSyncExternalStore } from 'react';

const page = document.documentElement;
const listeners = new Set();
let height = 0;
new MutationObserver(() => {
  const next =
    page.dataset.typing === 'true'
      ? parseFloat(getComputedStyle(page).getPropertyValue('--ap-keyboard')) || 0
      : 0;
  if (next === height) return;
  height = next;
  for (const tell of [...listeners]) tell();
}).observe(page, { attributes: true, attributeFilter: ['data-typing', 'style'] });

export const duration = 250;
export const keyboardHeight = () => height;
export const watchKeyboard = (tell) => (listeners.add(tell), () => listeners.delete(tell));
export const useKeyboardHeight = () => useSyncExternalStore(watchKeyboard, keyboardHeight, () => 0);

/** The events of an iPhone, such as keyboardWillShow, for one listener. */
export function onKeyboard(name, act) {
  const shows = /Show|ChangeFrame/.test(name),
    hides = /Hide|ChangeFrame/.test(name);
  const stop = watchKeyboard(() => {
    if (height ? !shows : !hides) return;
    const event = {
      duration,
      easing: 'keyboard',
      height,
      timestamp: Date.now(),
      endCoordinates: { screenX: 0, screenY: innerHeight - height, width: innerWidth, height },
    };
    if (/Did/.test(name)) setTimeout(act, duration, event);
    else act(event);
  });
  return { remove: stop };
}
