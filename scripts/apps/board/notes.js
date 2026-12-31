// Notes on things that were picked on the phone. They stay in this browser and
// have a pin on the board. All of them can go to a coding agent at once.
const store = 'apppath-notes';
const most = 40;
const $ = (id) => document.getElementById(id);

export function createNotes({ tell, changed, open }) {
  let list = [];
  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(store));
      if (Array.isArray(saved)) list = saved.filter(({ view, text, spot }) => view && text && spot);
    } catch {
      // Without storage the notes last until the page closes.
    }
  }
  load();
  function keep() {
    try {
      localStorage.setItem(store, JSON.stringify(list));
    } catch {}
    draw();
  }
  function draw() {
    $('notes').hidden = !list.length;
    $('note-list').replaceChildren(
      ...list.map((note, i) => {
        const item = document.createElement('li');
        const show = document.createElement('button');
        show.append(
          Object.assign(document.createElement('b'), { textContent: note.label }),
          note.title + (note.said ? ' · ' + note.said : ''),
        );
        show.onclick = () => open(note.view);
        const remove = Object.assign(document.createElement('button'), { textContent: '×' });
        remove.setAttribute('aria-label', 'Remove note ' + (i + 1));
        remove.onclick = () => {
          list.splice(i, 1);
          keep();
          changed();
        };
        item.append(show, remove);
        return item;
      }),
    );
    $('copy-notes').textContent = list.length === 1 ? 'Copy the note' : `Copy all ${list.length} notes`;
  }
  $('copy-notes').onclick = async () => {
    try {
      await navigator.clipboard.writeText(
        list
          .map(({ text }, i) => (list.length > 1 ? `Note ${i + 1} of ${list.length}\n` : '') + text)
          .join('\n\n'),
      );
      tell('Copied. Paste it into your coding agent.');
    } catch {
      tell('The browser did not allow copying.');
    }
  };
  const clear = () => {
    list = [];
    keep();
    changed();
  };
  $('clear-notes').onclick = clear;
  draw();
  return {
    clear,
    // After an import, which writes to the browser's storage.
    load() {
      load();
      draw();
      changed();
    },
    get count() {
      return list.length;
    },
    add(note) {
      list = [...list, note].slice(-most);
      keep();
      changed();
    },
    // A numbered pin where each note of this view is, in parts of the screen.
    pins: ({ id }) =>
      list.flatMap(({ view, spot, said, label }, i) => {
        if (view !== id) return [];
        const pin = document.createElement('i');
        pin.className = 'pin';
        pin.textContent = i + 1;
        pin.title = said || label;
        pin.style.left = 100 * spot[0] + '%';
        pin.style.top = 100 * spot[1] + '%';
        return pin;
      }),
  };
}
