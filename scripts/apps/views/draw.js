// Draw on a picture of the screen and say what should change. Each mark has a
// number, a note and the code behind its place. All of it goes to your coding
// agent at once, or stays as notes on the map.
import { drawScreen } from '../board/capture.js';
import { describePlace, sourceAt } from './source.js';

const $ = (id) => document.getElementById(id);
const make = (tag, props = {}, ...children) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
};
const ink = '#ff3b30';
const kinds = { box: 'Box', arrow: 'Arrow', pen: 'Line', point: 'Point' };
const most = 30;

/** The place in points that a mark is about, and how large it is. */
export function placeOf({ kind, path }) {
  const [xs, ys] = [0, 1].map((side) => path.map((point) => point[side]));
  const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  const [left, top, right, bottom] = box;
  // An arrow is about what it points at.
  const spot = kind === 'arrow' ? path.at(-1) : [(left + right) / 2, (top + bottom) / 2];
  return { spot, box: [left, top, right - left, bottom - top] };
}
const round = (values) => values.map(Math.round);
/** One mark in words, for an agent that may not see the picture. */
export function sayMark({ kind, path, said, label, places = [], exact }) {
  const { spot, box } = placeOf({ kind, path });
  const [x, y, width, height] = round(box);
  const where =
    kind === 'box' || kind === 'pen'
      ? `${kinds[kind]} at ${x}, ${y}, ${width} × ${height} pt`
      : `${kinds[kind]} ${kind === 'arrow' ? 'to' : 'at'} ${round(spot).join(', ')} pt`;
  return (
    where +
    (label ? `, on “${label}”` : '') +
    ': ' +
    (said || 'Look at this.') +
    (places.length ? `\n   Code${exact ? '' : ', best matches for its words'}: ${places.join(', ')}` : '')
  );
}
export const sayReview = ({ title, app, view, phone, size, link }, marks) =>
  [
    `Review of “${title}” in ${app} (${view}), on ${phone}, ${size.join(' × ')} pt.`,
    ...marks.map((mark, i) => `${i + 1}. ${sayMark(mark)}`),
    'See it: ' + link,
  ].join('\n');

function paint(context, { kind, path }, number, unit) {
  const line = () => {
    context.beginPath();
    if (kind === 'box') {
      const [x, y, width, height] = placeOf({ kind, path }).box;
      context.roundRect(x, y, width, height, 4 * unit);
    } else if (kind === 'arrow') {
      const [from, to] = [path[0], path.at(-1)];
      const turn = Math.atan2(to[1] - from[1], to[0] - from[0]);
      context.moveTo(...from);
      context.lineTo(...to);
      for (const side of [-0.5, 0.5]) {
        context.moveTo(...to);
        context.lineTo(to[0] - 13 * unit * Math.cos(turn + side), to[1] - 13 * unit * Math.sin(turn + side));
      }
    } else path.forEach((point, i) => context[i ? 'lineTo' : 'moveTo'](...point));
  };
  context.lineCap = context.lineJoin = 'round';
  // White below the red, so that it shows on every screen.
  if (kind !== 'point')
    for (const [width, colour] of [
      [5.5, '#fff'],
      [3, ink],
    ]) {
      line();
      context.lineWidth = width * unit;
      context.strokeStyle = colour;
      context.stroke();
    }
  const [x, y] = path[0];
  context.beginPath();
  context.arc(x, y, 10 * unit, 0, 7);
  context.fillStyle = ink;
  context.fill();
  context.lineWidth = 2 * unit;
  context.strokeStyle = '#fff';
  context.stroke();
  context.fillStyle = '#fff';
  context.font = `600 ${12 * unit}px system-ui, sans-serif`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(number, x, y + 0.5 * unit);
}

