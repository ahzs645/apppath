// The list's History side: what every screen looked like in the versions that
// `npm run history` keeps, see VIEWS.md. The pictures of then are only to look at.
import { readChanges } from './changes.js';

const folder = new URL('../history/', import.meta.url);
const sameLook = (a, b) => !!a && a === b;

/**
 * What is different between the first and the last of these versions. They come
 * newest first, and each one says what changed since the one after it.
 *
 * Returns a Map from the id of a view to { kind, boxes, words, title, group, app }.
 * A screen that only has no picture in one of the two is not in it.
 */
export function differencesOf(versions, scheme = 'light') {
  const found = new Map();
  if (versions.length < 2) return found;
  const [now, then] = [versions[0], versions.at(-1)];
  const stepsIn = (one) =>
    versions.slice(0, -1).map(({ since }) => readChanges({ version: 1, ...since }, one));
  const steps = stepsIn(scheme);
  // Without two dark pictures, the areas are those of the light ones.
  const light = scheme === 'dark' ? stepsIn('light') : steps;
  for (const id of new Set([...Object.keys(now.views), ...Object.keys(then.views)])) {
    const [view, old] = [now.views[id], then.views[id]];
    const { title, group, app } = view || old;
    const about = { title, group, app, boxes: [], words: [] };
    if (!old) {
      if (!then.unseen?.includes(id)) found.set(id, { ...about, kind: 'added' });
      continue;
    }
    if (!view) {
      if (!now.unseen?.includes(id)) found.set(id, { ...about, kind: 'gone' });
      continue;
    }
    const own = (view[scheme] && old[scheme] ? steps : light)
      .map((step) => step.get(id))
      .filter((step) => step?.kind === 'changed');
    // A screen may have gone back to what it was. What its controls say can
    // change below the picture.
    const looks = ['light', 'dark'].every((one) => !view[one] || !old[one] || sameLook(view[one], old[one]));
    if (!own.length && looks) continue;
    if (own.length > 1 && looks) continue;
    found.set(id, {
      ...about,
      kind: 'changed',
      boxes: own.flatMap(({ boxes }) => boxes),
      words: [...new Set(own.flatMap(({ words }) => words))],
    });
  }
  return found;
}

/** The different pictures of one screen, newest first, each with the versions that have it. */
export function picturesOf(versions, id, scheme = 'light') {
  const all = [];
  for (const version of versions) {
    const view = version.views[id];
    const picture = view && (view[scheme] || view.light);
    if (!picture) continue;
    if (all.at(-1)?.picture === picture) all.at(-1).versions.push(version);
    else all.push({ picture, versions: [version] });
  }
  return all;
}

const kinds = { changed: 'Changed', added: 'New', gone: 'Gone' };
const dateOf = (date) =>
  new Date(date).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    ...(new Date(date).getFullYear() !== new Date().getFullYear() && { year: 'numeric' }),
    hour: '2-digit',
    minute: '2-digit',
  });

