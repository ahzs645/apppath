// Settings of AppPath itself. What belongs to one phone stays beside the phone,
// in the panel's Device tab, and travels in the address.
import { keys, nameOf } from './keys.js';
import { createWorkspaceFile } from './workspace-file.js';

const $ = (id) => document.getElementById(id);
const make = (tag, props = {}, ...inside) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...inside);
  return el;
};
const sizeOf = (bytes) => (bytes < 1e6 ? Math.round(bytes / 1e3) + ' KB' : (bytes / 1e6).toFixed(1) + ' MB');

/** What a choice is until someone changes it. */
export const usualChoices = {
  front: 'tree',
  lines: 'few',
  'phone-start': 'usual',
  follow: 'ask',
  'github-keep': 'yes',
  'github-copy': 'use',
};

// `kept` has the lists that this browser keeps: how many there are, and how to
// remove them. `touches` and `frame` are switches that live elsewhere.
export function createPreferences({ saved, touches, frame, pictures, kept, changed, move }) {
  const dialog = $('settings');
  const tabs = [...$('settings-tabs').children];
  const choice = (name) => saved(name) || usualChoices[name];

  function show(name) {
    for (const tab of tabs) {
      const chosen = tab.value === name;
      tab.setAttribute('aria-pressed', String(chosen));
      $('settings-' + tab.value).hidden = !chosen;
    }
    if (name === 'kept') {
      drawKept();
      file.draw();
    }
  }
  function press(id, value) {
    for (const button of $(id).children) button.setAttribute('aria-pressed', String(button.value === value));
  }
  function draw() {
    press('app-look', appPathLook.now);
    for (const name of Object.keys(usualChoices)) press(name, choice(name));
    $('touches').checked = touches.on;
    $('frame-usual').checked = frame.on;
    // The page for a GitHub link comes with the instant preview.
    $('settings-github').hidden = !document.querySelector('#apps a');
    // Only the hot reload server can show what an agent does.
    $('settings-workspace').hidden = !$('workspace');
  }
  $('app-look').onclick = ({ target }) => {
    if (!target.value) return;
    appPathLook.set(target.value);
    draw();
  };
  for (const name of Object.keys(usualChoices))
    $(name).onclick = ({ target }) => {
      if (!target.value) return;
      saved(name, target.value);
      draw();
      changed(name, target.value);
    };
  $('touches').onchange = ({ target }) => (touches.on = target.checked);
  $('frame-usual').onchange = ({ target }) => (frame.on = target.checked);
  $('settings-workspace').onclick = () => {
    dialog.close();
    $('workspace').click();
  };

  async function drawKept() {
    const line = (name, words, remove) => {
      const button = make('button', { type: 'button', className: 'remove', textContent: 'Remove' });
      button.hidden = !remove;
      button.setAttribute('aria-label', 'Remove ' + name.toLowerCase());
      button.onclick = async () => {
        // It cannot be undone, so the first press asks.
        if (!('sure' in button.dataset)) {
          button.dataset.sure = '';
          button.textContent = 'Remove them?';
          button.onblur = drawKept;
          return;
        }
        button.onblur = null;
        await remove();
        show('kept');
      };
      return make(
        'div',
        { className: 'setting' },
        make('span', {}, name, make('small', { textContent: words })),
        button,
      );
    };
    const rows = [];
    for (const { name, count, remove } of kept) {
      const n = await count().catch(() => 0);
      rows.push(line(name, n ? String(n) : 'None', n ? remove : undefined));
    }
    const { count, bytes } = await pictures.taken();
    rows.push(
      line(
        'Pictures taken here',
        count ? `${count} of at most 500, ${sizeOf(bytes)}` : 'None',
        count ? pictures.clear : undefined,
      ),
    );
    $('kept-list').replaceChildren(...rows);
  }

  const file = createWorkspaceFile({ ...move, drawKept });
  // The workspace's own window has a button for it.
  addEventListener('apppath-import', () => open('kept'));

  let group;
  for (const item of keys) {
    if (item.group !== group) {
      group = item.group;
      $('keys-list').append(make('h3', { textContent: group }), make('dl', { className: 'card' }));
    }
    $('keys-list').lastChild.append(
      make(
        'div',
        { className: 'setting' },
        make('dt', { textContent: item.words }),
        make('dd', {}, ...item.keys.map((key) => make('kbd', { textContent: nameOf(key) }))),
      ),
    );
  }
  for (const tab of tabs) tab.onclick = () => show(tab.value);
  for (const button of dialog.querySelectorAll('[data-copy]'))
    button.onclick = async () => {
      try {
        await navigator.clipboard.writeText($(button.dataset.copy).textContent);
        button.textContent = 'Copied';
      } catch {
        button.textContent = 'Select it to copy';
      }
      setTimeout(() => (button.textContent = 'Copy'), 2000);
    };
  dialog.addEventListener('click', ({ target }) => target === dialog && dialog.close());
  function open(name = 'general') {
    draw();
    show(name);
    if (!dialog.open) dialog.showModal();
  }
  return { choice, open };
}
