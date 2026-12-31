// The buttons below the phone: what your hand does with it. Each one presses the
// control of the tools that does the same, so both always agree.
import { inside, readScreen } from '../atlas/screen.js';
import { perform } from './recorder.js';
import { deviceOf, isAndroid } from './devices.js';

const $ = (id) => document.getElementById(id);

export function createPhoneBar({ settings, shot, draw, home, frame, openRecord, dark, tell }) {
  const bar = $('phone-bar');
  const press = (group, value) => $(group).querySelector(`[value="${value}"]`).click();
  // The arrow in an Android screen's corner. Compose names it for screen readers.
  const backOf = (doc) =>
    readScreen(doc).find(({ name }) => /^(?:back|navigate up|go back|close)$/i.test(name.trim()));
  const acts = {
    home,
    back() {
      const view = frame()?.contentWindow;
      if (!view) return;
      const found = backOf(view.document);
      if (found) return perform(frame(), { do: 'tap', name: found.name });
      // The toolbar took focus. Give it back to Compose so Escape reaches
      // the open dialog or the app's own navigation stack.
      const target = inside(view.document).querySelector('canvas[tabindex]') || view.document.activeElement;
      if (!target) return;
      target.focus({ preventScroll: true });
      for (const type of ['keydown', 'keyup'])
        target.dispatchEvent(
          new view.KeyboardEvent(type, {
            key: 'Escape',
            code: 'Escape',
            keyCode: 27,
            bubbles: true,
            cancelable: true,
            composed: true,
          }),
        );
    },
    shot: () => shot.take(),
    draw: () => draw.open(),
    record() {
      const on = $('record').dataset.state === 'recording';
      $('record').click();
      if (on) openRecord();
    },
    rotate: () => press('turn', settings.turn === 'landscape' ? 'portrait' : 'landscape'),
    look: () => press('look', settings.look === '3d' ? 'flat' : '3d'),
    scheme: () => press('scheme', dark() ? 'light' : 'dark'),
    notify() {
      const phone = frame()?.contentWindow?.AppPathDevice;
      if (!phone?.notify) return tell('This screen cannot show a notification.');
      phone.notify({ title: 'AppPath', body: 'This is how a notification looks over this screen.' });
    },
  };
  bar.onclick = ({ target }) => {
    const button = target.closest('button');
    if (!button) return;
    if (button.dataset.posture) press('posture', button.dataset.posture);
    else acts[button.dataset.act]();
  };
  return {
    draw() {
      const android = isAndroid(settings.device);
      const folds = !!deviceOf(settings.device).screens;
      for (const button of bar.querySelectorAll('button')) {
        const { act, posture, only } = button.dataset;
        if (only) button.hidden = only !== (android ? 'android' : 'ios');
        if (posture) {
          button.hidden = !folds;
          const same = $('posture').querySelector(`[value=${posture}]`);
          button.setAttribute('aria-pressed', same.getAttribute('aria-pressed') || 'false');
        }
        if (act === 'rotate') button.setAttribute('aria-pressed', String(settings.turn === 'landscape'));
        if (act === 'look') button.setAttribute('aria-pressed', String(settings.look === '3d'));
        if (act === 'scheme') button.setAttribute('aria-pressed', String(dark()));
        if (act === 'record') {
          const { state } = $('record').dataset;
          const on = state === 'recording';
          button.toggleAttribute('data-on', on);
          button.disabled = $('record').disabled;
          button.title = on ? 'Stop recording' : 'Record what you do';
          button.setAttribute('aria-label', button.title);
        }
      }
    },
  };
}