export function createPast({ make, about, many, go, scheme, usualSize, show, repaint }) {
  let versions,
    loading,
    since,
    before = false,
    kind = 'changed',
    over;
  const files = new Map();
  const read = async (name) => {
    const response = await fetch(new URL(name, folder), { cache: 'no-cache' });
    return response.ok ? response.json() : undefined;
  };
  const upTo = () => versions.slice(0, since + 1).map(({ id }) => files.get(id));
  const load = () =>
    (loading ||= (async () => {
      const index = await read('index.json').catch(() => undefined);
      versions = index?.version === 1 && Array.isArray(index.versions) ? index.versions : [];
      since = Math.min(1, versions.length - 1);
      // The files are small, and the strip of a screen needs them all.
      for (const [id, file] of await Promise.all(
        versions.map(async ({ id }) => [id, await read(id + '.json').catch(() => undefined)]),
      ))
        if (file?.version === 1) files.set(id, file);
      versions = versions.filter(({ id }) => files.has(id));
    })());
  const addressOf = (picture) => new URL(`p/${picture}.webp`, folder).href;
  let known;
  function differences() {
    const key = since + scheme();
    if (known?.key !== key) known = { key, all: differencesOf(upTo(), scheme()) };
    return known.all;
  }

  function picture(view, name) {
    const image = make('img', { alt: name, loading: 'lazy', src: addressOf(view) });
    image.draggable = false;
    return image;
  }
  function strip(row) {
    const all = picturesOf(
      versions.map(({ id }) => files.get(id)),
      row.id,
      scheme(),
    );
    if (!all.length) return [about('No version has a picture of this screen.')];
    return [
      make(
        'div',
        { className: 'past-strip' },
        ...all.map(({ picture: one, versions: having }, i) => {
          // The oldest version with this picture is when it came to look so.
          const first = versions.find(({ id }) => id === having.at(-1).id);
          const at = having.at(-1).views[row.id].at;
          const button = make(
            'button',
            {
              type: 'button',
              title: i ? 'Lay this picture over the phone' : 'The newest picture',
              onclick() {
                over = over?.picture === one ? undefined : { id: row.id, picture: one, date: first.date };
                show();
              },
            },
            picture(one, row.title + ', ' + dateOf(first.date)),
            make('small', { textContent: (all.length === 1 ? 'Since ' : '') + dateOf(first.date) }),
            at
              ? make('small', { textContent: `${row.app === 'PGMaps' ? 'PGMaps' : 'TCGer'} ${at}` })
              : undefined,
          );
          button.setAttribute('aria-pressed', String(over?.picture === one));
          return button;
        }),
      ),
      about(
        all.length > 1
          ? 'Press a picture to lay it over the phone.'
          : `It looks the same in ${versions.length > 1 ? 'every version' : 'the only version'} that has a picture of it.`,
      ),
    ];
  }

  return {
    load,
    // What the board and the phone show of it.
    get showsBefore() {
      return before && !!versions?.length;
    },
    get compares() {
      return versions?.length > 1;
    },
    find(row, dark) {
      if (!before || !versions?.length) return undefined;
      const view = files.get(versions[since].id).views[row.id];
      const name = view && (view[dark ? 'dark' : 'light'] || view.light);
      return { src: name && addressOf(name), exact: true };
    },
    leave() {
      over = undefined;
    },
    marks(id) {
      const change = versions?.length > 1 && differences().get(id);
      if (!change || before) return [];
      const [w, h] = usualSize();
      const name = make('i', { className: 'past-name', textContent: kinds[change.kind] });
      name.dataset.kind = change.kind;
      return [
        name,
        ...change.boxes.map(([x, y, width, height]) => {
          const mark = make('i', { className: 'lens-mark' });
          Object.assign(mark.style, {
            left: (100 * x) / w + '%',
            top: (100 * y) / h + '%',
            width: (100 * width) / w + '%',
            height: (100 * height) / h + '%',
          });
          return mark;
        }),
      ];
    },
    // An older picture over the live phone.
    cover(id) {
      if (over?.id !== id) return [];
      const image = picture(over.picture, 'As on ' + dateOf(over.date));
      image.className = 'past-over';
      return [image];
    },
    panel(row, rows) {
      if (!versions) return [about('Loading…')];
      if (!versions.length)
        return [
          about('This site keeps no versions yet. The first one is kept when the site is published next.'),
        ];
      const [newest] = versions;
      const parts = [make('h3', { textContent: row.title }), ...strip(row)];
      if (versions.length === 1)
        return [
          ...parts,
          about(`There is one version, of ${dateOf(newest.date)}. The next one can be compared with it.`),
        ];
      const picker = make('select');
      versions.forEach(({ id, date, commit, name }, i) => {
        if (i) picker.add(new Option(`${name || dateOf(date)} · ${commit.slice(0, 7)}`, String(i)));
        else picker.dataset.newest = id;
      });
      picker.value = String(since);
      picker.onchange = () => {
        since = Number(picker.value);
        show();
        if (before) repaint();
      };
      const old = make('input', { type: 'checkbox', checked: before });
      old.onchange = () => {
        before = old.checked;
        show();
        repaint();
      };
      const byId = new Map(rows.map((item) => [item.id, item]));
      const mine = [...differences()].filter(([, change]) => change.app === row.app);
      if (mine.length && !mine.some(([, change]) => change.kind === kind)) kind = mine[0][1].kind;
      const of = (one) => mine.filter(([, change]) => change.kind === one);
      const tabs = make(
        'div',
        { className: 'choice past-kinds' },
        ...Object.entries(kinds).map(([one, name]) => {
          const n = of(one).length;
          const button = make(
            'button',
            { type: 'button', disabled: !n, onclick: () => ((kind = one), show()) },
            name,
            make('small', { textContent: String(n) }),
          );
          button.setAttribute('aria-pressed', String(kind === one));
          return button;
        }),
      );
      tabs.setAttribute('role', 'group');
      tabs.setAttribute('aria-label', 'Which screens');
      const groups = new Map();
      for (const item of of(kind)) {
        const { group } = item[1];
        groups.set(group, [...(groups.get(group) || []), item]);
      }
      const line = ([id, { title, words }]) => {
        const item = byId.get(id);
        const view = files.get(versions[kind === 'gone' ? since : 0].id).views[id];
        const text = make('span', { textContent: title });
        if (words.length) text.append(make('small', { textContent: words.slice(0, 3).join('. ') }));
        const button = make(
          'button',
          { className: 'row', type: 'button', disabled: !item, onclick: () => go(item) },
          picture(view[scheme()] || view.light || view.dark, ''),
          text,
        );
        if (item === row) button.setAttribute('aria-current', 'true');
        return make('li', {}, button);
      };
      const list = make(
        'div',
        { className: 'past-list' },
        ...[...groups].flatMap(([group, all]) => [
          make('h4', { textContent: group }),
          make('ul', { className: 'group' }, ...all.map(line)),
        ]),
      );
      const older = Object.values(files.get(newest.id).views).filter(
        ({ app, at }) =>
          app === row.app && at && !newest.apps?.[app === 'PGMaps' ? 'PGMaps' : 'TCGer']?.startsWith(at),
      ).length;
      return [
        ...parts,
        make('h3', { textContent: `What changed in ${row.app}` }),
        make('label', { className: 'past-since' }, 'Since', picker),
        mine.length ? undefined : about('Every screen looks the same as then.'),
        older
          ? about(`${many(older, 'picture')} ${older === 1 ? 'is' : 'are'} still of an older ${row.app}.`)
          : undefined,
        make('label', { className: 'past-before' }, old, 'Show the map as it was then'),
        ...(mine.length ? [tabs, list] : []),
      ];
    },
  };
}
