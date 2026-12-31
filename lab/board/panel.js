// The part of the Code panel that asks for versions of a screen and shows them.
import { addVersions, removeVersions, requestVersions, savedVersions } from './versions.js';

const $ = (id) => document.getElementById(id);

export function createVersionPanel({ settings, link, changed, open, tell, folder, around }) {
  let row, pick;
  const screenOf = () => row?.of || (row?.id.startsWith('instant-') ? row.id : undefined);
  function draw(problems = []) {
    const screen = screenOf();
    $('version-parts').hidden = !screen;
    $('version-elsewhere').hidden = !!screen || row?.app !== 'TCGer';
    $('versions').hidden = !screen && row?.app !== 'TCGer';
    const list = savedVersions().filter((version) => version.screen === screen);
    $('version-list').replaceChildren(
      ...list.map(({ key, name }) => {
        const item = document.createElement('li');
        const show = Object.assign(document.createElement('button'), { textContent: name });
        show.onclick = () => open('instant-v-' + key);
        const remove = Object.assign(document.createElement('button'), { textContent: '×' });
        remove.setAttribute('aria-label', 'Remove ' + name);
        remove.onclick = () => {
          removeVersions((version) => version.key === key);
          draw();
          changed();
        };
        item.append(show, remove);
        return item;
      }),
    );
    $('version-run').hidden = !list.length;
    if (list.length)
      $('version-run').href =
        './lab/variants/?' +
        new URLSearchParams({ view: screen, set: 'now,' + list.slice(-3).map(({ key }) => 'v-' + key) });
    $('version-note').textContent = problems.join(' ');
  }
  let many = 3;
  $('version-count').onclick = ({ target }) => {
    if (!target.value) return;
    many = Number(target.value);
    for (const button of $('version-count').children)
      button.setAttribute('aria-pressed', String(button === target));
  };
  $('version-ask').onsubmit = async (event) => {
    event.preventDefault();
    const text = requestVersions({
      screen: screenOf(),
      title: row.of ? row.group.replace('Versions of ', '') : row.title,
      idea: $('idea').value,
      count: many,
      files: (pick?.rows || (await around())).slice(0, 5),
      picked: pick?.label,
      link: link(),
      settings: settings(),
      folder: folder(),
    });
    try {
      await navigator.clipboard.writeText(text);
      tell('Copied. Give it to your coding agent.');
    } catch {
      tell('The browser did not allow copying.');
    }
  };
  $('version-answer').onsubmit = (event) => {
    event.preventDefault();
    const { added, problems } = addVersions($('answer').value, screenOf());
    draw(problems);
    if (!added.length) return;
    $('answer').value = '';
    changed(added);
  };
  $('version-elsewhere').querySelector('button').onclick = () => open('instant-home');
  return {
    draw,
    opened(nextRow) {
      if (nextRow !== row) pick = undefined;
      row = nextRow;
      draw();
    },
    picked: (next) => (pick = next),
  };
}
