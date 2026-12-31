// The panel on the right: the open screen, how to get there, where it leads, and
// where its code is.
import { sayGroup } from '../views/app-menu.js';
import { describePlace } from '../views/source.js';
import { firstOf, wayTo } from './path.js';

const $ = (id) => document.getElementById(id);
const make = (tag, props = {}, ...inside) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...inside.filter((item) => item !== undefined && item !== ''));
  return el;
};

export function createDetails({ rows, inspector, navigate, board, walk, choose }) {
  let row,
    from,
    walking = false;
  const mine = () => rows().filter(({ app }) => app === row.app);
  // Pointing at a name draws its line on the map.
  const traced = (item, link) => {
    item.onpointerenter = item.onfocus = () => board()?.trace(link);
    item.onpointerleave = item.onblur = () => board()?.trace(undefined);
    return item;
  };
  const heading = (text) => make('h3', { textContent: text });
  const list = (...items) => make('ul', { className: 'group' }, ...items.map((item) => make('li', {}, item)));
  const line = (title, note, act) => {
    const inside = [
      make('span', { textContent: title }),
      note ? make('small', { textContent: note }) : undefined,
    ];
    return act
      ? make('button', { className: 'row', type: 'button', onclick: act }, ...inside)
      : make('div', { className: 'row' }, ...inside);
  };

  function wayHere(all) {
    const linked = all.filter(
      ({ links, id }) => links?.length || all.some((one) => one.links?.some(({ to }) => to === id)),
    );
    if (!linked.includes(row)) return [];
    const first = linked.find(({ id }) => id === from && id !== row.id) || firstOf(all, row);
    const way = wayTo(all, first.id, row.id);
    const known = new Map(all.map((item) => [item.id, item]));
    const picker = make('select');
    picker.setAttribute('aria-label', 'Start from');
    const near = linked.filter(({ group, id }) => id === first.id || group === row.group || !row.parentId);
    for (const item of near) picker.add(new Option(item.title, item.id));
    picker.value = first.id;
    picker.onchange = () => {
      from = picker.value;
      draw();
      if (way) board().way = wayTo(all, from, row.id);
    };
    const steps = make(
      'ol',
      { className: 'group' },
      make(
        'li',
        {},
        make(
          'div',
          { className: 'row' },
          make('span', { className: 'number', textContent: '1' }),
          make('span', { textContent: 'Open' }),
          picker,
        ),
      ),
      ...(way || []).map((link, i) =>
        make(
          'li',
          {},
          make(
            'button',
            { className: 'row', type: 'button', onclick: () => navigate(known.get(link.to)) },
            make('span', { className: 'number', textContent: String(i + 2) }),
            make('span', { className: 'grow', textContent: link.label }),
            make('small', { textContent: known.get(link.to).title }),
          ),
        ),
      ),
    );
    const parts = [heading('How to get here'), steps];
    if (!way)
      parts.push(
        make('p', {
          className: 'details-note',
          textContent: `No known way leads here from “${first.title}”.`,
        }),
      );
    else if (way.length && way.every(({ steps: does }) => does?.length)) {
      const go = make('button', {
        className: 'details-button',
        type: 'button',
        textContent: walking ? 'Stop' : 'Show me the way',
        onclick: () => walk(first, way),
      });
      parts.push(go);
    }
    return parts;
  }

  function draw() {
    if (!row) return;
    const all = mine();
    // A component that you chose in the list is here instead of the screen.
    const part = inspector().part();
    $('details-title').textContent = part ? part.title : row.title;
    if (part) return $('details-body').replaceChildren(...part.body);
    const into = all.filter(({ links }) => links?.some(({ to }) => to === row.id));
    const out = (row.links || [])
      .map((link) => [link, all.find(({ id }) => id === link.to)])
      .filter(([, item]) => item);
    const { findings, parts, measured } = inspector().about(row.id);
    const found = findings.length;
    const code = make(
      'a',
      { className: 'row', target: '_blank', rel: 'noopener' },
      make('span', { textContent: 'Source' }),
      make('small', { textContent: 'Looking…' }),
    );
    // The largest component is the screen itself.
    const [main] = [...parts].sort((a, b) => b.box[2] * b.box[3] - a.box[2] * a.box[3]);
    if (main) {
      const path = (row.app === 'TCGer' ? 'mobile-apps/ios/TCGer/' : '') + main.file;
      code.lastChild.textContent = main.file.split('/').at(-1) + ':' + main.line;
      code.title = path;
      describePlace(path + ':' + main.line, row.app).then(
        ({ href }) => (code.href = href),
        () => {},
      );
    }
    const kinds = new Set(parts.map(({ name }) => name)).size;
    $('details-body').replaceChildren(
      ...wayHere(all),
      ...(out.length
        ? [
            heading('Goes to'),
            list(
              ...out.map(([link, item]) =>
                traced(
                  line(item.title, link.label, () => navigate(item)),
                  link,
                ),
              ),
            ),
          ]
        : []),
      ...(into.length
        ? [
            heading('Comes from'),
            list(
              ...into.map((item) => {
                const link = item.links.find(({ to }) => to === row.id);
                return traced(
                  line(item.title, link.label, () => navigate(item)),
                  link,
                );
              }),
            ),
          ]
        : []),
      heading('Details'),
      list(
        line(
          'Findings',
          measured ? (found ? String(found) : 'None') : 'Not measured',
          measured ? () => choose('redline') : undefined,
        ),
        ...(kinds ? [line('Components', String(kinds), () => choose('components'))] : []),
        line('Links', row.links?.length ? String(row.links.length) : 'Add one', () => choose('links')),
        line('Section', row.story || sayGroup(row.group)),
        line('View', row.id),
        // Only on your own computer, where some screens run from your files.
        ...(globalThis.appPathWorkspace?.codeOf ? [line('Runs from', appPathWorkspace.codeOf(row))] : []),
        ...(main ? [code] : []),
      ),
    );
  }
  return {
    draw,
    opened(next) {
      if (row?.group !== next.group) from = undefined;
      if (row !== next) $('details').scrollTop = 0;
      row = next;
      draw();
    },
    set walking(on) {
      walking = on;
      draw();
    },
  };
}