export function createDraw({ frame, row, phone, link, keepNote, tell, local }) {
  const dialog = $('draw');
  const canvas = $('draw-picture');
  const context = canvas.getContext('2d');
  let screen, size, about, view;
  let kind = 'box',
    marks = [],
    making;

  function draw() {
    if (!screen) return;
    const scale = canvas.width / size[0];
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.drawImage(screen, 0, 0, canvas.width, canvas.height);
    context.setTransform(scale, 0, 0, scale, 0, 0);
    // The marks keep their size on a small phone and on a large one.
    [...marks, ...(making ? [making] : [])].forEach((mark, i) =>
      paint(context, mark, i + 1, Math.min(...size) / 402),
    );
  }
  function list(focus) {
    draw();
    for (const id of ['draw-undo', 'draw-copy', 'draw-keep', 'draw-send']) $(id).disabled = !marks.length;
    $('draw-none').hidden = !!marks.length;
    $('draw-list').replaceChildren(
      ...marks.map((mark, i) => {
        const field = make('textarea', {
          rows: 2,
          value: mark.said || '',
          placeholder: 'What should change?',
        });
        field.setAttribute('aria-label', 'Note ' + (i + 1));
        field.oninput = () => (mark.said = field.value.trim());
        const remove = make('button', { type: 'button', textContent: '×' });
        remove.setAttribute('aria-label', 'Remove mark ' + (i + 1));
        remove.onclick = () => {
          marks.splice(i, 1);
          list();
        };
        const item = make(
          'li',
          {},
          make('b', { textContent: i + 1 }),
          field,
          remove,
          make('small', { textContent: mark.label || kinds[mark.kind] }),
        );
        if (focus === mark) queueMicrotask(() => field.focus());
        return item;
      }),
    );
  }
  // The app is still behind the window, as it was when the picture was made.
  async function findCode(mark) {
    const { spot } = placeOf(mark);
    try {
      const found = sourceAt(view, ...spot);
      if (!found) return;
      mark.label = found.label;
      mark.exact = found.exact;
      const small = $('draw-list').children[marks.indexOf(mark)]?.querySelector('small');
      if (small) small.textContent = found.label;
      const places = (await found.places()).slice(0, 3);
      mark.places = (
        await Promise.all(places.map((place) => describePlace(place, about.app, found.version)))
      ).map(({ name, line }) => name + ':' + line);
    } catch {
      // A mark without its code is still a mark.
    }
  }
  const pointOf = ({ clientX, clientY }) => {
    const box = canvas.getBoundingClientRect();
    return [
      Math.max(0, Math.min(size[0], ((clientX - box.left) / box.width) * size[0])),
      Math.max(0, Math.min(size[1], ((clientY - box.top) / box.height) * size[1])),
    ];
  };
  canvas.onpointerdown = (event) => {
    if (!screen || event.button || marks.length >= most) return;
    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);
    making = { kind, path: [pointOf(event)] };
    draw();
  };
  canvas.onpointermove = (event) => {
    if (!making || making.kind === 'point') return;
    const at = pointOf(event);
    if (making.kind === 'pen') making.path.push(at);
    else making.path[1] = at;
    draw();
  };
  canvas.onpointerup = () => {
    if (!making) return;
    const mark = making;
    making = undefined;
    const { box } = placeOf(mark);
    // A press without a movement is a point.
    if (Math.max(box[2], box[3]) < 6) Object.assign(mark, { kind: 'point', path: [mark.path[0]] });
    marks.push(mark);
    list(mark);
    findCode(mark);
  };
  canvas.onpointercancel = () => {
    making = undefined;
    draw();
  };
  $('draw-kind').onclick = ({ target }) => {
    if (target.value) choose(target.value);
  };
  function choose(next) {
    kind = next;
    for (const button of $('draw-kind').children)
      button.setAttribute('aria-pressed', String(button.value === kind));
  }
  const undo = () => {
    marks.pop();
    list();
  };
  $('draw-undo').onclick = undo;
  dialog.onkeydown = (event) => {
    if (
      event.key.toLowerCase() !== 'z' ||
      !(event.metaKey || event.ctrlKey) ||
      event.target.matches('textarea')
    )
      return;
    event.preventDefault();
    if (marks.length) undo();
  };
  const say = (words) => ($('draw-note').textContent = words);
  const words = () => sayReview(about, marks);
  const picture = () => new Promise((done) => canvas.toBlob(done, 'image/png'));
  $('draw-copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(words());
      say('Copied. Paste it into your coding agent. Copy the picture too if it takes one.');
    } catch {
      say('The browser did not allow copying.');
    }
  };
  $('draw-image').onclick = async () => {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': await picture() })]);
      say('The picture is copied.');
    } catch {
      say('The browser did not allow copying.');
    }
  };
  $('draw-keep').onclick = () => {
    for (const mark of marks) {
      const { spot } = placeOf(mark);
      keepNote({
        view: about.view,
        title: about.title,
        label: mark.label || kinds[mark.kind],
        said: mark.said || '',
        text: sayReview(about, [mark]),
        spot: [spot[0] / size[0], spot[1] / size[1]],
      });
    }
    dialog.close();
    tell('Kept as notes, with pins on the map.');
  };
  $('draw-send').hidden = !local;
  $('draw-send').onclick = async () => {
    $('draw-send').disabled = true;
    try {
      const reader = new FileReader();
      const read = new Promise((done, fail) => Object.assign(reader, { onload: done, onerror: fail }));
      reader.readAsDataURL(await picture());
      await read;
      const response = await fetch('/lab/hot/review', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: words(), picture: reader.result.split(',')[1] }),
      });
      if (!response.ok) throw Error();
      say('Sent. Your agent hears of it with its next step, or ask it to read your review.');
    } catch {
      say('It was not sent. Is AppPath still running?');
    }
    $('draw-send').disabled = false;
  };
  dialog.addEventListener('close', () => {
    screen = view = making = undefined;
    marks = [];
  });
  return {
    async open() {
      const phoneFrame = frame();
      view = phoneFrame?.contentWindow;
      if (!view) return;
      const { innerWidth, innerHeight } = view;
      try {
        const drawn = await drawScreen(phoneFrame, 2);
        size = [innerWidth, innerHeight];
        const { id, title, app } = row();
        about = { view: id, title, app, phone: phone(), size, link: link() };
        screen = drawn;
      } catch {
        return tell('This screen cannot be drawn on.');
      }
      Object.assign(canvas, { width: screen.width, height: screen.height });
      canvas.style.aspectRatio = size.join('/');
      canvas.style.setProperty('--shape', size[0] / size[1]);
      $('draw-title').textContent = about.title;
      say('');
      choose('box');
      list();
      dialog.showModal();
    },
  };
}
