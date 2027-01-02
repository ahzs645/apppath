// The choice of symbols and letters, for any page that draws with them. See PACKS.md.
import { addPack, listPacks, own } from './pack.js';

const kinds = { symbols: ['Symbols', 'AppPath’s own'], fonts: ['Letters', 'AppPath’s own'] };

/** `chosen` has the names of packs, and `change` gets one that a person chose: `{ symbols: 'material' }`. */
export function createPacksPanel({ chosen, change }) {
  const panel = document.createElement('div');
  panel.className = 'packs';
  const note = document.createElement('small');
  note.setAttribute('role', 'status');
  const lists = {};
  for (const [kind, [title]] of Object.entries(kinds)) {
    const label = panel.appendChild(document.createElement('label'));
    label.textContent = title;
    const list = (lists[kind] = label.appendChild(document.createElement('select')));
    list.name = kind;
    list.addEventListener('change', () => {
      say();
      change({ [kind]: list.value });
    });
  }
  let packs = {};
  const say = (text) => {
    const used = [...new Set(Object.values(lists).map(({ value }) => value))].filter((id) => packs[id]);
    note.textContent =
      text ?? used.map((id) => `${packs[id].name}: ${packs[id].licence || 'no licence given'}`).join('. ');
  };
  async function fill(
    wanted = Object.fromEntries(Object.entries(lists).map(([kind, { value }]) => [kind, value])),
  ) {
    packs = await listPacks();
    for (const [kind, list] of Object.entries(lists)) {
      const rows = Object.entries(packs).filter(([, { has }]) => has.includes(kind));
      list.replaceChildren(
        new Option(kinds[kind][1], ''),
        ...rows.map(([id, { name }]) => new Option(name, id)),
      );
      const id = wanted[kind] ?? '';
      // A pack of another computer.
      if (id && !packs[id]?.has.includes(kind)) list.append(new Option(id + ', not here', id));
      list.value = id;
    }
    say();
  }

  const file = document.createElement('input');
  Object.assign(file, { type: 'file', accept: '.apppack', hidden: true });
  const add = document.createElement('button');
  Object.assign(add, { type: 'button', textContent: 'Add a pack…' });
  add.addEventListener('click', () => file.click());
  file.addEventListener('change', async () => {
    const [chosen] = file.files;
    file.value = '';
    if (!chosen) return;
    try {
      const { name, has } = await addPack(chosen);
      const now = Object.fromEntries(has.map((kind) => [kind, own]));
      await fill({
        ...Object.fromEntries(Object.entries(lists).map(([kind, { value }]) => [kind, value])),
        ...now,
      });
      say(name + ' was added. It stays in this browser.');
      change(now);
    } catch (error) {
      say(error.message);
    }
  });
  panel.append(add, file, note);
  fill(chosen).catch((error) => say(error.message));
  return panel;
}
